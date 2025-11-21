import { useEffect } from 'react';
import { WorktreeBar } from './worktree';
import { Navbar } from './navbar';
import { Chat } from './chat';
import { Footer } from './footer';
import { UpdateChatInput } from '@/types/TChat';
import { useChatStore } from '@/providers/store-provider';

interface ChatPageProps {
    chatId: string;
}

export interface DirectoryResult {
    path: string;
    files: string[];
    error?: string;
}

const ChatPage = ({ chatId }: ChatPageProps) => {
    const { currentChat, loadChat, updateCurrentChat } = useChatStore((state) => state);

    useEffect(() => {
        if (chatId) {
            loadChat(chatId);
        }
    }, [chatId, loadChat]);

    const handleSelectDirectory = async (): Promise<void> => {
        try {
            const result: DirectoryResult = await window.electronAPI.system.openDirectory();
            if (result.path && currentChat) {
                await updateCurrentChat({ worktree: result.path });
            }
        } catch (error) {
            console.error('Error selecting directory:', error);
        }
    };

    const handleChatUpdate = async (updates: UpdateChatInput) => {
        console.log(`UPDATES:`, updates);
        await updateCurrentChat(updates);
    };

    const handleTitleChange = async (newName: string) => {
        await updateCurrentChat({ name: newName });
    };

    return (
        <div className="h-full flex flex-col bg-background">
            <WorktreeBar path={currentChat?.worktree || ''} onSelect={handleSelectDirectory} />
            <Navbar chat={currentChat} onTitleChange={handleTitleChange}/>
            <Chat chat={currentChat} onChatUpdate={handleChatUpdate} />
            <Footer />
        </div>
    );
};

export default ChatPage;