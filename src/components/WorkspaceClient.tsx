'use client';

import { AppShell } from '@/components/layout/AppShell';
import type { NavTab } from '@/components/layout/Sidebar';
import { NotebookWorkspace } from '@/components/notes/NotebookWorkspace';
import { PlaylistsWorkspace } from '@/components/playlists/PlaylistsWorkspace';
import { SettingsModal } from '@/components/settings/SettingsModal';
import { TaskBoard } from '@/components/tasks/TaskBoard';

export function WorkspaceClient() {
  const renderTab = (tab: NavTab) => {
    if (tab === 'playlists') {
      return <PlaylistsWorkspace />;
    }
    if (tab === 'notes') {
      return <NotebookWorkspace />;
    }
    if (tab === 'tasks') {
      return <TaskBoard />;
    }
    return <SettingsModal inline open onClose={() => {}} />;
  };

  return <AppShell initialTab="playlists" renderTab={renderTab} />;
}
