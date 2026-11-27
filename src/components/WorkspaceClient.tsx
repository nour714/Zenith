'use client';

import { AppShell } from '@/components/layout/AppShell';
import type { NavTab } from '@/components/layout/Sidebar';
import { NotebookWorkspace } from '@/components/notes/NotebookWorkspace';
import { PlaylistsWorkspace } from '@/components/playlists/PlaylistsWorkspace';
import { TaskBoard } from '@/components/tasks/TaskBoard';
import { useTranslation } from '@/lib/i18n';

export function WorkspaceClient() {
  const { t } = useTranslation();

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

    return (
      <section className="mx-auto max-w-4xl rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-50">
          {t.nav[tab]}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
          {t.settings.subtitle}
        </p>
        <div className="mt-4 inline-flex items-center rounded-lg bg-teal-50 px-3 py-1.5 text-xs font-medium text-teal-700 dark:bg-teal-950/60 dark:text-teal-300">
          {t.common.comingSoon}
        </div>
      </section>
    );
  };

  return <AppShell initialTab="playlists" renderTab={renderTab} />;
}
