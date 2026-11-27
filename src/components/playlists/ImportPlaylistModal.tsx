'use client';

import { useEffect, useState } from 'react';
import { Loader2, Link2, X } from 'lucide-react';
import type { ImportYouTubeResponse } from '@/app/api/youtube/import/route';
import { db, type VideoItem } from '@/lib/db';
import { useTranslation } from '@/lib/i18n';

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
  const [url, setUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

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

    setLoading(true);
    setError(null);

    try {
      const response = await fetch('/api/youtube/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: trimmed }),
      });

      const payload = (await response.json()) as
        | ImportYouTubeResponse
        | { error?: string };

      if (!response.ok || !('playlist' in payload)) {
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
      onClose();
    } catch {
      setError(t.playlists.importErrorFallback);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-playlist-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !loading) onClose();
      }}
    >
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-50 text-teal-600 dark:bg-teal-950/60 dark:text-teal-400">
              <Link2 className="h-4 w-4" aria-hidden="true" />
            </div>
            <h2
              id="import-playlist-title"
              className="text-lg font-semibold text-slate-900 dark:text-slate-50"
            >
              {t.playlists.importButton}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            aria-label={t.playlists.cancel}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="youtube-url-input"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300"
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
              onChange={(e) => setUrl(e.target.value)}
              placeholder={t.playlists.urlPlaceholder}
              disabled={loading}
              className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          {error ? (
            <p
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300"
            >
              {error}
            </p>
          ) : null}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {t.playlists.cancel}
            </button>

            <button
              type="submit"
              disabled={loading || !url.trim()}
              className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-4 py-2 text-sm font-medium text-white shadow-xs transition-colors hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-60"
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
