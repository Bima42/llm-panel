import { useState, useEffect } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { WorktreeBar } from './components/worktree';
import { Navbar } from './components/navbar';
import { Chat } from './components/chat/chat';
import { Footer } from './components/footer';
import { useDatabase } from './hooks/use-database';
import { Chat as ChatType } from './types/TChat';

export interface DirectoryResult {
  path: string;
  files: string[];
  error?: string;
}

interface AppProps {
  chatId?: string;
}

const App = ({ chatId }: AppProps) => {
  const navigate = useNavigate();

  const [worktreePath, setWorktreePath] = useState<string>('');
  const [files, setFiles] = useState<string[]>([]);
  const [currentChat, setCurrentChat] = useState<ChatType | null>(null);
  const [allChats, setAllChats] = useState<ChatType[]>([]);

  const { getAllChats, createChat, getSettings, getChatById } = useDatabase();

  // This effect still loads all chats for the dropdown menu.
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

  // The logic now depends on the `chatId` prop instead of a hook.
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
        messages: []
      });
      navigate({ to: '/chat/$id', params: { id: newChat.id } });
    } catch (error) {
      console.error('❌ Error creating chat:', error);
      alert('Erreur lors de la création du chat');
    }
  };

  return (
    <div className="h-screen flex flex-col bg-neutral-0">
      <WorktreeBar 
        path={worktreePath} 
        onSelect={handleSelectDirectory} 
      />
      <Navbar 
        chatName={currentChat?.name || ''} 
        onCreateChat={handleCreateNewChat}
        allChats={allChats}
      />
      <Chat 
        worktreePath={worktreePath} 
        files={files}
        currentChat={currentChat}
      />
      <Footer />
    </div>
  );
};

export default App;