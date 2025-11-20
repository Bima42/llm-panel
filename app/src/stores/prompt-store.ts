import { createStore } from 'zustand/vanilla';
import { Prompt, CreatePromptInput, UpdatePromptInput } from '@/types/TPrompt';

export interface PromptStoreState {
  prompts: Prompt[];
  isLoading: boolean;
  error: string | null;

  // Actions
  fetchAllPrompts: () => Promise<void>;
  createPrompt: (input: CreatePromptInput) => Promise<Prompt | null>;
  updatePrompt: (id: string, updates: UpdatePromptInput) => Promise<void>;
  deletePrompt: (id: string) => Promise<void>;
  reset: () => void;
}

export const promptStore = createStore<PromptStoreState>()((set, get) => ({
  prompts: [],
  isLoading: false,
  error: null,

  fetchAllPrompts: async () => {
    set({ isLoading: true, error: null });
    try {
      const prompts = await window.electronAPI.database.getAllPrompts();
      set({ prompts, isLoading: false });
    } catch (error: any) {
      console.error('Failed to fetch prompts:', error);
      set({ error: error.message, isLoading: false });
    }
  },

  createPrompt: async (input) => {
    set({ isLoading: true, error: null });
    try {
      const newPrompt = await window.electronAPI.database.createPrompt(input);
      set((state) => ({
        prompts: [newPrompt, ...state.prompts],
        isLoading: false
      }));
      return newPrompt;
    } catch (error: any) {
      console.error('Failed to create prompt:', error);
      set({ error: error.message, isLoading: false });
      return null;
    }
  },

  updatePrompt: async (id, updates) => {
    set({ isLoading: true, error: null });
    try {
      await window.electronAPI.database.updatePrompt(id, updates);
      set((state) => ({
        prompts: state.prompts.map((p) => 
          p.id === id ? { ...p, ...updates, updatedAt: Date.now() } : p
        ),
        isLoading: false
      }));
    } catch (error: any) {
      console.error('Failed to update prompt:', error);
      set({ error: error.message, isLoading: false });
    }
  },

  deletePrompt: async (id) => {
    set({ isLoading: true, error: null });
    try {
      await window.electronAPI.database.deletePrompt(id);
      set((state) => ({
        prompts: state.prompts.filter((p) => p.id !== id),
        isLoading: false
      }));
    } catch (error: any) {
      console.error('Failed to delete prompt:', error);
      set({ error: error.message, isLoading: false });
    }
  },

  reset: () => {
    set({
      prompts: [],
      isLoading: false,
      error: null,
    });
  },
}));