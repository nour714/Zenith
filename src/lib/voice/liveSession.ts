'use client';

import {
  GoogleGenAI,
  type LiveServerMessage,
  Modality,
  type Session,
} from '@google/genai';
import type { NavTab } from '@/components/layout/Sidebar';
import { VoiceAudioEngine } from '@/lib/voice/audioEngine';
import {
  buildWorkspaceSnapshot,
  executeMasarTool,
  MASAR_TOOL_DECLARATIONS,
  type VoiceActionEvent,
} from '@/lib/voice/masarTools';
import { LIVE_INPUT_SAMPLE_RATE } from '@/lib/voice/pcmUtils';
import type { Language } from '@/store/settings';

export type LiveSessionStatus =
  | 'idle'
  | 'needs_gesture'
  | 'connecting'
  | 'listening'
  | 'speaking'
  | 'thinking'
  | 'error'
  | 'closed';

export type LiveErrorCode =
  | 'NO_API_KEY'
  | 'MIC_DENIED'
  | 'AUDIO_UNSUPPORTED'
  | 'AUTOPLAY_BLOCKED'
  | 'TOKEN_FAILED'
  | 'CONNECTION_ERROR';

export interface TranscriptEntry {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: number;
}

export interface LiveSessionCallbacks {
  onStatusChange: (status: LiveSessionStatus) => void;
  onError: (code: LiveErrorCode, message?: string) => void;
  onInputLevel: (level: number) => void;
  onOutputLevel: (level: number) => void;
  onTranscriptChunk: (role: 'user' | 'assistant', deltaText: string) => void;
  onTurnComplete: () => void;
  onActionEvent: (event: VoiceActionEvent) => void;
  onNavigate?: (tab: NavTab) => void;
}

function buildLiveSystemInstruction(lang: Language): string {
  const preferredLang =
    lang === 'ar'
      ? 'Arabic (friendly Egyptian Arabic or clear Modern Arabic matching how the user speaks)'
      : 'English';

  return [
    'You are Masar (مسار), a warm, concise, real-time voice assistant built into the Masar local-first productivity and study app.',
    `Default language is ${preferredLang}, and you automatically adapt to Arabic (including Egyptian Arabic) or English based on what the user speaks.`,
    'Keep spoken responses natural, friendly, and concise (usually 1–3 short sentences) unless the user asks for a detailed explanation or study quiz.',
    'You have full control over the user workspace (tasks, notes, playlists/videos, and navigation) via function tools.',
    'NON-DESTRUCTIVE ACTIONS (creating, updating, completing tasks/notes/videos, listing items, navigating): execute immediately without asking permission.',
    'DESTRUCTIVE ACTIONS (delete_task, delete_note, delete_playlist): NEVER call them with confirmed=true until you have explicitly asked the user by voice for confirmation and they clearly said yes.',
    'When formatting notes in create_note or update_note, write clean structured Markdown.',
    'Never read raw internal IDs aloud to the user; always refer to tasks, notes, and playlists by their titles.',
  ].join(' ');
}

function buildGreetingPrompt(
  lang: Language,
  snapshot: Awaited<ReturnType<typeof buildWorkspaceSnapshot>>,
): string {
  const pendingCount = snapshot.tasks.todo + snapshot.tasks.inProgress;
  const topPlaylist = snapshot.playlists.recent[0];
  const contextLine = JSON.stringify({
    pendingTasks: pendingCount,
    dueToday: snapshot.tasks.dueToday,
    overdue: snapshot.tasks.overdue,
    notesCount: snapshot.notes.total,
    latestPlaylist: topPlaylist
      ? `${topPlaylist.title} (${topPlaylist.completedVideos}/${topPlaylist.totalVideos})`
      : null,
  });

  if (lang === 'ar') {
    return `[SYSTEM_GREETING_TRIGGER] المستخدم فتح موقع مسار الآن. رحّب به بصوتك بأسلوب ودود وسريع بالعامية المصرية اللطيفة (جملتين بالكتير)، وادّيله لمحة سريعة جداً عن يومه من البيانات دي واسأله يحب يبدأ بإيه: ${contextLine}`;
  }
  return `[SYSTEM_GREETING_TRIGGER] The user just opened Masar. Warmly greet them by voice in 1–2 concise sentences, briefly mention what is on their plate from this snapshot, and ask how they want to start: ${contextLine}`;
}

export class MasarLiveSession {
  private callbacks: LiveSessionCallbacks;
  private audioEngine: VoiceAudioEngine;
  private session: Session | null = null;
  private status: LiveSessionStatus = 'idle';
  private lang: Language = 'ar';
  private activeToolCalls = 0;
  private isPlayingAudio = false;
  private disposed = false;

  constructor(callbacks: LiveSessionCallbacks) {
    this.callbacks = callbacks;
    this.audioEngine = new VoiceAudioEngine({
      onAudioChunk: (base64Pcm16) => {
        if (!this.session || this.disposed) return;
        try {
          this.session.sendRealtimeInput({
            audio: {
              data: base64Pcm16,
              mimeType: `audio/pcm;rate=${LIVE_INPUT_SAMPLE_RATE}`,
            },
          });
        } catch {
          // Socket may be closing
        }
      },
      onInputLevel: (level) => this.callbacks.onInputLevel(level),
      onOutputLevel: (level) => this.callbacks.onOutputLevel(level),
      onPlaybackStateChange: (playing) => {
        this.isPlayingAudio = playing;
        this.syncStatus();
      },
    });
  }

  private setStatus(next: LiveSessionStatus): void {
    if (this.status === next) return;
    this.status = next;
    this.callbacks.onStatusChange(next);
  }

  private syncStatus(): void {
    if (
      this.status === 'idle' ||
      this.status === 'needs_gesture' ||
      this.status === 'connecting' ||
      this.status === 'error' ||
      this.status === 'closed'
    ) {
      return;
    }
    if (this.activeToolCalls > 0) {
      this.setStatus('thinking');
    } else if (this.isPlayingAudio) {
      this.setStatus('speaking');
    } else {
      this.setStatus('listening');
    }
  }

  /**
   * Starts audio capture/playback, mints an ephemeral token, connects to
   * Gemini Live API, and optionally sends the welcome greeting trigger.
   */
  async connect(options: {
    lang: Language;
    byokKey?: string;
    autoGreet?: boolean;
    isAutoStart?: boolean;
  }): Promise<void> {
    if (
      this.status === 'connecting' ||
      this.status === 'listening' ||
      this.status === 'speaking' ||
      this.status === 'thinking'
    ) {
      return;
    }

    this.disposed = false;
    this.lang = options.lang;
    this.setStatus('connecting');

    // 1. Initialize browser AudioContext + Mic first so we detect autoplay/permission early
    try {
      await this.audioEngine.start();
    } catch (err) {
      const errName = err instanceof Error ? err.name : '';
      const errMsg = err instanceof Error ? err.message : '';

      if (errMsg === 'AUTOPLAY_BLOCKED') {
        this.setStatus('needs_gesture');
        if (!options.isAutoStart) {
          this.callbacks.onError('AUTOPLAY_BLOCKED');
        }
        return;
      }

      if (errMsg === 'AUDIO_UNSUPPORTED') {
        this.setStatus('error');
        this.callbacks.onError('AUDIO_UNSUPPORTED');
        return;
      }

      if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
        if (options.isAutoStart) {
          this.setStatus('needs_gesture');
        } else {
          this.setStatus('error');
          this.callbacks.onError('MIC_DENIED');
        }
        return;
      }

      this.setStatus('error');
      this.callbacks.onError('CONNECTION_ERROR', errMsg);
      return;
    }

    // 2. Mint short-lived Ephemeral Token from our Next.js backend
    let token: string;
    let model: string;
    try {
      const headers: Record<string, string> = {};
      if (options.byokKey?.trim()) {
        headers['X-Gemini-Key'] = options.byokKey.trim();
      }
      const res = await fetch('/api/ai/live-token', {
        method: 'POST',
        headers,
      });
      const data = (await res.json().catch(() => ({}))) as {
        token?: string;
        model?: string;
        error?: string;
      };

      if (res.status === 400) {
        await this.audioEngine.stop();
        this.setStatus('error');
        this.callbacks.onError('NO_API_KEY', data.error);
        return;
      }

      if (!res.ok || !data.token || !data.model) {
        await this.audioEngine.stop();
        this.setStatus('error');
        this.callbacks.onError('TOKEN_FAILED', data.error);
        return;
      }

      token = data.token;
      model = data.model;
    } catch {
      await this.audioEngine.stop();
      this.setStatus('error');
      this.callbacks.onError('TOKEN_FAILED');
      return;
    }

    // 3. Connect directly to Gemini Live API over WebSocket using Ephemeral Token
    try {
      const ai = new GoogleGenAI({
        apiKey: token,
        httpOptions: { apiVersion: 'v1alpha' },
      });

      const session = await ai.live.connect({
        model,
        config: {
          responseModalities: [Modality.AUDIO],
          systemInstruction: {
            parts: [{ text: buildLiveSystemInstruction(this.lang) }],
          },
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          contextWindowCompression: {
            slidingWindow: {},
          },
          tools: [{ functionDeclarations: MASAR_TOOL_DECLARATIONS }],
        },
        callbacks: {
          onopen: () => {
            if (this.disposed) return;
            this.setStatus('listening');
          },
          onmessage: (message: LiveServerMessage) => {
            void this.handleServerMessage(message);
          },
          onerror: () => {
            if (this.disposed) return;
            this.setStatus('error');
            this.callbacks.onError('CONNECTION_ERROR');
          },
          onclose: () => {
            if (this.disposed) return;
            void this.audioEngine.stop();
            this.session = null;
            if (this.status !== 'error') {
              this.setStatus('closed');
            }
          },
        },
      });

      if (this.disposed) {
        session.close();
        return;
      }

      this.session = session;
      this.setStatus('listening');

      // 4. Trigger warm voice greeting with today's workspace snapshot
      if (options.autoGreet !== false) {
        const snapshot = await buildWorkspaceSnapshot();
        if (!this.disposed && this.session) {
          this.session.sendRealtimeInput({
            text: buildGreetingPrompt(this.lang, snapshot),
          });
        }
      }
    } catch {
      await this.audioEngine.stop();
      this.setStatus('error');
      this.callbacks.onError('CONNECTION_ERROR');
    }
  }

  private async handleServerMessage(message: LiveServerMessage): Promise<void> {
    if (this.disposed) return;

    // 1. Handle serverContent (audio chunks, transcriptions, interruption, turnComplete)
    const content = message.serverContent;
    if (content) {
      if (content.interrupted) {
        this.audioEngine.clearPlaybackQueue();
      }

      if (content.modelTurn?.parts) {
        for (const part of content.modelTurn.parts) {
          if (part.inlineData?.data) {
            this.audioEngine.enqueueOutputPcm(part.inlineData.data);
          }
        }
      }

      if (content.inputTranscription?.text) {
        this.callbacks.onTranscriptChunk('user', content.inputTranscription.text);
      }

      if (content.outputTranscription?.text) {
        this.callbacks.onTranscriptChunk(
          'assistant',
          content.outputTranscription.text,
        );
      }

      if (content.turnComplete) {
        this.callbacks.onTurnComplete();
      }
    }

    // 2. Handle asynchronous function calls (NON_BLOCKING)
    const functionCalls = message.toolCall?.functionCalls;
    if (functionCalls && functionCalls.length > 0) {
      this.activeToolCalls += functionCalls.length;
      this.syncStatus();

      const functionResponses = await Promise.all(
        functionCalls.map(async (call) => {
          const result = await executeMasarTool(
            call.name ?? '',
            call.args as Record<string, unknown> | undefined,
            { onNavigate: this.callbacks.onNavigate },
          );
          if (result.actionEvent) {
            this.callbacks.onActionEvent(result.actionEvent);
          }
          return {
            id: call.id,
            name: call.name,
            response: result.response,
          };
        }),
      );

      this.activeToolCalls = Math.max(
        0,
        this.activeToolCalls - functionCalls.length,
      );
      this.syncStatus();

      if (!this.disposed && this.session) {
        try {
          this.session.sendToolResponse({ functionResponses });
        } catch {
          // Session closed while executing tool
        }
      }
    }
  }

  setMuted(muted: boolean): void {
    this.audioEngine.setMuted(muted);
    if (muted && this.session && !this.disposed) {
      try {
        this.session.sendRealtimeInput({ audioStreamEnd: true });
      } catch {
        // Ignore
      }
    }
  }

  sendText(text: string): void {
    const trimmed = text.trim();
    if (!trimmed || !this.session || this.disposed) return;
    this.callbacks.onTranscriptChunk('user', trimmed);
    this.callbacks.onTurnComplete();
    this.session.sendRealtimeInput({ text: trimmed });
  }

  async disconnect(): Promise<void> {
    this.disposed = true;
    const active = this.session;
    this.session = null;
    if (active) {
      try {
        active.close();
      } catch {
        // Already closed
      }
    }
    await this.audioEngine.stop();
    this.setStatus('idle');
  }
}
