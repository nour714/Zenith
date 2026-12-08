'use client';

import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { HomeDashboard } from '@/components/home/HomeDashboard';
import { AppShell } from '@/components/layout/AppShell';
import type {
  HeaderFilterConfig,
  HeaderPrimaryAction,
} from '@/components/layout/Header';
import type { NavTab } from '@/components/layout/Sidebar';
import {
  createNoteInDb,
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
import { VoiceAssistantWorkspace } from '@/components/voice/VoiceAssistantWorkspace';
import { db } from '@/lib/db';
import { useTranslation } from '@/lib/i18n';

export function WorkspaceClient() {
  const { t } = useTranslation();
  const [activeTab, setActiveTab] = useState<NavTab>('assistant');
  const [importModalOpen, setImportModalOpen] = useState(false);

  const [sidebarSearch, setSidebarSearch] = useState('');
  const [playlistFilter, setPlaylistFilter] = useState<PlaylistFilter>('all');
  const [expandedPlaylists, setExpandedPlaylists] = useState<
    Record<string, boolean>
  >({});
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string | null>(
    null,
  );

  const [noteMode, setNoteMode] = useState<EditorMode>('edit');
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);
  const [taskFormOpen, setTaskFormOpen] = useState(false);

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

    return undefined;
  }, [activeTab, playlistsCount, playlistFilter, noteMode, t]);

  const headerPrimaryAction: HeaderPrimaryAction | undefined = useMemo(() => {
    if (activeTab === 'playlists') {
      if ((playlistsCount ?? 0) === 0) return undefined;
      return {
        label: t.header.importCta,
        onClick: () => setImportModalOpen(true),
      };
    }

    if (activeTab === 'notes') {
      return {
        label: t.header.newNoteCta,
        onClick: () => {
          void createNoteInDb(t.notes.untitledNote).then((id) => {
            setSelectedNoteId(id);
          });
        },
      };
    }

    if (activeTab === 'tasks') {
      if (taskFormOpen) {
        return {
          label: t.header.closeTaskForm,
          onClick: () => setTaskFormOpen(false),
          variant: 'secondary',
          icon: 'close',
        };
      }
      return {
        label: t.header.newTaskCta,
        onClick: () => setTaskFormOpen(true),
        variant: 'primary',
        icon: 'plus',
      };
    }

    return undefined;
  }, [activeTab, playlistsCount, taskFormOpen, t]);

  const handleSelectPlaylistFromSidebar = (playlistId: string) => {
    setSelectedPlaylistId(playlistId);
    setExpandedPlaylists((prev) => ({ ...prev, [playlistId]: true }));
    setActiveTab('playlists');
  };

  const renderTab = (tab: NavTab) => {
    if (tab === 'assistant') {
      return <VoiceAssistantWorkspace onNavigate={setActiveTab} />;
    }
    if (tab === 'home') {
      return (
        <HomeDashboard
          onNavigate={setActiveTab}
          onOpenImport={() => setImportModalOpen(true)}
          onOpenPlaylist={handleSelectPlaylistFromSidebar}
          onOpenNote={(noteId) => {
            setSelectedNoteId(noteId);
            setActiveTab('notes');
          }}
          onQuickNote={() => {
            void createNoteInDb(t.notes.untitledNote).then((id) => {
              setSelectedNoteId(id);
              setActiveTab('notes');
            });
          }}
          onQuickTask={() => {
            setTaskFormOpen(true);
            setActiveTab('tasks');
          }}
        />
      );
    }
    if (tab === 'playlists') {
      return (
        <PlaylistsWorkspace
          filter={playlistFilter}
          onFilterChange={setPlaylistFilter}
          searchQuery={sidebarSearch}
          showSearch={false}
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
          selectedId={selectedNoteId}
          onSelectId={setSelectedNoteId}
          showModeToolbar={false}
          showCreateInSidebar={false}
        />
      );
    }
    if (tab === 'tasks') {
      return (
        <TaskBoard
          formOpen={taskFormOpen}
          onOpenForm={() => setTaskFormOpen(true)}
          onCloseForm={() => setTaskFormOpen(false)}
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
        onQuickImport={() => setImportModalOpen(true)}
        headerPrimaryAction={headerPrimaryAction}
        sidebarSearch={sidebarSearch}
        onSidebarSearchChange={setSidebarSearch}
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
