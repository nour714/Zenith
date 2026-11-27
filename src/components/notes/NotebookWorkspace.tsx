'use client';

import { useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  BookOpen,
  Download,
  FilePlus2,
  Search,
  Tag,
  Trash2,
  Upload,
} from 'lucide-react';
import { AiAssistantPanel } from '@/components/notes/AiAssistantPanel';
import { MarkdownPreview } from '@/components/notes/MarkdownPreview';
import { db, type Note } from '@/lib/db';
import { useTranslation } from '@/lib/i18n';
import { cn } from '@/lib/utils';

type EditorMode = 'split' | 'edit' | 'preview';

async function createNoteInDb(
  defaultTitle: string,
  overrides?: Partial<Pick<Note, 'title' | 'content' | 'tags'>>,
): Promise<string> {
  const now = Date.now();
  const id = crypto.randomUUID();
  await db.notes.add({
    id,
    title: overrides?.title ?? defaultTitle,
    content: overrides?.content ?? '',
    tags: overrides?.tags ?? [],
    createdAt: now,
    updatedAt: now,
  });
  return id;
}

async function patchNoteInDb(id: string, patch: Partial<Note>) {
  await db.notes.update(id, {
    ...patch,
    updatedAt: Date.now(),
  });
}

async function deleteNoteInDb(id: string) {
  await db.notes.delete(id);
}

function parseTagsInput(raw: string): string[] {
  return Array.from(
    new Set(
      raw
        .split(',')
        .map((tag) => tag.trim())
        .filter(Boolean),
    ),
  );
}

export function NotebookWorkspace() {
  const { t } = useTranslation();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [mode, setMode] = useState<EditorMode>('split');

  const notes = useLiveQuery(
    () => db.notes.orderBy('updatedAt').reverse().toArray(),
    [],
  );
  const playlists = useLiveQuery(
    () => db.playlists.orderBy('updatedAt').reverse().toArray(),
    [],
  );
  const videos = useLiveQuery(() => db.videos.toArray(), []);

  const filteredNotes = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return notes ?? [];
    return (notes ?? []).filter(
      (note) =>
        note.title.toLowerCase().includes(query) ||
        note.content.toLowerCase().includes(query) ||
        note.tags.some((tag) => tag.toLowerCase().includes(query)),
    );
  }, [notes, search]);

  const activeNote = useMemo(() => {
    if (!notes || notes.length === 0) return null;
    if (selectedId) {
      const found = notes.find((n) => n.id === selectedId);
      if (found) return found;
    }
    return filteredNotes[0] ?? notes[0] ?? null;
  }, [notes, filteredNotes, selectedId]);

  const linkedVideos = useMemo(() => {
    if (!activeNote?.playlistId) return [];
    return (videos ?? [])
      .filter((v) => v.playlistId === activeNote.playlistId)
      .sort((a, b) => a.position - b.position);
  }, [activeNote, videos]);

  const handleCreateNote = async () => {
    const id = await createNoteInDb(t.notes.untitledNote);
    setSelectedId(id);
  };

  const handleImportMarkdown = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    const text = await file.text();
    const baseName = file.name.replace(/\.(md|markdown|txt)$/i, '').trim();
    const id = await createNoteInDb(t.notes.untitledNote, {
      title: baseName || t.notes.untitledNote,
      content: text,
    });
    setSelectedId(id);
  };

  const handleExportMarkdown = (note: Note) => {
    const safeName =
      note.title
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9\u0600-\u06FF_-]+/gi, '-')
        .replace(/^-+|-+$/g, '') || 'masar-note';
    const blob = new Blob([note.content], {
      type: 'text/markdown;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${safeName}.md`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleDeleteNote = async (note: Note) => {
    if (!window.confirm(t.notes.confirmDeleteNote)) return;
    await deleteNoteInDb(note.id);
    if (selectedId === note.id) {
      setSelectedId(null);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      {/* Header card */}
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-slate-50">
            {t.notes.title}
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {t.notes.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".md,.markdown,.txt,text/markdown,text/plain"
            onChange={(e) => void handleImportMarkdown(e)}
            className="hidden"
          />

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t.notes.importMd}</span>
          </button>

          <button
            type="button"
            onClick={() => void handleCreateNote()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2 text-xs font-medium text-white shadow-xs transition-colors hover:bg-teal-700"
          >
            <FilePlus2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t.notes.newNote}</span>
          </button>
        </div>
      </div>

      {/* Main grid */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Note list sidebar */}
        <div className="space-y-3 lg:col-span-4">
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 start-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.notes.searchPlaceholder}
              className="w-full rounded-xl border border-slate-200 bg-white py-2.5 ps-10 pe-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="max-h-[460px] space-y-2 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-2.5 dark:border-slate-800 dark:bg-slate-900">
            {notes === undefined ? (
              <p className="p-4 text-center text-xs text-slate-500">
                {t.common.loading}
              </p>
            ) : filteredNotes.length === 0 ? (
              <div className="p-6 text-center">
                <BookOpen
                  className="mx-auto h-7 w-7 text-slate-300 dark:text-slate-600"
                  aria-hidden="true"
                />
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                  {t.notes.emptyTitle}
                </p>
              </div>
            ) : (
              filteredNotes.map((note) => {
                const isSelected = activeNote?.id === note.id;
                return (
                  <button
                    key={note.id}
                    type="button"
                    onClick={() => setSelectedId(note.id)}
                    className={cn(
                      'w-full rounded-xl p-3 text-start transition-colors',
                      isSelected
                        ? 'bg-teal-50 ring-1 ring-teal-500/30 dark:bg-teal-950/50'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/60',
                    )}
                  >
                    <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {note.title || t.notes.untitledNote}
                    </p>
                    <p className="mt-1 line-clamp-2 text-xs text-slate-500 dark:text-slate-400">
                      {note.content.trim() || t.notes.contentPlaceholder}
                    </p>
                    {note.tags.length > 0 ? (
                      <div className="mt-2 flex flex-wrap gap-1">
                        {note.tags.slice(0, 4).map((tag) => (
                          <span
                            key={tag}
                            className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                          >
                            #{tag}
                          </span>
                        ))}
                      </div>
                    ) : null}
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Active note editor + AI */}
        <div className="space-y-4 lg:col-span-8">
          {!activeNote ? (
            <div className="flex flex-col items-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center dark:border-slate-700 dark:bg-slate-900">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-50 text-teal-600 dark:bg-teal-950/60 dark:text-teal-400">
                <BookOpen className="h-6 w-6" aria-hidden="true" />
              </div>
              <h3 className="mt-4 text-base font-semibold text-slate-900 dark:text-slate-50">
                {t.notes.emptyTitle}
              </h3>
              <p className="mt-1.5 max-w-md text-sm text-slate-600 dark:text-slate-400">
                {t.notes.emptyDescription}
              </p>
              <button
                type="button"
                onClick={() => void handleCreateNote()}
                className="mt-5 inline-flex items-center gap-2 rounded-xl bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-700"
              >
                <FilePlus2 className="h-4 w-4" aria-hidden="true" />
                <span>{t.notes.newNote}</span>
              </button>
            </div>
          ) : (
            <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
              {/* Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3 dark:border-slate-800">
                <div
                  role="group"
                  aria-label={t.notes.title}
                  className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1 dark:border-slate-700 dark:bg-slate-950"
                >
                  {(
                    [
                      ['edit', t.notes.editorTab],
                      ['split', t.notes.splitTab],
                      ['preview', t.notes.previewTab],
                    ] as const
                  ).map(([value, label]) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setMode(value)}
                      className={cn(
                        'rounded-lg px-2.5 py-1 text-xs font-medium transition-colors',
                        mode === value
                          ? 'bg-white text-teal-700 shadow-xs dark:bg-slate-800 dark:text-teal-300'
                          : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100',
                      )}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleExportMarkdown(activeNote)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t.notes.exportMd}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleDeleteNote(activeNote)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 px-3 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:border-rose-900/60 dark:text-rose-400 dark:hover:bg-rose-950/40"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t.notes.deleteNote}</span>
                  </button>
                </div>
              </div>

              {/* Title + Metadata */}
              <div className="space-y-3">
                <input
                  type="text"
                  value={activeNote.title}
                  onChange={(e) =>
                    void patchNoteInDb(activeNote.id, { title: e.target.value })
                  }
                  placeholder={t.notes.titlePlaceholder}
                  className="w-full border-0 bg-transparent text-lg font-bold text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-slate-50"
                />

                <div className="grid gap-2.5 sm:grid-cols-3">
                  <div className="relative">
                    <Tag
                      className="pointer-events-none absolute top-1/2 start-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                      aria-hidden="true"
                    />
                    <input
                      type="text"
                      defaultValue={activeNote.tags.join(', ')}
                      key={`tags-${activeNote.id}`}
                      onBlur={(e) =>
                        void patchNoteInDb(activeNote.id, {
                          tags: parseTagsInput(e.target.value),
                        })
                      }
                      placeholder={t.notes.tagsPlaceholder}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 py-1.5 ps-8 pe-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-teal-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                    />
                  </div>

                  <select
                    aria-label={t.notes.linkedPlaylist}
                    value={activeNote.playlistId ?? ''}
                    onChange={(e) =>
                      void patchNoteInDb(activeNote.id, {
                        playlistId: e.target.value || undefined,
                        videoId: undefined,
                      })
                    }
                    className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-800 focus:border-teal-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                  >
                    <option value="">
                      {t.notes.linkedPlaylist}: {t.notes.noPlaylist}
                    </option>
                    {(playlists ?? []).map((playlist) => (
                      <option key={playlist.id} value={playlist.id}>
                        {playlist.title}
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label={t.notes.linkedVideo}
                    value={activeNote.videoId ?? ''}
                    disabled={!activeNote.playlistId}
                    onChange={(e) =>
                      void patchNoteInDb(activeNote.id, {
                        videoId: e.target.value || undefined,
                      })
                    }
                    className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-800 focus:border-teal-500 focus:bg-white focus:outline-none disabled:opacity-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                  >
                    <option value="">
                      {t.notes.linkedVideo}: {t.notes.noVideo}
                    </option>
                    {linkedVideos.map((video) => (
                      <option key={video.id} value={video.id}>
                        {video.position + 1}. {video.title}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Editor & Preview panes */}
              <div
                className={cn(
                  'grid gap-4',
                  mode === 'split' ? 'md:grid-cols-2' : 'grid-cols-1',
                )}
              >
                {mode !== 'preview' ? (
                  <textarea
                    value={activeNote.content}
                    onChange={(e) =>
                      void patchNoteInDb(activeNote.id, {
                        content: e.target.value,
                      })
                    }
                    placeholder={t.notes.contentPlaceholder}
                    rows={12}
                    className="min-h-[280px] w-full resize-y rounded-xl border border-slate-200 bg-slate-50 p-3.5 font-mono text-xs leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-teal-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/20 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100"
                  />
                ) : null}

                {mode !== 'edit' ? (
                  <div className="min-h-[280px] overflow-y-auto rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950/40">
                    <MarkdownPreview
                      content={activeNote.content}
                      emptyPlaceholder={t.notes.contentPlaceholder}
                    />
                  </div>
                ) : null}
              </div>

              {/* AI Assistant */}
              <AiAssistantPanel
                noteContent={activeNote.content}
                onInsertReply={(markdown) => {
                  const separator = activeNote.content.trim() ? '\n\n---\n\n' : '';
                  void patchNoteInDb(activeNote.id, {
                    content: `${activeNote.content}${separator}${markdown}`,
                  });
                }}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
