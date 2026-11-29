'use client';

import { useState } from 'react';
import {
  Bell,
  Calendar,
  CalendarPlus,
  Check,
  CheckCircle2,
  Circle,
  Clock,
  ListVideo,
  Pencil,
  Trash2,
  X,
} from 'lucide-react';
import { MasarSelect } from '@/components/ui/MasarSelect';
import {
  db,
  type Playlist,
  type TaskItem as TaskRecord,
  type TaskPriority,
  type TaskStatus,
} from '@/lib/db';
import { useTranslation } from '@/lib/i18n';
import { exportTaskToIcs } from '@/lib/notifications';
import { cn } from '@/lib/utils';

interface TaskItemProps {
  task: TaskRecord;
  playlists: Playlist[];
}

const PRIORITY_DOTS: Record<TaskPriority, string> = {
  low: 'bg-[#62666F]',
  medium: 'bg-[#141518]',
  high: 'bg-[#EF5A5A]',
};

const PRIORITY_STYLES: Record<TaskPriority, string> = {
  low: 'bg-[#F4F5F7] text-[#666A73]',
  medium: 'bg-[#DDF867] text-[#141518]',
  high: 'bg-[#EF5A5A]/12 text-[#B91C1C]',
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
  const { t, lang } = useTranslation();
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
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
        className="space-y-2.5 rounded-2xl border border-black/[0.12] bg-white p-4 shadow-sm"
      >
        <input
          type="text"
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={t.tasks.titlePlaceholder}
          className="w-full rounded-xl border border-black/[0.08] bg-[#F4F5F7] px-3 py-2 text-base text-[#141518] focus:border-black/20 focus:bg-white sm:text-sm"
        />

        <textarea
          rows={2}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder={t.tasks.descriptionPlaceholder}
          className="w-full resize-none rounded-xl border border-black/[0.08] bg-[#F4F5F7] px-3 py-2 text-base text-[#141518] focus:border-black/20 focus:bg-white sm:text-sm"
        />

        <div className="grid gap-2 sm:grid-cols-3">
          <MasarSelect
            ariaLabel={t.tasks.priorityLabel}
            value={priority}
            onChange={(val) => setPriority(val as TaskPriority)}
            options={[
              { value: 'low', label: t.tasks.priority.low },
              { value: 'medium', label: t.tasks.priority.medium },
              { value: 'high', label: t.tasks.priority.high },
            ]}
            triggerClassName="py-1.5"
          />

          <input
            type="date"
            aria-label={t.tasks.dueDateLabel}
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            className="min-h-[44px] w-full rounded-xl border border-black/[0.08] bg-[#F4F5F7] px-2.5 py-1.5 text-start text-base tabular-nums text-[#141518] sm:min-h-0 sm:text-sm"
          />

          <MasarSelect
            ariaLabel={t.tasks.linkedPlaylist}
            value={playlistId}
            onChange={setPlaylistId}
            options={[
              { value: '', label: t.tasks.noPlaylist },
              ...playlists.map((p) => ({ value: p.id, label: p.title })),
            ]}
            triggerClassName="py-1.5"
          />
        </div>

        <div className="flex justify-end gap-1.5">
          <button
            type="button"
            onClick={() => setEditing(false)}
            className="masar-btn-secondary px-3.5 py-1.5"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t.tasks.cancelEdit}</span>
          </button>
          <button
            type="submit"
            className="masar-btn-primary px-4 py-1.5 text-xs"
          >
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t.tasks.saveChanges}</span>
          </button>
        </div>
      </form>
    );
  }

  return (
    <article className="rounded-2xl border border-black/[0.06] bg-white p-4 shadow-masar-card transition-shadow hover:shadow-masar-card-hover">
      <div className="flex items-start gap-2.5">
        <button
          type="button"
          onClick={() =>
            void updateTaskInDb(task.id, { status: STATUS_NEXT[task.status] })
          }
          aria-label={t.tasks.status[STATUS_NEXT[task.status]]}
          title={t.tasks.status[STATUS_NEXT[task.status]]}
          className="-m-1.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#62666F] transition-colors hover:text-[#141518] sm:m-0 sm:mt-0.5 sm:h-auto sm:w-auto"
        >
          {task.status === 'done' ? (
            <CheckCircle2
              className="h-4.5 w-4.5 text-emerald-500"
              aria-hidden="true"
            />
          ) : task.status === 'in_progress' ? (
            <Clock className="h-4.5 w-4.5 text-[#141518]" aria-hidden="true" />
          ) : (
            <Circle className="h-4.5 w-4.5" aria-hidden="true" />
          )}
        </button>

        <div className="min-w-0 flex-1">
          <h4
            dir="auto"
            className={cn(
              'text-sm font-semibold leading-snug',
              task.status === 'done'
                ? 'text-[#62666F] line-through'
                : 'text-[#141518]',
            )}
          >
            {task.title}
          </h4>

          {task.description ? (
            <p
              dir="auto"
              className="mt-1 text-xs leading-relaxed text-[#666A73]"
            >
              {task.description}
            </p>
          ) : null}

          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            <span
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold',
                PRIORITY_STYLES[task.priority],
              )}
            >
              <span
                className={cn(
                  'h-1.5 w-1.5 rounded-full',
                  PRIORITY_DOTS[task.priority],
                )}
                aria-hidden="true"
              />
              {t.tasks.priority[task.priority]}
            </span>

            {task.dueDate ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#F4F5F7] px-2.5 py-0.5 text-xs font-medium tabular-nums text-[#666A73]">
                <Calendar className="h-3 w-3" aria-hidden="true" />
                {task.dueDate}
              </span>
            ) : null}

            {task.reminderAt ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#DDF867]/60 px-2.5 py-0.5 text-xs font-medium tabular-nums text-[#141518]">
                <Bell className="h-3 w-3" aria-hidden="true" />
                {new Date(task.reminderAt).toLocaleTimeString(
                  lang === 'ar' ? 'ar-EG' : 'en-US',
                  {
                    hour: '2-digit',
                    minute: '2-digit',
                  },
                )}
              </span>
            ) : null}

            {linkedPlaylist ? (
              <span className="inline-flex max-w-[170px] items-center gap-1 truncate rounded-full bg-[#E9EBEE] px-2.5 py-0.5 text-xs font-medium text-[#141518]">
                <ListVideo className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span dir="auto" className="truncate">
                  {linkedPlaylist.title}
                </span>
              </span>
            ) : null}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => exportTaskToIcs(task)}
            aria-label={t.tasks.addToCalendar}
            title={t.tasks.addToCalendar}
            className="rounded-full p-2.5 text-[#62666F] transition-colors hover:bg-[#F4F5F7] hover:text-[#141518] sm:p-1.5"
          >
            <CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => {
              setTitle(task.title);
              setDescription(task.description ?? '');
              setPriority(task.priority);
              setDueDate(task.dueDate ?? '');
              setPlaylistId(task.playlistId ?? '');
              setConfirmDelete(false);
              setEditing(true);
            }}
            aria-label={t.tasks.editTask}
            title={t.tasks.editTask}
            className="rounded-full p-2.5 text-[#62666F] transition-colors hover:bg-[#F4F5F7] hover:text-[#141518] sm:p-1.5"
          >
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
          </button>

          {confirmDelete ? (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                aria-label={t.tasks.cancelEdit}
                title={t.tasks.cancelEdit}
                className="rounded-full bg-[#F4F5F7] p-2.5 text-[#666A73] transition-colors hover:text-[#141518] sm:p-1.5"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => void deleteTaskInDb(task.id)}
                aria-label={t.tasks.deleteTask}
                title={t.tasks.deleteTask}
                className="rounded-full bg-[#DC2626] p-2.5 text-white transition-colors hover:bg-[#B91C1C] sm:p-1.5"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              aria-label={t.tasks.deleteTask}
              title={t.tasks.deleteTask}
              className="rounded-full p-2.5 text-[#62666F] transition-colors hover:bg-[#EF5A5A]/10 hover:text-[#B91C1C] sm:p-1.5"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Quick status switcher */}
      <div className="mt-3 flex items-center gap-1 rounded-full bg-[#E9EBEE]/80 p-1">
        {(['todo', 'in_progress', 'done'] as const).map((statusOption) => (
          <button
            key={statusOption}
            type="button"
            onClick={() => void updateTaskInDb(task.id, { status: statusOption })}
            className={cn(
              'flex-1 whitespace-nowrap rounded-full px-2 py-2 text-xs font-medium transition-colors sm:py-1.5',
              task.status === statusOption
                ? 'bg-white text-[#141518] shadow-2xs'
                : 'text-[#666A73] hover:text-[#141518]',
            )}
          >
            {t.tasks.status[statusOption]}
          </button>
        ))}
      </div>
    </article>
  );
}
