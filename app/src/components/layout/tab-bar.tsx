import { X, Plus } from 'lucide-react';
import { useNavigate } from '@tanstack/react-router';
import { useChatStore, useTabStore } from '@/providers/store-provider';
import { tabStore } from '@/stores/tab-store';
import { chatStore } from '@/stores/chat-store';
import type { Tab } from '@/stores/tab-store';

export const TabBar = () => {
    const { tabs, activeTabId, openTab, closeTab, switchTab } = useTabStore((s) => s);
    const { initDraft, loadChat } = useChatStore((s) => s);
    const navigate = useNavigate();

    const navigateToTab = async (tab: Tab) => {
        if (tab.chatId) {
            await loadChat(tab.chatId);
            const loaded = chatStore.getState().currentChat;
            if (loaded?.worktree) {
                tabStore.getState().updateTabWorktree(tab.id, loaded.worktree);
            }
            navigate({ to: '/chat/$id', params: { id: tab.chatId } });
        } else {
            await initDraft();
            navigate({ to: '/draft' });
        }
    };

    const handleSwitchTab = async (tabId: string) => {
        if (tabId === activeTabId) return;
        switchTab(tabId);
        const tab = tabs.find((t) => t.id === tabId);
        if (tab) await navigateToTab(tab);
    };

    const handleOpenTab = async () => {
        openTab();
        await initDraft();
        navigate({ to: '/draft' });
    };

    const handleCloseTab = async (e: React.MouseEvent, tabId: string) => {
        e.stopPropagation();
        const wasActive = tabId === activeTabId;
        closeTab(tabId);

        if (wasActive) {
            const { tabs: newTabs, activeTabId: newActiveId } = tabStore.getState();
            const newActive = newTabs.find((t) => t.id === newActiveId);
            if (newActive) await navigateToTab(newActive);
        }
    };

    return (
        <div className="flex items-center h-8 bg-background border-b border-border px-1 gap-0.5 overflow-x-auto shrink-0">
            {tabs.map((tab) => (
                <div
                    key={tab.id}
                    onClick={() => handleSwitchTab(tab.id)}
                    className={`flex items-center gap-1 px-2.5 py-1 rounded-t-sm text-[11px] cursor-pointer select-none min-w-0 max-w-36 shrink-0 transition-colors ${
                        tab.id === activeTabId
                            ? 'bg-surface-warm text-foreground border-b-2 border-primary'
                            : 'text-muted-foreground hover:text-foreground hover:bg-accent/30'
                    }`}
                >
                    <span className="truncate flex-1">{tab.title}</span>
                    <button
                        onClick={(e) => handleCloseTab(e, tab.id)}
                        className="shrink-0 ml-0.5 opacity-40 hover:opacity-100 rounded transition-opacity"
                    >
                        <X size={10} />
                    </button>
                </div>
            ))}
            <button
                onClick={handleOpenTab}
                className="shrink-0 p-1 text-muted-foreground hover:text-foreground rounded transition-colors"
                title="New tab"
            >
                <Plus size={12} />
            </button>
        </div>
    );
};
