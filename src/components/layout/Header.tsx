'use client';

import { Languages, Menu, Plus } from 'lucide-react';
import type { NavTab } from '@/components/layout/Sidebar';
import { useTranslation } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { useSettingsStore } from '@/store/settings';

export interface HeaderFilterOption {
  value: string;
  label: string;
}

export interface HeaderFilterConfig {
  ariaLabel: string;
  value: string;
  options: HeaderFilterOption[];
  onChange: (value: string) => void;
}

interface HeaderProps {
  activeTab: NavTab;
  onOpenMobileMenu: () => void;
  onQuickImport?: () => void;
  showImportCta?: boolean;
  filterConfig?: HeaderFilterConfig;
}

export function Header({
  activeTab,
  onOpenMobileMenu,
  onQuickImport,
  showImportCta = true,
  filterConfig,
}: HeaderProps) {
  const { t, lang } = useTranslation();
  const toggleLang = useSettingsStore((s) => s.toggleLang);

  return (
    <header className="flex flex-wrap items-center justify-between gap-3 px-1 py-1">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label={t.nav.menuOpen}
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-black/[0.08] bg-white text-[#141518] shadow-xs transition-colors hover:bg-[#F7F8FA] lg:hidden"
        >
          <Menu className="h-4 w-4" aria-hidden="true" />
        </button>

        <div className="min-w-0">
          <p className="masar-section-label truncate">
            {t.header.breadcrumbs[activeTab]}
          </p>
          <h1 className="truncate text-lg font-bold tracking-tight text-[#141518] sm:text-xl">
            {t.nav[activeTab]}
          </h1>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {filterConfig && filterConfig.options.length > 0 ? (
          <div
            role="group"
            aria-label={filterConfig.ariaLabel}
            className="masar-segmented-track"
          >
            {filterConfig.options.map((option) => {
              const isActive = filterConfig.value === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => filterConfig.onChange(option.value)}
                  className={cn(
                    isActive
                      ? 'masar-segmented-pill-active'
                      : 'masar-segmented-pill',
                  )}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        ) : null}

        <button
          type="button"
          onClick={toggleLang}
          aria-label={t.header.languageAria}
          title={t.header.languageAria}
          className="masar-btn-secondary h-9 px-3 tabular-nums"
        >
          <Languages className="h-3.5 w-3.5 text-[#666A73]" aria-hidden="true" />
          <span className="text-[11px] font-semibold uppercase tracking-wide">
            {lang === 'ar' ? 'AR / EN' : 'EN / AR'}
          </span>
        </button>

        {onQuickImport && showImportCta ? (
          <button
            type="button"
            onClick={onQuickImport}
            className="masar-btn-primary h-9 px-4"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t.header.importCta}</span>
          </button>
        ) : null}
      </div>
    </header>
  );
}
