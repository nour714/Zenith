'use client';

import { Languages, Menu, Monitor, Moon, Settings, Sun } from 'lucide-react';
import type { NavTab } from '@/components/layout/Sidebar';
import { useTranslation } from '@/lib/i18n';
import { type ThemeMode, useSettingsStore } from '@/store/settings';

interface HeaderProps {
  activeTab: NavTab;
  onOpenMobileMenu: () => void;
  onSelectSettings: () => void;
}

const THEME_ICONS: Record<ThemeMode, typeof Sun> = {
  light: Sun,
  dark: Moon,
  system: Monitor,
};

export function Header({
  activeTab,
  onOpenMobileMenu,
  onSelectSettings,
}: HeaderProps) {
  const { t, hydrated } = useTranslation();
  const theme = useSettingsStore((s) => s.theme);
  const cycleTheme = useSettingsStore((s) => s.cycleTheme);
  const toggleLang = useSettingsStore((s) => s.toggleLang);

  const safeTheme: ThemeMode = hydrated ? theme : 'system';
  const ThemeIcon = THEME_ICONS[safeTheme];
  const themeLabel = t.header.themeLabel[safeTheme];

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-slate-200 bg-white/85 px-4 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/85 sm:px-6">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label={t.nav.menuOpen}
          className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-50 lg:hidden"
        >
          <Menu className="h-5 w-5" />
        </button>

        <div className="min-w-0">
          <h1 className="truncate text-base font-semibold text-slate-900 dark:text-slate-50 sm:text-lg">
            {t.nav[activeTab]}
          </h1>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <button
          type="button"
          onClick={toggleLang}
          aria-label={t.header.languageAria}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
        >
          <Languages className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" aria-hidden="true" />
          <span>{t.header.languageToggle}</span>
        </button>

        <button
          type="button"
          onClick={cycleTheme}
          aria-label={`${t.header.themeAria}: ${themeLabel}`}
          title={themeLabel}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
        >
          <ThemeIcon className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" aria-hidden="true" />
          <span className="hidden sm:inline">{themeLabel}</span>
        </button>

        <button
          type="button"
          onClick={onSelectSettings}
          aria-label={t.header.openSettings}
          title={t.header.openSettings}
          className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white p-1.5 text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
        >
          <Settings className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </header>
  );
}
