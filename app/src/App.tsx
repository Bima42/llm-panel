import { useState, useEffect } from 'react';
import { WorktreeBar } from './components/worktree';
import { Navbar } from './components/navbar';
import { Chat } from './components/chat';
import { Footer } from './components/footer';
import { useDatabase } from './hooks/use-database';
import { Chat as ChatType } from './types/TChat';

export interface DirectoryResult {
  path: string;
  files: string[];
  error?: string;
}

const App = () => {
  const [worktreePath, setWorktreePath] = useState<string>('');
  const [files, setFiles] = useState<string[]>([]);
  const [currentChat, setCurrentChat] = useState<ChatType | null>(null);
  const [allChats, setAllChats] = useState<ChatType[]>([]);

  const { getAllChats, createChat, getSettings } = useDatabase();

  useEffect(() => {
    const loadChats = async () => {
      try {
        const chats = await getAllChats();
        setAllChats(chats);
        console.log('📚 Chats loaded:', chats);
        if (chats.length > 0 && !currentChat) {
          setCurrentChat(chats[0]);
        }
      } catch (error) {
        console.error('❌ Error loading chats:', error);
      }
    };

    loadChats();
  }, [getAllChats]);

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
      
      console.log('✅ New chat created:', newChat);
      
      // Update chats list and set new chat as current
      const updatedChats = [...allChats, newChat];
      setAllChats(updatedChats);
      setCurrentChat(newChat);
      
    } catch (error) {
      console.error('❌ Error creating chat:', error);
      alert('Erreur lors de la création du chat');
    }
  };

  const handleSelectChat = (chat: ChatType) => {
    setCurrentChat(chat);
    console.log(`⚡️ Switched to chat: ${chat.name}`);
  };

  return (
    <div className="h-screen flex flex-col bg-white">
      <WorktreeBar 
        path={worktreePath} 
        onSelect={handleSelectDirectory} 
      />
      
      <Navbar 
        chatName={currentChat?.name || ''} 
        onCreateChat={handleCreateNewChat}
        allChats={allChats}
        onSelectChat={handleSelectChat}
      />
      
      <Chat 
        worktreePath={worktreePath} 
        files={files}
        currentChat={currentChat}
        allChats={allChats}
        onSelectChat={handleSelectChat}
      />
      
      <Footer />
    </div>
  );
};

export default App;