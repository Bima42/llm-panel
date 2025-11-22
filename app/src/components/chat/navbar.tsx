import { useState, useEffect } from 'react';
import { SimpleButton } from '@/components/ui/simple-button';
import { Ban, Plus, List, Code, Settings, FlaskConical } from 'lucide-react';
import { ChatHistoryDropdown } from '@/components/history/chat-history-dropdown';
import { Link } from '@tanstack/react-router';
import { useChatStore } from '@/providers/store-provider';
import { FileIgnoreDialog } from '@/components/dialog/dialog-file-ignore';
import { BaseChat } from '@/types/TChat';

export const ChatHistoryButton = () => {
  return (
    <ChatHistoryDropdown>
      <SimpleButton icon={List} size="md" label="Chat history" />
    </ChatHistoryDropdown>
  );
};

interface NavbarProps {
  chat: BaseChat | null;
  onTitleChange: (newTitle: string) => void;
}

export const Navbar = ({ chat, onTitleChange }: NavbarProps) => {
  const { updateCurrentChat, updateDraft, currentDraft } = useChatStore((state) => state);
  const [isIgnoreDialogOpen, setIsIgnoreDialogOpen] = useState(false);
  const [localTitle, setLocalTitle] = useState('');
  
  // useLocation retiré

  useEffect(() => {
    if (chat) {
        setLocalTitle(chat.name);
    }
  }, [chat?.name]);

  const handleUpdateIgnorePatterns = async (newPatterns: string[]) => {
    if (!chat) return;
    
    if (currentDraft) {
        updateDraft({ fileExclusions: newPatterns });
    } else {
        await updateCurrentChat({ fileExclusions: newPatterns });
    }
  };

  const handleTitleBlur = () => {
    if (chat && localTitle.trim() !== chat.name) {
        const newName = localTitle.trim() || 'Untitled Chat';
        onTitleChange(newName);
    }
  };

  const handleTitleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === 'Enter') {
          e.currentTarget.blur();
      }
  };

  return (
    <div className="w-full flex flex-col">
      {/* --- DEBUG BAR SUPPRIMÉE --- */}

      <div className="bg-background border-b border-border pl-1 pr-4 py-1.5">
        <div className="flex items-center justify-between">
          {/* Left: Chat title (Editable) */}
          <input
            type="text"
            value={localTitle}
            onChange={(e) => setLocalTitle(e.target.value)}
            onBlur={handleTitleBlur}
            onKeyDown={handleTitleKeyDown}
            placeholder="Untitled chat"
            className="text-sm font-medium text-foreground bg-transparent border border-transparent focus:border-border outline-none placeholder:text-muted-foreground hover:bg-accent px-2 py-0.5 rounded transition-all cursor-text w-64"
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

            <Link to="/draft">
              <SimpleButton
                icon={Plus}
                label="New chat"
                className="text-secondary-foreground hover:bg-secondary-hover"
                size="md"
              />
            </Link>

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

        {chat && (
          <FileIgnoreDialog
            isOpen={isIgnoreDialogOpen}
            onClose={() => setIsIgnoreDialogOpen(false)}
            patterns={chat.fileExclusions || []}
            onUpdate={handleUpdateIgnorePatterns}
          />
        )}
      </div>
    </div>
  );
};