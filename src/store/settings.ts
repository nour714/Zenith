import { create } from 'zustand';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';

export type ThemeMode = 'light' | 'dark' | 'system';
export type Language = 'ar' | 'en';

export const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash';

export interface SettingsState {
  theme: ThemeMode;
  lang: Language;
  geminiApiKey: string;
  geminiModel: string;
  setTheme: (theme: ThemeMode) => void;
  cycleTheme: () => void;
  setLang: (lang: Language) => void;
  toggleLang: () => void;
  setGeminiApiKey: (key: string) => void;
  setGeminiModel: (model: string) => void;
  resetSettings: () => void;
}

const THEME_ORDER: ThemeMode[] = ['light', 'dark', 'system'];

const INITIAL_SETTINGS = {
  theme: 'system' as ThemeMode,
  lang: 'ar' as Language,
  geminiApiKey: '',
  geminiModel: DEFAULT_GEMINI_MODEL,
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
      setTheme: (theme) => set({ theme }),
      cycleTheme: () => {
        const current = get().theme;
        const nextIndex = (THEME_ORDER.indexOf(current) + 1) % THEME_ORDER.length;
        set({ theme: THEME_ORDER[nextIndex] });
      },
      setLang: (lang) => set({ lang }),
      toggleLang: () => set({ lang: get().lang === 'ar' ? 'en' : 'ar' }),
      setGeminiApiKey: (geminiApiKey) => set({ geminiApiKey: geminiApiKey.trim() }),
      setGeminiModel: (geminiModel) =>
        set({ geminiModel: geminiModel.trim() || DEFAULT_GEMINI_MODEL }),
      resetSettings: () => set({ ...INITIAL_SETTINGS }),
    }),
    {
      name: 'masar-settings',
      storage: createJSONStorage(() =>
        typeof window !== 'undefined' ? window.localStorage : noopStorage,
      ),
      partialize: (state) => ({
        theme: state.theme,
        lang: state.lang,
        geminiApiKey: state.geminiApiKey,
        geminiModel: state.geminiModel,
      }),
    },
  ),
);
