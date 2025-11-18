import { createStore } from 'zustand/vanilla';
import { Chat, CreateChatInput, UpdateChatInput } from '@/types/TChat';
import { Model as OpenRouterModel } from '@openrouter/sdk/models';

export interface ChatStoreState {
  // State de gestion des chats
  chats: Chat[];
  currentChat: Chat | null;
  isLoading: boolean;
  error: string | null;

  models: OpenRouterModel[];
  isLoadingModels: boolean;
  modelsError: string | null;

  // Actions
  fetchAllChats: () => Promise<void>;
  loadChat: (id: string) => Promise<void>;
  createChat: (input: CreateChatInput) => Promise<Chat | null>;
  updateCurrentChat: (updates: UpdateChatInput) => Promise<void>;
  deleteChat: (id: string) => Promise<void>;
  setCurrentChat: (chat: Chat | null) => void;
  setModelForCurrentChat: (modelId: string) => Promise<void>;
  fetchModels: () => Promise<void>;
  reset: () => void;
}

const initialState = {
  chats: [],
  currentChat: null,
  isLoading: false,
  error: null,
  models: [],
  isLoadingModels: false,
  modelsError: null,
};

export const chatStore = createStore<ChatStoreState>()((set, get) => ({
  ...initialState,

  fetchAllChats: async () => {
    set({ isLoading: true, error: null });
    try {
      const chats = await window.electronAPI.database.getAllChats();
      set({ chats, isLoading: false });
    } catch (e: any) {
      console.error('Failed to fetch all chats:', e);
      set({ error: e.message || 'An unknown error occurred', isLoading: false });
    }
  },

  loadChat: async (id: string) => {
    set({ isLoading: true, error: null });
    try {
      const chat = await window.electronAPI.database.getChatById(id);
      set({ currentChat: chat, isLoading: false });
    } catch (e: any) {
      console.error(`Failed to load chat ${id}:`, e);
      set({ error: e.message || 'An unknown error occurred', isLoading: false });
    }
  },

  createChat: async (input: CreateChatInput) => {
    set({ isLoading: true, error: null });
    try {
      const newChat = await window.electronAPI.database.createChat(input);
      set(state => ({
        currentChat: newChat,
        chats: [newChat, ...state.chats],
      }));
      return newChat;
    } catch (e: any) {
      console.error('Failed to create chat:', e);
      set({ error: e.message || 'An unknown error occurred' });
      return null;
    } finally {
      set({ isLoading: false });
    }
  },
  
  updateCurrentChat: async (updates: UpdateChatInput) => {
    const currentChat = get().currentChat;
    if (!currentChat) return;

    set({ isLoading: true, error: null });
    try {
      const updatedChat = await window.electronAPI.database.updateChat(currentChat.id, updates);
      set(state => ({
        currentChat: updatedChat,
        chats: state.chats.map(chat => 
          chat.id === updatedChat.id ? updatedChat : chat
        ),
      }));
    } catch (e: any) {
      console.error(`Failed to update chat ${currentChat.id}:`, e);
      set({ error: e.message || 'An unknown error occurred' });
    } finally {
      set({ isLoading: false });
    }
  },
  
  deleteChat: async (id: string) => {
    set({ isLoading: true, error: null });
    try {
      await window.electronAPI.database.deleteChat(id);
      
      if (get().currentChat?.id === id) {
        set({ currentChat: null });
      }

      set(state => ({
        chats: state.chats.filter(chat => chat.id !== id),
      }));
    } catch (e: any)
    {
      console.error(`Failed to delete chat ${id}:`, e);
      set({ error: e.message || 'An unknown error occurred' });
    } finally {
      set({ isLoading: false });
    }
  },

  setCurrentChat: (chat: Chat | null) => {
    set({ currentChat: chat });
  },

  setModelForCurrentChat: async (modelId: string) => {
    const currentChat = get().currentChat;
    if (!currentChat || currentChat.model === modelId) return;
    
    console.log(`Updating chat ${currentChat.id} with model ${modelId}...`);
    await get().updateCurrentChat({ model: modelId });
    console.log(`Chat ${currentChat.id} model updated successfully.`);
  },

  fetchModels: async () => {
    if (get().models.length > 0 && !get().modelsError) return;
    
    set({ isLoadingModels: true, modelsError: null });
    try {
      const models = await window.electronAPI.agent.getModels();
      set({
        models,
        isLoadingModels: false,
        modelsError: null,
      });
      console.log(`✅ Loaded ${models.length} models into chatStore`);
    } catch (error: any) {
      const errorMessage = error.message || 'Failed to fetch models';
      set({ isLoadingModels: false, modelsError: errorMessage });
      console.error('❌ Error fetching models into chatStore:', error);
    }
  },

  reset: () => {
    set(initialState);
  },
}));