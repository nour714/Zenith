'use client';

import Image from 'next/image';
import { ChevronDown, ExternalLink, ListVideo, Trash2 } from 'lucide-react';
import { PlaylistChecklist } from '@/components/playlists/PlaylistChecklist';
import { ProgressRing } from '@/components/playlists/ProgressRing';
import { db, type Playlist, type VideoItem } from '@/lib/db';
import { useTranslation } from '@/lib/i18n';
import { cn } from '@/lib/utils';

interface PlaylistCardProps {
  playlist: Playlist;
  videos: VideoItem[];
  expanded: boolean;
  onToggleExpand: () => void;
}

export function PlaylistCard({
  playlist,
  videos,
  expanded,
  onToggleExpand,
}: PlaylistCardProps) {
  const { t } = useTranslation();

  const totalCount = videos.length;
  const completedCount = videos.filter((v) => v.completed).length;
  const percentage =
    totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  const handleDelete = async () => {
    if (!window.confirm(t.playlists.confirmDelete)) return;

    await db.transaction('rw', db.playlists, db.videos, async () => {
      await db.videos.where('playlistId').equals(playlist.id).delete();
      await db.playlists.delete(playlist.id);
    });
  };

  return (
    <article className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs transition-shadow hover:shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div className="flex min-w-0 flex-1 items-start gap-3.5 sm:items-center">
          {playlist.thumbnailUrl ? (
            <div className="relative h-16 w-28 shrink-0 overflow-hidden rounded-xl bg-slate-100 dark:bg-slate-800">
              <Image
                src={playlist.thumbnailUrl}
                alt={playlist.title}
                fill
                unoptimized
                className="object-cover"
              />
            </div>
          ) : (
            <div className="flex h-16 w-28 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500">
              <ListVideo className="h-6 w-6" aria-hidden="true" />
            </div>
          )}

          <div className="min-w-0 flex-1">
            <h3 className="line-clamp-2 text-base font-semibold text-slate-900 dark:text-slate-50">
              {playlist.title}
            </h3>

            {playlist.channelTitle ? (
              <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                {playlist.channelTitle}
              </p>
            ) : null}

            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
              <span className="rounded-md bg-slate-100 px-2 py-0.5 font-medium tabular-nums dark:bg-slate-800">
                {completedCount} / {totalCount} {t.playlists.videosCount}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-3 sm:border-t-0 sm:pt-0 dark:border-slate-800">
          <ProgressRing percentage={percentage} />

          <div className="flex items-center gap-1.5">
            <a
              href={playlist.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={t.playlists.openPlaylist}
              title={t.playlists.openPlaylist}
              className="rounded-xl p-2 text-slate-500 transition-colors hover:bg-slate-100 hover:text-teal-600 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-teal-400"
            >
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
            </a>

            <button
              type="button"
              onClick={() => void handleDelete()}
              aria-label={t.playlists.deletePlaylist}
              title={t.playlists.deletePlaylist}
              className="rounded-xl p-2 text-slate-500 transition-colors hover:bg-rose-50 hover:text-rose-600 dark:text-slate-400 dark:hover:bg-rose-950/50 dark:hover:text-rose-400"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={onToggleExpand}
              aria-expanded={expanded}
              aria-label={
                expanded ? t.playlists.hideVideos : t.playlists.showVideos
              }
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <span>
                {expanded ? t.playlists.hideVideos : t.playlists.showVideos}
              </span>
              <ChevronDown
                className={cn(
                  'h-4 w-4 transition-transform duration-200',
                  expanded && 'rotate-180',
                )}
                aria-hidden="true"
              />
            </button>
          </div>
        </div>
      </div>

      {expanded ? (
        <div className="border-t border-slate-100 bg-slate-50/40 px-4 py-2 dark:border-slate-800 dark:bg-slate-950/30 sm:px-5">
          <PlaylistChecklist videos={videos} />
        </div>
      ) : null}
    </article>
  );
}
