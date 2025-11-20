import { createStore } from 'zustand/vanilla';
import { Settings } from '@/types/TSettings';

export interface SettingsStoreState {
  settings: Settings | null;
  isLoading: boolean;
  error: string | null;
  isValidatingKey: boolean;
  validationError: string | null;

  // Actions
  loadSettings: () => Promise<void>;
  updateSettings: (settings: Partial<Settings>) => Promise<void>;
  validateApiKey: (apiKey: string) => Promise<{ success: boolean; error?: string }>;
  setApiKey: (apiKey: string) => Promise<void>;
  reset: () => void;
}

export const settingsStore = createStore<SettingsStoreState>()((set, get) => ({
  settings: null,
  isLoading: false,
  error: null,
  isValidatingKey: false,
  validationError: null,

  loadSettings: async () => {
    set({ isLoading: true, error: null });
    try {
      const settings = await window.electronAPI.database.getSettings();
      set({ settings, isLoading: false });
    } catch (error: any) {
      console.error('Failed to load settings:', error);
      set({ 
        error: error.message || 'Failed to load settings', 
        isLoading: false 
      });
    }
  },

  updateSettings: async (partialSettings) => {
    const currentSettings = get().settings;
    if (!currentSettings) return;

    const newSettings = { ...currentSettings, ...partialSettings };
    set({ settings: newSettings });

    try {
      await window.electronAPI.database.updateSettings(newSettings);
    } catch (error: any) {
      console.error('Failed to update settings:', error);
      set({ settings: currentSettings, error: error.message });
    }
  },

  validateApiKey: async (apiKey: string) => {
    set({ isValidatingKey: true, validationError: null });
    try {
      const result = await window.electronAPI.agent.validateApiKey(apiKey);
      if (!result.success) {
        set({ validationError: result.error || 'Invalid API Key' });
      }
      return result;
    } catch (error: any) {
      const errorMsg = error.message || 'Validation failed';
      set({ validationError: errorMsg });
      return { success: false, error: errorMsg };
    } finally {
      set({ isValidatingKey: false });
    }
  },

  setApiKey: async (apiKey: string) => {
    const result = await get().validateApiKey(apiKey);
    if (result.success) {
      await get().updateSettings({ openRouterApiKey: apiKey });
    }
  },

  reset: () => {
    set({
      settings: null,
      isLoading: false,
      error: null,
      isValidatingKey: false,
      validationError: null,
    });
  },
}));