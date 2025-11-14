import { useState, useEffect } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { WorktreeBar } from './worktree';
import { Navbar } from './navbar';
import { Chat } from './chat';
import { Footer } from './footer';
import { useDatabase } from '@/hooks/use-database';
import { Chat as ChatType } from '@/types/TChat';

export interface DirectoryResult {
    path: string;
    files: string[];
    error?: string;
}

interface ChatPageProps {
    chatId?: string;
}

const ChatPage = ({ chatId }: ChatPageProps) => {
    const navigate = useNavigate();

    const [worktreePath, setWorktreePath] = useState<string>('');
    const [files, setFiles] = useState<string[]>([]);
    const [currentChat, setCurrentChat] = useState<ChatType | null>(null);
    const [allChats, setAllChats] = useState<ChatType[]>([]);

    const { getAllChats, createChat, updateChat, getSettings, getChatById } = useDatabase();

    useEffect(() => {
        const loadAllChats = async () => {
            try {
                const chats = await getAllChats();
                const sortedChats = chats.sort((a, b) => b.createdAt - a.createdAt);
                setAllChats(sortedChats);
            } catch (error) {
                console.error('❌ Error loading all chats:', error);
            }
        };
        loadAllChats();
    }, [getAllChats]);

    useEffect(() => {
        const loadCurrentChat = async () => {
            if (chatId) {
                const chatFromDb = await getChatById(chatId);
                setCurrentChat(chatFromDb);
            } else {
                setCurrentChat(null);
            }
        };
        loadCurrentChat();
    }, [chatId, getChatById]);

    const handleSelectDirectory = async (): Promise<void> => {
        try {
            const result: DirectoryResult = await window.electronAPI.openDirectory();
            if (result.path) {
                setWorktreePath(result.path);
                setFiles(result.files);
            }
        } catch (error) {
            console.error('Error selecting directory:', error);
            alert('Une erreur est survenue lors de la sélection du dossier');
        }
    };

    const handleCreateNewChat = async (): Promise<void> => {
        try {
            const settings = await getSettings();
            const newChat = await createChat({
                name: `New Chat ${allChats.length + 1}`,
                worktree: worktreePath || '/no/worktree/selected',
                model: 'claude-3-sonnet',
                fileExclusions: settings.globalFileExclusions,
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
            navigate({ to: '/chat/$id', params: { id: newChat.id } });
        } catch (error) {
            console.error('❌ Error creating chat:', error);
            alert('Erreur lors de la création du chat');
        }
    };

    const handleChatUpdate = async (updates: Partial<ChatType>) => {
        if (!currentChat) return;

        try {
            const updatedChat = {
                ...currentChat,
                ...updates,
                updatedAt: Date.now()
            };

            setCurrentChat(updatedChat);
            await updateChat(currentChat.id, updates);
        } catch (error) {
            console.error('❌ Error updating chat:', error);
        }
    };

    return (
        <div className="h-screen flex flex-col bg-background">
            <WorktreeBar path={worktreePath} onSelect={handleSelectDirectory} />
            <Navbar chatName={currentChat?.name || ''} onCreateChat={handleCreateNewChat} allChats={allChats} />
            <Chat worktreePath={worktreePath} files={files} currentChat={currentChat} onChatUpdate={handleChatUpdate} />
            <Footer />
        </div>
    );
};

export default ChatPage;
