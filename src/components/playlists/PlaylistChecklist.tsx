'use client';

import { CheckCircle2, Circle, Clock, ExternalLink } from 'lucide-react';
import { db, type VideoItem } from '@/lib/db';
import { useTranslation } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { formatDuration } from '@/lib/youtube';

interface PlaylistChecklistProps {
  videos: VideoItem[];
}

async function toggleVideoCompleted(video: VideoItem) {
  const nextCompleted = !video.completed;
  const now = Date.now();
  await db.transaction('rw', db.videos, db.playlists, async () => {
    await db.videos.update(video.id, {
      completed: nextCompleted,
      completedAt: nextCompleted ? now : undefined,
    });
    await db.playlists.update(video.playlistId, {
      updatedAt: now,
    });
  });
}

export function PlaylistChecklist({ videos }: PlaylistChecklistProps) {
  const { t } = useTranslation();

  if (videos.length === 0) {
    return (
      <p className="py-4 text-center text-xs text-slate-500 dark:text-slate-400">
        {t.playlists.noVideosInPlaylist}
      </p>
    );
  }

  return (
    <ul className="divide-y divide-slate-100 dark:divide-slate-800/80">
      {videos.map((video) => {
        const formattedDuration = formatDuration(video.durationSec);
        return (
          <li
            key={video.id}
            className="flex items-center justify-between gap-3 py-2.5 transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/30"
          >
            <button
              type="button"
              onClick={() => void toggleVideoCompleted(video)}
              aria-pressed={video.completed}
              className="flex min-w-0 flex-1 items-center gap-3 text-start"
            >
              {video.completed ? (
                <CheckCircle2
                  className="h-5 w-5 shrink-0 text-emerald-500 dark:text-emerald-400"
                  aria-hidden="true"
                />
              ) : (
                <Circle
                  className="h-5 w-5 shrink-0 text-slate-300 dark:text-slate-600"
                  aria-hidden="true"
                />
              )}

              <span className="w-6 shrink-0 text-xs font-medium tabular-nums text-slate-400 dark:text-slate-500">
                {video.position + 1}.
              </span>

              <span
                className={cn(
                  'min-w-0 flex-1 text-sm leading-snug',
                  video.completed
                    ? 'text-slate-400 line-through dark:text-slate-500'
                    : 'text-slate-800 dark:text-slate-200',
                )}
              >
                {video.title}
              </span>
            </button>

            <div className="flex shrink-0 items-center gap-2">
              {formattedDuration ? (
                <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium tabular-nums text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  <Clock className="h-3 w-3" aria-hidden="true" />
                  {formattedDuration}
                </span>
              ) : null}

              <a
                href={`https://www.youtube.com/watch?v=${encodeURIComponent(video.youtubeId)}`}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`${t.playlists.watchVideo}: ${video.title}`}
                title={t.playlists.watchVideo}
                className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-teal-600 dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-teal-400"
              >
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
