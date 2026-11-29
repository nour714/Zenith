import { db, type TaskItem } from '@/lib/db';
import { useSettingsStore } from '@/store/settings';

export interface MasarNotificationPayload {
  title: string;
  body: string;
  tag?: string;
  url?: string;
}

export function isNotificationSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export async function requestNotificationPermission(): Promise<
  NotificationPermission | 'unsupported'
> {
  if (!isNotificationSupported()) {
    return 'unsupported';
  }
  if (Notification.permission === 'granted') {
    return 'granted';
  }
  return await Notification.requestPermission();
}

export async function sendMasarNotification({
  title,
  body,
  tag,
  url = '/#tasks',
}: MasarNotificationPayload): Promise<boolean> {
  if (!isNotificationSupported() || Notification.permission !== 'granted') {
    return false;
  }

  const options: NotificationOptions & { vibrate?: number[] } = {
    body,
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    tag,
    vibrate: [150, 50, 150],
    data: { url },
  };

  try {
    if ('serviceWorker' in navigator) {
      const registration = await Promise.race([
        navigator.serviceWorker.ready,
        new Promise<null>((resolve) =>
          window.setTimeout(() => resolve(null), 1500),
        ),
      ]);
      if (registration) {
        await registration.showNotification(title, options);
        return true;
      }
    }
  } catch {
    // Fall back to standard Notification constructor below
  }

  try {
    new Notification(title, {
      body,
      icon: '/icons/icon-192.png',
      tag,
    });
    return true;
  } catch {
    return false;
  }
}

let isCheckingReminders = false;
let nextReminderTimerId: number | null = null;
const ONE_DAY_MS = 24 * 60 * 60 * 1000;

function getLocalDateKey(ms: number): string {
  const d = new Date(ms);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function clearScheduledTaskReminder(): void {
  if (typeof window !== 'undefined' && nextReminderTimerId !== null) {
    window.clearTimeout(nextReminderTimerId);
    nextReminderTimerId = null;
  }
}

export async function scheduleNextTaskReminder(): Promise<void> {
  if (typeof window === 'undefined') return;
  clearScheduledTaskReminder();

  if (!isNotificationSupported() || Notification.permission !== 'granted') {
    return;
  }
  if (!useSettingsStore.getState().notificationsEnabled) {
    return;
  }

  try {
    const now = Date.now();
    const pendingTasks = await db.tasks
      .where('status')
      .notEqual('done')
      .toArray();

    let nearestDelayMs: number | null = null;
    for (const task of pendingTasks) {
      if (!task.reminderAt || task.notifiedAt) continue;
      const reminderMs = new Date(task.reminderAt).getTime();
      if (Number.isNaN(reminderMs) || reminderMs <= now) continue;

      const delayMs = reminderMs - now;
      if (delayMs <= ONE_DAY_MS) {
        if (nearestDelayMs === null || delayMs < nearestDelayMs) {
          nearestDelayMs = delayMs;
        }
      }
    }

    if (nearestDelayMs !== null) {
      nextReminderTimerId = window.setTimeout(() => {
        nextReminderTimerId = null;
        void checkAndFireTaskReminders();
      }, nearestDelayMs + 50);
    }
  } catch {
    // Ignore IndexedDB errors during teardown
  }
}

export async function checkAndFireTaskReminders(): Promise<void> {
  if (isCheckingReminders) return;
  if (!isNotificationSupported() || Notification.permission !== 'granted') {
    clearScheduledTaskReminder();
    return;
  }

  const {
    notificationsEnabled,
    lastDailySummaryDate,
    lang,
    setLastDailySummaryDate,
  } = useSettingsStore.getState();

  if (!notificationsEnabled) {
    clearScheduledTaskReminder();
    return;
  }

  isCheckingReminders = true;
  try {
    const now = Date.now();
    const todayKey = getLocalDateKey(now);
    const pendingTasks = await db.tasks
      .where('status')
      .notEqual('done')
      .toArray();

    for (const task of pendingTasks) {
      if (!task.reminderAt || task.notifiedAt) continue;
      const reminderMs = new Date(task.reminderAt).getTime();
      if (Number.isNaN(reminderMs) || reminderMs > now) continue;

      const sent = await sendMasarNotification({
        title:
          lang === 'ar'
            ? `تذكير مهمة: ${task.title}`
            : `Task Reminder: ${task.title}`,
        body:
          task.description?.trim() ||
          (lang === 'ar'
            ? 'حان موعد هذه المهمة في مسار.'
            : 'It is time for this task in Masar.'),
        tag: `masar-task-${task.id}`,
        url: '/#tasks',
      });

      if (sent) {
        await db.tasks.update(task.id, {
          notifiedAt: Date.now(),
        });
      }
    }

    if (lastDailySummaryDate !== todayKey) {
      const dueOrOverdueCount = pendingTasks.filter(
        (task) => Boolean(task.dueDate) && (task.dueDate as string) <= todayKey,
      ).length;

      if (dueOrOverdueCount > 0) {
        const title =
          lang === 'ar'
            ? `لديك ${dueOrOverdueCount} مهام اليوم في مسار`
            : `You have ${dueOrOverdueCount} tasks today in Masar`;
        const body =
          lang === 'ar'
            ? 'افتح لوحة المهام لمتابعة خطتك الدراسية.'
            : 'Open your To-Do Board to stay on track.';

        const sent = await sendMasarNotification({
          title,
          body,
          tag: `masar-daily-${todayKey}`,
          url: '/#tasks',
        });

        if (sent) {
          setLastDailySummaryDate(todayKey);
        }
      }
    }
  } finally {
    isCheckingReminders = false;
    void scheduleNextTaskReminder();
  }
}

function formatIcsUtc(date: Date): string {
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

export function buildTaskIcsContent(task: TaskItem): string {
  let startDate: Date;
  if (task.reminderAt && !Number.isNaN(Date.parse(task.reminderAt))) {
    startDate = new Date(task.reminderAt);
  } else if (task.dueDate && /^\d{4}-\d{2}-\d{2}$/.test(task.dueDate)) {
    startDate = new Date(`${task.dueDate}T09:00:00`);
  } else {
    startDate = new Date(Date.now() + 60 * 60 * 1000);
  }

  const endDate = new Date(startDate.getTime() + 30 * 60 * 1000);
  const nowUtc = formatIcsUtc(new Date());
  const uid = `${task.id}@masar.local`;
  const summary = escapeIcsText(task.title);
  const description = escapeIcsText(
    task.description?.trim() || 'Masar study task reminder',
  );

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Masar//Study Workspace//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${nowUtc}`,
    `DTSTART:${formatIcsUtc(startDate)}`,
    `DTEND:${formatIcsUtc(endDate)}`,
    `SUMMARY:${summary}`,
    `DESCRIPTION:${description}`,
    'BEGIN:VALARM',
    'TRIGGER:-PT15M',
    'ACTION:DISPLAY',
    `DESCRIPTION:${summary}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n');
}

export function exportTaskToIcs(task: TaskItem): void {
  const ics = buildTaskIcsContent(task);
  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const safeName =
    task.title
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9\u0600-\u06FF_-]+/gi, '-')
      .replace(/^-+|-+$/g, '') || 'masar-task';

  const link = document.createElement('a');
  link.href = url;
  link.download = `${safeName}.ics`;
  link.click();
  URL.revokeObjectURL(url);
}
