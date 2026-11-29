'use client';

import { useState } from 'react';
import Image from 'next/image';
import {
  BookOpen,
  CheckSquare,
  Home,
  ListVideo,
  Plus,
  Settings,
} from 'lucide-react';
import {
  Header,
  type HeaderFilterConfig,
  type HeaderPrimaryAction,
} from '@/components/layout/Header';
import { type NavTab, Sidebar } from '@/components/layout/Sidebar';
import { useTranslation } from '@/lib/i18n';
import { cn } from '@/lib/utils';

interface AppShellProps {
  initialTab?: NavTab;
  activeTab?: NavTab;
  onSelectTab?: (tab: NavTab) => void;
  onQuickImport?: () => void;
  headerPrimaryAction?: HeaderPrimaryAction;
  sidebarSearch?: string;
  onSidebarSearchChange?: (query: string) => void;
  selectedPlaylistId?: string | null;
  onSelectPlaylist?: (playlistId: string) => void;
  headerFilter?: HeaderFilterConfig;
  renderTab?: (tab: NavTab) => React.ReactNode;
}

const RAIL_ITEMS: Array<{
  id: Exclude<NavTab, 'settings'>;
  icon: typeof ListVideo;
}> = [
  { id: 'home', icon: Home },
  { id: 'playlists', icon: ListVideo },
  { id: 'notes', icon: BookOpen },
  { id: 'tasks', icon: CheckSquare },
];

export function AppShell({
  initialTab = 'home',
  activeTab: controlledTab,
  onSelectTab,
  onQuickImport,
  headerPrimaryAction,
  sidebarSearch,
  onSidebarSearchChange,
  selectedPlaylistId,
  onSelectPlaylist,
  headerFilter,
  renderTab,
}: AppShellProps) {
  const [internalTab, setInternalTab] = useState<NavTab>(initialTab);
  const [isPanelOpen, setIsPanelOpen] = useState(false);
  const { t } = useTranslation();

  const activeTab = controlledTab ?? internalTab;
  const setTab = (tab: NavTab) => {
    if (onSelectTab) {
      onSelectTab(tab);
    } else {
      setInternalTab(tab);
    }
  };

  const toggleSettings = () => {
    setTab(activeTab === 'settings' ? 'home' : 'settings');
  };

  const defaultView = (
    <section className="masar-card mx-auto max-w-4xl p-5 sm:p-6">
      <h2 className="text-xl font-semibold text-[#141518]">
        {t.nav[activeTab]}
      </h2>
      <p className="mt-2 text-sm leading-relaxed text-[#666A73]">
        {activeTab === 'playlists' && t.playlists.subtitle}
        {activeTab === 'notes' && t.notes.subtitle}
        {activeTab === 'tasks' && t.tasks.subtitle}
        {activeTab === 'settings' && t.settings.subtitle}
      </p>
      <div className="mt-4 inline-flex items-center rounded-full bg-[#DDF867] px-3 py-1 text-xs font-semibold text-[#141518]">
        {t.common.comingSoon}
      </div>
    </section>
  );

  return (
    <div className="min-h-dvh overflow-x-clip bg-[#F1F2F4] p-3 pb-24 text-[#141518] sm:p-4 sm:pb-24 lg:flex lg:gap-4 lg:pb-4">
      {/* Far-Start Floating Dark Icon Rail */}
      <aside
        aria-label={t.nav.primaryNav}
        className="sticky top-4 hidden h-[calc(100dvh-2rem)] w-14 shrink-0 flex-col items-center justify-between pt-2 pb-12 lg:flex"
      >
        <div className="flex flex-col items-center gap-2 rounded-full bg-[#141518] p-2 shadow-masar-float">
          {/* Masar Logo Toggle Button */}
          <button
            type="button"
            onClick={() => setIsPanelOpen((prev) => !prev)}
            aria-label={t.nav.toggleSidebar}
            title={t.nav.toggleSidebar}
            aria-expanded={isPanelOpen}
            className={cn(
              'flex h-10 w-10 items-center justify-center overflow-hidden rounded-full bg-[#141518] transition-colors duration-200 focus-visible:outline-[#DDF867]',
              isPanelOpen
                ? 'ring-2 ring-[#DDF867] shadow-[0_2px_10px_rgba(221,248,103,0.28)]'
                : 'ring-1 ring-white/15 motion-safe:transition-transform motion-safe:hover:scale-105 hover:ring-[#DDF867]/70',
            )}
          >
            <Image
              src="/icons/icon-192.png"
              alt=""
              width={40}
              height={40}
              aria-hidden="true"
              className="h-10 w-10 rounded-full object-cover"
            />
          </button>

          <div className="h-px w-6 bg-white/15" aria-hidden="true" />

          {RAIL_ITEMS.map(({ id, icon: Icon }) => {
            const isActive = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                aria-label={t.nav[id]}
                title={t.nav[id]}
                aria-current={isActive ? 'page' : undefined}
                className={cn(
                  'flex h-10 w-10 items-center justify-center rounded-full transition-colors focus-visible:outline-[#DDF867]',
                  isActive
                    ? 'bg-white/15 text-white'
                    : 'text-white/60 hover:bg-white/10 hover:text-white',
                )}
              >
                <Icon size={20} aria-hidden="true" />
              </button>
            );
          })}

          {onQuickImport ? (
            <button
              type="button"
              onClick={onQuickImport}
              aria-label={t.nav.quickImport}
              title={t.nav.quickImport}
              className="flex h-10 w-10 items-center justify-center rounded-full text-white/75 transition-colors hover:bg-white/15 hover:text-[#DDF867] focus-visible:outline-[#DDF867]"
            >
              <Plus size={20} aria-hidden="true" />
            </button>
          ) : null}
        </div>

        <button
          type="button"
          onClick={toggleSettings}
          aria-label={t.nav.settings}
          title={t.nav.settings}
          aria-pressed={activeTab === 'settings'}
          className={cn(
            'flex h-10 w-10 items-center justify-center rounded-full bg-[#141518] text-white shadow-masar-float transition-colors hover:bg-[#23252A] focus-visible:outline-[#141518]',
            activeTab === 'settings' &&
              'ring-2 ring-[#141518]/25 ring-offset-2 ring-offset-[#F1F2F4]',
          )}
        >
          <Settings size={20} aria-hidden="true" />
        </button>
      </aside>

      {/* Collapsible Floating White Secondary Panel + Mobile Drawer */}
      <Sidebar
        activeTab={activeTab}
        onSelectTab={setTab}
        isOpen={isPanelOpen}
        onClose={() => setIsPanelOpen(false)}
        searchQuery={sidebarSearch}
        onSearchChange={onSidebarSearchChange}
        selectedPlaylistId={selectedPlaylistId}
        onSelectPlaylist={onSelectPlaylist}
      />

      {/* Main Content Column */}
      <div className="mx-auto flex w-full max-w-7xl min-w-0 flex-1 flex-col gap-4">
        <Header
          activeTab={activeTab}
          onOpenMobileMenu={() => setIsPanelOpen(true)}
          primaryAction={headerPrimaryAction}
          filterConfig={headerFilter}
        />

        <main className="flex min-w-0 flex-1 flex-col">
          {renderTab ? renderTab(activeTab) : defaultView}
        </main>
      </div>

      {/* Mobile Floating Bottom Navigation Bar */}
      <nav
        aria-label={t.nav.primaryNav}
        className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 mx-auto flex max-w-md items-center justify-between gap-1 rounded-full bg-[#141518]/95 p-1.5 text-white shadow-masar-float backdrop-blur-md lg:hidden"
      >
        {(
          [
            ...RAIL_ITEMS,
            { id: 'settings' as const, icon: Settings },
          ] as const
        ).map(({ id, icon: Icon }) => {
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              aria-label={t.nav[id]}
              aria-current={isActive ? 'page' : undefined}
              className={cn(
                'flex min-h-11 items-center justify-center gap-1.5 rounded-full px-3 text-xs font-semibold transition-colors focus-visible:outline-[#DDF867]',
                isActive
                  ? 'flex-1 bg-[#DDF867] text-[#141518] shadow-xs'
                  : 'min-w-10 text-white/75 hover:bg-white/10 hover:text-white sm:min-w-11',
              )}
            >
              <Icon size={18} aria-hidden="true" className="shrink-0" />
              {isActive ? (
                <span className="truncate">{t.nav[id]}</span>
              ) : null}
            </button>
          );
        })}
      </nav>
    </div>
  );
}
