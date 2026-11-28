'use client';

import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ListVideo, Plus, Search } from 'lucide-react';
import { ImportPlaylistModal } from '@/components/playlists/ImportPlaylistModal';
import { PlaylistCard } from '@/components/playlists/PlaylistCard';
import { db, type VideoItem } from '@/lib/db';
import { useTranslation } from '@/lib/i18n';
import { cn } from '@/lib/utils';

export type PlaylistFilter = 'all' | 'active' | 'completed';

interface PlaylistsWorkspaceProps {
  filter?: PlaylistFilter;
  onFilterChange?: (filter: PlaylistFilter) => void;
  searchQuery?: string;
  showSearch?: boolean;
  expandedIds?: Record<string, boolean>;
  onToggleExpand?: (id: string) => void;
  onOpenImport?: () => void;
  showHeaderFilter?: boolean;
}

const SEGMENT_COUNT = 24;

export function PlaylistsWorkspace({
  filter: controlledFilter,
  onFilterChange,
  searchQuery: controlledSearch,
  showSearch = true,
  expandedIds: controlledExpandedIds,
  onToggleExpand,
  onOpenImport,
  showHeaderFilter = true,
}: PlaylistsWorkspaceProps) {
  const { t } = useTranslation();
  const [internalModalOpen, setInternalModalOpen] = useState(false);
  const [internalSearch, setInternalSearch] = useState('');
  const [internalFilter, setInternalFilter] = useState<PlaylistFilter>('all');
  const [internalExpandedIds, setInternalExpandedIds] = useState<
    Record<string, boolean>
  >({});

  const filter = controlledFilter ?? internalFilter;
  const setFilter = onFilterChange ?? setInternalFilter;
  const search = controlledSearch ?? internalSearch;
  const expandedIds = controlledExpandedIds ?? internalExpandedIds;

  const openImportModal = () => {
    if (onOpenImport) {
      onOpenImport();
    } else {
      setInternalModalOpen(true);
    }
  };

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

  const kpis = useMemo(() => {
    const list = playlists ?? [];
    const allVideos = videos ?? [];
    const totalVideos = allVideos.length;
    const completedVideos = allVideos.filter((v) => v.completed).length;
    const overallPct =
      totalVideos > 0 ? Math.round((completedVideos / totalVideos) * 100) : 0;

    let activePlaylists = 0;
    for (const playlist of list) {
      const pVideos = videosByPlaylist.get(playlist.id) ?? [];
      const done = pVideos.filter((v) => v.completed).length;
      if (pVideos.length === 0 || done < pVideos.length) {
        activePlaylists += 1;
      }
    }

    const filledSegments = Math.round((overallPct / 100) * SEGMENT_COUNT);
    return {
      totalVideos,
      completedVideos,
      activePlaylists,
      totalPlaylists: list.length,
      overallPct,
      filledSegments,
    };
  }, [playlists, videos, videosByPlaylist]);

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
    if (onToggleExpand) {
      onToggleExpand(id);
    } else {
      setInternalExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
    }
  };

  return (
    <div className="w-full space-y-4">
      {/* Top KPI Overview Card (shown when playlists exist) */}
      {(playlists?.length ?? 0) > 0 ? (
        <section className="masar-card p-5 sm:p-6">
          <div className="pb-4">
            <span className="masar-section-label">{t.playlists.kpiTitle}</span>
          </div>

          <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
            <div>
              <p className="truncate text-xs text-[#666A73]">
                {t.playlists.kpiVideosCompleted}
              </p>
              <div className="mt-1 flex flex-wrap items-baseline gap-1">
                <span className="text-xl font-bold tracking-tight tabular-nums text-[#141518] sm:text-3xl">
                  {kpis.completedVideos}
                </span>
                <span className="text-xs font-medium tabular-nums text-[#62666F]">
                  {t.playlists.kpiOfTotal} {kpis.totalVideos}
                </span>
              </div>
            </div>

            <div>
              <p className="truncate text-xs text-[#666A73]">
                {t.playlists.kpiActivePlaylists}
              </p>
              <div className="mt-1 flex flex-wrap items-baseline gap-1">
                <span className="text-xl font-bold tracking-tight tabular-nums text-[#141518] sm:text-3xl">
                  {kpis.activePlaylists}
                </span>
                <span className="text-xs font-medium tabular-nums text-[#62666F]">
                  / {kpis.totalPlaylists}
                </span>
              </div>
            </div>

            <div>
              <p className="truncate text-xs text-[#666A73]">
                {t.playlists.kpiOverallCompletion}
              </p>
              <div className="mt-1 flex items-baseline gap-1.5">
                <span className="text-xl font-bold tracking-tight tabular-nums text-[#141518] sm:text-3xl">
                  {kpis.overallPct}%
                </span>
              </div>
            </div>
          </div>

          {/* Minimalist segmented dot-matrix progress bar */}
          <div
            role="progressbar"
            aria-label={t.playlists.kpiOverallCompletion}
            aria-valuenow={kpis.overallPct}
            aria-valuemin={0}
            aria-valuemax={100}
            className="mt-4 grid grid-cols-24 gap-1 sm:gap-1.5"
          >
            {Array.from({ length: SEGMENT_COUNT }, (_, idx) => {
              const filled = idx < kpis.filledSegments;
              return (
                <span
                  key={idx}
                  className={cn(
                    'h-2 rounded-full transition-colors duration-200 sm:h-2.5',
                    filled ? 'bg-[#141518]' : 'bg-[#E9EBEE]',
                  )}
                />
              );
            })}
          </div>
        </section>
      ) : null}

      {/* Optional Search & filter controls */}
      {(playlists?.length ?? 0) > 0 && (showSearch || showHeaderFilter) ? (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          {showSearch ? (
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute top-1/2 start-3.5 h-4 w-4 -translate-y-1/2 text-[#62666F]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={internalSearch}
                onChange={(e) => setInternalSearch(e.target.value)}
                placeholder={t.playlists.searchPlaceholder}
                className="w-full rounded-2xl border border-black/[0.06] bg-white py-2.5 ps-10 pe-4 text-base text-[#141518] shadow-[0_8px_24px_-12px_rgba(15,23,42,0.08)] placeholder:text-[#62666F] focus:border-black/15 sm:text-sm"
              />
            </div>
          ) : null}

          {showHeaderFilter ? (
            <div
              role="group"
              aria-label={t.playlists.title}
              className="masar-segmented-track"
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
                    filter === value
                      ? 'masar-segmented-pill-active'
                      : 'masar-segmented-pill',
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Content */}
      {isLoading ? (
        <div className="masar-card p-10 text-center text-sm text-[#666A73]">
          {t.common.loading}
        </div>
      ) : playlists.length === 0 ? (
        <div className="masar-card flex flex-col items-center px-6 py-16 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F4F5F7] text-[#141518]">
            <ListVideo className="h-5 w-5" aria-hidden="true" />
          </div>
          <h3 className="mt-4 text-base font-semibold text-[#141518]">
            {t.playlists.emptyTitle}
          </h3>
          <p className="mt-1.5 max-w-md text-sm text-[#666A73]">
            {t.playlists.emptyDescription}
          </p>
          <button
            type="button"
            onClick={openImportModal}
            className="masar-btn-primary mt-5 px-5 py-2.5"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>{t.playlists.importButton}</span>
          </button>
        </div>
      ) : filteredPlaylists.length === 0 ? (
        <div className="masar-card flex flex-col items-center px-6 py-12 text-center">
          <p className="text-sm font-medium text-[#666A73]">
            {search.trim()
              ? t.playlists.noResults
              : filter === 'completed'
                ? t.playlists.emptyCompletedFilter
                : filter === 'active'
                  ? t.playlists.emptyActiveFilter
                  : t.playlists.noResults}
          </p>
          {!search.trim() && filter !== 'all' ? (
            <button
              type="button"
              onClick={() => setFilter('all')}
              className="masar-btn-secondary mt-4 px-4 py-2 text-xs font-medium"
            >
              {t.playlists.showAllFilter}
            </button>
          ) : null}
        </div>
      ) : (
        <div className="space-y-3.5">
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

      {!onOpenImport ? (
        <ImportPlaylistModal
          open={internalModalOpen}
          onClose={() => setInternalModalOpen(false)}
          onImported={(playlistId) => {
            setInternalExpandedIds((prev) => ({ ...prev, [playlistId]: true }));
          }}
        />
      ) : null}
    </div>
  );
}
