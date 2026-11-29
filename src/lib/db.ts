import Dexie, { type EntityTable } from 'dexie';

export interface Playlist {
  id: string;
  kind?: 'youtube' | 'custom';
  unitLabel?: string;
  sourceUrl: string;
  title: string;
  channelTitle?: string;
  thumbnailUrl?: string;
  createdAt: number;
  updatedAt: number;
}

export interface VideoItem {
  id: string;
  playlistId: string;
  youtubeId: string;
  title: string;
  durationSec?: number;
  position: number;
  completed: boolean;
  completedAt?: number;
}

export interface Note {
  id: string;
  title: string;
  content: string;
  playlistId?: string;
  videoId?: string;
  tags: string[];
  createdAt: number;
  updatedAt: number;
}

export type TaskStatus = 'todo' | 'in_progress' | 'done';
export type TaskPriority = 'low' | 'medium' | 'high';

export interface TaskItem {
  id: string;
  title: string;
  description?: string;
  status: TaskStatus;
  priority: TaskPriority;
  playlistId?: string;
  dueDate?: string;
  reminderAt?: string;
  notifiedAt?: number;
  createdAt: number;
  updatedAt: number;
}

/**
 * Local-first IndexedDB database for Masar powered by Dexie.
 */
export class MasarDB extends Dexie {
  playlists!: EntityTable<Playlist, 'id'>;
  videos!: EntityTable<VideoItem, 'id'>;
  notes!: EntityTable<Note, 'id'>;
  tasks!: EntityTable<TaskItem, 'id'>;

  constructor() {
    super('masar_local_db');
    this.version(1).stores({
      playlists: 'id, updatedAt, createdAt',
      videos: 'id, playlistId, [playlistId+position], completed',
      notes: 'id, playlistId, videoId, updatedAt, *tags',
      tasks: 'id, status, priority, playlistId, updatedAt',
    });
    this.version(2).stores({
      playlists: 'id, updatedAt, createdAt',
      videos: 'id, playlistId, [playlistId+position], completed',
      notes: 'id, playlistId, videoId, updatedAt, *tags',
      tasks: 'id, status, priority, playlistId, reminderAt, updatedAt',
    });
  }
}

export const db = new MasarDB();
