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
      <p className="py-4 text-center text-xs text-[#666A73]">
        {t.playlists.noVideosInPlaylist}
      </p>
    );
  }

  return (
    <ul className="divide-y divide-black/[0.05]">
      {videos.map((video) => {
        const formattedDuration = formatDuration(video.durationSec);
        return (
          <li
            key={video.id}
            className="flex items-center justify-between gap-3 rounded-xl px-2.5 py-3 transition-colors hover:bg-white/80"
          >
            <button
              type="button"
              onClick={() => void toggleVideoCompleted(video)}
              aria-pressed={video.completed}
              className="flex min-w-0 flex-1 items-center gap-3 text-start"
            >
              {video.completed ? (
                <CheckCircle2
                  className="h-5 w-5 shrink-0 text-emerald-500"
                  aria-hidden="true"
                />
              ) : (
                <Circle
                  className="h-5 w-5 shrink-0 text-[#62666F]"
                  aria-hidden="true"
                />
              )}

              <span
                dir="ltr"
                className="inline-flex min-w-7 shrink-0 items-center justify-center rounded-full bg-[#E9EBEE]/80 px-2 py-0.5 text-xs font-semibold tabular-nums text-[#666A73]"
              >
                {video.position + 1}.
              </span>

              <span
                dir="auto"
                className={cn(
                  'min-w-0 flex-1 text-sm leading-snug',
                  video.completed
                    ? 'text-[#62666F] line-through'
                    : 'text-[#141518]',
                )}
              >
                {video.title}
              </span>
            </button>

            <div className="flex shrink-0 items-center gap-2">
              {formattedDuration ? (
                <span
                  dir="ltr"
                  className="inline-flex items-center gap-1 rounded-full bg-[#E9EBEE]/80 px-2.5 py-1 text-xs font-medium tabular-nums text-[#666A73]"
                >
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
                className="rounded-full p-2.5 text-[#62666F] transition-colors hover:bg-[#E9EBEE] hover:text-[#141518] sm:p-1.5"
              >
                <ExternalLink className="h-4 w-4" aria-hidden="true" />
              </a>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
