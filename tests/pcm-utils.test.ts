import { describe, expect, it } from 'vitest';
import {
  base64ToBytes,
  bytesToBase64,
  computeRmsLevel,
  downsampleBuffer,
  float32ToInt16Pcm,
  int16PcmToFloat32,
} from '@/lib/voice/pcmUtils';

describe('pcmUtils', () => {
  it('round-trips Float32 -> Int16 PCM -> Float32 within quantization tolerance', () => {
    const input = new Float32Array([-1, -0.5, 0, 0.25, 0.75, 1]);
    const pcmBytes = float32ToInt16Pcm(input);
    expect(pcmBytes.byteLength).toBe(input.length * 2);

    const restored = int16PcmToFloat32(pcmBytes);
    expect(restored.length).toBe(input.length);
    for (let i = 0; i < input.length; i += 1) {
      expect(restored[i]).toBeCloseTo(input[i], 3);
    }
  });

  it('clamps out-of-range Float32 values safely', () => {
    const input = new Float32Array([-2.5, 3.2]);
    const restored = int16PcmToFloat32(float32ToInt16Pcm(input));
    expect(restored[0]).toBeCloseTo(-1, 3);
    expect(restored[1]).toBeCloseTo(1, 3);
  });

  it('downsamples 48kHz audio to 16kHz at 1/3 length', () => {
    const input48k = new Float32Array(480).fill(0.5);
    const out16k = downsampleBuffer(input48k, 48000, 16000);
    expect(out16k.length).toBe(160);
    expect(out16k[0]).toBeCloseTo(0.5, 5);
  });

  it('round-trips bytes through base64', () => {
    const original = new Uint8Array([0, 1, 127, 128, 255, 42, 99]);
    const encoded = bytesToBase64(original);
    const decoded = base64ToBytes(encoded);
    expect(Array.from(decoded)).toEqual(Array.from(original));
  });

  it('computes bounded RMS level', () => {
    expect(computeRmsLevel(new Float32Array(0))).toBe(0);
    expect(computeRmsLevel(new Float32Array([0, 0, 0]))).toBe(0);
    expect(computeRmsLevel(new Float32Array([1, 1, 1]))).toBe(1);
  });
});
