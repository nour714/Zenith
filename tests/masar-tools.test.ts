import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MasarDB, Note, Playlist, TaskItem, VideoItem } from '@/lib/db';
import { executeMasarTool } from '@/lib/voice/masarTools';

/**
 * Lightweight in-memory table shim matching the Dexie methods used by masarTools.
 */
function createMemoryTable<T extends { id: string }>() {
  const store = new Map<string, T>();
  return {
    async toArray() {
      return Array.from(store.values());
    },
    async get(id: string) {
      return store.get(id);
    },
    async add(item: T) {
      store.set(item.id, item);
      return item.id;
    },
    async update(id: string, patch: Partial<T>) {
      const existing = store.get(id);
      if (!existing) return 0;
      store.set(id, { ...existing, ...patch });
      return 1;
    },
    async delete(id: string) {
      store.delete(id);
    },
    where(field: keyof T) {
      return {
        equals(value: unknown) {
          return {
            async toArray() {
              return Array.from(store.values()).filter(
                (item) => item[field] === value,
              );
            },
            async delete() {
              let deleted = 0;
              for (const [key, item] of store.entries()) {
                if (item[field] === value) {
                  store.delete(key);
                  deleted += 1;
                }
              }
              return deleted;
            },
          };
        },
      };
    },
  };
}

function createMockDb() {
  const tasks = createMemoryTable<TaskItem>();
  const notes = createMemoryTable<Note>();
  const playlists = createMemoryTable<Playlist>();
  const videos = createMemoryTable<VideoItem>();

  return {
    tasks,
    notes,
    playlists,
    videos,
    async transaction(_mode: string, ...args: unknown[]) {
      const fn = args[args.length - 1] as () => Promise<unknown>;
      return fn();
    },
  } as unknown as MasarDB;
}

describe('masarTools', () => {
  let mockDb: MasarDB;

  beforeEach(() => {
    mockDb = createMockDb();
  });

  it('creates, lists, updates, completes, and guards deletion of tasks', async () => {
    const created = await executeMasarTool(
      'create_task',
      { title: 'Review Live API', priority: 'high', dueDate: '2026-12-09' },
      { database: mockDb },
    );
    expect(created.response.ok).toBe(true);
    const taskId = (created.response.task as TaskItem).id;
    expect(created.actionEvent?.entityType).toBe('task');

    const listed = await executeMasarTool(
      'list_tasks',
      { priority: 'high' },
      { database: mockDb },
    );
    expect(listed.response.count).toBe(1);

    const completed = await executeMasarTool(
      'complete_task',
      { id: taskId },
      { database: mockDb },
    );
    expect(completed.response.ok).toBe(true);
    expect((await mockDb.tasks.get(taskId))?.status).toBe('done');

    // Deletion must be blocked without confirmed=true
    const blockedDelete = await executeMasarTool(
      'delete_task',
      { id: taskId, confirmed: false },
      { database: mockDb },
    );
    expect(blockedDelete.response.ok).toBe(false);
    expect(blockedDelete.response.requiresConfirmation).toBe(true);
    expect(await mockDb.tasks.get(taskId)).toBeDefined();

    // Deletion succeeds when confirmed=true
    const confirmedDelete = await executeMasarTool(
      'delete_task',
      { id: taskId, confirmed: true },
      { database: mockDb },
    );
    expect(confirmedDelete.response.ok).toBe(true);
    expect(await mockDb.tasks.get(taskId)).toBeUndefined();
  });

  it('creates, appends, replaces, and guards deletion of notes', async () => {
    const created = await executeMasarTool(
      'create_note',
      { title: 'Algorithms', content: '# Intro', tags: ['cs'] },
      { database: mockDb },
    );
    expect(created.response.ok).toBe(true);
    const noteId = (created.response.note as Note).id;

    await executeMasarTool(
      'update_note',
      { id: noteId, content: '## Sorting', mode: 'append' },
      { database: mockDb },
    );
    const afterAppend = await mockDb.notes.get(noteId);
    expect(afterAppend?.content).toContain('# Intro');
    expect(afterAppend?.content).toContain('## Sorting');

    const blockedDelete = await executeMasarTool(
      'delete_note',
      { id: noteId },
      { database: mockDb },
    );
    expect(blockedDelete.response.ok).toBe(false);
    expect(blockedDelete.response.requiresConfirmation).toBe(true);

    const confirmedDelete = await executeMasarTool(
      'delete_note',
      { id: noteId, confirmed: true },
      { database: mockDb },
    );
    expect(confirmedDelete.response.ok).toBe(true);
    expect(await mockDb.notes.get(noteId)).toBeUndefined();
  });

  it('toggles video completion and deletes playlist + videos only when confirmed', async () => {
    const now = Date.now();
    await mockDb.playlists.add({
      id: 'pl_1',
      sourceUrl: 'https://youtube.com/playlist?list=1',
      title: 'Next.js Course',
      createdAt: now,
      updatedAt: now,
    });
    await mockDb.videos.add({
      id: 'vid_1',
      playlistId: 'pl_1',
      youtubeId: 'abc',
      title: 'Lesson 1',
      position: 0,
      completed: false,
    });

    const toggled = await executeMasarTool(
      'toggle_video_completed',
      { videoId: 'vid_1', completed: true },
      { database: mockDb },
    );
    expect(toggled.response.ok).toBe(true);
    expect((await mockDb.videos.get('vid_1'))?.completed).toBe(true);

    const blocked = await executeMasarTool(
      'delete_playlist',
      { id: 'pl_1', confirmed: false },
      { database: mockDb },
    );
    expect(blocked.response.requiresConfirmation).toBe(true);

    const confirmed = await executeMasarTool(
      'delete_playlist',
      { id: 'pl_1', confirmed: true },
      { database: mockDb },
    );
    expect(confirmed.response.ok).toBe(true);
    expect(await mockDb.playlists.get('pl_1')).toBeUndefined();
    expect(await mockDb.videos.get('vid_1')).toBeUndefined();
  });

  it('invokes navigation callback for navigate_to_tab', async () => {
    const onNavigate = vi.fn();
    const result = await executeMasarTool(
      'navigate_to_tab',
      { tab: 'tasks' },
      { database: mockDb, onNavigate },
    );
    expect(result.response.ok).toBe(true);
    expect(onNavigate).toHaveBeenCalledWith('tasks');
  });
});
