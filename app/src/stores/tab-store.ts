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
    tabStreamIds: Map<string, string>;
    isLoading: boolean;
    error: string | null;

    openTab: (chatId?: string, worktree?: string) => string;
    closeTab: (tabId: string) => void;
    switchTab: (tabId: string) => void;
    updateTabTitle: (tabId: string, title: string) => void;
    updateTabWorktree: (tabId: string, path: string) => void;
    updateTabChatId: (tabId: string, chatId: string) => void;
    setTabStreamId: (tabId: string, streamId: string | null) => void;
    restoreTabs: (tabs: Tab[], activeTabId: string | null) => void;
    getActiveTab: () => Tab | null;
    reset: () => void;
}

function makeTab(chatId?: string, worktree?: string): Tab {
    return {
        id: crypto.randomUUID(),
        chatId: chatId ?? null,
        title: 'New Chat',
        worktree,
    };
}

const initialTabState = {
    tabs: [] as Tab[],
    activeTabId: null as string | null,
    tabStreamIds: new Map<string, string>(),
    isLoading: false,
    error: null as string | null,
};

async function persistTabs(): Promise<void> {
    tabStore.setState({ isLoading: true, error: null });
    try {
        const { tabs, activeTabId } = tabStore.getState();
        await window.electronAPI.database.saveTabs({ tabs, activeTabId });
    } catch (e: any) {
        tabStore.setState({ error: e.message ?? 'Failed to persist tabs' });
    } finally {
        tabStore.setState({ isLoading: false });
    }
}

export const tabStore = createStore<TabStoreState>()((set, get) => ({
    ...initialTabState,

    openTab: (chatId?: string, worktree?: string) => {
        const tab = makeTab(chatId, worktree);
        set((state) => ({ tabs: [...state.tabs, tab], activeTabId: tab.id }));
        persistTabs();
        return tab.id;
    },

    closeTab: (tabId: string) => {
        const { tabs, activeTabId, tabStreamIds } = get();

        // Cancel this tab's stream (if any) before closing
        const streamId = tabStreamIds.get(tabId);
        if (streamId) {
            const stream = agentStore.getState().streams.get(streamId);
            if (stream?.isStreaming) {
                agentStore.getState().cancelStream(streamId);
            }
        }

        const remaining = tabs.filter((t) => t.id !== tabId);
        const nextStreamIds = new Map(tabStreamIds);
        nextStreamIds.delete(tabId);

        if (remaining.length === 0) {
            const newTab = makeTab();
            set({ tabs: [newTab], activeTabId: newTab.id, tabStreamIds: nextStreamIds });
            persistTabs();
            return;
        }

        let newActiveTabId = activeTabId;
        if (activeTabId === tabId) {
            const idx = tabs.findIndex((t) => t.id === tabId);
            newActiveTabId = remaining[Math.min(idx, remaining.length - 1)].id;
        }

        set({ tabs: remaining, activeTabId: newActiveTabId, tabStreamIds: nextStreamIds });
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

    setTabStreamId: (tabId, streamId) => {
        set((state) => {
            const next = new Map(state.tabStreamIds);
            if (streamId === null) {
                next.delete(tabId);
            } else {
                next.set(tabId, streamId);
            }
            return { tabStreamIds: next };
        });
    },

    restoreTabs: (tabs: Tab[], activeTabId: string | null) => {
        set({ tabs, activeTabId });
    },

    getActiveTab: () => {
        const { tabs, activeTabId } = get();
        return tabs.find((t) => t.id === activeTabId) ?? null;
    },

    reset: () => set(initialTabState),
}));
