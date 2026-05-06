import { useEffect, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { Navbar } from './navbar';
import { Chat } from './chat';
import { Footer } from './footer';
import { UpdateChatInput, SavedChat } from '@/types/TChat';
import { chatStore } from '@/stores/chat-store';
import { useChatStore } from '@/providers/store-provider';
import { TabStreamProvider } from '@/providers/tab-stream-provider';

interface ChatPageProps {
    tabId: string;
    chatId: string;
    isActive: boolean;
}

const ChatPage = ({ tabId, chatId, isActive }: ChatPageProps) => {
    const [localChat, setLocalChat] = useState<SavedChat | null>(null);
    const { updateCurrentChat } = useChatStore(
        useShallow((s) => ({ updateCurrentChat: s.updateCurrentChat })),
    );

    // Load this tab's chat data on mount, independent of the global store slot
    useEffect(() => {
        window.electronAPI.database.getChatById(chatId).then(setLocalChat);
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [chatId]);

    // Push local chat into the store when this tab is active, so Footer, token
    // counter, and the agent pipeline read the right chat. Must depend on `localChat`
    // as well as `isActive`: localChat is set asynchronously after mount, so an
    // isActive-only effect would miss the first-load case and leave the store null,
    // causing actions like setLLMModel to silently no-op. The store->local mirror
    // below uses reference equality (storeChat !== localChat) to prevent echo loops.
    useEffect(() => {
        if (isActive && localChat) {
            chatStore.getState().setCurrentChat(localChat);
        }
    }, [isActive, localChat]);

    // While active, mirror external store changes (e.g. worktree set from the titlebar)
    // back into local state so the Navbar reflects them. Guard with reference equality
    // so echoes of our own writes do not re-trigger the effect above.
    const storeChat = useChatStore((s) => s.currentChat);
    useEffect(() => {
        if (isActive && storeChat?.id === chatId && storeChat !== localChat) {
            setLocalChat(storeChat);
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [storeChat, isActive]);

    const handleChatUpdate = async (updates: UpdateChatInput) => {
        if (!localChat) return;
        if (isActive) {
            // Route through the store so Footer state stays correct
            await updateCurrentChat(updates);
        } else {
            // Inactive tab: persist directly without touching the shared store slot
            setLocalChat((prev) => (prev ? { ...prev, ...updates, updatedAt: Date.now() } : null));
            try {
                await window.electronAPI.database.updateChat(chatId, updates);
            } catch (e: any) {
                console.error(`Failed to update chat ${chatId}:`, e);
            }
        }
    };

    const handleTitleChange = async (newName: string) => {
        await handleChatUpdate({ name: newName });
    };

    return (
        <TabStreamProvider tabId={tabId}>
            <div className="h-full flex flex-col bg-background">
                <Navbar chat={localChat} onTitleChange={handleTitleChange} />
                <Chat chat={localChat} onChatUpdate={handleChatUpdate} />
                <Footer />
            </div>
        </TabStreamProvider>
    );
};

export default ChatPage;
