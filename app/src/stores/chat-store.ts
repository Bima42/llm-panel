import { createStore } from 'zustand/vanilla';
import { SavedChat, DraftChat, CreateChatInput, UpdateChatInput } from '@/types/TChat';
import { Model as OpenRouterModel } from '@openrouter/sdk/models';
import { MessageMetadata } from '@/types/TMessage';
import { exportChatToString } from '@/lib/chat-helpers';

const DEFAULT_MODEL_ID = 'anthropic/claude-3.5-sonnet';

export interface ChatStoreState {
    // State
    chats: SavedChat[];
    currentChat: SavedChat | null;
    currentDraft: DraftChat | null;

    isLoading: boolean;
    error: string | null;

    models: OpenRouterModel[];
    isLoadingModels: boolean;
    modelsError: string | null;

    // Actions
    fetchAllChats: () => Promise<void>;

    // Draft Actions
    initDraft: () => Promise<void>;
    updateDraft: (updates: Partial<DraftChat>) => void;
    promoteDraft: () => Promise<string | null>;

    // Chat Actions
    loadChat: (id: string) => Promise<void>;
    createChat: (input: CreateChatInput) => Promise<SavedChat | null>;
    updateCurrentChat: (updates: UpdateChatInput) => Promise<void>;
    deleteChat: (id: string) => Promise<void>;

    // Shared Actions
    setCurrentChat: (chat: SavedChat | null) => void;
    setLLMModel: (modelId: string) => Promise<void>;
    getModel: () => OpenRouterModel | undefined;
    getText: () => string;
    fetchModels: () => Promise<void>;
    selectWorktree: () => Promise<void>;
    reset: () => void;
}

const initialState = {
    chats: [],
    currentChat: null,
    currentDraft: null,
    isLoading: false,
    error: null,
    models: [],
    isLoadingModels: false,
    modelsError: null
};

function generateFirstChatMessage(): MessageMetadata {
    return {
        id: {
            replica_id: 0,
            value: 0
        },
        start: 0,
        metadata: {
            role: 'user',
            status: 'Done',
            timestamp: {
                replica_id: 0,
                value: 0
            }
        }
    };
}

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

    initDraft: async () => {
        let defaultExclusions: string[] = [];
        try {
            const settings = await window.electronAPI.database.getSettings();
            if (settings && settings.globalFileExclusions) {
                defaultExclusions = settings.globalFileExclusions;
            }
        } catch (e) {
            console.warn('Failed to load settings for draft initialization', e);
        }

        const draft: DraftChat = {
            name: 'New Chat',
            worktree: '/no/worktree/selected',
            model: DEFAULT_MODEL_ID,
            fileExclusions: defaultExclusions,
            text: '',
            messages: [generateFirstChatMessage()],
            collapsible_blocks: []
        };

        set({ currentDraft: draft, currentChat: null, error: null });
    },

    updateDraft: (updates: Partial<DraftChat>) => {
        const currentDraft = get().currentDraft;
        if (!currentDraft) return;

        set({
            currentDraft: { ...currentDraft, ...updates }
        });
    },

    promoteDraft: async () => {
        const draft = get().currentDraft;
        if (!draft) {
            console.error('Cannot promote draft: No draft active');
            return null;
        }

        set({ isLoading: true });
        try {
            const newChat = await window.electronAPI.database.createChat(draft);

            set((state) => ({
                currentChat: newChat,
                currentDraft: null,
                chats: [newChat, ...state.chats],
                isLoading: false
            }));

            return newChat.id;
        } catch (e: any) {
            console.error('Failed to promote draft:', e);
            set({ error: e.message, isLoading: false });
            return null;
        }
    },

    loadChat: async (id: string) => {
        set({ isLoading: true, error: null });
        try {
            const chat = await window.electronAPI.database.getChatById(id);
            set({ currentChat: chat, currentDraft: null, isLoading: false });
        } catch (e: any) {
            console.error(`Failed to load chat ${id}:`, e);
            set({ error: e.message || 'An unknown error occurred', isLoading: false });
        }
    },

    createChat: async (input: CreateChatInput) => {
        set({ isLoading: true, error: null });
        try {
            const newChat = await window.electronAPI.database.createChat(input);
            set((state) => ({
                chats: [newChat, ...state.chats]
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

        // Check if the updates erase the first item in messages array. If so, prevent it.
        if (updates.messages && updates.messages.length === 0) {
            updates.messages.push(generateFirstChatMessage());
        }

        const updatedLocal = { ...currentChat, ...updates, updatedAt: Date.now() };
        set((state) => ({
            currentChat: updatedLocal,
            chats: state.chats.map((chat) => (chat.id === updatedLocal.id ? updatedLocal : chat))
        }));

        try {
            await window.electronAPI.database.updateChat(currentChat.id, updates);
        } catch (e: any) {
            console.error(`Failed to update chat ${currentChat.id}:`, e);
            set({ error: e.message || 'An unknown error occurred' });
        }
    },

    deleteChat: async (id: string) => {
        set({ isLoading: true, error: null });
        try {
            await window.electronAPI.database.deleteChat(id);

            set((state) => {
                const newState: Partial<ChatStoreState> = {
                    chats: state.chats.filter((chat) => chat.id !== id)
                };
                if (state.currentChat?.id === id) {
                    newState.currentChat = null;
                }
                return newState;
            });
        } catch (e: any) {
            console.error(`Failed to delete chat ${id}:`, e);
            set({ error: e.message || 'An unknown error occurred' });
        } finally {
            set({ isLoading: false });
        }
    },

    setCurrentChat: (chat: SavedChat | null) => {
        set({ currentChat: chat, currentDraft: null });
    },

    setLLMModel: async (modelId: string) => {
        const { currentDraft, currentChat, updateDraft, updateCurrentChat } = get();

        if (currentDraft) {
            updateDraft({ model: modelId });
        } else if (currentChat) {
            await updateCurrentChat({ model: modelId });
        }
    },

    getModel: () => {
        const { currentDraft, currentChat, models } = get();
        const activeContext = currentDraft || currentChat;
        if (!activeContext) return undefined;

        return models.find((m) => m.id === activeContext.model);
    },

    getText: () => {
        const { currentDraft, currentChat } = get();
        const text = currentDraft?.text || currentChat?.text || '';
        const messages = currentDraft?.messages || currentChat?.messages || [];
        return exportChatToString(text, messages);
    },

    fetchModels: async () => {
        if (get().models.length > 0 || get().isLoadingModels) return;
    
        set({ isLoadingModels: true, modelsError: null });
        try {
            const models = await window.electronAPI.agent.getModels();
            set({
                models,
                isLoadingModels: false,
                modelsError: null
            });
        } catch (error: any) {
            const errorMessage = error.message || 'Failed to fetch models';
            set({ isLoadingModels: false, modelsError: errorMessage });
        }
    },

    selectWorktree: async () => {
        try {
            const result = await window.electronAPI.system.openDirectory();
            if (!result.path) return;

            const { currentDraft, currentChat, updateDraft, updateCurrentChat } = get();

            if (currentDraft) {
                updateDraft({ worktree: result.path });
            } else if (currentChat) {
                await updateCurrentChat({ worktree: result.path });
            }
        } catch (error) {
            console.error('Error selecting directory:', error);
        }
    },

    reset: () => {
        set(initialState);
    }
}));