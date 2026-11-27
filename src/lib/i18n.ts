'use client';

import { useSyncExternalStore } from 'react';
import { type Language, useSettingsStore } from '@/store/settings';

export const dictionaries = {
  ar: {
    brand: {
      name: 'مسار',
      latinName: 'Masar',
      tagline: 'مَسارك الذكي للتعلّم والإنتاجية — محلياً بالكامل',
      localFirstBadge: 'محلياً بالكامل · IndexedDB',
    },
    nav: {
      playlists: 'قوائم التشغيل',
      notes: 'الدفتر الذكي',
      tasks: 'لوحة المهام',
      settings: 'الإعدادات',
      menuOpen: 'فتح القائمة',
      menuClose: 'إغلاق القائمة',
      primaryNav: 'التنقل الرئيسي',
    },
    header: {
      languageToggle: 'English',
      languageAria: 'تبديل اللغة إلى الإنجليزية',
      themeLabel: {
        light: 'الوضع الفاتح',
        dark: 'الوضع الداكن',
        system: 'تلقائي (النظام)',
      },
      themeAria: 'تبديل مظهر التطبيق',
      openSettings: 'فتح الإعدادات',
      offlineReady: 'يعمل بدون إنترنت',
    },
    playlists: {
      title: 'متابع قوائم التشغيل',
      subtitle: 'استورد قوائم تشغيل أو فيديوهات يوتيوب وتابع تقدمك خطوة بخطوة محلياً.',
      importButton: 'استيراد قائمة أو فيديو',
      emptyTitle: 'لا توجد قوائم تشغيل بعد',
      emptyDescription: 'ابدأ باستيراد قائمة تشغيل أو فيديو يوتيوب لحفظه محلياً في متصفحك ومتابعة تقدمك.',
      searchPlaceholder: 'ابحث في القوائم والفيديوهات...',
      videosCount: 'فيديو',
      completedCount: 'مكتمل',
      deletePlaylist: 'حذف القائمة',
      confirmDelete: 'هل تريد حذف هذه القائمة وجميع فيديوهاتها؟',
      urlLabel: 'رابط قائمة التشغيل أو الفيديو من يوتيوب',
      urlPlaceholder: 'https://www.youtube.com/playlist?list=...',
      importing: 'جارٍ الاستيراد...',
      importSubmit: 'استيراد وحفظ محلياً',
      cancel: 'إلغاء',
      noResults: 'لا توجد نتائج مطابقة لبحثك.',
    },
    notes: {
      title: 'الدفتر الذكي (Markdown)',
      subtitle: 'دوّن ملاحظاتك الدراسية بصيغة Markdown واربطها بقوائم التشغيل مع مساعد Gemini الذكي.',
      newNote: 'ملاحظة جديدة',
      importMd: 'استيراد .md',
      exportMd: 'تصدير .md',
      deleteNote: 'حذف',
      emptyTitle: 'اختر ملاحظة أو أنشئ ملاحظة جديدة',
      emptyDescription: 'تُحفظ جميع ملاحظاتك محلياً في المتصفح مع معاينة فورية لـ Markdown.',
      searchPlaceholder: 'ابحث في الملاحظات أو الوسوم...',
      titlePlaceholder: 'عنوان الملاحظة...',
      tagsPlaceholder: 'وسوم مفصولة بفاصلة (مثال: react, ملخص)',
      contentPlaceholder: 'اكتب ملاحظاتك بصيغة Markdown هنا...',
      editorTab: 'محرر',
      previewTab: 'معاينة',
      splitTab: 'مزدوج',
      linkedPlaylist: 'ربط بقائمة تشغيل',
      noPlaylist: 'بدون ربط',
      aiTitle: 'مساعد مسار الذكي (Gemini)',
      aiSummarize: 'تلخيص',
      aiExplain: 'تبسيط وشرح',
      aiQuiz: 'اختبار سريع',
      aiAskPlaceholder: 'اسأل المساعد عن محتوى الملاحظة...',
      aiSend: 'إرسال',
      aiInsert: 'إدراج في الملاحظة',
      aiThinking: 'جارٍ التفكير...',
    },
    tasks: {
      title: 'لوحة المهام',
      subtitle: 'نظّم مهامك الدراسية ومواعيدك وربطها بمسارات التعلّم.',
      newTask: 'مهمة جديدة',
      titlePlaceholder: 'عنوان المهمة...',
      descriptionPlaceholder: 'وصف مختصر (اختياري)...',
      addTask: 'إضافة مهمة',
      allStatuses: 'الكل',
      status: {
        todo: 'قيد الانتظار',
        in_progress: 'قيد التنفيذ',
        done: 'مكتملة',
      },
      priorityLabel: 'الأولوية',
      priority: {
        low: 'منخفضة',
        medium: 'متوسطة',
        high: 'عالية',
      },
      dueDateLabel: 'تاريخ الاستحقاق',
      emptyTitle: 'لا توجد مهام حالياً',
      emptyDescription: 'أضف أول مهمة لتنظيم خطة دراستك ومتابعة إنجازاتك.',
      deleteTask: 'حذف المهمة',
    },
    settings: {
      title: 'إعدادات مسار',
      subtitle: 'التفضيلات ومفتاح Gemini الشخصي والنسخ الاحتياطي المحلي (JSON).',
      appearanceSection: 'المظهر واللغة',
      languageLabel: 'لغة الواجهة',
      themeLabel: 'المظهر',
      aiSection: 'إعدادات الذكاء الاصطناعي (BYOK)',
      aiKeyLabel: 'مفتاح Gemini API الشخصي (اختياري)',
      aiKeyPlaceholder: 'AIza...',
      aiKeyHint: 'يُحفظ في متصفحك فقط (localStorage) ويُرسل في ترويسة الطلب عند استخدام المساعد.',
      aiModelLabel: 'نموذج Gemini',
      backupSection: 'النسخ الاحتياطي واستعادة البيانات',
      exportJson: 'تصدير نسخة JSON',
      importJson: 'استيراد نسخة JSON',
      importModeLabel: 'طريقة الاستيراد',
      importMerge: 'دمج مع البيانات الحالية',
      importReplace: 'استبدال كل البيانات',
      clearData: 'مسح جميع البيانات المحلية',
      confirmClear: 'تحذير: سيتم حذف جميع القوائم والملاحظات والمهام محلياً. هل أنت متأكد؟',
      save: 'حفظ',
      close: 'إغلاق',
      savedNotice: 'تم الحفظ محلياً بنجاح',
    },
    common: {
      loading: 'جارٍ التحميل...',
      comingSoon: 'سيتم تفعيل هذه الوحدة في المرحلة القادمة.',
      items: 'عنصر',
    },
  },
  en: {
    brand: {
      name: 'Masar',
      latinName: 'Masar',
      tagline: 'Your local-first smart learning & productivity workspace',
      localFirstBadge: 'Local-First · IndexedDB',
    },
    nav: {
      playlists: 'Playlists',
      notes: 'Smart Notebook',
      tasks: 'To-Do Board',
      settings: 'Settings',
      menuOpen: 'Open menu',
      menuClose: 'Close menu',
      primaryNav: 'Primary navigation',
    },
    header: {
      languageToggle: 'العربية',
      languageAria: 'Switch language to Arabic',
      themeLabel: {
        light: 'Light mode',
        dark: 'Dark mode',
        system: 'System theme',
      },
      themeAria: 'Cycle color theme',
      openSettings: 'Open settings',
      offlineReady: 'Offline ready',
    },
    playlists: {
      title: 'Playlists Tracker',
      subtitle: 'Import YouTube playlists or single videos and track your progress locally.',
      importButton: 'Import Playlist or Video',
      emptyTitle: 'No playlists yet',
      emptyDescription: 'Import a YouTube playlist or video URL to store it locally in your browser and track completion.',
      searchPlaceholder: 'Search playlists and videos...',
      videosCount: 'videos',
      completedCount: 'completed',
      deletePlaylist: 'Delete playlist',
      confirmDelete: 'Delete this playlist and all of its videos?',
      urlLabel: 'YouTube Playlist or Video URL',
      urlPlaceholder: 'https://www.youtube.com/playlist?list=...',
      importing: 'Importing...',
      importSubmit: 'Import & Save Locally',
      cancel: 'Cancel',
      noResults: 'No playlists match your search.',
    },
    notes: {
      title: 'Smart Notebook (Markdown)',
      subtitle: 'Write Markdown study notes linked to playlists with the Gemini AI assistant.',
      newNote: 'New Note',
      importMd: 'Import .md',
      exportMd: 'Export .md',
      deleteNote: 'Delete',
      emptyTitle: 'Select or create a note',
      emptyDescription: 'All notes are stored locally in IndexedDB with live GitHub-flavored Markdown preview.',
      searchPlaceholder: 'Search notes or tags...',
      titlePlaceholder: 'Note title...',
      tagsPlaceholder: 'Comma-separated tags (e.g. react, summary)',
      contentPlaceholder: 'Write your Markdown notes here...',
      editorTab: 'Editor',
      previewTab: 'Preview',
      splitTab: 'Split',
      linkedPlaylist: 'Linked playlist',
      noPlaylist: 'None',
      aiTitle: 'Masar AI Assistant (Gemini)',
      aiSummarize: 'Summarize',
      aiExplain: 'Explain',
      aiQuiz: 'Quick Quiz',
      aiAskPlaceholder: 'Ask AI about this note...',
      aiSend: 'Send',
      aiInsert: 'Insert into note',
      aiThinking: 'Thinking...',
    },
    tasks: {
      title: 'To-Do Board',
      subtitle: 'Organize study tasks, priorities, and deadlines linked to your tracks.',
      newTask: 'New Task',
      titlePlaceholder: 'Task title...',
      descriptionPlaceholder: 'Short description (optional)...',
      addTask: 'Add Task',
      allStatuses: 'All',
      status: {
        todo: 'To Do',
        in_progress: 'In Progress',
        done: 'Done',
      },
      priorityLabel: 'Priority',
      priority: {
        low: 'Low',
        medium: 'Medium',
        high: 'High',
      },
      dueDateLabel: 'Due date',
      emptyTitle: 'No tasks yet',
      emptyDescription: 'Add your first task to organize your study plan and track progress.',
      deleteTask: 'Delete task',
    },
    settings: {
      title: 'Masar Settings',
      subtitle: 'Preferences, optional BYOK Gemini key, and local JSON backup/restore.',
      appearanceSection: 'Appearance & Language',
      languageLabel: 'Interface language',
      themeLabel: 'Theme',
      aiSection: 'AI Assistant (BYOK)',
      aiKeyLabel: 'Personal Gemini API Key (Optional)',
      aiKeyPlaceholder: 'AIza...',
      aiKeyHint: 'Stored only in your browser localStorage and sent via request header when using AI.',
      aiModelLabel: 'Gemini Model',
      backupSection: 'Backup & Restore',
      exportJson: 'Export JSON Backup',
      importJson: 'Import JSON Backup',
      importModeLabel: 'Import mode',
      importMerge: 'Merge with existing data',
      importReplace: 'Replace all local data',
      clearData: 'Clear All Local Data',
      confirmClear: 'Warning: this permanently deletes all local playlists, notes, and tasks. Continue?',
      save: 'Save',
      close: 'Close',
      savedNotice: 'Saved locally',
    },
    common: {
      loading: 'Loading...',
      comingSoon: 'This module will be activated in the next phase.',
      items: 'items',
    },
  },
} as const;

export type TranslationDict = (typeof dictionaries)[Language];

export function getDirection(lang: Language): 'rtl' | 'ltr' {
  return lang === 'ar' ? 'rtl' : 'ltr';
}

const emptySubscribe = () => () => {};

export function useHasHydrated(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
}

/**
 * Hydration-safe translation hook that always starts with the SSR default (`ar`)
 * until client mount, preventing React hydration mismatches with localStorage.
 */
export function useTranslation() {
  const storeLang = useSettingsStore((s) => s.lang);
  const hydrated = useHasHydrated();

  const lang: Language = hydrated ? storeLang : 'ar';

  return {
    lang,
    dir: getDirection(lang),
    isRtl: lang === 'ar',
    t: dictionaries[lang],
    hydrated,
  };
}
