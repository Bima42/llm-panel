import { SimpleButton } from './ui/simple-button';
import { Ban, Plus, List, Code, MoreHorizontal } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from './ui/dropdown-menu';
import { Chat as ChatType } from '../types/TChat';

interface ChatHistoryDropdownProps {
  allChats: ChatType[];
  onSelectChat: (chat: ChatType) => void;
  children: React.ReactNode;
}

const ChatHistoryDropdown = ({ allChats, onSelectChat, children }: ChatHistoryDropdownProps) => {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <div>{children}</div>
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end">
        <DropdownMenuLabel>Chat History</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {allChats.length > 0 ? (
          allChats.map((chat) => (
            <DropdownMenuItem key={chat.id} onSelect={() => onSelectChat(chat)}>
              {chat.name}
            </DropdownMenuItem>
          ))
        ) : (
          <DropdownMenuItem disabled>No chats yet</DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};


interface ChatHistoryButtonProps {
  allChats: ChatType[];
  onSelectChat: (chat: ChatType) => void;
}

export const ChatHistoryButton = ({ allChats, onSelectChat }: ChatHistoryButtonProps) => {
  return (
    <ChatHistoryDropdown allChats={allChats} onSelectChat={onSelectChat}>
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
  onSelectChat: (chat: ChatType) => void;
}

export const Navbar = ({ chatName, onCreateChat, allChats, onSelectChat }: NavbarProps) => {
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
          
          <ChatHistoryButton allChats={allChats} onSelectChat={onSelectChat} />
          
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