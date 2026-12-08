'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  CheckCircle2,
  Mic,
  MicOff,
  PhoneCall,
  PhoneOff,
  Send,
  Settings,
  Sparkles,
  Volume2,
} from 'lucide-react';
import type { NavTab } from '@/components/layout/Sidebar';
import { VoiceOrb } from '@/components/voice/VoiceOrb';
import { useTranslation } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import {
  type LiveErrorCode,
  type LiveSessionStatus,
  MasarLiveSession,
  type TranscriptEntry,
} from '@/lib/voice/liveSession';
import type { VoiceActionEvent } from '@/lib/voice/masarTools';
import { useSettingsStore } from '@/store/settings';

interface VoiceAssistantWorkspaceProps {
  onNavigate: (tab: NavTab) => void;
}

export function VoiceAssistantWorkspace({
  onNavigate,
}: VoiceAssistantWorkspaceProps) {
  const { t, lang } = useTranslation();
  const geminiApiKey = useSettingsStore((s) => s.geminiApiKey);

  const [status, setStatus] = useState<LiveSessionStatus>('idle');
  const [errorCode, setErrorCode] = useState<LiveErrorCode | null>(null);
  const [muted, setMuted] = useState(false);
  const [inputLevel, setInputLevel] = useState(0);
  const [outputLevel, setOutputLevel] = useState(0);
  const [transcript, setTranscript] = useState<TranscriptEntry[]>([]);
  const [actions, setActions] = useState<VoiceActionEvent[]>([]);
  const [textInput, setTextInput] = useState('');

  const sessionRef = useRef<MasarLiveSession | null>(null);
  const activeTurnRoleRef = useRef<'user' | 'assistant' | null>(null);
  const autoAttemptedRef = useRef(false);
  const feedEndRef = useRef<HTMLDivElement | null>(null);

  const isLive =
    status === 'listening' || status === 'speaking' || status === 'thinking';

  useEffect(() => {
    feedEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [transcript, actions]);

  const createSession = useCallback(() => {
    return new MasarLiveSession({
      onStatusChange: (next) => {
        setStatus(next);
        if (next === 'listening' || next === 'speaking' || next === 'thinking') {
          setErrorCode(null);
        }
      },
      onError: (code) => {
        setErrorCode(code);
      },
      onInputLevel: (level) => setInputLevel(level),
      onOutputLevel: (level) => setOutputLevel(level),
      onTranscriptChunk: (role, delta) => {
        const clean = delta;
        if (!clean) return;
        setTranscript((prev) => {
          const last = prev[prev.length - 1];
          if (last && last.role === role && activeTurnRoleRef.current === role) {
            const updated = [...prev];
            updated[updated.length - 1] = {
              ...last,
              text: `${last.text}${clean}`,
            };
            return updated;
          }
          activeTurnRoleRef.current = role;
          return [
            ...prev,
            {
              id: `${role}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              role,
              text: clean.trimStart(),
              timestamp: Date.now(),
            },
          ];
        });
      },
      onTurnComplete: () => {
        activeTurnRoleRef.current = null;
      },
      onActionEvent: (event) => {
        setActions((prev) => [event, ...prev].slice(0, 12));
      },
      onNavigate,
    });
  }, [onNavigate]);

  const startSession = useCallback(
    async (isAutoStart = false) => {
      if (sessionRef.current) {
        await sessionRef.current.disconnect();
      }
      setErrorCode(null);
      setMuted(false);
      activeTurnRoleRef.current = null;

      const session = createSession();
      sessionRef.current = session;

      await session.connect({
        lang,
        byokKey: geminiApiKey,
        autoGreet: true,
        isAutoStart,
      });
    },
    [createSession, geminiApiKey, lang],
  );

  const endSession = useCallback(async () => {
    if (sessionRef.current) {
      await sessionRef.current.disconnect();
      sessionRef.current = null;
    }
    setMuted(false);
    setInputLevel(0);
    setOutputLevel(0);
    setStatus('idle');
  }, []);

  // Attempt auto-greeting on first entry; falls back cleanly to `needs_gesture`
  // if browser autoplay/mic policy requires a user tap.
  useEffect(() => {
    if (autoAttemptedRef.current) return;
    autoAttemptedRef.current = true;
    const timer = window.setTimeout(() => {
      void startSession(true);
    }, 150);
    return () => {
      window.clearTimeout(timer);
    };
  }, [startSession]);

  // Clean up WebSocket & AudioContexts on unmount
  useEffect(() => {
    return () => {
      if (sessionRef.current) {
        void sessionRef.current.disconnect();
        sessionRef.current = null;
      }
    };
  }, []);

  const handleToggleMute = () => {
    if (!isLive || !sessionRef.current) return;
    const next = !muted;
    setMuted(next);
    sessionRef.current.setMuted(next);
  };

  const handleOrbClick = () => {
    if (status === 'connecting') return;
    if (isLive) {
      handleToggleMute();
    } else {
      void startSession(false);
    }
  };

  const handleSendText = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = textInput.trim();
    if (!trimmed) return;
    if (!isLive || !sessionRef.current) {
      void startSession(false);
      return;
    }
    sessionRef.current.sendText(trimmed);
    setTextInput('');
  };

  const handleQuickPrompt = (prompt: string) => {
    if (isLive && sessionRef.current) {
      sessionRef.current.sendText(prompt);
    } else {
      void startSession(false);
    }
  };

  const statusLabel = useMemo(() => {
    switch (status) {
      case 'connecting':
        return t.voice.statusConnecting;
      case 'listening':
        return muted ? t.voice.statusMuted : t.voice.statusListening;
      case 'speaking':
        return t.voice.statusSpeaking;
      case 'thinking':
        return t.voice.statusThinking;
      case 'needs_gesture':
        return t.voice.statusNeedsGesture;
      case 'closed':
        return t.voice.statusEnded;
      case 'error':
        return t.voice.statusError;
      default:
        return t.voice.statusIdle;
    }
  }, [status, muted, t]);

  const errorMessage = useMemo(() => {
    if (!errorCode) return null;
    switch (errorCode) {
      case 'NO_API_KEY':
        return t.voice.errors.noApiKey;
      case 'MIC_DENIED':
        return t.voice.errors.micDenied;
      case 'AUDIO_UNSUPPORTED':
        return t.voice.errors.unsupported;
      case 'AUTOPLAY_BLOCKED':
        return t.voice.errors.autoplayBlocked;
      case 'TOKEN_FAILED':
        return t.voice.errors.tokenFailed;
      default:
        return t.voice.errors.connectionError;
    }
  }, [errorCode, t]);

  return (
    <div className="mx-auto grid max-w-6xl gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
      {/* Left/Primary Stage: Interactive Voice Orb & Controls */}
      <section className="masar-card flex flex-col items-center justify-between gap-6 p-6 text-center sm:p-8">
        <div className="w-full space-y-2">
          <div className="inline-flex items-center gap-2 rounded-full border border-black/[0.08] bg-[#F4F5F7] px-3.5 py-1.5 text-xs font-semibold text-[#141518]">
            <span
              className={cn(
                'h-2 w-2 rounded-full',
                isLive
                  ? 'bg-emerald-500 motion-safe:animate-pulse'
                  : status === 'connecting'
                    ? 'bg-amber-500 motion-safe:animate-pulse'
                    : status === 'error'
                      ? 'bg-[#EF5A5A]'
                      : 'bg-[#62666F]',
              )}
              aria-hidden="true"
            />
            <span aria-live="polite">{statusLabel}</span>
          </div>

          <h2 className="text-xl font-bold tracking-tight text-[#141518] sm:text-2xl">
            {t.voice.heroTitle}
          </h2>
          <p className="mx-auto max-w-md text-sm text-[#666A73]">
            {t.voice.heroSubtitle}
          </p>
        </div>

        {/* Center Voice Orb */}
        <div className="flex flex-col items-center gap-3">
          <VoiceOrb
            status={status}
            inputLevel={inputLevel}
            outputLevel={outputLevel}
            muted={muted}
            onClick={handleOrbClick}
            ariaLabel={
              isLive
                ? muted
                  ? t.voice.unmuteMic
                  : t.voice.muteMic
                : t.voice.startCall
            }
          />

          {status === 'needs_gesture' ? (
            <button
              type="button"
              onClick={() => void startSession(false)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#DDF867] px-5 py-2.5 text-sm font-semibold text-[#141518] shadow-xs transition-transform hover:scale-[1.02] active:scale-95"
            >
              <Volume2 className="h-4 w-4" aria-hidden="true" />
              <span>{t.voice.tapToGreet}</span>
            </button>
          ) : null}
        </div>

        {/* Error Alert Banner */}
        {errorMessage ? (
          <div
            role="alert"
            className="flex w-full flex-col items-center justify-between gap-3 rounded-2xl border border-[#EF5A5A]/25 bg-[#EF5A5A]/8 px-4 py-3 text-start sm:flex-row"
          >
            <p className="text-sm font-medium text-[#141518]">{errorMessage}</p>
            {errorCode === 'NO_API_KEY' ? (
              <button
                type="button"
                onClick={() => onNavigate('settings')}
                className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl bg-[#141518] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#141518]/90"
              >
                <Settings className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t.voice.openSettings}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void startSession(false)}
                className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl bg-[#141518] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#141518]/90"
              >
                <span>{t.voice.retry}</span>
              </button>
            )}
          </div>
        ) : null}

        {/* Primary Call Controls */}
        <div className="flex flex-wrap items-center justify-center gap-3">
          {!isLive ? (
            <button
              type="button"
              disabled={status === 'connecting'}
              onClick={() => void startSession(false)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#141518] px-6 py-2.5 text-sm font-semibold text-[#DDF867] shadow-xs transition-all hover:bg-[#141518]/90 disabled:opacity-60"
            >
              <PhoneCall className="h-4 w-4" aria-hidden="true" />
              <span>{t.voice.startCall}</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={handleToggleMute}
                className={cn(
                  'inline-flex min-h-[44px] items-center gap-2 rounded-full border px-5 py-2.5 text-sm font-semibold transition-colors',
                  muted
                    ? 'border-[#141518] bg-[#141518] text-white'
                    : 'border-black/[0.1] bg-white text-[#141518] hover:bg-[#F4F5F7]',
                )}
              >
                {muted ? (
                  <MicOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Mic className="h-4 w-4" aria-hidden="true" />
                )}
                <span>{muted ? t.voice.unmuteMic : t.voice.muteMic}</span>
              </button>

              <button
                type="button"
                onClick={() => void endSession()}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#EF5A5A] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#dc4c4c]"
              >
                <PhoneOff className="h-4 w-4" aria-hidden="true" />
                <span>{t.voice.endCall}</span>
              </button>
            </>
          )}
        </div>

        {/* Quick Suggestions */}
        <div className="w-full border-t border-black/[0.06] pt-4">
          <p className="mb-2.5 text-xs font-semibold text-[#62666F]">
            {t.voice.suggestionsTitle}
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            {t.voice.suggestions.map((suggestion) => (
              <button
                key={suggestion}
                type="button"
                onClick={() => handleQuickPrompt(suggestion)}
                className="rounded-full border border-black/[0.08] bg-[#F4F5F7] px-3.5 py-1.5 text-xs font-medium text-[#141518] transition-colors hover:border-black/20 hover:bg-[#DDF867]/40"
              >
                {suggestion}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Right/Secondary Panel: Live Transcript & Executed Actions */}
      <section className="masar-card flex min-h-[420px] flex-col justify-between overflow-hidden p-5 sm:p-6">
        <div className="flex items-center justify-between gap-2 border-b border-black/[0.06] pb-3">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[#141518]" aria-hidden="true" />
            <h3 className="text-sm font-bold text-[#141518]">
              {t.voice.transcriptTitle}
            </h3>
          </div>
          <span className="rounded-full bg-[#F4F5F7] px-2.5 py-0.5 text-[11px] font-medium text-[#62666F]">
            Gemini Live
          </span>
        </div>

        {/* Executed Workspace Actions Strip */}
        {actions.length > 0 ? (
          <div className="mt-3 space-y-1.5 border-b border-black/[0.06] pb-3">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[#62666F]">
              {t.voice.recentActionsTitle}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {actions.slice(0, 4).map((act) => (
                <button
                  key={act.id}
                  type="button"
                  onClick={() => act.targetTab && onNavigate(act.targetTab)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-600/20 bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-[#141518] transition-colors hover:bg-emerald-500/20"
                >
                  <CheckCircle2
                    className="h-3.5 w-3.5 shrink-0 text-emerald-600"
                    aria-hidden="true"
                  />
                  <span className="max-w-[200px] truncate">
                    {lang === 'ar' ? act.summaryAr : act.summaryEn}
                  </span>
                  {act.targetTab ? (
                    <ArrowUpRight
                      className="h-3 w-3 shrink-0 text-[#62666F]"
                      aria-hidden="true"
                    />
                  ) : null}
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {/* Scrollable Transcript Feed */}
        <div
          aria-live="polite"
          className="my-4 flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain pe-1"
        >
          {transcript.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 py-10 text-center">
              <p className="text-sm font-medium text-[#141518]">
                {t.voice.emptyTranscriptTitle}
              </p>
              <p className="max-w-xs text-xs text-[#666A73]">
                {t.voice.emptyTranscriptDesc}
              </p>
            </div>
          ) : (
            transcript.map((entry) => (
              <div
                key={entry.id}
                className={cn(
                  'max-w-[88%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed',
                  entry.role === 'user'
                    ? 'self-end bg-[#141518] text-white'
                    : 'self-start border border-black/[0.06] bg-[#F4F5F7] text-[#141518]',
                )}
              >
                <p dir="auto">{entry.text}</p>
              </div>
            ))
          )}
          <div ref={feedEndRef} />
        </div>

        {/* Optional Text Input During Live Session */}
        <form
          onSubmit={handleSendText}
          className="flex items-center gap-2 border-t border-black/[0.06] pt-3"
        >
          <input
            type="text"
            value={textInput}
            onChange={(e) => setTextInput(e.target.value)}
            placeholder={
              isLive ? t.voice.textInputPlaceholder : t.voice.textInputConnectHint
            }
            aria-label={t.voice.textInputPlaceholder}
            disabled={!isLive}
            className="min-h-[44px] flex-1 rounded-xl border border-black/[0.08] bg-[#F4F5F7] px-3.5 py-2 text-sm text-[#141518] placeholder:text-[#62666F] focus:border-[#141518]/30 focus:bg-white focus:outline-none disabled:opacity-60"
          />
          <button
            type="submit"
            disabled={!isLive || !textInput.trim()}
            aria-label={t.voice.sendText}
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl bg-[#141518] text-[#DDF867] transition-opacity hover:opacity-90 disabled:opacity-40"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
          </button>
        </form>
      </section>
    </div>
  );
}
