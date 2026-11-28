'use client';

import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { CheckSquare, ChevronDown, Plus, Search, X } from 'lucide-react';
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

interface TaskBoardProps {
  formOpen?: boolean;
  onOpenForm?: () => void;
  onCloseForm?: () => void;
  statusFilter?: TaskStatus | 'all';
  onStatusFilterChange?: (status: TaskStatus | 'all') => void;
  showStatusPills?: boolean;
}

const PRIORITY_RANK: Record<TaskPriority, number> = {
  high: 0,
  medium: 1,
  low: 2,
};

const COLUMN_DOT_STYLES: Record<TaskStatus, string> = {
  todo: 'bg-[#EF5A5A]',
  in_progress: 'bg-[#141518]/40',
  done: 'bg-emerald-500',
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

export function TaskBoard({
  formOpen: controlledFormOpen,
  onOpenForm,
  onCloseForm,
  statusFilter: controlledStatusFilter,
  onStatusFilterChange,
  showStatusPills = true,
}: TaskBoardProps) {
  const { t } = useTranslation();

  const [internalFormOpen, setInternalFormOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [dueDate, setDueDate] = useState('');
  const [playlistId, setPlaylistId] = useState('');

  const [search, setSearch] = useState('');
  const [internalStatusFilter, setInternalStatusFilter] = useState<
    TaskStatus | 'all'
  >('all');
  const [priorityFilter, setPriorityFilter] = useState<TaskPriority | 'all'>(
    'all',
  );
  const [sortBy, setSortBy] = useState<SortOption>('recent');

  const isFormOpen = controlledFormOpen ?? internalFormOpen;
  const openForm = onOpenForm ?? (() => setInternalFormOpen(true));
  const closeForm = onCloseForm ?? (() => setInternalFormOpen(false));

  const statusFilter = controlledStatusFilter ?? internalStatusFilter;
  const setStatusFilter = onStatusFilterChange ?? setInternalStatusFilter;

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
    closeForm();
  };

  const columnsToRender: TaskStatus[] =
    statusFilter === 'all' ? ['todo', 'in_progress', 'done'] : [statusFilter];
  const hasTitle = title.trim().length > 0;

  return (
    <div className="w-full space-y-4">
      {/* Collapsible Quick Add Form */}
      {isFormOpen ? (
        <section className="masar-card p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2">
            <p className="masar-section-label">{t.tasks.newTask}</p>
            <button
              type="button"
              onClick={closeForm}
              aria-label={t.tasks.cancelEdit}
              className="rounded-full p-1 text-[#666A73] transition-colors hover:bg-[#F4F5F7] hover:text-[#141518]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <form onSubmit={handleAddTask} className="mt-3.5 space-y-3">
            <div className="grid gap-2.5 md:grid-cols-12">
              <input
                type="text"
                required
                autoFocus
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={t.tasks.titlePlaceholder}
                className="rounded-xl border border-black/[0.06] bg-[#F4F5F7] px-3.5 py-2.5 text-sm text-[#141518] placeholder:text-[#9498A1] focus:border-black/15 focus:bg-white focus:outline-none md:col-span-5"
              />

              <div className="relative md:col-span-2">
                <select
                  aria-label={t.tasks.priorityLabel}
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as TaskPriority)}
                  className="w-full appearance-none rounded-xl border border-black/[0.06] bg-[#F4F5F7] py-2.5 ps-3.5 pe-9 text-start text-xs font-medium text-[#141518] focus:border-black/15 focus:bg-white focus:outline-none"
                >
                  <option value="low">{t.tasks.priority.low}</option>
                  <option value="medium">{t.tasks.priority.medium}</option>
                  <option value="high">{t.tasks.priority.high}</option>
                </select>
                <ChevronDown
                  className="pointer-events-none absolute top-1/2 end-3 h-4 w-4 -translate-y-1/2 text-[#666A73]"
                  aria-hidden="true"
                />
              </div>

              <input
                type="date"
                aria-label={t.tasks.dueDateLabel}
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="rounded-xl border border-black/[0.06] bg-[#F4F5F7] px-3.5 py-2.5 text-xs tabular-nums text-[#141518] focus:border-black/15 focus:bg-white focus:outline-none md:col-span-2"
              />

              <div className="relative md:col-span-3">
                <select
                  aria-label={t.tasks.linkedPlaylist}
                  value={playlistId}
                  onChange={(e) => setPlaylistId(e.target.value)}
                  className="w-full appearance-none rounded-xl border border-black/[0.06] bg-[#F4F5F7] py-2.5 ps-3.5 pe-9 text-start text-xs text-[#141518] focus:border-black/15 focus:bg-white focus:outline-none"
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
                <ChevronDown
                  className="pointer-events-none absolute top-1/2 end-3 h-4 w-4 -translate-y-1/2 text-[#666A73]"
                  aria-hidden="true"
                />
              </div>
            </div>

            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={t.tasks.descriptionPlaceholder}
                className="min-w-0 flex-1 rounded-xl border border-black/[0.06] bg-[#F4F5F7] px-3.5 py-2.5 text-xs text-[#141518] placeholder:text-[#9498A1] focus:border-black/15 focus:bg-white focus:outline-none"
              />

              <button
                type="submit"
                disabled={!hasTitle}
                className={cn(
                  'inline-flex shrink-0 items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-medium transition-all',
                  hasTitle
                    ? 'bg-[#141518] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_2px_8px_rgba(0,0,0,0.16)] hover:bg-[#23252A]'
                    : 'cursor-not-allowed bg-[#E4E6EA] text-[#666A73] shadow-none',
                )}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>{t.tasks.addTask}</span>
              </button>
            </div>
          </form>
        </section>
      ) : null}

      {/* Filter & Sort toolbar */}
      {(tasks?.length ?? 0) > 0 ? (
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 start-3.5 h-4 w-4 -translate-y-1/2 text-[#9498A1]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.tasks.searchPlaceholder}
              className="w-full rounded-2xl border border-black/[0.06] bg-white py-2.5 ps-10 pe-4 text-sm text-[#141518] shadow-[0_8px_24px_-12px_rgba(15,23,42,0.08)] placeholder:text-[#9498A1] focus:border-black/15 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {showStatusPills ? (
              <div className="masar-segmented-track">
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
                      statusFilter === value
                        ? 'masar-segmented-pill-active'
                        : 'masar-segmented-pill',
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
            ) : null}

            <div className="relative">
              <select
                aria-label={t.tasks.priorityLabel}
                value={priorityFilter}
                onChange={(e) =>
                  setPriorityFilter(e.target.value as TaskPriority | 'all')
                }
                className="appearance-none rounded-full border border-black/[0.08] bg-white py-2 ps-3.5 pe-9 text-start text-xs font-medium text-[#141518] shadow-xs focus:outline-none"
              >
                <option value="all">{t.tasks.allPriorities}</option>
                <option value="high">{t.tasks.priority.high}</option>
                <option value="medium">{t.tasks.priority.medium}</option>
                <option value="low">{t.tasks.priority.low}</option>
              </select>
              <ChevronDown
                className="pointer-events-none absolute top-1/2 end-3 h-3.5 w-3.5 -translate-y-1/2 text-[#666A73]"
                aria-hidden="true"
              />
            </div>

            <div className="relative">
              <select
                aria-label={t.tasks.sortBy}
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortOption)}
                className="appearance-none rounded-full border border-black/[0.08] bg-white py-2 ps-3.5 pe-9 text-start text-xs font-medium text-[#141518] shadow-xs focus:outline-none"
              >
                <option value="recent">{t.tasks.sortRecent}</option>
                <option value="priority">{t.tasks.sortPriority}</option>
                <option value="dueDate">{t.tasks.sortDueDate}</option>
              </select>
              <ChevronDown
                className="pointer-events-none absolute top-1/2 end-3 h-3.5 w-3.5 -translate-y-1/2 text-[#666A73]"
                aria-hidden="true"
              />
            </div>
          </div>
        </div>
      ) : null}

      {/* Board / Empty state */}
      {tasks === undefined ? (
        <div className="masar-card p-10 text-center text-sm text-[#666A73]">
          {t.common.loading}
        </div>
      ) : tasks.length === 0 ? (
        <div className="masar-card flex flex-col items-center px-6 py-16 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F4F5F7] text-[#141518]">
            <CheckSquare className="h-5 w-5" aria-hidden="true" />
          </div>
          <h3 className="mt-4 text-base font-semibold text-[#141518]">
            {t.tasks.emptyTitle}
          </h3>
          <p className="mt-1.5 max-w-md text-sm text-[#666A73]">
            {t.tasks.emptyDescription}
          </p>
          {!isFormOpen ? (
            <button
              type="button"
              onClick={openForm}
              className="masar-btn-primary mt-5 px-5 py-2.5 text-sm"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>{t.tasks.newTask}</span>
            </button>
          ) : null}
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
                className="flex flex-col gap-3 rounded-2xl border border-black/[0.06] bg-white/75 p-4 shadow-[0_8px_24px_-12px_rgba(15,23,42,0.06)]"
              >
                <header className="flex items-center justify-between px-1">
                  <div className="flex items-center gap-2">
                    <span
                      className={cn(
                        'h-2 w-2 rounded-full',
                        COLUMN_DOT_STYLES[colStatus],
                      )}
                      aria-hidden="true"
                    />
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-[#141518]">
                      {t.tasks.status[colStatus]}
                    </h3>
                  </div>
                  <span
                    className={cn(
                      'rounded-full px-2.5 py-0.5 text-xs font-semibold tabular-nums',
                      colStatus === 'todo' && colTasks.length > 0
                        ? 'bg-[#DDF867] text-[#141518]'
                        : 'bg-[#E9EBEE] text-[#666A73]',
                    )}
                  >
                    {colTasks.length}
                  </span>
                </header>

                {colTasks.length === 0 ? (
                  <p className="py-8 text-center text-xs text-[#9498A1]">
                    {t.tasks.emptyColumn}
                  </p>
                ) : (
                  <div className="space-y-3">
                    {colTasks.map((task) => (
                      <TaskItem
                        key={task.id}
                        task={task}
                        playlists={playlists ?? []}
                      />
                    ))}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
