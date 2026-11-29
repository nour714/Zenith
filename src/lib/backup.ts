import { z } from 'zod';
import {
  db,
  type Note,
  type Playlist,
  type TaskItem,
  type VideoItem,
} from '@/lib/db';

export const BACKUP_SCHEMA_VERSION = 1 as const;

const PlaylistSchema = z.object({
  id: z.string().min(1),
  kind: z.enum(['youtube', 'custom']).optional(),
  unitLabel: z.string().optional(),
  sourceUrl: z.string(),
  title: z.string().min(1),
  channelTitle: z.string().optional(),
  thumbnailUrl: z.string().optional(),
  createdAt: z.number().finite(),
  updatedAt: z.number().finite(),
});

const VideoItemSchema = z.object({
  id: z.string().min(1),
  playlistId: z.string().min(1),
  youtubeId: z.string(),
  title: z.string().min(1),
  durationSec: z.number().finite().nonnegative().optional(),
  position: z.number().int().nonnegative(),
  completed: z.boolean(),
  completedAt: z.number().finite().optional(),
});

const NoteSchema = z.object({
  id: z.string().min(1),
  title: z.string(),
  content: z.string(),
  playlistId: z.string().optional(),
  videoId: z.string().optional(),
  tags: z.array(z.string()),
  createdAt: z.number().finite(),
  updatedAt: z.number().finite(),
});

const TaskItemSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  description: z.string().optional(),
  status: z.enum(['todo', 'in_progress', 'done']),
  priority: z.enum(['low', 'medium', 'high']),
  playlistId: z.string().optional(),
  dueDate: z.string().optional(),
  reminderAt: z.string().optional(),
  notifiedAt: z.number().finite().optional(),
  createdAt: z.number().finite(),
  updatedAt: z.number().finite(),
});

export const MasarBackupSchema = z.object({
  schemaVersion: z.literal(BACKUP_SCHEMA_VERSION),
  exportedAt: z.string().datetime(),
  data: z.object({
    playlists: z.array(PlaylistSchema),
    videos: z.array(VideoItemSchema),
    notes: z.array(NoteSchema),
    tasks: z.array(TaskItemSchema),
  }),
});

export type MasarBackup = z.infer<typeof MasarBackupSchema>;
export type BackupImportMode = 'merge' | 'replace';

export function createBackupPayload(input: {
  playlists: Playlist[];
  videos: VideoItem[];
  notes: Note[];
  tasks: TaskItem[];
  exportedAt?: string;
}): MasarBackup {
  return MasarBackupSchema.parse({
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: input.exportedAt ?? new Date().toISOString(),
    data: {
      playlists: input.playlists,
      videos: input.videos,
      notes: input.notes,
      tasks: input.tasks,
    },
  });
}

export function serializeBackup(backup: MasarBackup): string {
  return JSON.stringify(backup, null, 2);
}

export function parseBackupJson(rawJson: string): MasarBackup {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('Invalid JSON syntax.');
  }

  const result = MasarBackupSchema.safeParse(parsed);
  if (!result.success) {
    throw new Error('Backup schema validation failed.');
  }

  return result.data;
}

export async function exportLocalBackup(): Promise<MasarBackup> {
  const [playlists, videos, notes, tasks] = await db.transaction(
    'r',
    db.playlists,
    db.videos,
    db.notes,
    db.tasks,
    async () => {
      return Promise.all([
        db.playlists.toArray(),
        db.videos.toArray(),
        db.notes.toArray(),
        db.tasks.toArray(),
      ]);
    },
  );

  return createBackupPayload({ playlists, videos, notes, tasks });
}

export async function importLocalBackup(
  rawJson: string,
  mode: BackupImportMode,
): Promise<MasarBackup> {
  const backup = parseBackupJson(rawJson);
  const { playlists, videos, notes, tasks } = backup.data;

  await db.transaction(
    'rw',
    db.playlists,
    db.videos,
    db.notes,
    db.tasks,
    async () => {
      if (mode === 'replace') {
        await Promise.all([
          db.playlists.clear(),
          db.videos.clear(),
          db.notes.clear(),
          db.tasks.clear(),
        ]);
      }

      if (playlists.length > 0) await db.playlists.bulkPut(playlists);
      if (videos.length > 0) await db.videos.bulkPut(videos);
      if (notes.length > 0) await db.notes.bulkPut(notes);
      if (tasks.length > 0) await db.tasks.bulkPut(tasks);
    },
  );

  return backup;
}

export async function clearAllLocalData(): Promise<void> {
  await db.transaction(
    'rw',
    db.playlists,
    db.videos,
    db.notes,
    db.tasks,
    async () => {
      await Promise.all([
        db.playlists.clear(),
        db.videos.clear(),
        db.notes.clear(),
        db.tasks.clear(),
      ]);
    },
  );
}
