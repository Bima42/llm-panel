import { useShallow } from 'zustand/react/shallow';
import { useTabStore } from '@/providers/store-provider';
import ChatPage from '@/components/chat/chat-page';
import { DraftPage } from '@/components/chat/draft-page';
import { cn } from '@/lib/utils';

/**
 * Renders all open tabs simultaneously in an absolute-positioned stack.
 * Only the active tab is visible; inactive tabs are CSS-hidden but remain mounted,
 * keeping their editors and streaming plugins alive.
 */
export const TabPanelStack = () => {
    const { tabs, activeTabId } = useTabStore(
        useShallow((s) => ({ tabs: s.tabs, activeTabId: s.activeTabId })),
    );

    return (
        <div className="relative h-full w-full">
            {tabs.map((tab) => {
                const isActive = tab.id === activeTabId;
                return (
                    <div key={tab.id} className={cn('absolute inset-0', !isActive && 'hidden')}>
                        {tab.chatId ? (
                            <ChatPage tabId={tab.id} chatId={tab.chatId} isActive={isActive} />
                        ) : (
                            <DraftPage tabId={tab.id} isActive={isActive} />
                        )}
                    </div>
                );
            })}
        </div>
    );
};
