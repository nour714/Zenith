'use client';

import { useState } from 'react';
import { BookOpen, CheckSquare, ListVideo, Settings } from 'lucide-react';
import { Header } from '@/components/layout/Header';
import { type NavTab, Sidebar } from '@/components/layout/Sidebar';
import { useTranslation } from '@/lib/i18n';
import { cn } from '@/lib/utils';

interface AppShellProps {
  initialTab?: NavTab;
  renderTab?: (tab: NavTab) => React.ReactNode;
}

const MOBILE_TABS: Array<{ id: NavTab; icon: typeof ListVideo }> = [
  { id: 'playlists', icon: ListVideo },
  { id: 'notes', icon: BookOpen },
  { id: 'tasks', icon: CheckSquare },
  { id: 'settings', icon: Settings },
];

export function AppShell({ initialTab = 'playlists', renderTab }: AppShellProps) {
  const [activeTab, setActiveTab] = useState<NavTab>(initialTab);
  const [mobileOpen, setMobileOpen] = useState(false);
  const { t } = useTranslation();

  const defaultView = (
    <section className="mx-auto max-w-4xl rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
      <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-50">
        {t.nav[activeTab]}
      </h2>
      <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
        {activeTab === 'playlists' && t.playlists.subtitle}
        {activeTab === 'notes' && t.notes.subtitle}
        {activeTab === 'tasks' && t.tasks.subtitle}
        {activeTab === 'settings' && t.settings.subtitle}
      </p>
      <div className="mt-4 inline-flex items-center rounded-lg bg-teal-50 px-3 py-1.5 text-xs font-medium text-teal-700 dark:bg-teal-950/60 dark:text-teal-300">
        {t.common.comingSoon}
      </div>
    </section>
  );

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col pb-16 lg:pb-0">
        <Header
          activeTab={activeTab}
          onOpenMobileMenu={() => setMobileOpen(true)}
          onSelectSettings={() => setActiveTab('settings')}
        />

        <main className="flex-1 p-4 sm:p-6">
          {renderTab ? renderTab(activeTab) : defaultView}
        </main>
      </div>

      {/* Mobile bottom tab bar */}
      <nav
        aria-label={t.nav.primaryNav}
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-slate-200 bg-white/95 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/95 lg:hidden"
      >
        {MOBILE_TABS.map(({ id, icon: Icon }) => {
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              aria-current={isActive ? 'page' : undefined}
              className={cn(
                'flex flex-col items-center justify-center gap-1 py-2 text-[11px] font-medium transition-colors',
                isActive
                  ? 'text-teal-600 dark:text-teal-400'
                  : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100',
              )}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              <span className="max-w-full truncate px-1">{t.nav[id]}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
