'use client';

import { Languages, Menu, Plus, X } from 'lucide-react';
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

export interface HeaderPrimaryAction {
  label: string;
  onClick: () => void;
  variant?: 'primary' | 'secondary';
  icon?: 'plus' | 'close';
}

interface HeaderProps {
  activeTab: NavTab;
  onOpenMobileMenu: () => void;
  primaryAction?: HeaderPrimaryAction;
  filterConfig?: HeaderFilterConfig;
}

export function Header({
  activeTab,
  onOpenMobileMenu,
  primaryAction,
  filterConfig,
}: HeaderProps) {
  const { t, lang } = useTranslation();
  const toggleLang = useSettingsStore((s) => s.toggleLang);

  return (
    <header className="flex flex-wrap items-center justify-between gap-3 py-1">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label={t.nav.menuOpen}
          className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full border border-black/[0.08] bg-white text-[#141518] shadow-xs transition-colors hover:bg-[#F7F8FA] sm:h-10 sm:w-10 sm:min-h-10 sm:min-w-10 lg:hidden"
        >
          <Menu className="h-4.5 w-4.5" aria-hidden="true" />
        </button>

        <div className="min-w-0">
          <p className="masar-section-label truncate">
            {t.header.breadcrumbs[activeTab]}
          </p>
          <h1 className="truncate text-xl font-bold tracking-tight text-[#141518] sm:text-3xl">
            {t.nav[activeTab]}
          </h1>
        </div>
      </div>

      <div className="flex w-full flex-wrap items-center justify-between gap-2 sm:w-auto sm:justify-end sm:gap-2.5">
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
                    'min-h-[44px] md:min-h-0',
                    option.value === 'split' && 'hidden md:inline-flex',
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

        {activeTab !== 'settings' ? (
          <button
            type="button"
            onClick={toggleLang}
            aria-label={t.header.languageAria}
            title={t.header.languageAria}
            className="masar-btn-secondary hidden h-10 px-3.5 tabular-nums md:inline-flex"
          >
            <Languages className="h-4 w-4 text-[#666A73]" aria-hidden="true" />
            <span className="text-xs font-semibold uppercase tracking-wide">
              {lang === 'ar' ? 'AR / EN' : 'EN / AR'}
            </span>
          </button>
        ) : null}

        {primaryAction ? (
          <button
            type="button"
            onClick={primaryAction.onClick}
            className={
              primaryAction.variant === 'secondary'
                ? 'masar-btn-secondary min-h-[44px] px-5 py-2.5 text-sm md:h-10 md:min-h-10'
                : 'masar-btn-primary min-h-[44px] px-5 py-2.5 text-sm md:h-10 md:min-h-10'
            }
          >
            {primaryAction.icon === 'close' ? (
              <X className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Plus className="h-4 w-4" aria-hidden="true" />
            )}
            <span>{primaryAction.label}</span>
          </button>
        ) : null}
      </div>
    </header>
  );
}
