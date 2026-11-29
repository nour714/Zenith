'use client';

import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { CheckSquare, Plus, Search, X } from 'lucide-react';
import { TaskItem } from '@/components/tasks/TaskItem';
import { MasarSelect } from '@/components/ui/MasarSelect';
import {
  db,
  type TaskItem as TaskRecord,
  type TaskPriority,
  type TaskStatus,
} from '@/lib/db';
import { useTranslation } from '@/lib/i18n';
import { scheduleNextTaskReminder } from '@/lib/notifications';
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
  reminderAt?: string;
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
    reminderAt: input.reminderAt,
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
  const [reminderAt, setReminderAt] = useState('');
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
      reminderAt: reminderAt ? new Date(reminderAt).toISOString() : undefined,
      playlistId: playlistId || undefined,
    });
    void scheduleNextTaskReminder();

    setTitle('');
    setDescription('');
    setDueDate('');
    setReminderAt('');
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
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-[#666A73] transition-colors hover:bg-[#F4F5F7] hover:text-[#141518] sm:h-8 sm:w-8 sm:min-h-8 sm:min-w-8"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <form onSubmit={handleAddTask} className="mt-3.5 space-y-3">
            <div className="grid gap-2.5 md:grid-cols-12 md:items-end">
              <input
                type="text"
                required
                autoFocus
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={t.tasks.titlePlaceholder}
                className="w-full rounded-xl border border-black/[0.06] bg-[#F4F5F7] px-3.5 py-2.5 text-base text-[#141518] placeholder:text-[#62666F] focus:border-black/15 focus:bg-white sm:text-sm md:col-span-5"
              />

              <MasarSelect
                ariaLabel={t.tasks.priorityLabel}
                value={priority}
                onChange={(val) => setPriority(val as TaskPriority)}
                options={[
                  { value: 'low', label: t.tasks.priority.low },
                  { value: 'medium', label: t.tasks.priority.medium },
                  { value: 'high', label: t.tasks.priority.high },
                ]}
                className="md:col-span-2"
                triggerClassName="font-medium"
              />

              <div className="flex flex-col gap-1 md:col-span-2">
                <label
                  htmlFor="new-task-due-date"
                  className="px-1 text-xs font-medium text-[#666A73] md:sr-only"
                >
                  {t.tasks.dueDateLabel}
                </label>
                <input
                  id="new-task-due-date"
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-black/[0.06] bg-[#F4F5F7] px-3.5 py-2.5 text-start text-base tabular-nums text-[#141518] focus:border-black/15 focus:bg-white sm:min-h-[42px] sm:text-sm"
                />
              </div>

              <MasarSelect
                ariaLabel={t.tasks.linkedPlaylist}
                value={playlistId}
                onChange={setPlaylistId}
                options={[
                  {
                    value: '',
                    label: `${t.tasks.linkedPlaylist}: ${t.tasks.noPlaylist}`,
                  },
                  ...(playlists ?? []).map((playlist) => ({
                    value: playlist.id,
                    label: playlist.title,
                  })),
                ]}
                className="md:col-span-3"
              />
            </div>

            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-end">
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={t.tasks.descriptionPlaceholder}
                className="min-w-0 flex-1 rounded-xl border border-black/[0.06] bg-[#F4F5F7] px-3.5 py-2.5 text-base text-[#141518] placeholder:text-[#62666F] focus:border-black/15 focus:bg-white sm:text-sm"
              />

              <div className="flex flex-col gap-1 sm:w-52">
                <label
                  htmlFor="new-task-reminder"
                  className="px-1 text-xs font-medium text-[#666A73] md:sr-only"
                >
                  {t.tasks.reminderLabel}
                </label>
                <input
                  id="new-task-reminder"
                  type="datetime-local"
                  title={t.tasks.reminderLabel}
                  value={reminderAt}
                  onChange={(e) => setReminderAt(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-black/[0.06] bg-[#F4F5F7] px-3.5 py-2.5 text-start text-base tabular-nums text-[#141518] focus:border-black/15 focus:bg-white sm:min-h-[42px] sm:text-xs"
                />
              </div>

              <button
                type="submit"
                disabled={!hasTitle}
                className={cn(
                  'inline-flex shrink-0 items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-medium transition-colors',
                  hasTitle
                    ? 'bg-[#141518] text-white shadow-masar-pill hover:bg-[#23252A]'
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
              className="pointer-events-none absolute top-1/2 start-3.5 h-4 w-4 -translate-y-1/2 text-[#62666F]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.tasks.searchPlaceholder}
              className="w-full rounded-2xl border border-black/[0.06] bg-white py-2.5 ps-10 pe-4 text-base text-[#141518] shadow-masar-card placeholder:text-[#62666F] focus:border-black/15 sm:text-sm"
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

            <MasarSelect
              ariaLabel={t.tasks.priorityLabel}
              variant="pill"
              value={priorityFilter}
              onChange={(val) => setPriorityFilter(val as TaskPriority | 'all')}
              options={[
                { value: 'all', label: t.tasks.allPriorities },
                { value: 'high', label: t.tasks.priority.high },
                { value: 'medium', label: t.tasks.priority.medium },
                { value: 'low', label: t.tasks.priority.low },
              ]}
              className="min-w-[124px]"
            />

            <MasarSelect
              ariaLabel={t.tasks.sortBy}
              variant="pill"
              align="end"
              value={sortBy}
              onChange={(val) => setSortBy(val as SortOption)}
              options={[
                { value: 'recent', label: t.tasks.sortRecent },
                { value: 'priority', label: t.tasks.sortPriority },
                { value: 'dueDate', label: t.tasks.sortDueDate },
              ]}
              className="min-w-[116px]"
            />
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
            'grid grid-cols-1 gap-4',
            columnsToRender.length === 3 && 'lg:grid-cols-3',
          )}
        >
          {columnsToRender.map((colStatus) => {
            const colTasks = tasksByStatus[colStatus];
            return (
              <section
                key={colStatus}
                className="flex flex-col gap-3 rounded-2xl border border-black/[0.06] bg-white/75 p-4 shadow-masar-card"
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
                  <p className="py-8 text-center text-xs text-[#62666F]">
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
