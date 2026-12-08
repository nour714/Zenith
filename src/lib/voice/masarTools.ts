import {
  Behavior,
  type FunctionDeclaration,
  Type,
} from '@google/genai';
import {
  db,
  type MasarDB,
  type Note,
  type TaskItem,
  type TaskPriority,
  type TaskStatus,
} from '@/lib/db';
import type { NavTab } from '@/components/layout/Sidebar';
import { z } from 'zod';

export interface VoiceActionEvent {
  id: string;
  toolName: string;
  entityType: 'task' | 'note' | 'playlist' | 'video' | 'navigation' | 'summary';
  summaryAr: string;
  summaryEn: string;
  targetTab?: NavTab;
  entityId?: string;
  timestamp: number;
}

export interface ToolExecutionResult {
  response: Record<string, unknown>;
  actionEvent?: VoiceActionEvent;
}

export interface ToolExecutionContext {
  database?: MasarDB;
  onNavigate?: (tab: NavTab) => void;
}

function makeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export const MASAR_TOOL_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: 'get_workspace_summary',
    behavior: Behavior.NON_BLOCKING,
    description:
      'Get an overview of the user workspace: counts of pending, in-progress, overdue, and completed tasks, recent notes, and playlists with progress.',
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
  {
    name: 'list_tasks',
    behavior: Behavior.NON_BLOCKING,
    description:
      'List tasks from Masar, optionally filtered by status, priority, or search query.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        status: {
          type: Type.STRING,
          enum: ['todo', 'in_progress', 'done'],
          description: 'Filter by task status.',
        },
        priority: {
          type: Type.STRING,
          enum: ['low', 'medium', 'high'],
          description: 'Filter by task priority.',
        },
        search: {
          type: Type.STRING,
          description: 'Optional substring to match in task title or description.',
        },
      },
    },
  },
  {
    name: 'create_task',
    behavior: Behavior.NON_BLOCKING,
    description: 'Create a new task in Masar.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING, description: 'Clear task title.' },
        description: {
          type: Type.STRING,
          description: 'Optional task details.',
        },
        priority: {
          type: Type.STRING,
          enum: ['low', 'medium', 'high'],
          description: 'Task priority (default: medium).',
        },
        dueDate: {
          type: Type.STRING,
          description: 'Optional due date in YYYY-MM-DD format.',
        },
        playlistId: {
          type: Type.STRING,
          description: 'Optional related playlist ID.',
        },
      },
      required: ['title'],
    },
  },
  {
    name: 'update_task',
    behavior: Behavior.NON_BLOCKING,
    description:
      'Update an existing task by its id (or exact/partial title if id is unknown).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        id: { type: Type.STRING, description: 'Task ID.' },
        matchTitle: {
          type: Type.STRING,
          description: 'Fallback title match if id is not provided.',
        },
        title: { type: Type.STRING, description: 'New title.' },
        description: { type: Type.STRING, description: 'New description.' },
        status: {
          type: Type.STRING,
          enum: ['todo', 'in_progress', 'done'],
        },
        priority: {
          type: Type.STRING,
          enum: ['low', 'medium', 'high'],
        },
        dueDate: {
          type: Type.STRING,
          description: 'Due date in YYYY-MM-DD format.',
        },
      },
    },
  },
  {
    name: 'complete_task',
    behavior: Behavior.NON_BLOCKING,
    description: 'Mark a task as done by id or title.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        id: { type: Type.STRING, description: 'Task ID.' },
        matchTitle: {
          type: Type.STRING,
          description: 'Title match if id is not known.',
        },
      },
    },
  },
  {
    name: 'delete_task',
    behavior: Behavior.NON_BLOCKING,
    description:
      'Permanently delete a task. DESTRUCTIVE: You MUST ask the user for explicit spoken confirmation BEFORE calling this with confirmed=true.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        id: { type: Type.STRING, description: 'Task ID to delete.' },
        confirmed: {
          type: Type.BOOLEAN,
          description:
            'Must be true ONLY after the user explicitly confirmed deletion.',
        },
      },
      required: ['id', 'confirmed'],
    },
  },
  {
    name: 'list_notes',
    behavior: Behavior.NON_BLOCKING,
    description: 'List study notes in Masar, optionally filtered by search query.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        search: {
          type: Type.STRING,
          description: 'Optional substring to match note title, content, or tags.',
        },
      },
    },
  },
  {
    name: 'get_note',
    behavior: Behavior.NON_BLOCKING,
    description: 'Read the full Markdown content of a specific note by id.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        id: { type: Type.STRING, description: 'Note ID.' },
      },
      required: ['id'],
    },
  },
  {
    name: 'create_note',
    behavior: Behavior.NON_BLOCKING,
    description:
      'Create a new study note in Masar with clean Markdown formatting.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING, description: 'Note title.' },
        content: {
          type: Type.STRING,
          description: 'Markdown note body.',
        },
        tags: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'Optional list of short tags.',
        },
        playlistId: {
          type: Type.STRING,
          description: 'Optional linked playlist ID.',
        },
      },
      required: ['title', 'content'],
    },
  },
  {
    name: 'update_note',
    behavior: Behavior.NON_BLOCKING,
    description:
      'Update an existing note by id: replace its content or append new Markdown content.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        id: { type: Type.STRING, description: 'Note ID.' },
        title: { type: Type.STRING, description: 'Optional updated title.' },
        content: { type: Type.STRING, description: 'Markdown content to write or append.' },
        mode: {
          type: Type.STRING,
          enum: ['replace', 'append'],
          description: 'Whether to replace or append content (default: append).',
        },
      },
      required: ['id', 'content'],
    },
  },
  {
    name: 'delete_note',
    behavior: Behavior.NON_BLOCKING,
    description:
      'Permanently delete a note. DESTRUCTIVE: You MUST ask the user for explicit spoken confirmation BEFORE calling this with confirmed=true.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        id: { type: Type.STRING, description: 'Note ID to delete.' },
        confirmed: {
          type: Type.BOOLEAN,
          description:
            'Must be true ONLY after the user explicitly confirmed deletion.',
        },
      },
      required: ['id', 'confirmed'],
    },
  },
  {
    name: 'list_playlists',
    behavior: Behavior.NON_BLOCKING,
    description:
      'List all courses and YouTube playlists in Masar along with completed/total video counts.',
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
  {
    name: 'get_playlist_videos',
    behavior: Behavior.NON_BLOCKING,
    description: 'List videos/lessons inside a specific playlist.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        playlistId: { type: Type.STRING, description: 'Playlist ID.' },
      },
      required: ['playlistId'],
    },
  },
  {
    name: 'toggle_video_completed',
    behavior: Behavior.NON_BLOCKING,
    description: 'Mark a playlist video/lesson as completed or incomplete.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        videoId: { type: Type.STRING, description: 'Video ID.' },
        completed: {
          type: Type.BOOLEAN,
          description: 'True to mark completed, false for incomplete.',
        },
      },
      required: ['videoId', 'completed'],
    },
  },
  {
    name: 'delete_playlist',
    behavior: Behavior.NON_BLOCKING,
    description:
      'Permanently delete a playlist and its videos. DESTRUCTIVE: You MUST ask the user for explicit spoken confirmation BEFORE calling this with confirmed=true.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        id: { type: Type.STRING, description: 'Playlist ID to delete.' },
        confirmed: {
          type: Type.BOOLEAN,
          description:
            'Must be true ONLY after the user explicitly confirmed deletion.',
        },
      },
      required: ['id', 'confirmed'],
    },
  },
  {
    name: 'navigate_to_tab',
    behavior: Behavior.NON_BLOCKING,
    description: 'Navigate the Masar app UI to a specific workspace section.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        tab: {
          type: Type.STRING,
          enum: ['assistant', 'home', 'playlists', 'notes', 'tasks', 'settings'],
          description: 'Target tab name.',
        },
      },
      required: ['tab'],
    },
  },
];

// Zod schemas for runtime safety
const ListTasksSchema = z.object({
  status: z.enum(['todo', 'in_progress', 'done']).optional(),
  priority: z.enum(['low', 'medium', 'high']).optional(),
  search: z.string().trim().optional(),
});

const CreateTaskSchema = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().max(2000).optional(),
  priority: z.enum(['low', 'medium', 'high']).default('medium'),
  dueDate: z.string().trim().optional(),
  playlistId: z.string().trim().optional(),
});

const UpdateTaskSchema = z.object({
  id: z.string().trim().optional(),
  matchTitle: z.string().trim().optional(),
  title: z.string().trim().min(1).max(200).optional(),
  description: z.string().trim().max(2000).optional(),
  status: z.enum(['todo', 'in_progress', 'done']).optional(),
  priority: z.enum(['low', 'medium', 'high']).optional(),
  dueDate: z.string().trim().optional(),
});

const CompleteTaskSchema = z.object({
  id: z.string().trim().optional(),
  matchTitle: z.string().trim().optional(),
});

const DeleteEntitySchema = z.object({
  id: z.string().trim().min(1),
  confirmed: z.boolean().optional().default(false),
});

const ListNotesSchema = z.object({
  search: z.string().trim().optional(),
});

const GetNoteSchema = z.object({
  id: z.string().trim().min(1),
});

const CreateNoteSchema = z.object({
  title: z.string().trim().min(1).max(200),
  content: z.string().max(32000),
  tags: z.array(z.string().trim().min(1).max(40)).max(10).optional().default([]),
  playlistId: z.string().trim().optional(),
});

const UpdateNoteSchema = z.object({
  id: z.string().trim().min(1),
  title: z.string().trim().min(1).max(200).optional(),
  content: z.string().max(32000),
  mode: z.enum(['replace', 'append']).default('append'),
});

const GetPlaylistVideosSchema = z.object({
  playlistId: z.string().trim().min(1),
});

const ToggleVideoSchema = z.object({
  videoId: z.string().trim().min(1),
  completed: z.boolean(),
});

const NavigateSchema = z.object({
  tab: z.enum(['assistant', 'home', 'playlists', 'notes', 'tasks', 'settings']),
});

async function findTaskByIdOrTitle(
  database: MasarDB,
  id?: string,
  matchTitle?: string,
): Promise<TaskItem | undefined> {
  if (id) {
    const byId = await database.tasks.get(id);
    if (byId) return byId;
  }
  if (matchTitle) {
    const q = matchTitle.toLowerCase();
    const all = await database.tasks.toArray();
    return (
      all.find((item) => item.title.toLowerCase() === q) ??
      all.find((item) => item.title.toLowerCase().includes(q))
    );
  }
  return undefined;
}

/**
 * Computes a lightweight workspace snapshot used for both the greeting prompt
 * and the `get_workspace_summary` tool.
 */
export async function buildWorkspaceSnapshot(database: MasarDB = db) {
  const [tasks, notes, playlists, videos] = await Promise.all([
    database.tasks.toArray(),
    database.notes.toArray(),
    database.playlists.toArray(),
    database.videos.toArray(),
  ]);

  const todayIso = new Date().toISOString().slice(0, 10);
  let todoCount = 0;
  let inProgressCount = 0;
  let doneCount = 0;
  let overdueCount = 0;
  let dueTodayCount = 0;

  for (const task of tasks) {
    if (task.status === 'todo') todoCount += 1;
    else if (task.status === 'in_progress') inProgressCount += 1;
    else if (task.status === 'done') doneCount += 1;

    if (task.status !== 'done' && task.dueDate) {
      if (task.dueDate < todayIso) overdueCount += 1;
      else if (task.dueDate === todayIso) dueTodayCount += 1;
    }
  }

  const videoStats = new Map<string, { done: number; total: number }>();
  for (const video of videos) {
    const current = videoStats.get(video.playlistId) ?? { done: 0, total: 0 };
    current.total += 1;
    if (video.completed) current.done += 1;
    videoStats.set(video.playlistId, current);
  }

  const sortedPlaylists = [...playlists]
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, 5)
    .map((p) => {
      const stats = videoStats.get(p.id) ?? { done: 0, total: 0 };
      return {
        id: p.id,
        title: p.title,
        completedVideos: stats.done,
        totalVideos: stats.total,
      };
    });

  const recentNotes = [...notes]
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, 5)
    .map((n) => ({ id: n.id, title: n.title, tags: n.tags }));

  const topPendingTasks = tasks
    .filter((task) => task.status !== 'done')
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, 5)
    .map((task) => ({
      id: task.id,
      title: task.title,
      status: task.status,
      priority: task.priority,
      dueDate: task.dueDate,
    }));

  return {
    today: todayIso,
    tasks: {
      total: tasks.length,
      todo: todoCount,
      inProgress: inProgressCount,
      done: doneCount,
      overdue: overdueCount,
      dueToday: dueTodayCount,
      topPending: topPendingTasks,
    },
    notes: {
      total: notes.length,
      recent: recentNotes,
    },
    playlists: {
      total: playlists.length,
      recent: sortedPlaylists,
    },
  };
}

/**
 * Executes a Gemini Live tool call against Masar's local Dexie DB.
 * Destructive delete tools require `confirmed: true`.
 */
export async function executeMasarTool(
  name: string,
  rawArgs: Record<string, unknown> | undefined,
  context: ToolExecutionContext = {},
): Promise<ToolExecutionResult> {
  const database = context.database ?? db;
  const args = rawArgs ?? {};

  try {
    switch (name) {
      case 'get_workspace_summary': {
        const snapshot = await buildWorkspaceSnapshot(database);
        return { response: { ok: true, summary: snapshot } };
      }

      case 'list_tasks': {
        const parsed = ListTasksSchema.safeParse(args);
        if (!parsed.success) {
          return { response: { ok: false, error: 'Invalid filter parameters.' } };
        }
        const { status, priority, search } = parsed.data;
        let items = await database.tasks.toArray();
        if (status) items = items.filter((item) => item.status === status);
        if (priority) items = items.filter((item) => item.priority === priority);
        if (search) {
          const q = search.toLowerCase();
          items = items.filter(
            (item) =>
              item.title.toLowerCase().includes(q) ||
              (item.description?.toLowerCase().includes(q) ?? false),
          );
        }
        items.sort((a, b) => b.updatedAt - a.updatedAt);
        return {
          response: {
            ok: true,
            count: items.length,
            tasks: items.slice(0, 25).map((t) => ({
              id: t.id,
              title: t.title,
              description: t.description,
              status: t.status,
              priority: t.priority,
              dueDate: t.dueDate,
            })),
          },
        };
      }

      case 'create_task': {
        const parsed = CreateTaskSchema.safeParse(args);
        if (!parsed.success) {
          return { response: { ok: false, error: 'Task title is required.' } };
        }
        const now = Date.now();
        const task: TaskItem = {
          id: makeId('task'),
          title: parsed.data.title,
          description: parsed.data.description,
          status: 'todo',
          priority: parsed.data.priority as TaskPriority,
          dueDate: parsed.data.dueDate,
          playlistId: parsed.data.playlistId,
          createdAt: now,
          updatedAt: now,
        };
        await database.tasks.add(task);
        return {
          response: { ok: true, task },
          actionEvent: {
            id: makeId('act'),
            toolName: name,
            entityType: 'task',
            entityId: task.id,
            targetTab: 'tasks',
            summaryAr: `تمت إضافة مهمة: ${task.title}`,
            summaryEn: `Added task: ${task.title}`,
            timestamp: now,
          },
        };
      }

      case 'update_task': {
        const parsed = UpdateTaskSchema.safeParse(args);
        if (!parsed.success) {
          return { response: { ok: false, error: 'Invalid task update fields.' } };
        }
        const existing = await findTaskByIdOrTitle(
          database,
          parsed.data.id,
          parsed.data.matchTitle,
        );
        if (!existing) {
          return { response: { ok: false, error: 'Task not found.' } };
        }
        const now = Date.now();
        const patch: Partial<TaskItem> = { updatedAt: now };
        if (parsed.data.title !== undefined) patch.title = parsed.data.title;
        if (parsed.data.description !== undefined) {
          patch.description = parsed.data.description;
        }
        if (parsed.data.status !== undefined) {
          patch.status = parsed.data.status as TaskStatus;
        }
        if (parsed.data.priority !== undefined) {
          patch.priority = parsed.data.priority as TaskPriority;
        }
        if (parsed.data.dueDate !== undefined) patch.dueDate = parsed.data.dueDate;

        await database.tasks.update(existing.id, patch);
        const updated = { ...existing, ...patch };
        return {
          response: { ok: true, task: updated },
          actionEvent: {
            id: makeId('act'),
            toolName: name,
            entityType: 'task',
            entityId: existing.id,
            targetTab: 'tasks',
            summaryAr: `تم تحديث المهمة: ${updated.title}`,
            summaryEn: `Updated task: ${updated.title}`,
            timestamp: now,
          },
        };
      }

      case 'complete_task': {
        const parsed = CompleteTaskSchema.safeParse(args);
        if (!parsed.success) {
          return { response: { ok: false, error: 'Provide task id or title.' } };
        }
        const existing = await findTaskByIdOrTitle(
          database,
          parsed.data.id,
          parsed.data.matchTitle,
        );
        if (!existing) {
          return { response: { ok: false, error: 'Task not found.' } };
        }
        const now = Date.now();
        await database.tasks.update(existing.id, {
          status: 'done',
          updatedAt: now,
        });
        return {
          response: { ok: true, id: existing.id, title: existing.title, status: 'done' },
          actionEvent: {
            id: makeId('act'),
            toolName: name,
            entityType: 'task',
            entityId: existing.id,
            targetTab: 'tasks',
            summaryAr: `تم إكمال المهمة: ${existing.title}`,
            summaryEn: `Completed task: ${existing.title}`,
            timestamp: now,
          },
        };
      }

      case 'delete_task': {
        const parsed = DeleteEntitySchema.safeParse(args);
        if (!parsed.success) {
          return { response: { ok: false, error: 'Task id is required.' } };
        }
        if (parsed.data.confirmed !== true) {
          return {
            response: {
              ok: false,
              requiresConfirmation: true,
              error:
                'Deletion blocked: you must ask the user to explicitly confirm before calling delete_task with confirmed=true.',
            },
          };
        }
        const existing = await database.tasks.get(parsed.data.id);
        if (!existing) {
          return { response: { ok: false, error: 'Task not found.' } };
        }
        await database.tasks.delete(existing.id);
        const now = Date.now();
        return {
          response: { ok: true, deletedId: existing.id, title: existing.title },
          actionEvent: {
            id: makeId('act'),
            toolName: name,
            entityType: 'task',
            entityId: existing.id,
            targetTab: 'tasks',
            summaryAr: `تم حذف المهمة: ${existing.title}`,
            summaryEn: `Deleted task: ${existing.title}`,
            timestamp: now,
          },
        };
      }

      case 'list_notes': {
        const parsed = ListNotesSchema.safeParse(args);
        const search = parsed.success ? parsed.data.search?.toLowerCase() : undefined;
        let items = await database.notes.toArray();
        if (search) {
          items = items.filter(
            (n) =>
              n.title.toLowerCase().includes(search) ||
              n.content.toLowerCase().includes(search) ||
              n.tags.some((tag) => tag.toLowerCase().includes(search)),
          );
        }
        items.sort((a, b) => b.updatedAt - a.updatedAt);
        return {
          response: {
            ok: true,
            count: items.length,
            notes: items.slice(0, 20).map((n) => ({
              id: n.id,
              title: n.title,
              tags: n.tags,
              snippet: n.content.slice(0, 180),
            })),
          },
        };
      }

      case 'get_note': {
        const parsed = GetNoteSchema.safeParse(args);
        if (!parsed.success) {
          return { response: { ok: false, error: 'Note id is required.' } };
        }
        const note = await database.notes.get(parsed.data.id);
        if (!note) {
          return { response: { ok: false, error: 'Note not found.' } };
        }
        return { response: { ok: true, note } };
      }

      case 'create_note': {
        const parsed = CreateNoteSchema.safeParse(args);
        if (!parsed.success) {
          return { response: { ok: false, error: 'Note title and content are required.' } };
        }
        const now = Date.now();
        const note: Note = {
          id: makeId('note'),
          title: parsed.data.title,
          content: parsed.data.content,
          tags: parsed.data.tags,
          playlistId: parsed.data.playlistId,
          createdAt: now,
          updatedAt: now,
        };
        await database.notes.add(note);
        return {
          response: { ok: true, note: { id: note.id, title: note.title, tags: note.tags } },
          actionEvent: {
            id: makeId('act'),
            toolName: name,
            entityType: 'note',
            entityId: note.id,
            targetTab: 'notes',
            summaryAr: `تم إنشاء ملاحظة: ${note.title}`,
            summaryEn: `Created note: ${note.title}`,
            timestamp: now,
          },
        };
      }

      case 'update_note': {
        const parsed = UpdateNoteSchema.safeParse(args);
        if (!parsed.success) {
          return { response: { ok: false, error: 'Note id and content are required.' } };
        }
        const existing = await database.notes.get(parsed.data.id);
        if (!existing) {
          return { response: { ok: false, error: 'Note not found.' } };
        }
        const now = Date.now();
        const nextContent =
          parsed.data.mode === 'replace'
            ? parsed.data.content
            : existing.content
              ? `${existing.content}\n\n${parsed.data.content}`
              : parsed.data.content;
        const nextTitle = parsed.data.title ?? existing.title;
        await database.notes.update(existing.id, {
          title: nextTitle,
          content: nextContent,
          updatedAt: now,
        });
        return {
          response: { ok: true, id: existing.id, title: nextTitle },
          actionEvent: {
            id: makeId('act'),
            toolName: name,
            entityType: 'note',
            entityId: existing.id,
            targetTab: 'notes',
            summaryAr: `تم تحديث الملاحظة: ${nextTitle}`,
            summaryEn: `Updated note: ${nextTitle}`,
            timestamp: now,
          },
        };
      }

      case 'delete_note': {
        const parsed = DeleteEntitySchema.safeParse(args);
        if (!parsed.success) {
          return { response: { ok: false, error: 'Note id is required.' } };
        }
        if (parsed.data.confirmed !== true) {
          return {
            response: {
              ok: false,
              requiresConfirmation: true,
              error:
                'Deletion blocked: you must ask the user to explicitly confirm before calling delete_note with confirmed=true.',
            },
          };
        }
        const existing = await database.notes.get(parsed.data.id);
        if (!existing) {
          return { response: { ok: false, error: 'Note not found.' } };
        }
        await database.notes.delete(existing.id);
        const now = Date.now();
        return {
          response: { ok: true, deletedId: existing.id, title: existing.title },
          actionEvent: {
            id: makeId('act'),
            toolName: name,
            entityType: 'note',
            entityId: existing.id,
            targetTab: 'notes',
            summaryAr: `تم حذف الملاحظة: ${existing.title}`,
            summaryEn: `Deleted note: ${existing.title}`,
            timestamp: now,
          },
        };
      }

      case 'list_playlists': {
        const [playlists, videos] = await Promise.all([
          database.playlists.toArray(),
          database.videos.toArray(),
        ]);
        const stats = new Map<string, { done: number; total: number }>();
        for (const v of videos) {
          const cur = stats.get(v.playlistId) ?? { done: 0, total: 0 };
          cur.total += 1;
          if (v.completed) cur.done += 1;
          stats.set(v.playlistId, cur);
        }
        const list = playlists
          .sort((a, b) => b.updatedAt - a.updatedAt)
          .map((p) => {
            const s = stats.get(p.id) ?? { done: 0, total: 0 };
            return {
              id: p.id,
              title: p.title,
              channelTitle: p.channelTitle,
              completedVideos: s.done,
              totalVideos: s.total,
            };
          });
        return { response: { ok: true, count: list.length, playlists: list } };
      }

      case 'get_playlist_videos': {
        const parsed = GetPlaylistVideosSchema.safeParse(args);
        if (!parsed.success) {
          return { response: { ok: false, error: 'playlistId is required.' } };
        }
        const videos = await database.videos
          .where('playlistId')
          .equals(parsed.data.playlistId)
          .toArray();
        videos.sort((a, b) => a.position - b.position);
        return {
          response: {
            ok: true,
            count: videos.length,
            videos: videos.slice(0, 40).map((v) => ({
              id: v.id,
              title: v.title,
              position: v.position,
              completed: v.completed,
            })),
          },
        };
      }

      case 'toggle_video_completed': {
        const parsed = ToggleVideoSchema.safeParse(args);
        if (!parsed.success) {
          return {
            response: { ok: false, error: 'videoId and completed boolean are required.' },
          };
        }
        const existing = await database.videos.get(parsed.data.videoId);
        if (!existing) {
          return { response: { ok: false, error: 'Video not found.' } };
        }
        const now = Date.now();
        await database.videos.update(existing.id, {
          completed: parsed.data.completed,
          completedAt: parsed.data.completed ? now : undefined,
        });
        await database.playlists.update(existing.playlistId, { updatedAt: now });
        return {
          response: {
            ok: true,
            videoId: existing.id,
            title: existing.title,
            completed: parsed.data.completed,
          },
          actionEvent: {
            id: makeId('act'),
            toolName: name,
            entityType: 'video',
            entityId: existing.id,
            targetTab: 'playlists',
            summaryAr: parsed.data.completed
              ? `تم تعليم الدرس كمكتمل: ${existing.title}`
              : `تم إلغاء اكتمال الدرس: ${existing.title}`,
            summaryEn: parsed.data.completed
              ? `Marked lesson done: ${existing.title}`
              : `Marked lesson incomplete: ${existing.title}`,
            timestamp: now,
          },
        };
      }

      case 'delete_playlist': {
        const parsed = DeleteEntitySchema.safeParse(args);
        if (!parsed.success) {
          return { response: { ok: false, error: 'Playlist id is required.' } };
        }
        if (parsed.data.confirmed !== true) {
          return {
            response: {
              ok: false,
              requiresConfirmation: true,
              error:
                'Deletion blocked: you must ask the user to explicitly confirm before calling delete_playlist with confirmed=true.',
            },
          };
        }
        const existing = await database.playlists.get(parsed.data.id);
        if (!existing) {
          return { response: { ok: false, error: 'Playlist not found.' } };
        }
        await database.transaction(
          'rw',
          database.playlists,
          database.videos,
          async () => {
            await database.videos.where('playlistId').equals(existing.id).delete();
            await database.playlists.delete(existing.id);
          },
        );
        const now = Date.now();
        return {
          response: { ok: true, deletedId: existing.id, title: existing.title },
          actionEvent: {
            id: makeId('act'),
            toolName: name,
            entityType: 'playlist',
            entityId: existing.id,
            targetTab: 'playlists',
            summaryAr: `تم حذف القائمة: ${existing.title}`,
            summaryEn: `Deleted playlist: ${existing.title}`,
            timestamp: now,
          },
        };
      }

      case 'navigate_to_tab': {
        const parsed = NavigateSchema.safeParse(args);
        if (!parsed.success) {
          return { response: { ok: false, error: 'Invalid target tab.' } };
        }
        context.onNavigate?.(parsed.data.tab);
        const now = Date.now();
        return {
          response: { ok: true, navigatedTo: parsed.data.tab },
          actionEvent: {
            id: makeId('act'),
            toolName: name,
            entityType: 'navigation',
            targetTab: parsed.data.tab,
            summaryAr: `تم فتح قسم: ${parsed.data.tab}`,
            summaryEn: `Opened section: ${parsed.data.tab}`,
            timestamp: now,
          },
        };
      }

      default:
        return { response: { ok: false, error: `Unknown tool: ${name}` } };
    }
  } catch {
    return {
      response: {
        ok: false,
        error: 'Failed to execute action on local workspace.',
      },
    };
  }
}
