'use client';

import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  KeyRound,
  Settings,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  type BackupImportMode,
  clearAllLocalData,
  exportLocalBackup,
  importLocalBackup,
  serializeBackup,
} from '@/lib/backup';
import { useTranslation } from '@/lib/i18n';
import {
  DEFAULT_GEMINI_MODEL,
  type Language,
  type ThemeMode,
  useSettingsStore,
} from '@/store/settings';

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  inline?: boolean;
}

export function SettingsModal({
  open,
  onClose,
  inline = false,
}: SettingsModalProps) {
  const { t, hydrated } = useTranslation();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const theme = useSettingsStore((s) => s.theme);
  const lang = useSettingsStore((s) => s.lang);
  const geminiApiKey = useSettingsStore((s) => s.geminiApiKey);
  const geminiModel = useSettingsStore((s) => s.geminiModel);

  const setTheme = useSettingsStore((s) => s.setTheme);
  const setLang = useSettingsStore((s) => s.setLang);
  const setGeminiApiKey = useSettingsStore((s) => s.setGeminiApiKey);
  const setGeminiModel = useSettingsStore((s) => s.setGeminiModel);

  const [importMode, setImportMode] = useState<BackupImportMode>('merge');
  const [notice, setNotice] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    if (!open || inline) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, inline, onClose]);

  if (!open && !inline) return null;

  const safeLang: Language = hydrated ? lang : 'ar';
  const safeTheme: ThemeMode = hydrated ? theme : 'system';
  const safeKey = hydrated ? geminiApiKey : '';
  const safeModel = hydrated ? geminiModel : DEFAULT_GEMINI_MODEL;

  const handleExport = async () => {
    setNotice(null);
    try {
      const payload = await exportLocalBackup();
      const json = serializeBackup(payload);
      const dateStamp = new Date().toISOString().slice(0, 10);
      const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `masar-backup-${dateStamp}.json`;
      link.click();
      URL.revokeObjectURL(url);
      setNotice({ type: 'success', text: t.settings.exportSuccess });
    } catch {
      setNotice({ type: 'error', text: t.settings.importError });
    }
  };

  const handleImportFile = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setNotice(null);
    try {
      const rawJson = await file.text();
      await importLocalBackup(rawJson, importMode);
      setNotice({ type: 'success', text: t.settings.importSuccess });
    } catch {
      setNotice({ type: 'error', text: t.settings.importError });
    }
  };

  const handleClearData = async () => {
    if (!window.confirm(t.settings.confirmClear)) return;
    await clearAllLocalData();
    setNotice({ type: 'success', text: t.settings.clearSuccess });
  };

  const content = (
    <div className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
      {/* Header */}
      <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4 dark:border-slate-800">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-600 dark:bg-teal-950/60 dark:text-teal-400">
            <Settings className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-50">
              {t.settings.title}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {t.settings.subtitle}
            </p>
          </div>
        </div>

        {!inline ? (
          <button
            type="button"
            onClick={onClose}
            aria-label={t.settings.close}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        ) : null}
      </div>

      {/* Status notice */}
      {notice ? (
        <div
          role={notice.type === 'error' ? 'alert' : 'status'}
          className={
            notice.type === 'success'
              ? 'flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300'
              : 'rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300'
          }
        >
          {notice.type === 'success' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          ) : null}
          <span>{notice.text}</span>
        </div>
      ) : null}

      {/* Appearance & Language */}
      <section className="space-y-3">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          {t.settings.appearanceSection}
        </h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="settings-lang-select"
              className="block text-xs font-medium text-slate-600 dark:text-slate-400"
            >
              {t.settings.languageLabel}
            </label>
            <select
              id="settings-lang-select"
              value={safeLang}
              onChange={(e) => {
                setLang(e.target.value as Language);
                setNotice({ type: 'success', text: t.settings.savedNotice });
              }}
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-teal-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            >
              <option value="ar">العربية (RTL)</option>
              <option value="en">English (LTR)</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="settings-theme-select"
              className="block text-xs font-medium text-slate-600 dark:text-slate-400"
            >
              {t.settings.themeLabel}
            </label>
            <select
              id="settings-theme-select"
              value={safeTheme}
              onChange={(e) => {
                setTheme(e.target.value as ThemeMode);
                setNotice({ type: 'success', text: t.settings.savedNotice });
              }}
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-teal-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            >
              <option value="light">{t.header.themeLabel.light}</option>
              <option value="dark">{t.header.themeLabel.dark}</option>
              <option value="system">{t.header.themeLabel.system}</option>
            </select>
          </div>
        </div>
      </section>

      {/* AI BYOK */}
      <section className="space-y-3 border-t border-slate-100 pt-5 dark:border-slate-800">
        <div className="flex items-center gap-2">
          <KeyRound
            className="h-4 w-4 text-teal-600 dark:text-teal-400"
            aria-hidden="true"
          />
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {t.settings.aiSection}
          </h3>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="settings-gemini-key"
              className="block text-xs font-medium text-slate-600 dark:text-slate-400"
            >
              {t.settings.aiKeyLabel}
            </label>
            <input
              id="settings-gemini-key"
              type="password"
              dir="ltr"
              value={safeKey}
              onChange={(e) => setGeminiApiKey(e.target.value)}
              placeholder={t.settings.aiKeyPlaceholder}
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
            <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
              {t.settings.aiKeyHint}
            </p>
          </div>

          <div>
            <label
              htmlFor="settings-gemini-model"
              className="block text-xs font-medium text-slate-600 dark:text-slate-400"
            >
              {t.settings.aiModelLabel}
            </label>
            <input
              id="settings-gemini-model"
              type="text"
              dir="ltr"
              value={safeModel}
              onChange={(e) => setGeminiModel(e.target.value)}
              placeholder={DEFAULT_GEMINI_MODEL}
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
        </div>
      </section>

      {/* JSON Backup & Restore */}
      <section className="space-y-4 border-t border-slate-100 pt-5 dark:border-slate-800">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          {t.settings.backupSection}
        </h3>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1">
            <label
              htmlFor="settings-import-mode"
              className="block text-xs font-medium text-slate-600 dark:text-slate-400"
            >
              {t.settings.importModeLabel}
            </label>
            <select
              id="settings-import-mode"
              value={importMode}
              onChange={(e) =>
                setImportMode(e.target.value as BackupImportMode)
              }
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-900 focus:border-teal-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            >
              <option value="merge">{t.settings.importMerge}</option>
              <option value="replace">{t.settings.importReplace}</option>
            </select>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={(e) => void handleImportFile(e)}
            className="hidden"
          />

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void handleExport()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-medium text-white shadow-xs transition-colors hover:bg-teal-700"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t.settings.exportJson}</span>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t.settings.importJson}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleClearData()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-700 transition-colors hover:bg-rose-100 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300 dark:hover:bg-rose-900/50"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t.settings.clearData}</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );

  if (inline) {
    return <div className="mx-auto max-w-4xl">{content}</div>;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={t.settings.title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl">{content}</div>
    </div>
  );
}
