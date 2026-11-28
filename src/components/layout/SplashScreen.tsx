'use client';

import { useEffect, useState } from 'react';
import { cn } from '@/lib/utils';

const SPLASH_STORAGE_KEY = 'masar_splash_seen';

/**
 * Branded assembling-logo splash screen shown once per browser session
 * (skipped automatically when `prefers-reduced-motion: reduce` is enabled).
 */
export function SplashScreen() {
  const [visible, setVisible] = useState(false);
  const [exiting, setExiting] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const prefersReducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)',
    ).matches;
    if (prefersReducedMotion) return;

    try {
      if (window.sessionStorage.getItem(SPLASH_STORAGE_KEY) === '1') {
        return;
      }
      window.sessionStorage.setItem(SPLASH_STORAGE_KEY, '1');
    } catch {
      // Ignore storage access errors in restricted contexts
    }

    const showTimer = window.setTimeout(() => setVisible(true), 0);
    const exitTimer = window.setTimeout(() => setExiting(true), 1080);
    const hideTimer = window.setTimeout(() => setVisible(false), 1400);

    return () => {
      window.clearTimeout(showTimer);
      window.clearTimeout(exitTimer);
      window.clearTimeout(hideTimer);
    };
  }, []);

  if (!visible) return null;

  return (
    <div
      aria-hidden="true"
      className={cn(
        'fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#F1F2F4] transition-[opacity,transform] duration-300 ease-out',
        exiting ? 'pointer-events-none scale-[1.02] opacity-0' : 'opacity-100',
      )}
    >
      <div className="flex flex-col items-center gap-4">
        <div className="masar-splash-badge flex h-20 w-20 items-center justify-center rounded-[22px] bg-[#141518] shadow-masar-float">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            className="h-11 w-11"
            aria-hidden="true"
          >
            <path
              pathLength={100}
              d="M4.8 16.8V9.0L12 14.0L19.2 9.0V16.8"
              stroke="#FFFFFF"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="masar-splash-stroke"
            />
            <circle
              cx="12"
              cy="6"
              r="1.75"
              fill="#DDF867"
              className="masar-splash-dot"
            />
          </svg>
        </div>

        <div className="masar-splash-wordmark flex items-baseline gap-2">
          <span className="text-2xl font-bold tracking-tight text-[#141518]">
            مسار
          </span>
          <span className="text-sm font-semibold tracking-wide text-[#62666F]">
            Masar
          </span>
        </div>
      </div>
    </div>
  );
}
