'use client';

import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ListVideo, Plus, Search } from 'lucide-react';
import { ImportPlaylistModal } from '@/components/playlists/ImportPlaylistModal';
import { PlaylistCard } from '@/components/playlists/PlaylistCard';
import { db, type VideoItem } from '@/lib/db';
import { useTranslation } from '@/lib/i18n';
import { cn } from '@/lib/utils';

type PlaylistFilter = 'all' | 'active' | 'completed';

export function PlaylistsWorkspace() {
  const { t } = useTranslation();
  const [modalOpen, setModalOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<PlaylistFilter>('all');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  const playlists = useLiveQuery(
    () => db.playlists.orderBy('updatedAt').reverse().toArray(),
    [],
  );
  const videos = useLiveQuery(() => db.videos.toArray(), []);

  const videosByPlaylist = useMemo(() => {
    const map = new Map<string, VideoItem[]>();
    for (const video of videos ?? []) {
      const list = map.get(video.playlistId) ?? [];
      list.push(video);
      map.set(video.playlistId, list);
    }
    for (const list of map.values()) {
      list.sort((a, b) => a.position - b.position);
    }
    return map;
  }, [videos]);

  const filteredPlaylists = useMemo(() => {
    const query = search.trim().toLowerCase();
    return (playlists ?? []).filter((playlist) => {
      const listVideos = videosByPlaylist.get(playlist.id) ?? [];
      const total = listVideos.length;
      const done = listVideos.filter((v) => v.completed).length;
      const isCompleted = total > 0 && done === total;

      if (filter === 'completed' && !isCompleted) return false;
      if (filter === 'active' && isCompleted) return false;

      if (!query) return true;
      const matchesMeta =
        playlist.title.toLowerCase().includes(query) ||
        (playlist.channelTitle?.toLowerCase().includes(query) ?? false);
      const matchesVideo = listVideos.some((v) =>
        v.title.toLowerCase().includes(query),
      );
      return matchesMeta || matchesVideo;
    });
  }, [playlists, videosByPlaylist, search, filter]);

  const isLoading = playlists === undefined || videos === undefined;

  const toggleExpanded = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      {/* Header card */}
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-slate-50">
            {t.playlists.title}
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {t.playlists.subtitle}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-teal-600 px-4 py-2.5 text-sm font-medium text-white shadow-xs transition-colors hover:bg-teal-700"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>{t.playlists.importButton}</span>
        </button>
      </div>

      {/* Search & filter controls */}
      {(playlists?.length ?? 0) > 0 ? (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 start-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.playlists.searchPlaceholder}
              className="w-full rounded-xl border border-slate-200 bg-white py-2.5 ps-10 pe-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>

          <div
            role="group"
            aria-label={t.playlists.title}
            className="inline-flex rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900"
          >
            {(
              [
                ['all', t.playlists.filterAll],
                ['active', t.playlists.filterActive],
                ['completed', t.playlists.filterCompleted],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => setFilter(value)}
                className={cn(
                  'rounded-lg px-3 py-1.5 text-xs font-medium transition-colors',
                  filter === value
                    ? 'bg-teal-600 text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-slate-50',
                )}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {/* Content */}
      {isLoading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
          {t.common.loading}
        </div>
      ) : playlists.length === 0 ? (
        <div className="flex flex-col items-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center dark:border-slate-700 dark:bg-slate-900">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-50 text-teal-600 dark:bg-teal-950/60 dark:text-teal-400">
            <ListVideo className="h-6 w-6" aria-hidden="true" />
          </div>
          <h3 className="mt-4 text-base font-semibold text-slate-900 dark:text-slate-50">
            {t.playlists.emptyTitle}
          </h3>
          <p className="mt-1.5 max-w-md text-sm text-slate-600 dark:text-slate-400">
            {t.playlists.emptyDescription}
          </p>
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-teal-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-teal-700"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>{t.playlists.importButton}</span>
          </button>
        </div>
      ) : filteredPlaylists.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
          {t.playlists.noResults}
        </div>
      ) : (
        <div className="space-y-4">
          {filteredPlaylists.map((playlist) => (
            <PlaylistCard
              key={playlist.id}
              playlist={playlist}
              videos={videosByPlaylist.get(playlist.id) ?? []}
              expanded={Boolean(expandedIds[playlist.id])}
              onToggleExpand={() => toggleExpanded(playlist.id)}
            />
          ))}
        </div>
      )}

      <ImportPlaylistModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onImported={(playlistId) => {
          setExpandedIds((prev) => ({ ...prev, [playlistId]: true }));
        }}
      />
    </div>
  );
}
