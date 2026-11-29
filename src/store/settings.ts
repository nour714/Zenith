import { create } from 'zustand';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';

export type Language = 'ar' | 'en';

export const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash';

export interface SettingsState {
  lang: Language;
  geminiApiKey: string;
  geminiModel: string;
  notificationsEnabled: boolean;
  lastDailySummaryDate?: string;
  setLang: (lang: Language) => void;
  toggleLang: () => void;
  setGeminiApiKey: (key: string) => void;
  setGeminiModel: (model: string) => void;
  setNotificationsEnabled: (enabled: boolean) => void;
  setLastDailySummaryDate: (date: string) => void;
  resetSettings: () => void;
}

const INITIAL_SETTINGS = {
  lang: 'ar' as Language,
  geminiApiKey: '',
  geminiModel: DEFAULT_GEMINI_MODEL,
  notificationsEnabled: false,
  lastDailySummaryDate: undefined as string | undefined,
};

const noopStorage: StateStorage = {
  getItem: () => null,
  setItem: () => {},
  removeItem: () => {},
};

/**
 * Lightweight persisted settings store backed by localStorage (`masar-settings`).
 */
export const useSettingsStore = create<SettingsState>()(
  persist(
    (set, get) => ({
      ...INITIAL_SETTINGS,
      setLang: (lang) => set({ lang }),
      toggleLang: () => set({ lang: get().lang === 'ar' ? 'en' : 'ar' }),
      setGeminiApiKey: (geminiApiKey) => set({ geminiApiKey: geminiApiKey.trim() }),
      setGeminiModel: (geminiModel) =>
        set({ geminiModel: geminiModel.trim() || DEFAULT_GEMINI_MODEL }),
      setNotificationsEnabled: (notificationsEnabled) =>
        set({ notificationsEnabled }),
      setLastDailySummaryDate: (lastDailySummaryDate) =>
        set({ lastDailySummaryDate }),
      resetSettings: () => set({ ...INITIAL_SETTINGS }),
    }),
    {
      name: 'masar-settings',
      storage: createJSONStorage(() =>
        typeof window !== 'undefined' ? window.localStorage : noopStorage,
      ),
      partialize: (state) => ({
        lang: state.lang,
        geminiApiKey: state.geminiApiKey,
        geminiModel: state.geminiModel,
        notificationsEnabled: state.notificationsEnabled,
        lastDailySummaryDate: state.lastDailySummaryDate,
      }),
    },
  ),
);
