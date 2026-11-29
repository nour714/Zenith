'use client';

import { useState } from 'react';
import {
  Check,
  CheckCircle2,
  Circle,
  Clock,
  ExternalLink,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { db, type VideoItem } from '@/lib/db';
import { useTranslation } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { formatDuration } from '@/lib/youtube';

interface PlaylistChecklistProps {
  videos: VideoItem[];
  isCustom?: boolean;
  playlistId?: string;
  unitLabel?: string;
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

async function renameVideoInDb(video: VideoItem, nextTitle: string) {
  const trimmed = nextTitle.trim();
  if (!trimmed || trimmed === video.title) return;
  const now = Date.now();
  await db.transaction('rw', db.videos, db.playlists, async () => {
    await db.videos.update(video.id, { title: trimmed });
    await db.playlists.update(video.playlistId, { updatedAt: now });
  });
}

async function deleteVideoFromDb(video: VideoItem) {
  const now = Date.now();
  await db.transaction('rw', db.videos, db.playlists, async () => {
    await db.videos.delete(video.id);
    await db.playlists.update(video.playlistId, { updatedAt: now });
  });
}

async function addLectureToDb(
  playlistId: string,
  videos: VideoItem[],
  unitLabel?: string,
) {
  const now = Date.now();
  const maxPos = videos.reduce((max, v) => Math.max(max, v.position), -1);
  const nextPos = maxPos + 1;
  const prefix = unitLabel?.trim() || 'Lecture';
  await db.transaction('rw', db.videos, db.playlists, async () => {
    await db.videos.put({
      id: `${playlistId}:${crypto.randomUUID()}`,
      playlistId,
      youtubeId: '',
      title: `${prefix} ${videos.length + 1}`,
      position: nextPos,
      completed: false,
    });
    await db.playlists.update(playlistId, { updatedAt: now });
  });
}

export function PlaylistChecklist({
  videos,
  isCustom = false,
  playlistId,
  unitLabel,
}: PlaylistChecklistProps) {
  const { t } = useTranslation();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');

  const startEditing = (video: VideoItem) => {
    setEditingId(video.id);
    setDraftTitle(video.title);
  };

  const commitEdit = async (video: VideoItem) => {
    const titleToSave = draftTitle;
    setEditingId(null);
    await renameVideoInDb(video, titleToSave);
  };

  if (videos.length === 0) {
    return (
      <div className="space-y-3 py-4 text-center">
        <p className="text-xs text-[#666A73]">
          {isCustom ? t.playlists.noItemsInCustom : t.playlists.noVideosInPlaylist}
        </p>
        {isCustom && playlistId ? (
          <button
            type="button"
            onClick={() => void addLectureToDb(playlistId, videos, unitLabel)}
            className="masar-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t.playlists.addLecture}</span>
          </button>
        ) : null}
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <ul className="divide-y divide-black/[0.05]">
        {videos.map((video, index) => {
          const formattedDuration = formatDuration(video.durationSec);
          const isEditing = editingId === video.id;

          return (
            <li
              key={video.id}
              className="flex items-center justify-between gap-3 rounded-xl px-2.5 py-3 transition-colors hover:bg-white/80"
            >
              {isEditing ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void commitEdit(video);
                  }}
                  className="flex min-w-0 flex-1 items-center gap-2"
                >
                  <input
                    type="text"
                    dir="auto"
                    autoFocus
                    value={draftTitle}
                    onChange={(e) => setDraftTitle(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') {
                        setEditingId(null);
                      }
                    }}
                    className="min-w-0 flex-1 rounded-lg border border-black/15 bg-white px-2.5 py-1.5 text-sm text-[#141518] focus:border-[#141518]/40 focus:outline-none"
                  />
                  <button
                    type="submit"
                    aria-label={t.playlists.saveLecture}
                    title={t.playlists.saveLecture}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#141518] text-white transition-colors hover:bg-[#2a2c32]"
                  >
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingId(null)}
                    aria-label={t.playlists.cancelEdit}
                    title={t.playlists.cancelEdit}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#666A73] transition-colors hover:bg-[#E9EBEE] hover:text-[#141518]"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </form>
              ) : (
                <>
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
                      {index + 1}.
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

                  <div className="flex shrink-0 items-center gap-1.5">
                    {formattedDuration ? (
                      <span
                        dir="ltr"
                        className="inline-flex items-center gap-1 rounded-full bg-[#E9EBEE]/80 px-2.5 py-1 text-xs font-medium tabular-nums text-[#666A73]"
                      >
                        <Clock className="h-3 w-3" aria-hidden="true" />
                        {formattedDuration}
                      </span>
                    ) : null}

                    {isCustom ? (
                      <>
                        <button
                          type="button"
                          onClick={() => startEditing(video)}
                          aria-label={`${t.playlists.renameLecture}: ${video.title}`}
                          title={t.playlists.renameLecture}
                          className="rounded-full p-2 text-[#62666F] transition-colors hover:bg-[#E9EBEE] hover:text-[#141518] sm:p-1.5"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void deleteVideoFromDb(video)}
                          aria-label={`${t.playlists.deleteLecture}: ${video.title}`}
                          title={t.playlists.deleteLecture}
                          className="rounded-full p-2 text-[#62666F] transition-colors hover:bg-[#EF5A5A]/10 hover:text-[#EF5A5A] sm:p-1.5"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </>
                    ) : (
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
                    )}
                  </div>
                </>
              )}
            </li>
          );
        })}
      </ul>

      {isCustom && playlistId ? (
        <div className="flex justify-start pt-1 pb-1">
          <button
            type="button"
            onClick={() => void addLectureToDb(playlistId, videos, unitLabel)}
            className="masar-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t.playlists.addLecture}</span>
          </button>
        </div>
      ) : null}
    </div>
  );
}
