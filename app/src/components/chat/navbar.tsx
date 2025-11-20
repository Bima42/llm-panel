import { useState } from 'react';
import { SimpleButton } from '@/components/ui/simple-button';
import { Ban, Plus, List, Code, Settings, FlaskConical } from 'lucide-react';
import { ChatHistoryDropdown } from '@/components/chat/chat-history-dropdown';
import { Link } from '@tanstack/react-router';
import { useChatStore } from '@/providers/store-provider';
import { FileIgnoreDialog } from '@/components/dialog/dialog-file-ignore';

export const ChatHistoryButton = () => {
  return (
    <ChatHistoryDropdown>
      <SimpleButton icon={List} size="md" label="Chat history" />
    </ChatHistoryDropdown>
  );
};

interface NavbarProps {
  chatName: string;
  onCreateChat: () => void;
}

export const Navbar = ({ chatName, onCreateChat }: NavbarProps) => {
  const { currentChat, updateCurrentChat } = useChatStore((state) => state);
  const [isIgnoreDialogOpen, setIsIgnoreDialogOpen] = useState(false);

  const handleUpdateIgnorePatterns = async (newPatterns: string[]) => {
    if (currentChat) {
      await updateCurrentChat({ fileExclusions: newPatterns });
    }
  };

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
            label="File ignore"
            className="text-secondary-foreground hover:bg-secondary-hover"
            size="md"
            onClick={() => setIsIgnoreDialogOpen(true)}
          />

          <SimpleButton
            icon={Plus}
            label="New chat"
            className="text-secondary-foreground hover:bg-secondary-hover"
            size="md"
            onClick={onCreateChat}
          />

          <ChatHistoryButton />

          <Link to="/prompts">
            <SimpleButton
              icon={Code}
              label="Prompts library"
              className="text-secondary-foreground hover:bg-secondary-hover"
              size="md"
              onClick={() => console.log('Prompts library')}
            />
          </Link>

          <Link to="/test">
            <SimpleButton
              icon={FlaskConical}
              label="Test Agent"
              className="text-secondary-foreground hover:bg-secondary-hover"
              size="md"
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

      {/* File Ignore Dialog */}
      {currentChat && (
        <FileIgnoreDialog
          isOpen={isIgnoreDialogOpen}
          onClose={() => setIsIgnoreDialogOpen(false)}
          patterns={currentChat.fileExclusions || []}
          onUpdate={handleUpdateIgnorePatterns}
        />
      )}
    </div>
  );
};