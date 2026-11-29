'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Link2, Loader2, Minus, Plus, X } from 'lucide-react';
import type {
  ImportYouTubeResponse,
  YouTubeImportErrorCode,
} from '@/app/api/youtube/import/route';
import { db, type VideoItem } from '@/lib/db';
import { useTranslation } from '@/lib/i18n';
import { useDialogFocus } from '@/lib/useDialogFocus';
import { cn } from '@/lib/utils';
import { parseYouTubeUrl } from '@/lib/youtube';

type ModalMode = 'youtube' | 'custom';
const UNIT_PRESETS = ['Lecture', 'المحاضرة', 'Section', 'الدرس'] as const;

interface ImportPlaylistModalProps {
  open: boolean;
  onClose: () => void;
  onImported?: (playlistId: string) => void;
}

export function ImportPlaylistModal({
  open,
  onClose,
  onImported,
}: ImportPlaylistModalProps) {
  const { t, lang } = useTranslation();
  const dialogRef = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<ModalMode>('youtube');
  const [url, setUrl] = useState('');
  const [subjectName, setSubjectName] = useState('');
  const [lectureCount, setLectureCount] = useState(10);
  const [unitPrefix, setUnitPrefix] = useState<string>(
    lang === 'ar' ? 'المحاضرة' : 'Lecture',
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const previewText = useMemo(() => {
    const prefix = unitPrefix.trim() || 'Lecture';
    const count = Math.max(1, Math.min(100, lectureCount));
    if (count === 1) return `${prefix} 1`;
    if (count === 2) return `${prefix} 1, ${prefix} 2`;
    if (count === 3) return `${prefix} 1, ${prefix} 2, ${prefix} 3`;
    return `${prefix} 1, ${prefix} 2, ... ${prefix} ${count}`;
  }, [unitPrefix, lectureCount]);

  useDialogFocus(open, dialogRef);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !loading) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, loading, onClose]);

  if (!open) return null;

  const handleCustomSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmedName = subjectName.trim();
    if (!trimmedName || loading) return;

    const count = Math.max(1, Math.min(100, Math.round(lectureCount) || 1));
    const prefix = unitPrefix.trim() || 'Lecture';
    const now = Date.now();
    const playlistId = crypto.randomUUID();

    setError(null);
    setNotice(null);
    setLoading(true);

    try {
      await db.transaction('rw', db.playlists, db.videos, async () => {
        await db.playlists.put({
          id: playlistId,
          kind: 'custom',
          unitLabel: prefix,
          sourceUrl: '',
          title: trimmedName,
          createdAt: now,
          updatedAt: now,
        });

        const items: VideoItem[] = Array.from({ length: count }, (_, idx) => {
          const num = idx + 1;
          return {
            id: `${playlistId}:${num}`,
            playlistId,
            youtubeId: '',
            title: `${prefix} ${num}`,
            position: idx,
            completed: false,
          };
        });

        await db.videos.bulkPut(items);
      });

      setSubjectName('');
      setLectureCount(10);
      onImported?.(playlistId);
      onClose();
    } catch {
      setError(t.playlists.importErrorFallback);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    if (mode === 'custom') {
      await handleCustomSubmit(event);
      return;
    }
    event.preventDefault();
    const trimmed = url.trim();
    if (!trimmed || loading) return;

    setError(null);
    setNotice(null);

    const parsed = parseYouTubeUrl(trimmed);
    if (parsed?.playlistId?.startsWith('RD') && !parsed.videoId) {
      setError(t.playlists.errors.YOUTUBE_MIX_UNSUPPORTED);
      return;
    }

    if (parsed) {
      const candidateId =
        parsed.playlistId && !parsed.playlistId.startsWith('RD')
          ? parsed.playlistId
          : parsed.videoId
            ? `video:${parsed.videoId}`
            : null;
      if (candidateId) {
        const existing = await db.playlists.get(candidateId);
        if (existing) {
          setNotice(t.playlists.alreadyImported);
          return;
        }
      }
    }

    setLoading(true);

    try {
      const response = await fetch('/api/youtube/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: trimmed }),
      });

      const payload = (await response.json()) as
        | ImportYouTubeResponse
        | { code?: YouTubeImportErrorCode; error?: string };

      if (!response.ok || !('playlist' in payload)) {
        const code = 'code' in payload ? payload.code : undefined;
        if (code && code in t.playlists.errors) {
          setError(t.playlists.errors[code]);
          return;
        }
        const message =
          'error' in payload && payload.error
            ? payload.error
            : t.playlists.importErrorFallback;
        setError(message);
        return;
      }

      const now = Date.now();
      const playlistId = payload.playlist.id;

      await db.transaction('rw', db.playlists, db.videos, async () => {
        const existingPlaylist = await db.playlists.get(playlistId);
        const existingVideos = await db.videos
          .where('playlistId')
          .equals(playlistId)
          .toArray();
        const existingMap = new Map<string, VideoItem>(
          existingVideos.map((v) => [v.id, v]),
        );

        await db.playlists.put({
          id: playlistId,
          sourceUrl: payload.playlist.sourceUrl,
          title: payload.playlist.title,
          channelTitle: payload.playlist.channelTitle,
          thumbnailUrl: payload.playlist.thumbnailUrl,
          createdAt: existingPlaylist?.createdAt ?? now,
          updatedAt: now,
        });

        const nextVideos: VideoItem[] = payload.videos.map((video) => {
          const itemId = `${playlistId}:${video.youtubeId}`;
          const prev = existingMap.get(itemId);
          return {
            id: itemId,
            playlistId,
            youtubeId: video.youtubeId,
            title: video.title,
            durationSec: video.durationSec,
            position: video.position,
            completed: prev?.completed ?? false,
            completedAt: prev?.completedAt,
          };
        });

        await db.videos.where('playlistId').equals(playlistId).delete();
        if (nextVideos.length > 0) {
          await db.videos.bulkPut(nextVideos);
        }
      });

      setUrl('');
      onImported?.(playlistId);
      if (payload.partial) {
        setNotice(t.playlists.partialNotice);
      } else {
        onClose();
      }
    } catch {
      setError(t.playlists.importErrorFallback);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overscroll-contain bg-black/20 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-playlist-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !loading) onClose();
      }}
    >
      <div
        ref={dialogRef}
        className="w-full max-w-lg rounded-2xl border border-black/[0.06] bg-white p-5 shadow-masar-modal sm:p-6"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#141518] text-white">
              {mode === 'custom' ? (
                <BookOpen className="h-4 w-4 text-[#DDF867]" aria-hidden="true" />
              ) : (
                <Link2 className="h-4 w-4" aria-hidden="true" />
              )}
            </div>
            <h2
              id="import-playlist-title"
              className="text-lg font-semibold text-[#141518]"
            >
              {t.playlists.importButton}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            aria-label={t.playlists.cancel}
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-[#666A73] transition-colors hover:bg-[#F4F5F7] hover:text-[#141518] disabled:opacity-50 sm:h-8 sm:w-8 sm:min-h-8 sm:min-w-8"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Segmented Mode Switch */}
        <div
          role="tablist"
          aria-label={t.playlists.importButton}
          className="mt-4 grid grid-cols-2 rounded-full bg-[#E9EBEE] p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'youtube'}
            disabled={loading}
            onClick={() => {
              setMode('youtube');
              setError(null);
              setNotice(null);
            }}
            className={cn(
              'flex items-center justify-center gap-1.5 rounded-full px-3 py-2 text-xs font-semibold transition-all sm:text-sm',
              mode === 'youtube'
                ? 'bg-white text-[#141518] shadow-sm'
                : 'text-[#666A73] hover:text-[#141518]',
            )}
          >
            <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t.playlists.modeYoutube}</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={mode === 'custom'}
            disabled={loading}
            onClick={() => {
              setMode('custom');
              setError(null);
              setNotice(null);
            }}
            className={cn(
              'flex items-center justify-center gap-1.5 rounded-full px-3 py-2 text-xs font-semibold transition-all sm:text-sm',
              mode === 'custom'
                ? 'bg-white text-[#141518] shadow-sm'
                : 'text-[#666A73] hover:text-[#141518]',
            )}
          >
            <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t.playlists.modeCustom}</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {mode === 'youtube' ? (
            <div>
              <label
                htmlFor="youtube-url-input"
                className="block text-xs font-medium text-[#666A73]"
              >
                {t.playlists.urlLabel}
              </label>
              <input
                id="youtube-url-input"
                type="url"
                required
                dir="ltr"
                autoFocus
                value={url}
                onChange={(e) => {
                  setUrl(e.target.value);
                  if (error) setError(null);
                  if (notice) setNotice(null);
                }}
                placeholder={t.playlists.urlPlaceholder}
                disabled={loading}
                className="mt-2 w-full rounded-xl border border-black/[0.08] bg-[#F4F5F7] px-3.5 py-2.5 text-base text-[#141518] placeholder:text-[#62666F] focus:border-[#141518]/30 focus:bg-white disabled:bg-[#E9EBEE] disabled:text-[#666A73] sm:text-sm"
              />
              <p className="mt-2 text-xs leading-relaxed text-[#666A73]">
                {t.playlists.urlHelper}
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div>
                <label
                  htmlFor="custom-subject-name"
                  className="block text-xs font-medium text-[#666A73]"
                >
                  {t.playlists.subjectNameLabel}
                </label>
                <input
                  id="custom-subject-name"
                  type="text"
                  required
                  dir="auto"
                  autoFocus
                  value={subjectName}
                  onChange={(e) => {
                    setSubjectName(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder={t.playlists.subjectNamePlaceholder}
                  disabled={loading}
                  className="mt-2 w-full rounded-xl border border-black/[0.08] bg-[#F4F5F7] px-3.5 py-2.5 text-base text-[#141518] placeholder:text-[#62666F] focus:border-[#141518]/30 focus:bg-white disabled:bg-[#E9EBEE] disabled:text-[#666A73] sm:text-sm"
                />
              </div>

              <div>
                <label
                  htmlFor="custom-lecture-count"
                  className="block text-xs font-medium text-[#666A73]"
                >
                  {t.playlists.lecturesCountLabel}
                </label>
                <div className="mt-2 flex items-center gap-2">
                  <button
                    type="button"
                    aria-label={t.playlists.decreaseLectures}
                    disabled={loading || lectureCount <= 1}
                    onClick={() =>
                      setLectureCount((prev) => Math.max(1, prev - 1))
                    }
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-black/[0.08] bg-[#F4F5F7] text-[#141518] transition-colors hover:bg-[#E9EBEE] disabled:opacity-40"
                  >
                    <Minus className="h-4 w-4" aria-hidden="true" />
                  </button>

                  <input
                    id="custom-lecture-count"
                    type="number"
                    min={1}
                    max={100}
                    dir="ltr"
                    value={lectureCount}
                    onChange={(e) => {
                      const parsed = Number.parseInt(e.target.value, 10);
                      if (Number.isNaN(parsed)) {
                        setLectureCount(1);
                      } else {
                        setLectureCount(Math.max(1, Math.min(100, parsed)));
                      }
                    }}
                    disabled={loading}
                    className="h-11 w-full rounded-xl border border-black/[0.08] bg-[#F4F5F7] px-3 text-center text-base font-semibold tabular-nums text-[#141518] focus:border-[#141518]/30 focus:bg-white sm:text-sm"
                  />

                  <button
                    type="button"
                    aria-label={t.playlists.increaseLectures}
                    disabled={loading || lectureCount >= 100}
                    onClick={() =>
                      setLectureCount((prev) => Math.min(100, prev + 1))
                    }
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-black/[0.08] bg-[#F4F5F7] text-[#141518] transition-colors hover:bg-[#E9EBEE] disabled:opacity-40"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div>
                <span className="block text-xs font-medium text-[#666A73]">
                  {t.playlists.unitPrefixLabel}
                </span>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {UNIT_PRESETS.map((preset) => {
                    const active = unitPrefix === preset;
                    return (
                      <button
                        key={preset}
                        type="button"
                        disabled={loading}
                        onClick={() => setUnitPrefix(preset)}
                        className={cn(
                          'rounded-full px-3 py-1.5 text-xs font-medium transition-colors',
                          active
                            ? 'bg-[#141518] text-white'
                            : 'border border-black/[0.06] bg-[#F4F5F7] text-[#666A73] hover:bg-[#E9EBEE] hover:text-[#141518]',
                        )}
                      >
                        {preset}
                      </button>
                    );
                  })}
                </div>
                <p
                  dir="auto"
                  className="mt-2.5 rounded-xl border border-black/[0.06] bg-[#F7F8FA] px-3 py-2 text-xs text-[#666A73]"
                >
                  <span className="font-semibold text-[#141518]">
                    {t.playlists.previewLabel}:{' '}
                  </span>
                  <span>{previewText}</span>
                </p>
              </div>
            </div>
          )}

          {notice ? (
            <p
              role="status"
              className="rounded-xl border border-black/[0.08] bg-[#DDF867]/45 px-3.5 py-2.5 text-xs font-medium text-[#141518]"
            >
              {notice}
            </p>
          ) : null}

          {error ? (
            <p
              role="alert"
              className="rounded-xl border border-[#EF5A5A]/25 bg-[#EF5A5A]/10 px-3.5 py-2.5 text-xs font-medium text-[#B91C1C]"
            >
              {error}
            </p>
          ) : null}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="masar-btn-secondary h-10 px-4 py-2"
            >
              {t.playlists.cancel}
            </button>

            <button
              type="submit"
              disabled={
                loading ||
                (mode === 'youtube' ? !url.trim() : !subjectName.trim())
              }
              className="masar-btn-primary h-10 px-5 py-2"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>
                    {mode === 'custom'
                      ? t.playlists.creatingSubject
                      : t.playlists.importing}
                  </span>
                </>
              ) : (
                <span>
                  {mode === 'custom'
                    ? t.playlists.createSubjectSubmit
                    : t.playlists.importSubmit}
                </span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
