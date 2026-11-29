'use client';

import { useState } from 'react';
import Image from 'next/image';
import {
  BookOpen,
  ChevronDown,
  ExternalLink,
  ListVideo,
  Trash2,
} from 'lucide-react';
import { PlaylistChecklist } from '@/components/playlists/PlaylistChecklist';
import { ProgressRing } from '@/components/playlists/ProgressRing';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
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
  const [confirmOpen, setConfirmOpen] = useState(false);

  const isCustom = playlist.kind === 'custom';
  const totalCount = videos.length;
  const completedCount = videos.filter((v) => v.completed).length;
  const percentage =
    totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  const handleDelete = async () => {
    await db.transaction('rw', db.playlists, db.videos, async () => {
      await db.videos.where('playlistId').equals(playlist.id).delete();
      await db.playlists.delete(playlist.id);
    });
    setConfirmOpen(false);
  };

  return (
    <article className="masar-card overflow-hidden transition-shadow hover:shadow-masar-card-hover">
      <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="flex min-w-0 flex-1 items-start gap-4 sm:items-center">
          {isCustom ? (
            <div className="flex h-14 w-24 shrink-0 items-center justify-center rounded-xl bg-[#141518] text-[#DDF867] sm:h-16 sm:w-28">
              <BookOpen className="h-6 w-6" aria-hidden="true" />
            </div>
          ) : playlist.thumbnailUrl ? (
            <div className="relative h-14 w-24 shrink-0 overflow-hidden rounded-xl bg-[#F4F5F7] sm:h-16 sm:w-28">
              <Image
                src={playlist.thumbnailUrl}
                alt={playlist.title}
                fill
                unoptimized
                className="object-cover"
              />
            </div>
          ) : (
            <div className="flex h-14 w-24 shrink-0 items-center justify-center rounded-xl bg-[#F4F5F7] text-[#62666F] sm:h-16 sm:w-28">
              <ListVideo className="h-6 w-6" aria-hidden="true" />
            </div>
          )}

          <div className="min-w-0 flex-1">
            <h3
              dir="auto"
              className="line-clamp-2 text-base font-semibold text-[#141518]"
            >
              {playlist.title}
            </h3>

            {playlist.channelTitle ? (
              <p
                dir="auto"
                className="mt-0.5 truncate text-xs text-[#666A73]"
              >
                {playlist.channelTitle}
              </p>
            ) : null}

            <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs text-[#666A73]">
              <span
                className={cn(
                  'rounded-full px-2.5 py-1 text-xs font-semibold tabular-nums',
                  percentage === 100
                    ? 'bg-emerald-500/10 text-emerald-700'
                    : 'bg-[#DDF867] text-[#141518]',
                )}
              >
                {completedCount} / {totalCount}{' '}
                {isCustom ? t.playlists.lecturesUnit : t.playlists.videosCount}
              </span>

              {isCustom ? (
                <span className="rounded-full border border-black/[0.06] bg-[#F4F5F7] px-2.5 py-1 text-xs font-medium text-[#666A73]">
                  {t.playlists.subjectBadge}
                </span>
              ) : null}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3.5 border-t border-black/[0.06] pt-3 sm:border-t-0 sm:pt-0">
          <ProgressRing percentage={percentage} size={46} strokeWidth={4} />

          <div className="flex items-center gap-1.5">
            {!isCustom && playlist.sourceUrl ? (
              <a
                href={playlist.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={t.playlists.openPlaylist}
                title={t.playlists.openPlaylist}
                className="rounded-full p-2.5 text-[#666A73] transition-colors hover:bg-[#F4F5F7] hover:text-[#141518] sm:p-2"
              >
                <ExternalLink className="h-4 w-4" aria-hidden="true" />
              </a>
            ) : null}

            <button
              type="button"
              onClick={() => setConfirmOpen(true)}
              aria-label={
                isCustom
                  ? t.playlists.deleteSubject
                  : t.playlists.deletePlaylist
              }
              title={
                isCustom
                  ? t.playlists.deleteSubject
                  : t.playlists.deletePlaylist
              }
              className="rounded-full p-2.5 text-[#666A73] transition-colors hover:bg-[#EF5A5A]/10 hover:text-[#EF5A5A] sm:p-2"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={onToggleExpand}
              aria-expanded={expanded}
              aria-label={
                expanded
                  ? isCustom
                    ? t.playlists.hideLectures
                    : t.playlists.hideVideos
                  : isCustom
                    ? t.playlists.showLectures
                    : t.playlists.showVideos
              }
              className="masar-btn-secondary min-h-10 px-3.5 py-2 sm:min-h-0"
            >
              <span>
                {expanded
                  ? isCustom
                    ? t.playlists.hideLectures
                    : t.playlists.hideVideos
                  : isCustom
                    ? t.playlists.showLectures
                    : t.playlists.showVideos}
              </span>
              <ChevronDown
                className={cn(
                  'h-4 w-4 motion-safe:transition-transform duration-200',
                  expanded && 'rotate-180',
                )}
                aria-hidden="true"
              />
            </button>
          </div>
        </div>
      </div>

      {expanded ? (
        <div className="max-h-72 overflow-y-auto overscroll-contain border-t border-black/[0.06] bg-[#F7F8FA]/70 px-4 py-2 sm:px-6 sm:py-3">
          <PlaylistChecklist
            videos={videos}
            isCustom={isCustom}
            playlistId={playlist.id}
            unitLabel={playlist.unitLabel}
          />
        </div>
      ) : null}

      <ConfirmDialog
        open={confirmOpen}
        title={isCustom ? t.playlists.deleteSubject : t.playlists.deletePlaylist}
        description={
          isCustom
            ? t.playlists.confirmDeleteSubject
            : t.playlists.confirmDelete
        }
        confirmLabel={
          isCustom ? t.playlists.deleteSubject : t.playlists.deletePlaylist
        }
        cancelLabel={t.playlists.cancel}
        onConfirm={() => void handleDelete()}
        onClose={() => setConfirmOpen(false)}
      />
    </article>
  );
}
