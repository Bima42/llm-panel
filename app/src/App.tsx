import React, { useState } from 'react';
import { 
  Folder, 
  Ban, 
  Plus, 
  List, 
  Code, 
  MoreHorizontal, 
  ArrowUp,
  ChevronDown
} from 'lucide-react';

// Interface for the directory result from Electron API
interface DirectoryResult {
  path: string;
  files: string[];
  error?: string;
}

// WorktreeBar Component - Top bar showing current worktree
const WorktreeBar = ({ 
  path, 
  onSelect 
}: { 
  path: string; 
  onSelect: () => void 
}) => {
  return (
    <div 
      onClick={onSelect}
      className="w-full bg-gray-100 border-b border-gray-200 px-3 py-1.5 cursor-pointer hover:bg-gray-150 transition-colors"
    >
      <div className="flex items-center gap-1.5 text-xs text-gray-600">
        <Folder size={12} />
        <span className="font-mono">
          {path || 'No worktree selected - Click to select'}
        </span>
      </div>
    </div>
  );
};

// Navbar Component - Chat title and action buttons
const Navbar = ({ chatName }: { chatName: string }) => {
  return (
    <div className="w-full bg-white border-b border-gray-200 px-4 py-1.5">
      <div className="flex items-center justify-between">
        {/* Left: Chat title */}
        <input
          type="text"
          value={chatName}
          placeholder="Untitled chat"
          readOnly
          className="text-sm font-medium text-gray-800 bg-transparent border-none outline-none placeholder:text-gray-400"
        />
        
        {/* Right: Action buttons */}
        <div className="flex items-center gap-1">
          <button 
            disabled
            className="p-1.5 hover:bg-gray-100 rounded transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            title="File exclusions"
          >
            <Ban size={14} className="text-gray-600" />
          </button>
          
          <button 
            disabled
            className="p-1.5 hover:bg-gray-100 rounded transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            title="New chat"
          >
            <Plus size={14} className="text-gray-600" />
          </button>
          
          <button 
            disabled
            className="p-1.5 hover:bg-gray-100 rounded transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            title="Chat history"
          >
            <List size={14} className="text-gray-600" />
          </button>
          
          <button 
            disabled
            className="p-1.5 hover:bg-gray-100 rounded transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            title="Prompts library"
          >
            <Code size={14} className="text-gray-600" />
          </button>
          
          <button 
            disabled
            className="p-1.5 hover:bg-gray-100 rounded transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            title="Settings"
          >
            <MoreHorizontal size={14} className="text-gray-600" />
          </button>
        </div>
      </div>
    </div>
  );
};

// ContentArea Component - Main content showing worktree files
const ContentArea = ({ 
  worktreePath, 
  files 
}: { 
  worktreePath: string; 
  files: string[] 
}) => {
  if (!worktreePath) {
    return (
      <div className="flex-1 flex items-center justify-center bg-white">
        <div className="text-center text-gray-400">
          <Folder size={32} className="mx-auto mb-3 opacity-50" />
          <p className="text-sm">Select a worktree to get started</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 bg-white overflow-y-auto">
      <div className="p-4">
        <h2 className="text-xs font-semibold text-gray-500 mb-3 uppercase tracking-wide">
          Worktree Contents ({files.length} items)
        </h2>
        
        <ul className="space-y-0.5">
          {files.map((file, index) => (
            <li
              key={index}
              className="px-2 py-1.5 text-xs font-mono text-gray-700 hover:bg-gray-50 rounded transition-colors"
            >
              {file}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
};

// Footer Component - Token counter, model selector, send button
const Footer = () => {
  return (
    <div className="w-full bg-white border-t border-gray-200 px-4 py-1.5">
      <div className="flex items-center justify-end gap-3">
        {/* Token counter */}
        <div className="text-xs text-gray-600 font-mono">
          2.8k/200k
        </div>
        
        {/* Model selector */}
        <button
          disabled
          className="flex items-center gap-1.5 px-2 py-1 hover:bg-gray-50 rounded transition-colors disabled:cursor-not-allowed"
        >
          <span className="text-xs font-medium text-gray-700">
            Claude Sonnet 4.5
          </span>
          <ChevronDown size={12} className="text-gray-500" />
        </button>
        
        {/* Send button */}
        <button
          disabled
          className="flex items-center gap-1.5 px-2 py-1 hover:bg-gray-100 rounded transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <span className="text-xs font-medium text-gray-700">Send</span>
          <ArrowUp size={14} className="text-gray-600" />
        </button>
      </div>
    </div>
  );
};

// Main App Component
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
      
      <ContentArea 
        worktreePath={worktreePath} 
        files={files} 
      />
      
      <Footer />
    </div>
  );
};

export default App;