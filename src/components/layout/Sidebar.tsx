'use client';

import { useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  BookOpen,
  CheckSquare,
  Home,
  ListVideo,
  Search,
  Settings,
  X,
} from 'lucide-react';
import { db } from '@/lib/db';
import { useTranslation } from '@/lib/i18n';
import { cn } from '@/lib/utils';

export type NavTab = 'home' | 'playlists' | 'notes' | 'tasks' | 'settings';

interface SidebarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  isOpen: boolean;
  onClose: () => void;
  searchQuery?: string;
  onSearchChange?: (query: string) => void;
  selectedPlaylistId?: string | null;
  onSelectPlaylist?: (playlistId: string) => void;
}

const WORKSPACE_ITEMS: Array<{
  id: Exclude<NavTab, 'settings'>;
  icon: typeof ListVideo;
}> = [
  { id: 'home', icon: Home },
  { id: 'playlists', icon: ListVideo },
  { id: 'notes', icon: BookOpen },
  { id: 'tasks', icon: CheckSquare },
];

export function MasarLogoIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={cn('h-5 w-5', className)}
      aria-hidden="true"
    >
      <path
        d="M4.5 16.5V8.5C4.5 7.4 5.8 6.8 6.6 7.6L12 13L17.4 7.6C18.2 6.8 19.5 7.4 19.5 8.5V16.5"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="6.2" r="1.6" fill="currentColor" />
    </svg>
  );
}

export function GeometricMLogo() {
  return (
    <Image
      src="/icons/icon-192.png"
      alt=""
      width={36}
      height={36}
      aria-hidden="true"
      className="h-9 w-9 shrink-0 rounded-xl object-cover shadow-xs"
    />
  );
}

export function Sidebar({
  activeTab,
  onSelectTab,
  isOpen,
  onClose,
  searchQuery: controlledSearch,
  onSearchChange,
  selectedPlaylistId,
  onSelectPlaylist,
}: SidebarProps) {
  const { t, lang } = useTranslation();
  const [internalSearch, setInternalSearch] = useState('');

  const search = controlledSearch ?? internalSearch;
  const setSearch = onSearchChange ?? setInternalSearch;

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const tasks = useLiveQuery(() => db.tasks.toArray(), []);
  const videos = useLiveQuery(() => db.videos.toArray(), []);
  const playlists = useLiveQuery(
    () => db.playlists.orderBy('updatedAt').reverse().toArray(),
    [],
  );

  const activityCounts = useMemo(() => {
    let inProgress = 0;
    let pending = 0;
    for (const task of tasks ?? []) {
      if (task.status === 'in_progress') inProgress += 1;
      else if (task.status === 'todo') pending += 1;
    }
    let completedVideos = 0;
    for (const video of videos ?? []) {
      if (video.completed) completedVideos += 1;
    }
    return { inProgress, pending, completedVideos };
  }, [tasks, videos]);

  const videoStatsByPlaylist = useMemo(() => {
    const map = new Map<string, { done: number; total: number }>();
    for (const video of videos ?? []) {
      const current = map.get(video.playlistId) ?? { done: 0, total: 0 };
      current.total += 1;
      if (video.completed) current.done += 1;
      map.set(video.playlistId, current);
    }
    return map;
  }, [videos]);

  const filteredPlaylists = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = playlists ?? [];
    if (!q) return list;
    return list.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        (p.channelTitle?.toLowerCase().includes(q) ?? false),
    );
  }, [playlists, search]);

  const closeIfMobile = () => {
    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(max-width: 1023px)').matches
    ) {
      onClose();
    }
  };

  const handleSelect = (tab: NavTab) => {
    onSelectTab(tab);
    closeIfMobile();
  };

  const handlePlaylistClick = (playlistId: string) => {
    onSelectTab('playlists');
    onSelectPlaylist?.(playlistId);
    closeIfMobile();
  };

  const sidebarBody = (
    <>
      <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto overscroll-contain">
        {/* Top Brand Row */}
        <div className="flex items-center justify-between gap-2 px-0.5 pt-0.5">
          <div className="flex min-w-0 items-center gap-3">
            <GeometricMLogo />
            <div className="min-w-0">
              <div className="flex items-baseline gap-1.5">
                <span className="truncate text-base font-bold tracking-tight text-[#141518]">
                  {lang === 'ar' ? 'مسار' : 'Masar'}
                </span>
                <span className="text-xs font-medium text-[#62666F]">
                  {lang === 'ar' ? 'Masar' : 'مسار'}
                </span>
              </div>
              <p className="truncate text-xs text-[#666A73]">
                {t.brand.localWorkspace}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={t.nav.menuClose}
            className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full text-[#666A73] transition-colors hover:bg-[#F4F5F7] hover:text-[#141518] lg:h-8 lg:w-8 lg:min-h-8 lg:min-w-8"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Compact Pill Search Input */}
        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 start-3.5 h-4 w-4 -translate-y-1/2 text-[#62666F]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t.nav.searchSidebar}
            aria-label={t.nav.searchSidebar}
            className="w-full rounded-xl border border-transparent bg-[#F4F5F7] py-2.5 ps-9.5 pe-3.5 text-base text-[#141518] placeholder:text-[#62666F] transition-colors focus:border-black/15 focus:bg-white sm:text-sm"
          />
        </div>

        {/* Section 1: WORKSPACE */}
        <div className="space-y-1.5">
          <p className="px-2.5 pb-0.5 text-xs font-semibold uppercase tracking-[0.06em] text-[#62666F]">
            {t.nav.workspaceSection}
          </p>
          <nav aria-label={t.nav.primaryNav} className="space-y-1">
            {WORKSPACE_ITEMS.map(({ id, icon: Icon }) => {
              const isActive = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleSelect(id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={cn(
                    'flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-start text-[15px] transition-colors',
                    isActive
                      ? 'border border-black/[0.07] bg-white font-semibold text-[#141518] shadow-xs'
                      : 'border border-transparent font-medium text-[#666A73] hover:bg-[#F7F8FA] hover:text-[#141518]',
                  )}
                >
                  <Icon
                    className={cn(
                      'h-4.5 w-4.5 shrink-0',
                      isActive ? 'text-[#141518]' : 'text-[#62666F]',
                    )}
                    aria-hidden="true"
                  />
                  <span className="truncate">{t.nav[id]}</span>
                </button>
              );
            })}

            {/* Settings link inside mobile drawer for easy access */}
            <button
              type="button"
              onClick={() => handleSelect('settings')}
              aria-current={activeTab === 'settings' ? 'page' : undefined}
              className={cn(
                'flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-start text-[15px] transition-colors lg:hidden',
                activeTab === 'settings'
                  ? 'border border-black/[0.07] bg-white font-semibold text-[#141518] shadow-xs'
                  : 'border border-transparent font-medium text-[#666A73] hover:bg-[#F7F8FA] hover:text-[#141518]',
              )}
            >
              <Settings
                className={cn(
                  'h-4.5 w-4.5 shrink-0',
                  activeTab === 'settings' ? 'text-[#141518]' : 'text-[#62666F]',
                )}
                aria-hidden="true"
              />
              <span className="truncate">{t.nav.settings}</span>
            </button>
          </nav>
        </div>

        {/* Section 2: ACTIVITY */}
        <div className="space-y-1">
          <p className="px-2.5 pb-1 text-xs font-semibold uppercase tracking-[0.06em] text-[#62666F]">
            {t.nav.activitySection}
          </p>

          <button
            type="button"
            onClick={() => handleSelect('tasks')}
            className="flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-sm text-[#666A73] transition-colors hover:bg-[#F7F8FA] hover:text-[#141518]"
          >
            <span className="flex min-w-0 items-center gap-2.5">
              <span
                className="h-2 w-2 shrink-0 rounded-full bg-[#141518]/35"
                aria-hidden="true"
              />
              <span className="truncate">{t.nav.inProgress}</span>
            </span>
            <span className="shrink-0 font-semibold tabular-nums text-[#666A73]">
              {activityCounts.inProgress}
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleSelect('tasks')}
            className="flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-sm text-[#666A73] transition-colors hover:bg-[#F7F8FA] hover:text-[#141518]"
          >
            <span className="flex min-w-0 items-center gap-2.5">
              <span
                className="h-2 w-2 shrink-0 rounded-full bg-[#EF5A5A]"
                aria-hidden="true"
              />
              <span className="truncate">{t.nav.pendingTasks}</span>
            </span>
            <span className="shrink-0 rounded-full bg-[#DDF867] px-2.5 py-0.5 text-xs font-semibold tabular-nums text-[#141518]">
              {activityCounts.pending}
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleSelect('playlists')}
            className="flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-sm text-[#666A73] transition-colors hover:bg-[#F7F8FA] hover:text-[#141518]"
          >
            <span className="flex min-w-0 items-center gap-2.5">
              <span
                className="h-2 w-2 shrink-0 rounded-full bg-emerald-500"
                aria-hidden="true"
              />
              <span className="truncate">{t.nav.completedVideos}</span>
            </span>
            <span className="shrink-0 font-semibold tabular-nums text-[#666A73]">
              {activityCounts.completedVideos}
            </span>
          </button>
        </div>

        {/* Section 3: PLAYLISTS */}
        <div className="space-y-1">
          <p className="px-2.5 pb-1 text-xs font-semibold uppercase tracking-[0.06em] text-[#62666F]">
            {t.nav.playlistsSection}
          </p>

          {filteredPlaylists.length === 0 ? (
            <p className="px-3 py-1.5 text-xs text-[#62666F]">
              {t.nav.noPlaylistsYet}
            </p>
          ) : (
            <div className="max-h-48 space-y-0.5 overflow-y-auto overscroll-contain">
              {filteredPlaylists.map((playlist) => {
                const stats = videoStatsByPlaylist.get(playlist.id) ?? {
                  done: 0,
                  total: 0,
                };
                const isSelected =
                  activeTab === 'playlists' &&
                  selectedPlaylistId === playlist.id;
                return (
                  <button
                    key={playlist.id}
                    type="button"
                    onClick={() => handlePlaylistClick(playlist.id)}
                    className={cn(
                      'flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-start text-sm transition-colors',
                      isSelected
                        ? 'bg-[#F4F5F7] font-medium text-[#141518]'
                        : 'text-[#666A73] hover:bg-[#F7F8FA] hover:text-[#141518]',
                    )}
                  >
                    <span dir="auto" className="min-w-0 flex-1 truncate">
                      {playlist.title}
                    </span>
                    <span
                      dir="ltr"
                      className="shrink-0 text-xs font-medium tabular-nums text-[#62666F]"
                    >
                      {stats.done}/{stats.total}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Compact Status Row */}
      <div className="mt-4 flex items-center gap-2 border-t border-black/[0.06] px-1 pt-3">
        <span
          className="h-2 w-2 shrink-0 rounded-full bg-emerald-500"
          aria-hidden="true"
        />
        <span className="truncate text-xs font-medium text-[#666A73]">
          {t.nav.localOffline}
        </span>
      </div>
    </>
  );

  return (
    <>
      {/* Desktop Collapsible Floating White Secondary Panel */}
      <div
        aria-hidden={!isOpen}
        className={cn(
          'sticky top-4 hidden h-[calc(100vh-2rem)] shrink-0 motion-safe:transition-[width,opacity,margin] duration-200 ease-out lg:block',
          isOpen
            ? 'visible w-68 opacity-100'
            : 'pointer-events-none invisible -me-4 w-0 overflow-hidden opacity-0',
        )}
      >
        <aside
          aria-label={t.nav.primaryNav}
          className={cn(
            'flex h-full w-68 flex-col justify-between overflow-hidden rounded-2xl border border-black/[0.06] bg-white/95 p-4 shadow-masar-float motion-safe:transition-[transform,visibility] duration-200 ease-out',
            isOpen
              ? 'visible translate-x-0'
              : 'pointer-events-none invisible',
          )}
        >
          {sidebarBody}
        </aside>
      </div>

      {/* Mobile RTL/LTR-Safe Slide-Over Drawer */}
      <div
        aria-hidden={!isOpen}
        className={cn(
          'fixed inset-0 z-50 motion-safe:transition-opacity duration-200 ease-out lg:hidden',
          isOpen
            ? 'pointer-events-auto opacity-100'
            : 'pointer-events-none opacity-0',
        )}
      >
        <div
          className="fixed inset-0 bg-black/20 backdrop-blur-sm"
          onClick={onClose}
          aria-hidden="true"
        />
        <aside
          aria-label={t.nav.primaryNav}
          className={cn(
            'fixed inset-y-3 start-3 z-50 flex w-72 max-w-[calc(100vw-1.5rem)] flex-col justify-between rounded-2xl border border-black/[0.06] bg-white p-4 shadow-masar-modal motion-safe:transition-[transform,visibility] duration-200 ease-out',
            isOpen
              ? 'visible translate-x-0'
              : 'invisible ltr:-translate-x-full rtl:translate-x-full',
          )}
        >
          {sidebarBody}
        </aside>
      </div>
    </>
  );
}
