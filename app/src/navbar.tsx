import { Ban, Plus, List, Code, MoreHorizontal } from 'lucide-react';

interface NavbarProps {
  chatName: string;
}

export const Navbar = ({ chatName }: NavbarProps) => {
  return (
    <div className="w-full bg-white border-b border-gray-200 px-4 py-1.5">
      <div className="flex items-center justify-between">
        {/* Left: Chat title */}
        <input
          type="text"
          value={chatName}
          placeholder="Untitled chat"
          readOnly
          className="text-sm font-medium text-gray-800 bg-transparent border-none outline-none placeholder:text-gray-400 hover:bg-gray-50 px-1 py-0.5 rounded transition-colors cursor-text"
        />
        
        {/* Right: Action buttons */}
        <div className="flex items-center gap-1">
          <button 
            disabled
            className="p-1.5 hover:bg-gray-50 rounded transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            title="File exclusions"
          >
            <Ban size={14} className="text-gray-600" />
          </button>
          
          <button 
            disabled
            className="p-1.5 hover:bg-gray-50 rounded transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            title="New chat"
          >
            <Plus size={14} className="text-gray-600" />
          </button>
          
          <button 
            disabled
            className="p-1.5 hover:bg-gray-50 rounded transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            title="Chat history"
          >
            <List size={14} className="text-gray-600" />
          </button>
          
          <button 
            disabled
            className="p-1.5 hover:bg-gray-50 rounded transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            title="Prompts library"
          >
            <Code size={14} className="text-gray-600" />
          </button>
          
          <button 
            disabled
            className="p-1.5 hover:bg-gray-50 rounded transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            title="Settings"
          >
            <MoreHorizontal size={14} className="text-gray-600" />
          </button>
        </div>
      </div>
    </div>
  );
};