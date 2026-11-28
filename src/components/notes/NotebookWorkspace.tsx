'use client';

import { useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  BookOpen,
  ChevronDown,
  Download,
  FilePlus2,
  PanelLeftClose,
  PanelLeftOpen,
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

export type EditorMode = 'edit' | 'split' | 'preview';

interface NotebookWorkspaceProps {
  mode?: EditorMode;
  onModeChange?: (mode: EditorMode) => void;
  selectedId?: string | null;
  onSelectId?: (id: string | null) => void;
  showModeToolbar?: boolean;
  showCreateInSidebar?: boolean;
}

export async function createNoteInDb(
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

export function NotebookWorkspace({
  mode: controlledMode,
  onModeChange,
  selectedId: controlledSelectedId,
  onSelectId,
  showModeToolbar = true,
  showCreateInSidebar = true,
}: NotebookWorkspaceProps) {
  const { t } = useTranslation();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [internalSelectedId, setInternalSelectedId] = useState<string | null>(
    null,
  );
  const [search, setSearch] = useState('');
  const [internalMode, setInternalMode] = useState<EditorMode>('edit');
  const [notesListOpen, setNotesListOpen] = useState(true);

  const mode = controlledMode ?? internalMode;
  const setMode = onModeChange ?? setInternalMode;
  const selectedId =
    controlledSelectedId !== undefined
      ? controlledSelectedId
      : internalSelectedId;
  const setSelectedId = onSelectId ?? setInternalSelectedId;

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
    <div className="flex w-full flex-1 flex-col">
      <div className="flex flex-1 flex-col gap-4 lg:flex-row lg:items-stretch">
        {/* Collapsible Note List Panel */}
        {notesListOpen ? (
          <div className="flex w-full flex-col gap-3 lg:w-64 lg:shrink-0">
            <div className="masar-card flex items-center justify-between gap-2 p-3">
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
                className="masar-btn-secondary flex-1 whitespace-nowrap px-3 py-2"
              >
                <Upload className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{t.notes.importMd}</span>
              </button>

              {showCreateInSidebar ? (
                <button
                  type="button"
                  onClick={() => void handleCreateNote()}
                  className="masar-btn-primary flex-1 whitespace-nowrap px-3.5 py-2 text-xs"
                >
                  <FilePlus2
                    className="h-3.5 w-3.5 shrink-0"
                    aria-hidden="true"
                  />
                  <span>{t.notes.newNote}</span>
                </button>
              ) : null}
            </div>

            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 start-3.5 h-4 w-4 -translate-y-1/2 text-[#9498A1]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t.notes.searchPlaceholder}
                className="w-full rounded-2xl border border-black/[0.06] bg-white py-2.5 ps-10 pe-4 text-sm text-[#141518] shadow-[0_8px_24px_-12px_rgba(15,23,42,0.08)] placeholder:text-[#9498A1] focus:border-black/15 focus:outline-none"
              />
            </div>

            <div className="masar-card flex-1 space-y-1.5 overflow-y-auto p-2.5 lg:max-h-[calc(100vh-19rem)]">
              {notes === undefined ? (
                <p className="p-4 text-center text-xs text-[#666A73]">
                  {t.common.loading}
                </p>
              ) : filteredNotes.length === 0 ? (
                <div className="p-6 text-center">
                  <BookOpen
                    className="mx-auto h-7 w-7 text-[#9498A1]"
                    aria-hidden="true"
                  />
                  <p className="mt-2 text-xs text-[#666A73]">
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
                        'w-full rounded-xl p-3 text-start transition-all',
                        isSelected
                          ? 'border border-black/[0.08] bg-[#F7F8FA] shadow-2xs'
                          : 'border border-transparent hover:bg-[#F7F8FA]/70',
                      )}
                    >
                      <p
                        dir="auto"
                        className="truncate text-sm font-semibold text-[#141518]"
                      >
                        {note.title || t.notes.untitledNote}
                      </p>
                      <p
                        dir="auto"
                        className="mt-1 line-clamp-2 text-xs text-[#666A73]"
                      >
                        {note.content.trim() || t.notes.contentPlaceholder}
                      </p>
                      {note.tags.length > 0 ? (
                        <div className="mt-2 flex flex-wrap gap-1">
                          {note.tags.slice(0, 3).map((tag) => (
                            <span
                              key={tag}
                              className="rounded-full bg-[#E9EBEE]/90 px-2 py-0.5 text-[11px] font-medium text-[#666A73]"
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
        ) : null}

        {/* Active note editor + AI */}
        <div className="flex min-w-0 flex-1 flex-col">
          {!activeNote ? (
            <div className="masar-card flex min-h-[calc(100vh-11rem)] flex-1 flex-col items-center justify-center px-6 py-16 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#141518] text-white shadow-xs">
                <BookOpen className="h-6 w-6" aria-hidden="true" />
              </div>
              <h3 className="mt-4 text-base font-semibold text-[#141518]">
                {t.notes.emptyTitle}
              </h3>
              <p className="mt-1.5 max-w-md text-sm text-[#666A73]">
                {t.notes.emptyDescription}
              </p>
              <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                {!notesListOpen ? (
                  <button
                    type="button"
                    onClick={() => setNotesListOpen(true)}
                    className="masar-btn-secondary"
                  >
                    <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
                    <span>{t.notes.showNotesList}</span>
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => void handleCreateNote()}
                  className="masar-btn-primary px-5 py-2.5 text-sm"
                >
                  <FilePlus2 className="h-4 w-4" aria-hidden="true" />
                  <span>{t.notes.newNote}</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="masar-card flex min-h-[calc(100vh-11rem)] flex-1 flex-col space-y-4 p-5 sm:p-6">
              {/* Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-black/[0.06] pb-3.5">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setNotesListOpen((prev) => !prev)}
                    aria-label={
                      notesListOpen
                        ? t.notes.hideNotesList
                        : t.notes.showNotesList
                    }
                    title={
                      notesListOpen
                        ? t.notes.hideNotesList
                        : t.notes.showNotesList
                    }
                    className="masar-btn-secondary px-3 py-1.5"
                  >
                    {notesListOpen ? (
                      <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
                    )}
                    <span className="hidden sm:inline">
                      {notesListOpen
                        ? t.notes.hideNotesList
                        : t.notes.showNotesList}
                    </span>
                  </button>

                  {showModeToolbar ? (
                    <div
                      role="group"
                      aria-label={t.notes.title}
                      className="masar-segmented-track"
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
                            mode === value
                              ? 'masar-segmented-pill-active'
                              : 'masar-segmented-pill',
                          )}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleExportMarkdown(activeNote)}
                    className="masar-btn-secondary px-3.5 py-1.5"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t.notes.exportMd}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleDeleteNote(activeNote)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#EF5A5A]/25 bg-[#EF5A5A]/10 px-3.5 py-1.5 text-xs font-medium text-[#B91C1C] transition-colors hover:bg-[#EF5A5A]/15"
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
                  dir="auto"
                  value={activeNote.title}
                  onChange={(e) =>
                    void patchNoteInDb(activeNote.id, { title: e.target.value })
                  }
                  placeholder={t.notes.titlePlaceholder}
                  className="w-full border-0 bg-transparent text-xl font-bold text-[#141518] placeholder:text-[#9498A1] focus:outline-none"
                />

                {/* Full-width tags row */}
                <div className="relative">
                  <Tag
                    className="pointer-events-none absolute top-1/2 start-3.5 h-3.5 w-3.5 -translate-y-1/2 text-[#9498A1]"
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
                    className="w-full rounded-xl border border-black/[0.06] bg-[#F4F5F7] py-2 ps-9 pe-3.5 text-xs text-[#141518] placeholder:text-[#9498A1] focus:border-black/15 focus:bg-white focus:outline-none"
                  />
                </div>

                {/* Linked playlist & conditional video row */}
                <div
                  className={cn(
                    'grid gap-2.5',
                    activeNote.playlistId ? 'sm:grid-cols-2' : 'grid-cols-1',
                  )}
                >
                  <div className="relative">
                    <select
                      aria-label={t.notes.linkedPlaylist}
                      value={activeNote.playlistId ?? ''}
                      onChange={(e) =>
                        void patchNoteInDb(activeNote.id, {
                          playlistId: e.target.value || undefined,
                          videoId: undefined,
                        })
                      }
                      className="w-full appearance-none rounded-xl border border-black/[0.06] bg-[#F4F5F7] py-2 ps-3.5 pe-9 text-start text-xs text-[#141518] focus:border-black/15 focus:bg-white focus:outline-none"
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
                    <ChevronDown
                      className="pointer-events-none absolute top-1/2 end-3 h-4 w-4 -translate-y-1/2 text-[#666A73]"
                      aria-hidden="true"
                    />
                  </div>

                  {activeNote.playlistId ? (
                    <div className="relative">
                      <select
                        aria-label={t.notes.linkedVideo}
                        value={activeNote.videoId ?? ''}
                        onChange={(e) =>
                          void patchNoteInDb(activeNote.id, {
                            videoId: e.target.value || undefined,
                          })
                        }
                        className="w-full appearance-none rounded-xl border border-black/[0.06] bg-[#F4F5F7] py-2 ps-3.5 pe-9 text-start text-xs text-[#141518] focus:border-black/15 focus:bg-white focus:outline-none"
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
                      <ChevronDown
                        className="pointer-events-none absolute top-1/2 end-3 h-4 w-4 -translate-y-1/2 text-[#666A73]"
                        aria-hidden="true"
                      />
                    </div>
                  ) : null}
                </div>
              </div>

              {/* Equal-Height Editor & Preview panes */}
              <div
                className={cn(
                  'grid flex-1 items-stretch gap-4',
                  mode === 'split' ? 'md:grid-cols-2' : 'grid-cols-1',
                )}
              >
                {mode !== 'preview' ? (
                  <div className="flex flex-col space-y-1.5">
                    {mode === 'split' ? (
                      <p className="masar-section-label px-1">
                        {t.notes.editorLabel}
                      </p>
                    ) : null}
                    <textarea
                      dir="auto"
                      value={activeNote.content}
                      onChange={(e) =>
                        void patchNoteInDb(activeNote.id, {
                          content: e.target.value,
                        })
                      }
                      placeholder={t.notes.contentPlaceholder}
                      className="h-full min-h-[420px] w-full flex-1 resize-y rounded-xl border border-black/[0.06] bg-[#F4F5F7] p-4 text-sm leading-relaxed text-[#141518] placeholder:text-[#9498A1] focus:border-black/15 focus:bg-white focus:outline-none"
                    />
                  </div>
                ) : null}

                {mode !== 'edit' ? (
                  <div className="flex flex-col space-y-1.5">
                    <p className="masar-section-label px-1">
                      {t.notes.previewLabel}
                    </p>
                    <div className="h-full min-h-[420px] flex-1 overflow-x-hidden overflow-y-auto rounded-xl border border-black/[0.06] bg-white p-4">
                      <MarkdownPreview
                        content={activeNote.content}
                        emptyPlaceholder={t.notes.previewEmptyPlaceholder}
                      />
                    </div>
                  </div>
                ) : null}
              </div>

              {/* Collapsible AI Assistant */}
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
