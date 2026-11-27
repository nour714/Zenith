'use client';

import { useEffect } from 'react';
import { getDirection } from '@/lib/i18n';
import { useSettingsStore } from '@/store/settings';

/**
 * Syncs `<html lang>`, `<html dir>`, and Tailwind `.dark` class with Zustand settings.
 */
export function MasarProvider({ children }: { children: React.ReactNode }) {
  const lang = useSettingsStore((s) => s.lang);
  const theme = useSettingsStore((s) => s.theme);

  useEffect(() => {
    const root = document.documentElement;
    root.lang = lang;
    root.dir = getDirection(lang);
  }, [lang]);

  useEffect(() => {
    const root = document.documentElement;
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');

    const applyTheme = () => {
      const shouldUseDark =
        theme === 'dark' || (theme === 'system' && mediaQuery.matches);
      root.classList.toggle('dark', shouldUseDark);
    };

    applyTheme();

    if (theme === 'system') {
      mediaQuery.addEventListener('change', applyTheme);
      return () => mediaQuery.removeEventListener('change', applyTheme);
    }
  }, [theme]);

  return <>{children}</>;
}
