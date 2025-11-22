import { useEffect } from 'react';
import { Navbar } from './navbar';
import { Chat } from './chat';
import { Footer } from './footer';
import { UpdateChatInput } from '@/types/TChat';
import { useChatStore } from '@/providers/store-provider';

interface ChatPageProps {
    chatId: string;
}

const ChatPage = ({ chatId }: ChatPageProps) => {
    const { currentChat, loadChat, updateCurrentChat } = useChatStore((state) => state);

    useEffect(() => {
        if (chatId) {
            loadChat(chatId);
        }
    }, [chatId, loadChat]);

    const handleChatUpdate = async (updates: UpdateChatInput) => {
        console.log(`UPDATES:`, updates);
        await updateCurrentChat(updates);
    };

    const handleTitleChange = async (newName: string) => {
        await updateCurrentChat({ name: newName });
    };

    return (
        <div className="h-full flex flex-col bg-background">
            {/* WorktreeBar removed - moved to TitleBar */}
            <Navbar chat={currentChat} onTitleChange={handleTitleChange}/>
            <Chat chat={currentChat} onChatUpdate={handleChatUpdate} />
            <Footer />
        </div>
    );
};

export default ChatPage;