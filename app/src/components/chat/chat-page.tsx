import { useState, useEffect } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { WorktreeBar } from './worktree';
import { Navbar } from './navbar';
import { Chat } from './chat';
import { Footer } from './footer';
import { UpdateChatInput } from '@/types/TChat';
import { useChatStore } from '@/providers/store-provider';

export interface DirectoryResult {
    path: string;
    files: string[];
    error?: string;
}

interface ChatPageProps {
    chatId?: string;
}

const DEFAULT_MODEL_ID = 'anthropic/claude-3.5-sonnet';

const ChatPage = ({ chatId }: ChatPageProps) => {
    const navigate = useNavigate();
    const { 
        currentChat, 
        loadChat, 
        createChat, 
        updateCurrentChat,
        setCurrentChat,
    } = useChatStore((state) => state);

    const [worktreePath, setWorktreePath] = useState<string>('');
    const [files, setFiles] = useState<string[]>([]);
    
    useEffect(() => {
        if (chatId) {
            loadChat(chatId);
        } else {
            setCurrentChat(null);
        }
    }, [chatId, loadChat, setCurrentChat]);

    useEffect(() => {
        if(currentChat?.worktree) {
            setWorktreePath(currentChat.worktree);
        } else {
            setWorktreePath('');
        }
    }, [currentChat])

    const handleSelectDirectory = async (): Promise<void> => {
        try {
            const result: DirectoryResult = await window.electronAPI.openDirectory();
            if (result.path) {
                setWorktreePath(result.path);
                setFiles(result.files);
            }
        } catch (error) {
            console.error('Error selecting directory:', error);
            alert('An error occurred while selecting the directory');
        }
    };

    const handleCreateNewChat = async (): Promise<void> => {
        try {
            const newChat = await createChat({
                name: `New Chat`,
                worktree: worktreePath || '/no/worktree/selected',
                model: DEFAULT_MODEL_ID,
                fileExclusions: [], 
                text: '',
                messages: [
                    {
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
                    }
                ],
                slash_command_output_sections: []
            });
            if (newChat) {
                navigate({ to: '/chat/$id', params: { id: newChat.id } });
            }
        } catch (error) {
            console.error('❌ Error creating chat:', error);
            alert('Error while creating the chat');
        }
    };

    const handleChatUpdate = async (updates: UpdateChatInput) => {
       await updateCurrentChat(updates);
    };

    return (
        <div className="h-screen flex flex-col bg-background">
            <WorktreeBar path={worktreePath} onSelect={handleSelectDirectory} />
            <Navbar 
                chatName={currentChat?.name || ''} 
                onCreateChat={handleCreateNewChat} 
            />
            <Chat 
                worktreePath={worktreePath} 
                files={files} 
                currentChat={currentChat} 
                onChatUpdate={handleChatUpdate} 
            />
            <Footer />
        </div>
    );
};

export default ChatPage;