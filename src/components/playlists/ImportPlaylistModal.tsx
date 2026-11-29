'use client';

import { useEffect, useRef, useState } from 'react';
import { Link2, Loader2, X } from 'lucide-react';
import type {
  ImportYouTubeResponse,
  YouTubeImportErrorCode,
} from '@/app/api/youtube/import/route';
import { db, type VideoItem } from '@/lib/db';
import { useTranslation } from '@/lib/i18n';
import { useDialogFocus } from '@/lib/useDialogFocus';
import { parseYouTubeUrl } from '@/lib/youtube';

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
  const { t } = useTranslation();
  const dialogRef = useRef<HTMLDivElement>(null);
  const [url, setUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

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

  const handleSubmit = async (event: React.FormEvent) => {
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
              <Link2 className="h-4 w-4" aria-hidden="true" />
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

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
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
              disabled={loading || !url.trim()}
              className="masar-btn-primary h-10 px-5 py-2"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>{t.playlists.importing}</span>
                </>
              ) : (
                <span>{t.playlists.importSubmit}</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
