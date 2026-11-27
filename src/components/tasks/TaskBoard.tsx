'use client';

import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { CheckSquare, Plus, Search } from 'lucide-react';
import { TaskItem } from '@/components/tasks/TaskItem';
import {
  db,
  type TaskItem as TaskRecord,
  type TaskPriority,
  type TaskStatus,
} from '@/lib/db';
import { useTranslation } from '@/lib/i18n';
import { cn } from '@/lib/utils';

type SortOption = 'recent' | 'priority' | 'dueDate';

const PRIORITY_RANK: Record<TaskPriority, number> = {
  high: 0,
  medium: 1,
  low: 2,
};

async function createTaskInDb(input: {
  title: string;
  description?: string;
  priority: TaskPriority;
  dueDate?: string;
  playlistId?: string;
}) {
  const now = Date.now();
  await db.tasks.add({
    id: crypto.randomUUID(),
    title: input.title,
    description: input.description,
    status: 'todo',
    priority: input.priority,
    dueDate: input.dueDate,
    playlistId: input.playlistId,
    createdAt: now,
    updatedAt: now,
  });
}

export function TaskBoard() {
  const { t } = useTranslation();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [dueDate, setDueDate] = useState('');
  const [playlistId, setPlaylistId] = useState('');

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<TaskStatus | 'all'>('all');
  const [priorityFilter, setPriorityFilter] = useState<TaskPriority | 'all'>(
    'all',
  );
  const [sortBy, setSortBy] = useState<SortOption>('recent');

  const tasks = useLiveQuery(
    () => db.tasks.orderBy('updatedAt').reverse().toArray(),
    [],
  );
  const playlists = useLiveQuery(
    () => db.playlists.orderBy('updatedAt').reverse().toArray(),
    [],
  );

  const visibleTasks = useMemo(() => {
    const query = search.trim().toLowerCase();
    const filtered = (tasks ?? []).filter((task) => {
      if (statusFilter !== 'all' && task.status !== statusFilter) return false;
      if (priorityFilter !== 'all' && task.priority !== priorityFilter) {
        return false;
      }
      if (!query) return true;
      return (
        task.title.toLowerCase().includes(query) ||
        (task.description?.toLowerCase().includes(query) ?? false)
      );
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === 'priority') {
        return PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
      }
      if (sortBy === 'dueDate') {
        if (!a.dueDate && !b.dueDate) return b.updatedAt - a.updatedAt;
        if (!a.dueDate) return 1;
        if (!b.dueDate) return -1;
        return a.dueDate.localeCompare(b.dueDate);
      }
      return b.updatedAt - a.updatedAt;
    });
  }, [tasks, search, statusFilter, priorityFilter, sortBy]);

  const tasksByStatus = useMemo(() => {
    const grouped: Record<TaskStatus, TaskRecord[]> = {
      todo: [],
      in_progress: [],
      done: [],
    };
    for (const task of visibleTasks) {
      grouped[task.status].push(task);
    }
    return grouped;
  }, [visibleTasks]);

  const handleAddTask = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) return;

    await createTaskInDb({
      title: trimmed,
      description: description.trim() || undefined,
      priority,
      dueDate: dueDate || undefined,
      playlistId: playlistId || undefined,
    });

    setTitle('');
    setDescription('');
    setDueDate('');
  };

  const columnsToRender: TaskStatus[] =
    statusFilter === 'all' ? ['todo', 'in_progress', 'done'] : [statusFilter];

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      {/* Header + Quick Add Form */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-slate-50">
            {t.tasks.title}
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {t.tasks.subtitle}
          </p>
        </div>

        <form onSubmit={handleAddTask} className="mt-4 space-y-3">
          <div className="grid gap-3 md:grid-cols-12">
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t.tasks.titlePlaceholder}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 md:col-span-5"
            />

            <select
              aria-label={t.tasks.priorityLabel}
              value={priority}
              onChange={(e) => setPriority(e.target.value as TaskPriority)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-medium text-slate-800 focus:border-teal-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 md:col-span-2"
            >
              <option value="low">{t.tasks.priority.low}</option>
              <option value="medium">{t.tasks.priority.medium}</option>
              <option value="high">{t.tasks.priority.high}</option>
            </select>

            <input
              type="date"
              aria-label={t.tasks.dueDateLabel}
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs text-slate-800 focus:border-teal-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 md:col-span-2"
            />

            <select
              aria-label={t.tasks.linkedPlaylist}
              value={playlistId}
              onChange={(e) => setPlaylistId(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs text-slate-800 focus:border-teal-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 md:col-span-3"
            >
              <option value="">
                {t.tasks.linkedPlaylist}: {t.tasks.noPlaylist}
              </option>
              {(playlists ?? []).map((playlist) => (
                <option key={playlist.id} value={playlist.id}>
                  {playlist.title}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row">
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={t.tasks.descriptionPlaceholder}
              className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-teal-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />

            <button
              type="submit"
              disabled={!title.trim()}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2 text-xs font-medium text-white shadow-xs transition-colors hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>{t.tasks.addTask}</span>
            </button>
          </div>
        </form>
      </section>

      {/* Filter & Sort toolbar */}
      {(tasks?.length ?? 0) > 0 ? (
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 start-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.tasks.searchPlaceholder}
              className="w-full rounded-xl border border-slate-200 bg-white py-2 ps-10 pe-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-500 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
              {(
                [
                  ['all', t.tasks.allStatuses],
                  ['todo', t.tasks.status.todo],
                  ['in_progress', t.tasks.status.in_progress],
                  ['done', t.tasks.status.done],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setStatusFilter(value)}
                  className={cn(
                    'rounded-lg px-2.5 py-1 text-xs font-medium transition-colors',
                    statusFilter === value
                      ? 'bg-teal-600 text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-slate-50',
                  )}
                >
                  {label}
                </button>
              ))}
            </div>

            <select
              aria-label={t.tasks.priorityLabel}
              value={priorityFilter}
              onChange={(e) =>
                setPriorityFilter(e.target.value as TaskPriority | 'all')
              }
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
            >
              <option value="all">{t.tasks.allPriorities}</option>
              <option value="high">{t.tasks.priority.high}</option>
              <option value="medium">{t.tasks.priority.medium}</option>
              <option value="low">{t.tasks.priority.low}</option>
            </select>

            <select
              aria-label={t.tasks.sortBy}
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
            >
              <option value="recent">{t.tasks.sortRecent}</option>
              <option value="priority">{t.tasks.sortPriority}</option>
              <option value="dueDate">{t.tasks.sortDueDate}</option>
            </select>
          </div>
        </div>
      ) : null}

      {/* Board / Empty state */}
      {tasks === undefined ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
          {t.common.loading}
        </div>
      ) : tasks.length === 0 ? (
        <div className="flex flex-col items-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center dark:border-slate-700 dark:bg-slate-900">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-50 text-teal-600 dark:bg-teal-950/60 dark:text-teal-400">
            <CheckSquare className="h-6 w-6" aria-hidden="true" />
          </div>
          <h3 className="mt-4 text-base font-semibold text-slate-900 dark:text-slate-50">
            {t.tasks.emptyTitle}
          </h3>
          <p className="mt-1.5 max-w-md text-sm text-slate-600 dark:text-slate-400">
            {t.tasks.emptyDescription}
          </p>
        </div>
      ) : (
        <div
          className={cn(
            'grid gap-4',
            columnsToRender.length === 3 ? 'lg:grid-cols-3' : 'grid-cols-1',
          )}
        >
          {columnsToRender.map((colStatus) => {
            const colTasks = tasksByStatus[colStatus];
            return (
              <section
                key={colStatus}
                className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-slate-100/60 p-3.5 dark:border-slate-800 dark:bg-slate-900/50"
              >
                <header className="flex items-center justify-between px-1">
                  <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                    {t.tasks.status[colStatus]}
                  </h3>
                  <span className="rounded-full bg-white px-2 py-0.5 text-xs font-semibold tabular-nums text-slate-600 shadow-2xs dark:bg-slate-800 dark:text-slate-300">
                    {colTasks.length}
                  </span>
                </header>

                <div className="space-y-2.5">
                  {colTasks.map((task) => (
                    <TaskItem
                      key={task.id}
                      task={task}
                      playlists={playlists ?? []}
                    />
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
