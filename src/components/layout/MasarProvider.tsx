'use client';

import { useEffect } from 'react';
import { SplashScreen } from '@/components/layout/SplashScreen';
import { getDirection } from '@/lib/i18n';
import {
  checkAndFireTaskReminders,
  clearScheduledTaskReminder,
} from '@/lib/notifications';
import { useSettingsStore } from '@/store/settings';

/**
 * Syncs `<html lang>` and `<html dir>` with Zustand settings and registers the offline SW.
 */
export function MasarProvider({ children }: { children: React.ReactNode }) {
  const lang = useSettingsStore((s) => s.lang);

  useEffect(() => {
    const root = document.documentElement;
    root.lang = lang;
    root.dir = getDirection(lang);
    root.classList.remove('dark');
  }, [lang]);

  useEffect(() => {
    if (
      typeof window !== 'undefined' &&
      'serviceWorker' in navigator &&
      process.env.NODE_ENV === 'production'
    ) {
      const register = () => {
        void navigator.serviceWorker.register('/sw.js').catch(() => {});
      };
      if (document.readyState === 'complete') {
        register();
      } else {
        window.addEventListener('load', register, { once: true });
        return () => window.removeEventListener('load', register);
      }
    }
  }, []);

  useEffect(() => {
    void checkAndFireTaskReminders();

    const handleCheck = () => {
      if (document.visibilityState === 'visible') {
        void checkAndFireTaskReminders();
      }
    };

    const handleFocus = () => {
      void checkAndFireTaskReminders();
    };

    document.addEventListener('visibilitychange', handleCheck);
    window.addEventListener('focus', handleFocus);
    const intervalId = window.setInterval(() => {
      void checkAndFireTaskReminders();
    }, 15_000);

    return () => {
      document.removeEventListener('visibilitychange', handleCheck);
      window.removeEventListener('focus', handleFocus);
      window.clearInterval(intervalId);
      clearScheduledTaskReminder();
    };
  }, []);

  return (
    <>
      <SplashScreen />
      {children}
    </>
  );
}
