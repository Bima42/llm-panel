import { useState } from 'react';
import { WorktreeBar } from './components/worktree';
import { Navbar } from './components/navbar';
import { Chat } from './components/chat';
import { Footer } from './components/footer';

export interface DirectoryResult {
    path: string;
    files: string[];
    error?: string;
  }

const App = () => {
  const [worktreePath, setWorktreePath] = useState<string>('');
  const [files, setFiles] = useState<string[]>([]);
  const [chatName] = useState<string>('');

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

  return (
    <div className="h-screen flex flex-col bg-white">
      <WorktreeBar 
        path={worktreePath} 
        onSelect={handleSelectDirectory} 
      />
      
      <Navbar chatName={chatName} />
      
      <Chat 
        worktreePath={worktreePath} 
        files={files} 
      />
      
      <Footer />
    </div>
  );
};

export default App;