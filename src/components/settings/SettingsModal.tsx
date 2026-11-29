'use client';

import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Languages,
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
  isNotificationSupported,
  requestNotificationPermission,
  sendMasarNotification,
} from '@/lib/notifications';
import { useDialogFocus } from '@/lib/useDialogFocus';
import { cn } from '@/lib/utils';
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

type SettingsNoticeKey =
  | 'savedNotice'
  | 'notificationsTestSent'
  | 'exportSuccess'
  | 'importSuccess'
  | 'importError'
  | 'clearSuccess';

const AI_PRESETS = [
  { id: 'fast', model: 'gemini-2.5-flash' },
  { id: 'pro', model: 'gemini-2.5-pro' },
] as const;

export function SettingsModal({
  open,
  onClose,
  inline = false,
}: SettingsModalProps) {
  const { t, hydrated } = useTranslation();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  useDialogFocus(open && !inline, dialogRef);

  const lang = useSettingsStore((s) => s.lang);
  const geminiApiKey = useSettingsStore((s) => s.geminiApiKey);
  const geminiModel = useSettingsStore((s) => s.geminiModel);
  const notificationsEnabled = useSettingsStore((s) => s.notificationsEnabled);

  const setLang = useSettingsStore((s) => s.setLang);
  const setGeminiApiKey = useSettingsStore((s) => s.setGeminiApiKey);
  const setGeminiModel = useSettingsStore((s) => s.setGeminiModel);
  const setNotificationsEnabled = useSettingsStore(
    (s) => s.setNotificationsEnabled,
  );

  const [showKey, setShowKey] = useState(false);
  const [permissionState, setPermissionState] = useState<
    NotificationPermission | 'unsupported'
  >(() =>
    isNotificationSupported() ? Notification.permission : 'unsupported',
  );
  const [importMode, setImportMode] = useState<BackupImportMode>('merge');
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [notice, setNotice] = useState<{
    type: 'success' | 'error';
    key: SettingsNoticeKey;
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
  const isCustomModel = !AI_PRESETS.some((p) => p.model === safeModel);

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
      setNotice({ type: 'success', key: 'exportSuccess' });
    } catch {
      setNotice({ type: 'error', key: 'importError' });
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
      setNotice({ type: 'success', key: 'importSuccess' });
    } catch {
      setNotice({ type: 'error', key: 'importError' });
    }
  };

  const handleConfirmClear = async () => {
    await clearAllLocalData();
    setConfirmClearOpen(false);
    setNotice({ type: 'success', key: 'clearSuccess' });
  };

  const handleToggleNotifications = async () => {
    setNotice(null);
    if (notificationsEnabled) {
      setNotificationsEnabled(false);
      setNotice({ type: 'success', key: 'savedNotice' });
      return;
    }

    const perm = await requestNotificationPermission();
    setPermissionState(perm);
    if (perm === 'granted') {
      setNotificationsEnabled(true);
      setNotice({ type: 'success', key: 'savedNotice' });
    } else {
      setNotificationsEnabled(false);
    }
  };

  const handleSendTestNotification = async () => {
    setNotice(null);
    const perm = await requestNotificationPermission();
    setPermissionState(perm);
    if (perm !== 'granted') return;

    const sent = await sendMasarNotification({
      title: t.settings.notificationsTestTitle,
      body: t.settings.notificationsTestBody,
      tag: 'masar-test-notification',
      url: '/#tasks',
    });
    if (sent) {
      setNotice({ type: 'success', key: 'notificationsTestSent' });
    }
  };

  const cards = (
    <div className="space-y-4">
      {!inline ? (
        <div className="flex items-center justify-between px-1">
          <div>
            <h2 className="text-lg font-bold text-[#141518]">
              {t.settings.title}
            </h2>
            <p className="text-xs text-[#666A73]">{t.settings.subtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.settings.close}
            className="masar-btn-secondary min-h-[44px] min-w-[44px] p-0 sm:h-8 sm:w-8 sm:min-h-8 sm:min-w-8"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      ) : null}

      {/* Status notice */}
      {notice ? (
        <div
          role={notice.type === 'error' ? 'alert' : 'status'}
          className={
            notice.type === 'success'
              ? 'flex items-center gap-2 rounded-2xl border border-emerald-500/20 bg-white px-4 py-3 text-xs font-medium text-emerald-800 shadow-xs'
              : 'rounded-2xl border border-[#EF5A5A]/25 bg-white px-4 py-3 text-xs font-medium text-[#B91C1C] shadow-xs'
          }
        >
          {notice.type === 'success' ? (
            <CheckCircle2
              className="h-4 w-4 shrink-0 text-emerald-500"
              aria-hidden="true"
            />
          ) : null}
          <span>{t.settings[notice.key]}</span>
        </div>
      ) : null}

      {/* Card 1: Language */}
      <section className="masar-card p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F4F5F7] text-[#141518]">
              <Languages className="h-4.5 w-4.5" aria-hidden="true" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-[#141518]">
                {t.settings.appearanceSection}
              </h3>
              <p className="mt-0.5 text-xs text-[#666A73]">
                {t.settings.languageDesc}
              </p>
            </div>
          </div>

          <div
            role="group"
            aria-label={t.settings.languageLabel}
            className="masar-segmented-track shrink-0 self-start sm:self-center"
          >
            {(
              [
                ['ar', 'العربية'],
                ['en', 'English'],
              ] as const
            ).map(([code, label]) => (
              <button
                key={code}
                type="button"
                onClick={() => {
                  setLang(code);
                  setNotice({ type: 'success', key: 'savedNotice' });
                }}
                aria-pressed={safeLang === code}
                className={cn(
                  safeLang === code
                    ? 'masar-segmented-pill-active'
                    : 'masar-segmented-pill',
                )}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Card 2: Notifications & Reminders */}
      <section className="masar-card space-y-4 p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F4F5F7] text-[#141518]">
              <Bell className="h-4.5 w-4.5" aria-hidden="true" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-[#141518]">
                {t.settings.notificationsSection}
              </h3>
              <p className="mt-0.5 text-xs leading-relaxed text-[#666A73]">
                {t.settings.notificationsDesc}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start sm:self-center">
            <button
              type="button"
              role="switch"
              aria-checked={
                hydrated &&
                notificationsEnabled &&
                permissionState === 'granted'
              }
              aria-label={t.settings.notificationsEnable}
              disabled={permissionState === 'unsupported'}
              onClick={() => void handleToggleNotifications()}
              className={cn(
                'inline-flex min-h-10 items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50',
                hydrated &&
                  notificationsEnabled &&
                  permissionState === 'granted'
                  ? 'bg-[#DDF867] text-[#141518]'
                  : 'border border-black/[0.08] bg-[#F4F5F7] text-[#666A73] hover:text-[#141518]',
              )}
            >
              <span
                className={cn(
                  'h-2 w-2 rounded-full',
                  hydrated &&
                    notificationsEnabled &&
                    permissionState === 'granted'
                    ? 'bg-[#141518]'
                    : 'bg-[#62666F]',
                )}
                aria-hidden="true"
              />
              <span>
                {hydrated &&
                notificationsEnabled &&
                permissionState === 'granted'
                  ? t.settings.notificationsEnabled
                  : t.settings.notificationsDisabled}
              </span>
            </button>

            <button
              type="button"
              disabled={permissionState === 'unsupported'}
              onClick={() => void handleSendTestNotification()}
              className="masar-btn-secondary min-h-10 px-4 py-2"
            >
              <Bell className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t.settings.notificationsTest}</span>
            </button>
          </div>
        </div>

        {permissionState === 'denied' ? (
          <p className="rounded-xl border border-[#EF5A5A]/25 bg-[#EF5A5A]/10 px-3.5 py-2.5 text-xs font-medium text-[#B91C1C]">
            {t.settings.notificationsBlocked}
          </p>
        ) : permissionState === 'unsupported' ? (
          <p className="rounded-xl border border-black/[0.06] bg-[#F4F5F7] px-3.5 py-2.5 text-xs font-medium text-[#666A73]">
            {t.settings.notificationsUnsupported}
          </p>
        ) : null}
      </section>

      {/* Card 3: Masar Assistant */}
      <section className="masar-card space-y-4 p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#141518] text-white">
            <KeyRound className="h-4.5 w-4.5" aria-hidden="true" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-[#141518]">
              {t.settings.aiSection}
            </h3>
            <p className="mt-0.5 text-xs text-[#666A73]">{t.settings.aiDesc}</p>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="settings-gemini-key"
              className="block text-xs font-medium text-[#666A73]"
            >
              {t.settings.aiKeyLabel}
            </label>
            <div dir="ltr" className="relative mt-1.5">
              <input
                id="settings-gemini-key"
                type={showKey ? 'text' : 'password'}
                dir="ltr"
                value={safeKey}
                onChange={(e) => setGeminiApiKey(e.target.value)}
                placeholder={t.settings.aiKeyPlaceholder}
                className="w-full rounded-xl border border-black/[0.08] bg-[#F4F5F7] py-2.5 pl-3.5 pr-11 text-base text-[#141518] placeholder:text-[#62666F] focus:border-[#141518]/30 focus:bg-white sm:text-sm"
              />
              <button
                type="button"
                onClick={() => setShowKey((prev) => !prev)}
                aria-label={
                  showKey ? t.settings.aiHideKey : t.settings.aiShowKey
                }
                title={showKey ? t.settings.aiHideKey : t.settings.aiShowKey}
                className="absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full text-[#666A73] transition-colors hover:bg-white hover:text-[#141518]"
              >
                {showKey ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-[#666A73]">
              {t.settings.aiKeyHint}
            </p>
          </div>

          <div>
            <span className="block text-xs font-medium text-[#666A73]">
              {t.settings.aiModelLabel}
            </span>
            <div
              role="group"
              aria-label={t.settings.aiModelLabel}
              className="masar-segmented-track mt-1.5"
            >
              {AI_PRESETS.map((preset) => {
                const isSelected = safeModel === preset.model;
                const label =
                  preset.id === 'fast'
                    ? t.settings.aiPresetFast
                    : t.settings.aiPresetPro;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      setGeminiModel(preset.model);
                      setNotice({ type: 'success', key: 'savedNotice' });
                    }}
                    className={cn(
                      'flex-1 text-xs',
                      isSelected
                        ? 'masar-segmented-pill-active'
                        : 'masar-segmented-pill',
                    )}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            {isCustomModel ? (
              <input
                id="settings-gemini-model"
                type="text"
                dir="ltr"
                aria-label={t.settings.aiModelLabel}
                value={safeModel}
                onChange={(e) => setGeminiModel(e.target.value)}
                placeholder={DEFAULT_GEMINI_MODEL}
                className="mt-2 w-full rounded-xl border border-black/[0.08] bg-[#F4F5F7] px-3.5 py-2 text-base text-[#141518] placeholder:text-[#62666F] focus:border-[#141518]/30 focus:bg-white sm:text-sm"
              />
            ) : null}
          </div>
        </div>
      </section>

      {/* Card 3: Backup & Restore */}
      <section className="masar-card space-y-4 p-5 sm:p-6">
        <div>
          <h3 className="text-sm font-semibold text-[#141518]">
            {t.settings.backupSection}
          </h3>
          <p className="mt-0.5 text-xs text-[#666A73]">
            {t.settings.backupDesc}
          </p>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="application/json,.json"
          onChange={(e) => void handleImportFile(e)}
          className="hidden"
        />

        <div className="grid gap-3.5 sm:grid-cols-2">
          {/* Export block */}
          <div className="flex flex-col justify-between gap-3 rounded-xl border border-black/[0.06] bg-[#F7F8FA] p-4">
            <div>
              <p className="text-xs font-semibold text-[#141518]">
                {t.settings.exportTitle}
              </p>
              <p className="mt-0.5 text-xs text-[#666A73]">
                {t.settings.exportDesc}
              </p>
            </div>
            <div>
              <button
                type="button"
                onClick={() => void handleExport()}
                className="masar-btn-primary min-h-10 w-full px-5 py-2.5 text-sm sm:w-auto"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>{t.settings.exportJson}</span>
              </button>
            </div>
          </div>

          {/* Import block: Import Mode paired directly beside Import Backup */}
          <div className="flex flex-col justify-between gap-3 rounded-xl border border-black/[0.06] bg-[#F7F8FA] p-4">
            <div>
              <p className="text-xs font-semibold text-[#141518]">
                {t.settings.importTitle}
              </p>
              <p className="mt-0.5 text-xs text-[#666A73]">
                {t.settings.importModeLabel}
              </p>
            </div>

            <div className="flex flex-col items-stretch gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:gap-2">
              <div
                role="group"
                aria-label={t.settings.importModeLabel}
                className="masar-segmented-track self-start sm:self-auto"
              >
                {(
                  [
                    ['merge', t.settings.importMerge],
                    ['replace', t.settings.importReplace],
                  ] as const
                ).map(([modeValue, label]) => (
                  <button
                    key={modeValue}
                    type="button"
                    onClick={() => setImportMode(modeValue)}
                    className={cn(
                      importMode === modeValue
                        ? 'masar-segmented-pill-active'
                        : 'masar-segmented-pill',
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="masar-btn-secondary min-h-10 flex-1 px-4 py-2 sm:flex-initial"
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t.settings.importJson}</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Card 4: Danger Zone */}
      <section className="rounded-2xl border border-[#EF5A5A]/25 bg-white p-5 shadow-masar-card sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EF5A5A]/12 text-[#EF5A5A]">
              <AlertTriangle className="h-4.5 w-4.5" aria-hidden="true" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-[#141518]">
                {t.settings.dangerZoneTitle}
              </h3>
              <p className="mt-0.5 text-xs text-[#666A73]">
                {t.settings.dangerZoneDesc}
              </p>
            </div>
          </div>

          {!confirmClearOpen ? (
            <button
              type="button"
              onClick={() => setConfirmClearOpen(true)}
              className="inline-flex min-h-10 w-full shrink-0 items-center justify-center gap-1.5 rounded-full border border-[#EF5A5A]/30 bg-[#EF5A5A]/10 px-4 py-2 text-xs font-medium text-[#B91C1C] transition-colors hover:bg-[#EF5A5A]/15 sm:w-auto sm:self-center"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t.settings.clearData}</span>
            </button>
          ) : (
            <div className="flex flex-wrap items-center gap-2 self-start sm:self-center">
              <span className="text-xs font-medium text-[#B91C1C]">
                {t.settings.confirmClearPrompt}
              </span>
              <button
                type="button"
                onClick={() => setConfirmClearOpen(false)}
                className="masar-btn-secondary px-3.5 py-1.5"
              >
                {t.settings.cancelClearAction}
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmClear()}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#DC2626] px-4 py-2 text-xs font-medium text-white shadow-xs transition-colors hover:bg-[#B91C1C]"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t.settings.confirmClearAction}</span>
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );

  if (inline) {
    return <div className="w-full">{cards}</div>;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto overscroll-contain bg-black/20 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={t.settings.title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        className="w-full max-w-2xl rounded-2xl border border-black/[0.06] bg-[#F1F2F4] p-5 shadow-masar-modal sm:p-6"
      >
        {cards}
      </div>
    </div>
  );
}
