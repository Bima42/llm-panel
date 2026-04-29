import { createStore } from 'zustand/vanilla';
import { agentStore } from '@/stores/agent-store';

export interface Tab {
    id: string;
    chatId: string | null;
    title: string;
    worktree: string | undefined;
}

export interface TabStoreState {
    tabs: Tab[];
    activeTabId: string | null;

    openTab: (chatId?: string) => string;
    closeTab: (tabId: string) => void;
    switchTab: (tabId: string) => void;
    updateTabTitle: (tabId: string, title: string) => void;
    updateTabWorktree: (tabId: string, path: string) => void;
    updateTabChatId: (tabId: string, chatId: string) => void;
    restoreTabs: (tabs: Tab[], activeTabId: string | null) => void;
    getActiveTab: () => Tab | null;
}

function makeTab(chatId?: string): Tab {
    return {
        id: crypto.randomUUID(),
        chatId: chatId ?? null,
        title: 'New Chat',
        worktree: undefined,
    };
}

function persistTabs(): void {
    const { tabs, activeTabId } = tabStore.getState();
    window.electronAPI.database.saveTabs({ tabs, activeTabId }).catch(console.error);
}

export const tabStore = createStore<TabStoreState>()((set, get) => ({
    tabs: [],
    activeTabId: null,

    openTab: (chatId?: string) => {
        const tab = makeTab(chatId);
        set((state) => ({ tabs: [...state.tabs, tab], activeTabId: tab.id }));
        persistTabs();
        return tab.id;
    },

    closeTab: (tabId: string) => {
        const { tabs, activeTabId } = get();

        const closingTab = tabs.find((t) => t.id === tabId);
        if (closingTab?.chatId) {
            const { isStreaming, streamingChatKey } = agentStore.getState();
            if (isStreaming && streamingChatKey === closingTab.chatId) {
                agentStore.getState().cancelStream();
            }
        }

        const remaining = tabs.filter((t) => t.id !== tabId);

        if (remaining.length === 0) {
            const newTab = makeTab();
            set({ tabs: [newTab], activeTabId: newTab.id });
            persistTabs();
            return;
        }

        let newActiveTabId = activeTabId;
        if (activeTabId === tabId) {
            const idx = tabs.findIndex((t) => t.id === tabId);
            newActiveTabId = remaining[Math.min(idx, remaining.length - 1)].id;
        }

        set({ tabs: remaining, activeTabId: newActiveTabId });
        persistTabs();
    },

    switchTab: (tabId: string) => {
        set({ activeTabId: tabId });
        persistTabs();
    },

    updateTabTitle: (tabId: string, title: string) => {
        set((state) => ({
            tabs: state.tabs.map((t) => (t.id === tabId ? { ...t, title } : t)),
        }));
        persistTabs();
    },

    updateTabWorktree: (tabId: string, path: string) => {
        set((state) => ({
            tabs: state.tabs.map((t) => (t.id === tabId ? { ...t, worktree: path } : t)),
        }));
        persistTabs();
    },

    updateTabChatId: (tabId: string, chatId: string) => {
        set((state) => ({
            tabs: state.tabs.map((t) => (t.id === tabId ? { ...t, chatId } : t)),
        }));
        persistTabs();
    },

    restoreTabs: (tabs: Tab[], activeTabId: string | null) => {
        set({ tabs, activeTabId });
    },

    getActiveTab: () => {
        const { tabs, activeTabId } = get();
        return tabs.find((t) => t.id === activeTabId) ?? null;
    },
}));
