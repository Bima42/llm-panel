import { SimpleButton } from '@/components/ui/simple-button';
import { Ban, Plus, List, Code, MoreHorizontal } from 'lucide-react';
import { Chat as ChatType } from '@/types/TChat';
import { ChatHistoryDropdown } from '@/components/chat/chat-history-dropdown';

interface ChatHistoryButtonProps {
  allChats: ChatType[];
}

export const ChatHistoryButton = ({ allChats }: ChatHistoryButtonProps) => {
  return (
    <ChatHistoryDropdown 
      allChats={allChats} 
    >
      <SimpleButton 
        icon={List}
        size="md"
        label="Chat history"
      />
    </ChatHistoryDropdown>
  );
};


interface NavbarProps {
  chatName: string;
  onCreateChat: () => void;
  allChats: ChatType[];
}

export const Navbar = ({ chatName, onCreateChat, allChats }: NavbarProps) => {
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
          <SimpleButton 
            icon={Ban}
            label="File exclusions"
            size="md"
            disabled
            onClick={() => console.log('File exclusions')}
          />
          
          <SimpleButton 
            icon={Plus}
            label="New chat"
            size="md"
            onClick={onCreateChat}
          />
          
          <ChatHistoryButton 
            allChats={allChats}
          />
          
          <SimpleButton 
            icon={Code}
            label="Prompts library"
            size="md"
            disabled
            onClick={() => console.log('Prompts library')}
          />
          
          <SimpleButton 
            icon={MoreHorizontal}
            label="Settings"
            size="md"
            disabled
            onClick={() => console.log('Settings')}
          />
        </div>
      </div>
    </div>
  );
};