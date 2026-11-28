'use client';

import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { AppShell } from '@/components/layout/AppShell';
import type { HeaderFilterConfig } from '@/components/layout/Header';
import type { NavTab } from '@/components/layout/Sidebar';
import {
  type EditorMode,
  NotebookWorkspace,
} from '@/components/notes/NotebookWorkspace';
import { ImportPlaylistModal } from '@/components/playlists/ImportPlaylistModal';
import {
  type PlaylistFilter,
  PlaylistsWorkspace,
} from '@/components/playlists/PlaylistsWorkspace';
import { SettingsModal } from '@/components/settings/SettingsModal';
import { TaskBoard } from '@/components/tasks/TaskBoard';
import { db, type TaskStatus } from '@/lib/db';
import { useTranslation } from '@/lib/i18n';

export function WorkspaceClient() {
  const { t } = useTranslation();
  const [activeTab, setActiveTab] = useState<NavTab>('playlists');
  const [importModalOpen, setImportModalOpen] = useState(false);

  const [playlistFilter, setPlaylistFilter] = useState<PlaylistFilter>('all');
  const [expandedPlaylists, setExpandedPlaylists] = useState<
    Record<string, boolean>
  >({});
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string | null>(
    null,
  );

  const [noteMode, setNoteMode] = useState<EditorMode>('split');
  const [taskStatusFilter, setTaskStatusFilter] = useState<TaskStatus | 'all'>(
    'all',
  );

  const playlistsCount = useLiveQuery(() => db.playlists.count(), []);

  const headerFilter: HeaderFilterConfig | undefined = useMemo(() => {
    if (activeTab === 'playlists') {
      if ((playlistsCount ?? 0) === 0) return undefined;
      return {
        ariaLabel: t.playlists.title,
        value: playlistFilter,
        options: [
          { value: 'all', label: t.playlists.filterAll },
          { value: 'active', label: t.playlists.filterActive },
          { value: 'completed', label: t.playlists.filterCompleted },
        ],
        onChange: (value) => setPlaylistFilter(value as PlaylistFilter),
      };
    }

    if (activeTab === 'notes') {
      return {
        ariaLabel: t.notes.title,
        value: noteMode,
        options: [
          { value: 'edit', label: t.notes.editorTab },
          { value: 'split', label: t.notes.splitTab },
          { value: 'preview', label: t.notes.previewTab },
        ],
        onChange: (value) => setNoteMode(value as EditorMode),
      };
    }

    if (activeTab === 'tasks') {
      return {
        ariaLabel: t.tasks.title,
        value: taskStatusFilter,
        options: [
          { value: 'all', label: t.tasks.allStatuses },
          { value: 'todo', label: t.tasks.status.todo },
          { value: 'in_progress', label: t.tasks.status.in_progress },
          { value: 'done', label: t.tasks.status.done },
        ],
        onChange: (value) => setTaskStatusFilter(value as TaskStatus | 'all'),
      };
    }

    return undefined;
  }, [activeTab, playlistsCount, playlistFilter, noteMode, taskStatusFilter, t]);

  const handleSelectPlaylistFromSidebar = (playlistId: string) => {
    setSelectedPlaylistId(playlistId);
    setExpandedPlaylists((prev) => ({ ...prev, [playlistId]: true }));
    setActiveTab('playlists');
  };

  const showHeaderImportCta = !(
    activeTab === 'playlists' && (playlistsCount ?? 0) === 0
  );

  const renderTab = (tab: NavTab) => {
    if (tab === 'playlists') {
      return (
        <PlaylistsWorkspace
          filter={playlistFilter}
          onFilterChange={setPlaylistFilter}
          expandedIds={expandedPlaylists}
          onToggleExpand={(id) =>
            setExpandedPlaylists((prev) => ({ ...prev, [id]: !prev[id] }))
          }
          onOpenImport={() => setImportModalOpen(true)}
          showHeaderFilter={false}
        />
      );
    }
    if (tab === 'notes') {
      return (
        <NotebookWorkspace
          mode={noteMode}
          onModeChange={setNoteMode}
          showModeToolbar={false}
        />
      );
    }
    if (tab === 'tasks') {
      return (
        <TaskBoard
          statusFilter={taskStatusFilter}
          onStatusFilterChange={setTaskStatusFilter}
          showStatusPills={false}
        />
      );
    }
    return <SettingsModal inline open onClose={() => {}} />;
  };

  return (
    <>
      <AppShell
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onQuickImport={
          showHeaderImportCta ? () => setImportModalOpen(true) : undefined
        }
        selectedPlaylistId={selectedPlaylistId}
        onSelectPlaylist={handleSelectPlaylistFromSidebar}
        headerFilter={headerFilter}
        renderTab={renderTab}
      />

      <ImportPlaylistModal
        open={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        onImported={(playlistId) => {
          setSelectedPlaylistId(playlistId);
          setExpandedPlaylists((prev) => ({ ...prev, [playlistId]: true }));
          setActiveTab('playlists');
        }}
      />
    </>
  );
}
