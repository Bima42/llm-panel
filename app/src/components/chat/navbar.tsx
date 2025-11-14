import { SimpleButton } from '@/components/ui/simple-button';
import { Ban, Plus, List, Code, Settings } from 'lucide-react';
import { Chat as ChatType } from '@/types/TChat';
import { ChatHistoryDropdown } from '@/components/chat/chat-history-dropdown';
import { Link } from '@tanstack/react-router';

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
    <div className="w-full bg-background border-b border-border px-4 py-1.5">
      <div className="flex items-center justify-between">
        {/* Left: Chat title */}
        <input
          type="text"
          value={chatName}
          placeholder="Untitled chat"
          readOnly
          className="text-sm font-medium text-foreground bg-transparent border-none outline-none placeholder:text-muted-foreground hover:bg-accent px-1 py-0.5 rounded transition-colors cursor-text"
        />
        
        {/* Right: Action buttons */}
        <div className="flex items-center gap-1">
          <SimpleButton 
            icon={Ban}
            label="File exclusions"
            className="text-secondary-foreground hover:bg-secondary-hover"
            size="md"
            disabled
            onClick={() => console.log('File exclusions')}
          />
          
          <SimpleButton 
            icon={Plus}
            label="New chat"
            className="text-secondary-foreground hover:bg-secondary-hover"
            size="md"
            onClick={onCreateChat}
          />
          
          <ChatHistoryButton 
            allChats={allChats}
          />
          
          <Link to="/prompts">
            <SimpleButton 
              icon={Code}
              label="Prompts library"
              className="text-secondary-foreground hover:bg-secondary-hover"
              size="md"
              onClick={() => console.log('Prompts library')}
            />
          </Link>
          
          <Link to="/settings">
            <SimpleButton 
              icon={Settings}
              label="Settings"
              className="text-secondary-foreground hover:bg-secondary-hover"
              size="md"
            />
          </Link>
        </div>
      </div>
    </div>
  );
};