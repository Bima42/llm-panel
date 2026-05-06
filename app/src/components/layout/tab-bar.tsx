import { X, Plus } from 'lucide-react';
import { useNavigate } from '@tanstack/react-router';
import { useShallow } from 'zustand/react/shallow';
import { useTabStore } from '@/providers/store-provider';
import { tabStore } from '@/stores/tab-store';

export const TabBar = () => {
    const { tabs, activeTabId, openTab, closeTab, switchTab } = useTabStore(
        useShallow((s) => ({ tabs: s.tabs, activeTabId: s.activeTabId, openTab: s.openTab, closeTab: s.closeTab, switchTab: s.switchTab })),
    );
    const navigate = useNavigate();

    const navigateToTab = (tabId: string) => {
        const tab = tabStore.getState().tabs.find((t) => t.id === tabId);
        if (!tab) return;
        if (tab.chatId) {
            navigate({ to: '/chat/$id', params: { id: tab.chatId } });
        } else {
            navigate({ to: '/draft' });
        }
    };

    const handleSwitchTab = (tabId: string) => {
        if (tabId === activeTabId) return;
        switchTab(tabId);
        navigateToTab(tabId);
    };

    const handleOpenTab = () => {
        const activeTab = tabStore.getState().getActiveTab();
        openTab(undefined, activeTab?.worktree);
        navigate({ to: '/draft' });
    };

    const handleCloseTab = (e: React.MouseEvent, tabId: string) => {
        e.stopPropagation();
        const wasActive = tabId === activeTabId;
        closeTab(tabId);
        // Only update the URL if the active tab changed
        if (wasActive) {
            const { activeTabId: newActiveId } = tabStore.getState();
            if (newActiveId) navigateToTab(newActiveId);
        }
    };

    return (
        <div className="flex items-center h-8 bg-background border-b border-border px-1 gap-0.5 overflow-hidden shrink-0">
            {tabs.map((tab) => (
                <div
                    key={tab.id}
                    onClick={() => handleSwitchTab(tab.id)}
                    className={`flex items-center gap-1 px-2.5 py-1 rounded-t-sm text-[11px] cursor-pointer select-none min-w-[4.5rem] flex-1 transition-colors ${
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
