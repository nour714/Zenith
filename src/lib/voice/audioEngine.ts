'use client';

import {
  base64ToBytes,
  bytesToBase64,
  computeRmsLevel,
  downsampleBuffer,
  float32ToInt16Pcm,
  int16PcmToFloat32,
  LIVE_INPUT_SAMPLE_RATE,
  LIVE_OUTPUT_SAMPLE_RATE,
} from '@/lib/voice/pcmUtils';

export interface VoiceAudioEngineCallbacks {
  onAudioChunk: (base64Pcm16: string) => void;
  onInputLevel?: (level: number) => void;
  onOutputLevel?: (level: number) => void;
  onPlaybackStateChange?: (isPlaying: boolean) => void;
}

/**
 * Manages full-duplex browser audio for Gemini Live API:
 * - Captures microphone audio via AudioWorklet, downsamples to 16kHz PCM16.
 * - Plays back 24kHz PCM16 chunks in a gapless WebAudio queue.
 * - Clears playback immediately on barge-in interruption.
 */
export class VoiceAudioEngine {
  private callbacks: VoiceAudioEngineCallbacks;
  private inputContext: AudioContext | null = null;
  private outputContext: AudioContext | null = null;
  private mediaStream: MediaStream | null = null;
  private workletNode: AudioWorkletNode | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;

  private activeSources = new Set<AudioBufferSourceNode>();
  private nextStartTime = 0;
  private muted = false;
  private running = false;

  constructor(callbacks: VoiceAudioEngineCallbacks) {
    this.callbacks = callbacks;
  }

  /**
   * Starts microphone capture and initializes the 24kHz playback AudioContext.
   * Throws `NotAllowedError` / `AUTOPLAY_BLOCKED` if browser requires user gesture.
   */
  async start(): Promise<void> {
    if (this.running) return;

    if (
      typeof window === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      throw new Error('AUDIO_UNSUPPORTED');
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;

    if (!AudioCtx) {
      throw new Error('AUDIO_UNSUPPORTED');
    }

    // Create playback context first to detect autoplay suspension early
    const outputContext = new AudioCtx({ sampleRate: LIVE_OUTPUT_SAMPLE_RATE });
    if (outputContext.state === 'suspended') {
      try {
        await outputContext.resume();
      } catch {
        // Ignore; checked below
      }
    }

    if (outputContext.state !== 'running') {
      await outputContext.close().catch(() => {});
      throw new Error('AUTOPLAY_BLOCKED');
    }

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
    } catch (err) {
      await outputContext.close().catch(() => {});
      throw err;
    }

    const inputContext = new AudioCtx();
    if (inputContext.state === 'suspended') {
      await inputContext.resume().catch(() => {});
    }

    try {
      await inputContext.audioWorklet.addModule('/worklets/pcm-processor.js');
    } catch (err) {
      stream.getTracks().forEach((track) => track.stop());
      await inputContext.close().catch(() => {});
      await outputContext.close().catch(() => {});
      throw err;
    }

    const sourceNode = inputContext.createMediaStreamSource(stream);
    const workletNode = new AudioWorkletNode(
      inputContext,
      'masar-pcm-processor',
    );

    workletNode.port.onmessage = (event: MessageEvent<Float32Array>) => {
      if (!this.running) return;
      if (this.muted) {
        this.callbacks.onInputLevel?.(0);
        return;
      }

      const raw = event.data;
      this.callbacks.onInputLevel?.(computeRmsLevel(raw));

      const downsampled = downsampleBuffer(
        raw,
        inputContext.sampleRate,
        LIVE_INPUT_SAMPLE_RATE,
      );
      const pcmBytes = float32ToInt16Pcm(downsampled);
      const base64 = bytesToBase64(pcmBytes);
      this.callbacks.onAudioChunk(base64);
    };

    sourceNode.connect(workletNode);
    // Keep worklet graph alive without playing mic back to speakers
    const silentGain = inputContext.createGain();
    silentGain.gain.value = 0;
    workletNode.connect(silentGain);
    silentGain.connect(inputContext.destination);

    this.outputContext = outputContext;
    this.inputContext = inputContext;
    this.mediaStream = stream;
    this.sourceNode = sourceNode;
    this.workletNode = workletNode;
    this.nextStartTime = outputContext.currentTime;
    this.running = true;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) {
      this.callbacks.onInputLevel?.(0);
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  /**
   * Enqueues a base64-encoded 24kHz mono PCM16 chunk for gapless playback.
   */
  enqueueOutputPcm(base64Pcm24k: string): void {
    if (!this.outputContext || !this.running) return;

    const bytes = base64ToBytes(base64Pcm24k);
    const float32 = int16PcmToFloat32(bytes);
    if (float32.length === 0) return;

    this.callbacks.onOutputLevel?.(computeRmsLevel(float32));

    const audioBuffer = this.outputContext.createBuffer(
      1,
      float32.length,
      LIVE_OUTPUT_SAMPLE_RATE,
    );
    audioBuffer.copyToChannel(float32, 0);

    const source = this.outputContext.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(this.outputContext.destination);

    const now = this.outputContext.currentTime;
    const startAt = Math.max(now + 0.01, this.nextStartTime);
    this.nextStartTime = startAt + audioBuffer.duration;

    const wasEmpty = this.activeSources.size === 0;
    this.activeSources.add(source);
    if (wasEmpty) {
      this.callbacks.onPlaybackStateChange?.(true);
    }

    source.onended = () => {
      this.activeSources.delete(source);
      if (this.activeSources.size === 0) {
        this.callbacks.onOutputLevel?.(0);
        this.callbacks.onPlaybackStateChange?.(false);
      }
    };

    source.start(startAt);
  }

  /**
   * Immediately halts all scheduled assistant audio (called on barge-in interruption).
   */
  clearPlaybackQueue(): void {
    for (const source of this.activeSources) {
      try {
        source.stop();
        source.disconnect();
      } catch {
        // Already stopped
      }
    }
    this.activeSources.clear();
    if (this.outputContext) {
      this.nextStartTime = this.outputContext.currentTime;
    }
    this.callbacks.onOutputLevel?.(0);
    this.callbacks.onPlaybackStateChange?.(false);
  }

  async stop(): Promise<void> {
    this.running = false;
    this.clearPlaybackQueue();

    if (this.workletNode) {
      this.workletNode.port.onmessage = null;
      this.workletNode.disconnect();
      this.workletNode = null;
    }
    if (this.sourceNode) {
      this.sourceNode.disconnect();
      this.sourceNode = null;
    }
    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach((track) => track.stop());
      this.mediaStream = null;
    }
    if (this.inputContext) {
      await this.inputContext.close().catch(() => {});
      this.inputContext = null;
    }
    if (this.outputContext) {
      await this.outputContext.close().catch(() => {});
      this.outputContext = null;
    }
    this.callbacks.onInputLevel?.(0);
    this.callbacks.onOutputLevel?.(0);
  }
}
