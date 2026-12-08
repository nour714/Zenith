'use client';

import { AudioWaveform, Loader2, Mic, MicOff, Sparkles } from 'lucide-react';
import type { LiveSessionStatus } from '@/lib/voice/liveSession';
import { cn } from '@/lib/utils';

interface VoiceOrbProps {
  status: LiveSessionStatus;
  inputLevel: number;
  outputLevel: number;
  muted: boolean;
  onClick: () => void;
  ariaLabel: string;
}

export function VoiceOrb({
  status,
  inputLevel,
  outputLevel,
  muted,
  onClick,
  ariaLabel,
}: VoiceOrbProps) {
  const isActive =
    status === 'listening' || status === 'speaking' || status === 'thinking';
  const isSpeaking = status === 'speaking';
  const isConnecting = status === 'connecting';

  const energy = isSpeaking
    ? Math.max(0.18, outputLevel)
    : isActive && !muted
      ? Math.max(0.08, inputLevel)
      : 0;

  const outerScale = 1 + energy * 0.28;
  const midScale = 1 + energy * 0.16;

  return (
    <div className="relative flex h-52 w-52 items-center justify-center sm:h-60 sm:w-60">
      {/* Outer reactive lime aura */}
      <div
        aria-hidden="true"
        style={{ transform: `scale(${outerScale.toFixed(3)})` }}
        className={cn(
          'pointer-events-none absolute inset-4 rounded-full motion-safe:transition-transform duration-100 ease-out',
          isSpeaking
            ? 'bg-[#DDF867]/45 blur-2xl'
            : isActive
              ? 'bg-[#DDF867]/30 blur-xl'
              : status === 'needs_gesture'
                ? 'bg-[#DDF867]/35 blur-xl motion-safe:animate-pulse'
                : 'bg-black/[0.04] blur-xl',
        )}
      />

      {/* Mid ring */}
      <div
        aria-hidden="true"
        style={{ transform: `scale(${midScale.toFixed(3)})` }}
        className={cn(
          'pointer-events-none absolute inset-7 rounded-full border-2 motion-safe:transition-transform duration-100 ease-out',
          isSpeaking
            ? 'border-[#DDF867] bg-[#DDF867]/15'
            : isActive
              ? 'border-[#141518]/15 bg-[#DDF867]/10'
              : status === 'needs_gesture'
                ? 'border-[#141518]/20 bg-[#DDF867]/20'
                : 'border-black/[0.08] bg-[#F4F5F7]',
        )}
      />

      {/* Interactive Center Orb Button */}
      <button
        type="button"
        onClick={onClick}
        aria-label={ariaLabel}
        className={cn(
          'relative z-10 flex h-32 w-32 cursor-pointer flex-col items-center justify-center rounded-full shadow-masar-float transition-all duration-200 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#141518] active:scale-95 sm:h-36 sm:w-36',
          isSpeaking
            ? 'bg-[#141518] text-[#DDF867] ring-4 ring-[#DDF867]/70'
            : isActive
              ? 'bg-[#141518] text-white ring-4 ring-[#DDF867]/40 hover:ring-[#DDF867]/70'
              : 'bg-[#141518] text-[#DDF867] hover:scale-[1.03] hover:shadow-lg',
        )}
      >
        {isConnecting ? (
          <Loader2
            className="h-10 w-10 motion-safe:animate-spin text-[#DDF867]"
            aria-hidden="true"
          />
        ) : status === 'thinking' ? (
          <Sparkles
            className="h-10 w-10 motion-safe:animate-pulse text-[#DDF867]"
            aria-hidden="true"
          />
        ) : isSpeaking ? (
          <AudioWaveform className="h-11 w-11 text-[#DDF867]" aria-hidden="true" />
        ) : isActive && muted ? (
          <MicOff className="h-10 w-10 text-white/75" aria-hidden="true" />
        ) : (
          <Mic className="h-10 w-10 text-[#DDF867]" aria-hidden="true" />
        )}
      </button>
    </div>
  );
}
