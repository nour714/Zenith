'use client';

import { useMemo } from 'react';
import Image from 'next/image';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckSquare,
  Circle,
  FilePlus2,
  ListVideo,
  Plus,
} from 'lucide-react';
import type { NavTab } from '@/components/layout/Sidebar';
import { ProgressRing } from '@/components/playlists/ProgressRing';
import { db, type TaskPriority, type VideoItem } from '@/lib/db';
import { useTranslation } from '@/lib/i18n';
import { cn } from '@/lib/utils';

interface HomeDashboardProps {
  onNavigate: (tab: NavTab) => void;
  onOpenImport: () => void;
  onOpenPlaylist: (playlistId: string) => void;
  onOpenNote: (noteId: string) => void;
  onQuickNote: () => void;
  onQuickTask: () => void;
}

const SEGMENT_COUNT = 24;

const PRIORITY_RANK: Record<TaskPriority, number> = {
  high: 0,
  medium: 1,
  low: 2,
};

function stripMarkdownPreview(raw: string): string {
  return raw
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/[*_`~>-]/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

async function markTaskDoneInDb(taskId: string) {
  await db.tasks.update(taskId, {
    status: 'done',
    updatedAt: Date.now(),
  });
}

export function HomeDashboard({
  onNavigate,
  onOpenImport,
  onOpenPlaylist,
  onOpenNote,
  onQuickNote,
  onQuickTask,
}: HomeDashboardProps) {
  const { t, lang, isRtl, hydrated } = useTranslation();

  const playlists = useLiveQuery(
    () => db.playlists.orderBy('updatedAt').reverse().toArray(),
    [],
  );
  const videos = useLiveQuery(() => db.videos.toArray(), []);
  const notes = useLiveQuery(
    () => db.notes.orderBy('updatedAt').reverse().toArray(),
    [],
  );
  const tasks = useLiveQuery(
    () => db.tasks.orderBy('updatedAt').reverse().toArray(),
    [],
  );

  const formattedDate = useMemo(() => {
    if (!hydrated) return '';
    return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG' : 'en-US', {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
    }).format(new Date());
  }, [lang, hydrated]);

  const videosByPlaylist = useMemo(() => {
    const map = new Map<string, VideoItem[]>();
    for (const video of videos ?? []) {
      const list = map.get(video.playlistId) ?? [];
      list.push(video);
      map.set(video.playlistId, list);
    }
    return map;
  }, [videos]);

  const stats = useMemo(() => {
    const allVideos = videos ?? [];
    const totalVideos = allVideos.length;
    const completedVideos = allVideos.filter((v) => v.completed).length;
    const overallPct =
      totalVideos > 0 ? Math.round((completedVideos / totalVideos) * 100) : 0;
    const filledSegments = Math.round((overallPct / 100) * SEGMENT_COUNT);

    let activePlaylists = 0;
    for (const playlist of playlists ?? []) {
      const pVideos = videosByPlaylist.get(playlist.id) ?? [];
      const done = pVideos.filter((v) => v.completed).length;
      if (pVideos.length === 0 || done < pVideos.length) {
        activePlaylists += 1;
      }
    }

    const totalNotes = (notes ?? []).length;
    const pendingTasks = (tasks ?? []).filter(
      (task) => task.status !== 'done',
    ).length;

    return {
      totalVideos,
      completedVideos,
      overallPct,
      filledSegments,
      activePlaylists,
      totalNotes,
      pendingTasks,
    };
  }, [playlists, videos, notes, tasks, videosByPlaylist]);

  const recentPlaylists = useMemo(() => {
    const list = playlists ?? [];
    return [...list]
      .sort((a, b) => {
        const aVideos = videosByPlaylist.get(a.id) ?? [];
        const bVideos = videosByPlaylist.get(b.id) ?? [];
        const aDone =
          aVideos.length > 0 && aVideos.every((v) => v.completed) ? 1 : 0;
        const bDone =
          bVideos.length > 0 && bVideos.every((v) => v.completed) ? 1 : 0;
        if (aDone !== bDone) return aDone - bDone;
        return b.updatedAt - a.updatedAt;
      })
      .slice(0, 3);
  }, [playlists, videosByPlaylist]);

  const attentionTasks = useMemo(() => {
    return (tasks ?? [])
      .filter((task) => task.status !== 'done')
      .sort((a, b) => {
        const priDiff = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
        if (priDiff !== 0) return priDiff;
        if (a.dueDate && b.dueDate) return a.dueDate.localeCompare(b.dueDate);
        if (a.dueDate) return -1;
        if (b.dueDate) return 1;
        return b.updatedAt - a.updatedAt;
      })
      .slice(0, 4);
  }, [tasks]);

  const recentNotes = useMemo(() => (notes ?? []).slice(0, 3), [notes]);

  const ViewAllArrow = isRtl ? ArrowLeft : ArrowRight;

  return (
    <div className="mx-auto w-full max-w-6xl space-y-5">
      {/* Row 1: Greeting & Quick Actions Strip */}
      <section className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-bold text-[#141518] sm:text-xl">
            {t.home.greeting}
          </h2>
          {formattedDate ? (
            <p className="mt-0.5 text-xs font-medium text-[#666A73]">
              {formattedDate}
            </p>
          ) : null}
        </div>

        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
          <button
            type="button"
            onClick={onOpenImport}
            className="masar-btn-primary col-span-2 min-h-[44px] w-full px-4 py-2 text-xs sm:w-auto sm:text-sm"
          >
            <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{t.home.quickImport}</span>
          </button>

          <button
            type="button"
            onClick={onQuickNote}
            className="masar-btn-secondary min-h-[44px] w-full px-3 py-2 text-xs sm:w-auto sm:px-4"
          >
            <FilePlus2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">{t.home.quickNote}</span>
          </button>

          <button
            type="button"
            onClick={onQuickTask}
            className="masar-btn-secondary min-h-[44px] w-full px-3 py-2 text-xs sm:w-auto sm:px-4"
          >
            <CheckSquare className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">{t.home.quickTask}</span>
          </button>
        </div>
      </section>

      {/* Row 2: Hero Progress Overview Card */}
      <section className="masar-card p-4 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="masar-section-label">{t.home.heroTitle}</p>
            <div className="mt-2 flex flex-wrap items-baseline gap-2">
              <span className="text-4xl font-bold tracking-tight tabular-nums text-[#141518] sm:text-5xl">
                {stats.completedVideos}
              </span>
              <span className="text-base font-semibold tabular-nums text-[#666A73] sm:text-lg">
                / {stats.totalVideos}
              </span>
              <span className="text-xs font-medium text-[#666A73]">
                {t.home.videosCompleted}
              </span>
            </div>
          </div>

          <span className="inline-flex items-center rounded-full bg-[#DDF867] px-3.5 py-1.5 text-sm font-bold tabular-nums text-[#141518]">
            {stats.overallPct}%
          </span>
        </div>

        {/* 24-unit segmented progress bar */}
        <div
          role="progressbar"
          aria-label={t.home.heroTitle}
          aria-valuenow={stats.overallPct}
          aria-valuemin={0}
          aria-valuemax={100}
          className="mt-5 grid grid-cols-24 gap-1 sm:gap-1.5"
        >
          {Array.from({ length: SEGMENT_COUNT }, (_, idx) => {
            const filled = idx < stats.filledSegments;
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

        {/* Bottom clickable stat chips */}
        <div className="mt-5 grid grid-cols-3 gap-2 border-t border-black/[0.06] pt-4 sm:flex sm:flex-wrap sm:items-center">
          <button
            type="button"
            onClick={() => onNavigate('playlists')}
            className="inline-flex min-h-[44px] flex-col items-center justify-center gap-1 rounded-2xl bg-[#F4F5F7] px-2 py-2 text-center text-xs font-medium text-[#141518] transition-colors hover:bg-[#E9EBEE] sm:flex-row sm:gap-2 sm:rounded-full sm:px-3.5 sm:text-start"
          >
            <span className="inline-flex items-center gap-1.5">
              <ListVideo
                className="h-3.5 w-3.5 shrink-0 text-[#666A73]"
                aria-hidden="true"
              />
              <span className="font-bold tabular-nums">
                {stats.activePlaylists}
              </span>
            </span>
            <span className="truncate text-[#666A73]">
              {t.home.activePlaylists}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('notes')}
            className="inline-flex min-h-[44px] flex-col items-center justify-center gap-1 rounded-2xl bg-[#F4F5F7] px-2 py-2 text-center text-xs font-medium text-[#141518] transition-colors hover:bg-[#E9EBEE] sm:flex-row sm:gap-2 sm:rounded-full sm:px-3.5 sm:text-start"
          >
            <span className="inline-flex items-center gap-1.5">
              <BookOpen
                className="h-3.5 w-3.5 shrink-0 text-[#666A73]"
                aria-hidden="true"
              />
              <span className="font-bold tabular-nums">{stats.totalNotes}</span>
            </span>
            <span className="truncate text-[#666A73]">
              {t.home.totalNotes}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('tasks')}
            className="inline-flex min-h-[44px] flex-col items-center justify-center gap-1 rounded-2xl bg-[#F4F5F7] px-2 py-2 text-center text-xs font-medium text-[#141518] transition-colors hover:bg-[#E9EBEE] sm:flex-row sm:gap-2 sm:rounded-full sm:px-3.5 sm:text-start"
          >
            <span className="inline-flex items-center gap-1.5">
              <CheckSquare
                className="h-3.5 w-3.5 shrink-0 text-[#666A73]"
                aria-hidden="true"
              />
              <span className="font-bold tabular-nums">
                {stats.pendingTasks}
              </span>
            </span>
            <span className="truncate text-[#666A73]">
              {t.home.pendingTasks}
            </span>
          </button>
        </div>
      </section>

      {/* Row 3: 2-Column Bento Grid */}
      <div className="grid grid-cols-1 gap-4 sm:gap-5 lg:grid-cols-12">
        {/* Start Column: Continue Learning */}
        <section className="masar-card flex flex-col justify-between p-4 sm:p-6 lg:col-span-7">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-semibold text-[#141518]">
                {t.home.continueLearning}
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('playlists')}
                className="inline-flex min-h-[44px] items-center gap-1 rounded-full px-2.5 text-xs font-semibold text-[#666A73] transition-colors hover:bg-[#F4F5F7] hover:text-[#141518]"
              >
                <span>{t.home.viewAll}</span>
                <ViewAllArrow className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            {recentPlaylists.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-10 text-center">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#F4F5F7] text-[#141518]">
                  <ListVideo className="h-5 w-5" aria-hidden="true" />
                </div>
                <p className="mt-3 max-w-xs text-xs leading-relaxed text-[#666A73]">
                  {t.home.emptyPlaylists}
                </p>
                <button
                  type="button"
                  onClick={onOpenImport}
                  className="masar-btn-primary mt-4 min-h-[44px] px-5 py-2.5 text-xs sm:text-sm"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>{t.home.importFirst}</span>
                </button>
              </div>
            ) : (
              <div className="mt-3 space-y-2.5">
                {recentPlaylists.map((playlist) => {
                  const isCustom = playlist.kind === 'custom';
                  const pVideos = videosByPlaylist.get(playlist.id) ?? [];
                  const done = pVideos.filter((v) => v.completed).length;
                  const total = pVideos.length;
                  const pct = total > 0 ? Math.round((done / total) * 100) : 0;

                  return (
                    <button
                      key={playlist.id}
                      type="button"
                      onClick={() => onOpenPlaylist(playlist.id)}
                      className="flex w-full items-center justify-between gap-2.5 rounded-2xl border border-black/[0.06] bg-[#F7F8FA]/70 p-2.5 text-start transition-all hover:bg-white hover:shadow-masar-card-hover sm:gap-3 sm:p-3"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:gap-3">
                        {isCustom ? (
                          <div className="flex h-11 w-16 shrink-0 items-center justify-center rounded-xl bg-[#141518] text-[#DDF867] sm:h-12 sm:w-20">
                            <BookOpen className="h-5 w-5" aria-hidden="true" />
                          </div>
                        ) : playlist.thumbnailUrl ? (
                          <div className="relative h-11 w-16 shrink-0 overflow-hidden rounded-xl bg-[#E9EBEE] sm:h-12 sm:w-20">
                            <Image
                              src={playlist.thumbnailUrl}
                              alt=""
                              fill
                              unoptimized
                              className="object-cover"
                            />
                          </div>
                        ) : (
                          <div className="flex h-11 w-16 shrink-0 items-center justify-center rounded-xl bg-[#E9EBEE] text-[#62666F] sm:h-12 sm:w-20">
                            <ListVideo className="h-5 w-5" aria-hidden="true" />
                          </div>
                        )}

                        <div className="min-w-0 flex-1">
                          <p
                            dir="auto"
                            className="truncate text-sm font-semibold text-[#141518]"
                          >
                            {playlist.title}
                          </p>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5">
                            <span className="inline-flex rounded-full bg-[#E9EBEE] px-2.5 py-0.5 text-xs font-semibold tabular-nums text-[#141518]">
                              {done} / {total}{' '}
                              {isCustom
                                ? t.playlists.lecturesUnit
                                : t.playlists.videosCount}
                            </span>
                            {isCustom ? (
                              <span className="inline-flex rounded-full border border-black/[0.06] bg-white px-2 py-0.5 text-[11px] font-medium text-[#666A73]">
                                {t.playlists.subjectBadge}
                              </span>
                            ) : null}
                          </div>
                        </div>
                      </div>

                      <ProgressRing
                        percentage={pct}
                        size={44}
                        strokeWidth={4}
                      />
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* End Column: Needs Attention + Recent Notes */}
        <div className="space-y-4 sm:space-y-5 lg:col-span-5">
          {/* Card A: Needs Your Attention */}
          <section className="masar-card p-4 sm:p-6">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h3 className="text-base font-semibold text-[#141518]">
                  {t.home.needsAttention}
                </h3>
                <span className="rounded-full bg-[#DDF867] px-2.5 py-0.5 text-xs font-bold tabular-nums text-[#141518]">
                  {stats.pendingTasks}
                </span>
              </div>

              <button
                type="button"
                onClick={() => onNavigate('tasks')}
                className="inline-flex min-h-[44px] items-center gap-1 rounded-full px-2.5 text-xs font-semibold text-[#666A73] transition-colors hover:bg-[#F4F5F7] hover:text-[#141518]"
              >
                <span>{t.home.viewAll}</span>
                <ViewAllArrow className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            {attentionTasks.length === 0 ? (
              <p className="py-6 text-center text-xs font-medium text-[#666A73]">
                {t.home.emptyTasks}
              </p>
            ) : (
              <ul className="mt-3 space-y-1.5">
                {attentionTasks.map((task) => (
                  <li
                    key={task.id}
                    className="flex items-center gap-2 rounded-xl border border-black/[0.05] bg-[#F7F8FA]/60 px-2 py-1.5 transition-colors hover:bg-[#F4F5F7]"
                  >
                    <button
                      type="button"
                      onClick={() => void markTaskDoneInDb(task.id)}
                      aria-label={`${t.home.markDone}: ${task.title}`}
                      title={t.home.markDone}
                      className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full text-[#62666F] transition-colors hover:text-[#141518]"
                    >
                      <Circle className="h-4.5 w-4.5" aria-hidden="true" />
                    </button>

                    <div className="min-w-0 flex-1 py-1">
                      <div className="flex items-center gap-2">
                        {task.priority === 'high' ? (
                          <span
                            className="h-2 w-2 shrink-0 rounded-full bg-[#EF5A5A]"
                            aria-hidden="true"
                          />
                        ) : null}
                        <p
                          dir="auto"
                          className="truncate text-sm font-medium text-[#141518]"
                        >
                          {task.title}
                        </p>
                      </div>
                      {task.dueDate ? (
                        <p className="mt-0.5 text-xs tabular-nums text-[#666A73]">
                          {task.dueDate}
                        </p>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Card B: Recent Notes */}
          <section className="masar-card p-4 sm:p-6">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-semibold text-[#141518]">
                {t.home.recentNotes}
              </h3>

              <button
                type="button"
                onClick={() => onNavigate('notes')}
                className="inline-flex min-h-[44px] items-center gap-1 rounded-full px-2.5 text-xs font-semibold text-[#666A73] transition-colors hover:bg-[#F4F5F7] hover:text-[#141518]"
              >
                <span>{t.home.viewAll}</span>
                <ViewAllArrow className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            {recentNotes.length === 0 ? (
              <div className="flex flex-col items-center py-6 text-center">
                <p className="text-xs font-medium text-[#666A73]">
                  {t.home.emptyNotes}
                </p>
                <button
                  type="button"
                  onClick={onQuickNote}
                  className="masar-btn-secondary mt-3 min-h-[44px] px-4 py-2 text-xs"
                >
                  <FilePlus2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t.home.newNote}</span>
                </button>
              </div>
            ) : (
              <div className="mt-3 space-y-2">
                {recentNotes.map((note) => {
                  const preview = stripMarkdownPreview(note.content);
                  return (
                    <button
                      key={note.id}
                      type="button"
                      onClick={() => onOpenNote(note.id)}
                      className="flex w-full flex-col rounded-xl border border-black/[0.05] bg-[#F7F8FA]/60 px-3.5 py-2.5 text-start transition-colors hover:bg-[#F4F5F7]"
                    >
                      <span
                        dir="auto"
                        className="truncate text-sm font-semibold text-[#141518]"
                      >
                        {note.title || t.notes.untitledNote}
                      </span>
                      <span
                        dir="auto"
                        className="mt-0.5 truncate text-xs text-[#666A73]"
                      >
                        {preview || t.notes.contentPlaceholder}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
