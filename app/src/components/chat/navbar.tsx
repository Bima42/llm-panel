import { useState, useEffect } from 'react';
import { SimpleButton } from '@/components/ui/simple-button';
import { EditableText } from '@/components/ui/editable-text';
import { Ban, Plus, List, Code, Settings } from 'lucide-react';
import { ChatHistoryDropdown } from '@/components/history/chat-history-dropdown';
import { Link } from '@tanstack/react-router';
import { useChatStore } from '@/providers/store-provider';
import { FileIgnoreDialog } from '@/components/dialog/dialog-file-ignore';
import { BaseChat } from '@/types/TChat';

export const ChatHistoryButton = () => {
  return (
    <ChatHistoryDropdown>
      <SimpleButton icon={List} size="sm" label="Chat history" />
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

  const handleTitleCommit = () => {
    if (chat && localTitle.trim() !== chat.name) {
      const newName = localTitle.trim() || 'Untitled Chat';
      onTitleChange(newName);
    }
  };

  return (
    <div className="w-full flex flex-col">
      <div className="bg-background border-b border-border pl-1 pr-2 py-1">
        <div className="flex items-center justify-between">
          {/* Left: Chat title (Editable) */}
          <EditableText
            value={localTitle}
            onChange={setLocalTitle}
            onCommit={handleTitleCommit}
            placeholder="Untitled chat"
            className="text-xs font-medium w-56"
          />

          {/* Right: Action buttons */}
          <div className="flex items-center gap-0.5">
            <SimpleButton
              icon={Ban}
              label="File ignore"
              className="text-secondary-foreground hover:bg-secondary-hover"
              size="sm"
              onClick={() => setIsIgnoreDialogOpen(true)}
            />

            <Link to="/draft">
              <SimpleButton
                icon={Plus}
                label="New chat"
                className="text-secondary-foreground hover:bg-secondary-hover"
                size="sm"
              />
            </Link>

            <ChatHistoryButton />

            <Link to="/prompts">
              <SimpleButton
                icon={Code}
                label="Prompts library"
                className="text-secondary-foreground hover:bg-secondary-hover"
                size="sm"
              />
            </Link>

            <Link to="/settings">
              <SimpleButton
                icon={Settings}
                label="Settings"
                className="text-secondary-foreground hover:bg-secondary-hover"
                size="sm"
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