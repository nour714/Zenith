'use client';

import { useState } from 'react';
import {
  Calendar,
  Check,
  CheckCircle2,
  Circle,
  Clock,
  ListVideo,
  Pencil,
  Trash2,
  X,
} from 'lucide-react';
import {
  db,
  type Playlist,
  type TaskItem as TaskRecord,
  type TaskPriority,
  type TaskStatus,
} from '@/lib/db';
import { useTranslation } from '@/lib/i18n';
import { cn } from '@/lib/utils';

interface TaskItemProps {
  task: TaskRecord;
  playlists: Playlist[];
}

const PRIORITY_STYLES: Record<TaskPriority, string> = {
  low: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
  medium: 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300',
  high: 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300',
};

const STATUS_NEXT: Record<TaskStatus, TaskStatus> = {
  todo: 'in_progress',
  in_progress: 'done',
  done: 'todo',
};

async function updateTaskInDb(id: string, patch: Partial<TaskRecord>) {
  await db.tasks.update(id, {
    ...patch,
    updatedAt: Date.now(),
  });
}

async function deleteTaskInDb(id: string) {
  await db.tasks.delete(id);
}

export function TaskItem({ task, playlists }: TaskItemProps) {
  const { t } = useTranslation();
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(task.title);
  const [description, setDescription] = useState(task.description ?? '');
  const [priority, setPriority] = useState<TaskPriority>(task.priority);
  const [dueDate, setDueDate] = useState(task.dueDate ?? '');
  const [playlistId, setPlaylistId] = useState(task.playlistId ?? '');

  const linkedPlaylist = playlists.find((p) => p.id === task.playlistId);

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) return;

    await updateTaskInDb(task.id, {
      title: trimmed,
      description: description.trim() || undefined,
      priority,
      dueDate: dueDate || undefined,
      playlistId: playlistId || undefined,
    });
    setEditing(false);
  };

  if (editing) {
    return (
      <form
        onSubmit={handleSave}
        className="space-y-2.5 rounded-xl border border-teal-500/40 bg-white p-3.5 shadow-xs dark:bg-slate-900"
      >
        <input
          type="text"
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={t.tasks.titlePlaceholder}
          className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-sm text-slate-900 focus:border-teal-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
        />

        <textarea
          rows={2}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder={t.tasks.descriptionPlaceholder}
          className="w-full resize-none rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-800 focus:border-teal-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
        />

        <div className="grid gap-2 sm:grid-cols-3">
          <select
            aria-label={t.tasks.priorityLabel}
            value={priority}
            onChange={(e) => setPriority(e.target.value as TaskPriority)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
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
            className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
          />

          <select
            aria-label={t.tasks.linkedPlaylist}
            value={playlistId}
            onChange={(e) => setPlaylistId(e.target.value)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
          >
            <option value="">{t.tasks.noPlaylist}</option>
            {playlists.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </select>
        </div>

        <div className="flex justify-end gap-1.5">
          <button
            type="button"
            onClick={() => setEditing(false)}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t.tasks.cancelEdit}</span>
          </button>
          <button
            type="submit"
            className="inline-flex items-center gap-1 rounded-lg bg-teal-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-teal-700"
          >
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t.tasks.saveChanges}</span>
          </button>
        </div>
      </form>
    );
  }

  return (
    <article className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs transition-shadow hover:shadow-xs dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-start gap-2.5">
        <button
          type="button"
          onClick={() =>
            void updateTaskInDb(task.id, { status: STATUS_NEXT[task.status] })
          }
          aria-label={t.tasks.status[STATUS_NEXT[task.status]]}
          title={t.tasks.status[STATUS_NEXT[task.status]]}
          className="mt-0.5 shrink-0 text-slate-400 transition-colors hover:text-teal-600 dark:text-slate-500 dark:hover:text-teal-400"
        >
          {task.status === 'done' ? (
            <CheckCircle2
              className="h-4.5 w-4.5 text-emerald-500 dark:text-emerald-400"
              aria-hidden="true"
            />
          ) : task.status === 'in_progress' ? (
            <Clock
              className="h-4.5 w-4.5 text-amber-500 dark:text-amber-400"
              aria-hidden="true"
            />
          ) : (
            <Circle className="h-4.5 w-4.5" aria-hidden="true" />
          )}
        </button>

        <div className="min-w-0 flex-1">
          <h4
            className={cn(
              'text-sm font-semibold leading-snug',
              task.status === 'done'
                ? 'text-slate-400 line-through dark:text-slate-500'
                : 'text-slate-900 dark:text-slate-100',
            )}
          >
            {task.title}
          </h4>

          {task.description ? (
            <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              {task.description}
            </p>
          ) : null}

          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            <span
              className={cn(
                'rounded-md px-2 py-0.5 text-[10px] font-semibold',
                PRIORITY_STYLES[task.priority],
              )}
            >
              {t.tasks.priority[task.priority]}
            </span>

            {task.dueDate ? (
              <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-medium tabular-nums text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                <Calendar className="h-3 w-3" aria-hidden="true" />
                {task.dueDate}
              </span>
            ) : null}

            {linkedPlaylist ? (
              <span className="inline-flex max-w-[160px] items-center gap-1 truncate rounded-md bg-teal-50 px-2 py-0.5 text-[10px] font-medium text-teal-700 dark:bg-teal-950/60 dark:text-teal-300">
                <ListVideo className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span className="truncate">{linkedPlaylist.title}</span>
              </span>
            ) : null}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => {
              setTitle(task.title);
              setDescription(task.description ?? '');
              setPriority(task.priority);
              setDueDate(task.dueDate ?? '');
              setPlaylistId(task.playlistId ?? '');
              setEditing(true);
            }}
            aria-label={t.tasks.editTask}
            title={t.tasks.editTask}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => void deleteTaskInDb(task.id)}
            aria-label={t.tasks.deleteTask}
            title={t.tasks.deleteTask}
            className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Quick status switcher */}
      <div className="mt-3 flex items-center gap-1 border-t border-slate-100 pt-2 dark:border-slate-800">
        {(['todo', 'in_progress', 'done'] as const).map((statusOption) => (
          <button
            key={statusOption}
            type="button"
            onClick={() => void updateTaskInDb(task.id, { status: statusOption })}
            className={cn(
              'flex-1 rounded-lg px-1.5 py-1 text-[10px] font-medium transition-colors',
              task.status === statusOption
                ? 'bg-teal-600 text-white'
                : 'text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800',
            )}
          >
            {t.tasks.status[statusOption]}
          </button>
        ))}
      </div>
    </article>
  );
}
