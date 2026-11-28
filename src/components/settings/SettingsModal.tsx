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

  const lang = useSettingsStore((s) => s.lang);
  const geminiApiKey = useSettingsStore((s) => s.geminiApiKey);
  const geminiModel = useSettingsStore((s) => s.geminiModel);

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
    <div className="masar-card space-y-6 p-6">
      {/* Header */}
      <div className="flex items-start justify-between gap-3 border-b border-black/[0.06] pb-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#141518] text-white shadow-xs">
            <Settings className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-[#141518]">
              {t.settings.title}
            </h2>
            <p className="text-xs text-[#666A73]">{t.settings.subtitle}</p>
          </div>
        </div>

        {!inline ? (
          <button
            type="button"
            onClick={onClose}
            aria-label={t.settings.close}
            className="rounded-full p-1.5 text-[#666A73] transition-colors hover:bg-[#F4F5F7] hover:text-[#141518]"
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
              ? 'flex items-center gap-2 rounded-xl border border-emerald-500/20 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800'
              : 'rounded-xl border border-[#EF5A5A]/25 bg-[#EF5A5A]/10 px-3.5 py-2.5 text-xs font-medium text-[#B91C1C]'
          }
        >
          {notice.type === 'success' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          ) : null}
          <span>{notice.text}</span>
        </div>
      ) : null}

      {/* Language */}
      <section className="space-y-3">
        <h3 className="masar-section-label">{t.settings.appearanceSection}</h3>
        <div className="max-w-sm">
          <label
            htmlFor="settings-lang-select"
            className="block text-xs font-medium text-[#666A73]"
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
            className="mt-1.5 w-full rounded-xl border border-black/[0.08] bg-[#F4F5F7] px-3 py-2 text-sm text-[#141518] focus:border-[#141518]/30 focus:bg-white focus:outline-none"
          >
            <option value="ar">العربية (RTL)</option>
            <option value="en">English (LTR)</option>
          </select>
        </div>
      </section>

      {/* AI BYOK */}
      <section className="space-y-3 border-t border-black/[0.06] pt-5">
        <div className="flex items-center gap-2">
          <KeyRound className="h-4 w-4 text-[#141518]" aria-hidden="true" />
          <h3 className="masar-section-label">{t.settings.aiSection}</h3>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="settings-gemini-key"
              className="block text-xs font-medium text-[#666A73]"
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
              className="mt-1.5 w-full rounded-xl border border-black/[0.08] bg-[#F4F5F7] px-3 py-2 text-sm text-[#141518] placeholder:text-[#9498A1] focus:border-[#141518]/30 focus:bg-white focus:outline-none"
            />
            <p className="mt-1.5 text-[11px] text-[#666A73]">
              {t.settings.aiKeyHint}
            </p>
          </div>

          <div>
            <label
              htmlFor="settings-gemini-model"
              className="block text-xs font-medium text-[#666A73]"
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
              className="mt-1.5 w-full rounded-xl border border-black/[0.08] bg-[#F4F5F7] px-3 py-2 text-sm text-[#141518] placeholder:text-[#9498A1] focus:border-[#141518]/30 focus:bg-white focus:outline-none"
            />
          </div>
        </div>
      </section>

      {/* JSON Backup & Restore */}
      <section className="space-y-4 border-t border-black/[0.06] pt-5">
        <h3 className="masar-section-label">{t.settings.backupSection}</h3>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1">
            <label
              htmlFor="settings-import-mode"
              className="block text-xs font-medium text-[#666A73]"
            >
              {t.settings.importModeLabel}
            </label>
            <select
              id="settings-import-mode"
              value={importMode}
              onChange={(e) =>
                setImportMode(e.target.value as BackupImportMode)
              }
              className="mt-1.5 w-full rounded-xl border border-black/[0.08] bg-[#F4F5F7] px-3 py-2 text-xs font-medium text-[#141518] focus:border-[#141518]/30 focus:bg-white focus:outline-none"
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
              className="masar-btn-primary px-4 py-2"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t.settings.exportJson}</span>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="masar-btn-secondary px-4 py-2"
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t.settings.importJson}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleClearData()}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#EF5A5A]/25 bg-[#EF5A5A]/10 px-4 py-2 text-xs font-medium text-[#B91C1C] transition-colors hover:bg-[#EF5A5A]/15"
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
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/30 p-4 backdrop-blur-xs"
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
