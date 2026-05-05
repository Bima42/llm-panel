import { createStore } from "zustand/vanilla";
import type { CustomModel } from "@/types/TModel";
import type { ConversationConfig, Settings } from "@/types/TSettings";

export interface SettingsStoreState {
  settings: Settings | null;
  isLoading: boolean;
  error: string | null;
  isValidatingKey: boolean;
  validationError: string | null;

  loadSettings: () => Promise<void>;
  updateSettings: (settings: Partial<Settings>) => Promise<void>;
  validateApiKey: (
    apiKey: string,
  ) => Promise<{ success: boolean; error?: string }>;
  setApiKey: (apiKey: string) => Promise<void>;
  toggleFavoriteModel: (modelId: string) => Promise<void>;
  addCustomModel: (model: CustomModel) => Promise<void>;
  updateCustomModel: (id: string, model: CustomModel) => Promise<void>;
  deleteCustomModel: (id: string) => Promise<void>;
  addConfiguration: (config: Omit<ConversationConfig, "id">) => Promise<void>;
  updateConfiguration: (
    id: string,
    updates: Partial<Omit<ConversationConfig, "id">>,
  ) => Promise<void>;
  deleteConfiguration: (id: string) => Promise<void>;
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
      console.error("Failed to load settings:", error);
      set({
        error: error.message || "Failed to load settings",
        isLoading: false,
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
      console.error("Failed to update settings:", error);
      set({ settings: currentSettings, error: error.message });
    }
  },

  validateApiKey: async (apiKey: string) => {
    set({ isValidatingKey: true, validationError: null });
    try {
      const result = await window.electronAPI.agent.validateApiKey(apiKey);
      if (!result.success) {
        set({ validationError: result.error || "Invalid API Key" });
      }
      return result;
    } catch (error: any) {
      const errorMsg = error.message || "Validation failed";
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

  toggleFavoriteModel: async (modelId: string) => {
    const current = get().settings;
    if (!current) return;

    const currentFavorites = current.favoriteModelIds ?? [];
    const isFavorite = currentFavorites.includes(modelId);
    const favoriteModelIds = isFavorite
      ? currentFavorites.filter((id) => id !== modelId)
      : [...currentFavorites, modelId];

    await get().updateSettings({ favoriteModelIds });
  },

  addCustomModel: async (model: CustomModel) => {
    const current = get().settings;
    if (!current) return;

    const customModels = [...(current.customModels ?? []), model];
    await get().updateSettings({ customModels });
  },

  updateCustomModel: async (id: string, model: CustomModel) => {
    const current = get().settings;
    if (!current) return;

    const customModels = (current.customModels ?? []).map((m) =>
      m.id === id ? model : m,
    );
    await get().updateSettings({ customModels });
  },

  deleteCustomModel: async (id: string) => {
    const current = get().settings;
    if (!current) return;

    const customModels = (current.customModels ?? []).filter(
      (m) => m.id !== id,
    );
    const favoriteModelIds = (current.favoriteModelIds ?? []).filter(
      (fid) => fid !== id,
    );
    await get().updateSettings({ customModels, favoriteModelIds });
  },

  addConfiguration: async (config: Omit<ConversationConfig, "id">) => {
    const current = get().settings;
    if (!current) return;

    const newConfig: ConversationConfig = {
      ...config,
      id: crypto.randomUUID(),
    };
    const configurations = [...(current.configurations ?? []), newConfig];
    await get().updateSettings({ configurations });
  },

  updateConfiguration: async (
    id: string,
    updates: Partial<Omit<ConversationConfig, "id">>,
  ) => {
    const current = get().settings;
    if (!current) return;

    const configurations = (current.configurations ?? []).map((c) =>
      c.id === id ? { ...c, ...updates } : c,
    );
    await get().updateSettings({ configurations });
  },

  deleteConfiguration: async (id: string) => {
    const current = get().settings;
    if (!current) return;

    const configurations = (current.configurations ?? []).filter(
      (c) => c.id !== id,
    );
    await get().updateSettings({ configurations });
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
