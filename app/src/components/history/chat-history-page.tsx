import { useState, useMemo, useEffect, MouseEvent } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { SavedChat } from '@/types/TChat';
import { Home, Loader2, Trash2 } from 'lucide-react';
import { isToday, isYesterday, isThisWeek, formatTime, formatDateTime } from '@/lib/date';
import { DeleteChatDialog } from '../dialog/dialog-delete-chat';
import { SearchBar } from '@/components/ui/search-bar';
import { SimpleButton } from '../ui/simple-button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useChatStore } from '@/providers/store-provider';
import { openChatInNewTab } from '@/lib/tab-navigation';
import { controlOrMeta } from '@/editor/shortcuts/shortcuts';

interface ChatItemProps {
  chat: SavedChat;
  groupName: string;
  onDeleteRequest: (chat: SavedChat) => void;
  onOpenInNewTab: (chatId: string) => void;
}

const ChatItem = ({ chat, groupName, onDeleteRequest, onOpenInNewTab }: ChatItemProps) => {
  const handleDeleteClick = (e: MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    onDeleteRequest(chat);
  };

  const handleLinkClick = (e: MouseEvent<HTMLAnchorElement>) => {
    // Cmd+click (macOS) / Ctrl+click (other): open in new in-app tab.
    // Without this, the browser/Electron default would open a new OS window.
    if (controlOrMeta(e.metaKey, e.ctrlKey) && !e.shiftKey && !e.altKey) {
      e.preventDefault();
      e.stopPropagation();
      onOpenInNewTab(chat.id);
    }
  };

  return (
    <Link to="/chat/$id" params={{ id: chat.id }} onClick={handleLinkClick}>
      <li
        className="group flex items-center justify-between px-4 py-1.5 hover:bg-accent cursor-pointer transition-colors"
      >
        <span className="text-xs truncate pr-4">{chat.name}</span>
        <div className="flex items-center shrink-0">
          <span className="text-xs text-muted-foreground">
            {groupName === "Today" || groupName === "Yesterday"
              ? formatTime(chat.createdAt)
              : formatDateTime(chat.createdAt)}
          </span>
          <button
            onClick={handleDeleteClick}
            className="flex items-center justify-center w-0 group-hover:w-5 group-hover:ml-1.5 overflow-hidden transition-all duration-200 ease-in-out text-muted-foreground hover:text-destructive"
            aria-label={`Delete chat ${chat.name}`}
          >
            <Trash2 size={14} />
          </button>
        </div>
      </li>
    </Link>
  );
};

interface ChatListProps {
  groupedChats: Record<string, SavedChat[]>;
  allChatsCount: number;
  searchTerm: string;
  onDeleteRequest: (chat: SavedChat) => void;
  onOpenInNewTab: (chatId: string) => void;
}

const ChatList = ({ groupedChats, allChatsCount, searchTerm, onDeleteRequest, onOpenInNewTab }: ChatListProps) => (
  <ScrollArea className="flex-grow">
    {Object.entries(groupedChats).map(([groupName, chats]) =>
      chats.length > 0 ? (
        <section key={groupName} className="pt-2">
          <h2 className="px-4 pb-1 pt-2 text-xs font-semibold text-muted-foreground uppercase tracking-wider">
            {groupName}
          </h2>
          <ul>
            {chats.map((chat) => (
              <ChatItem
                key={chat.id}
                chat={chat}
                groupName={groupName}
                onDeleteRequest={onDeleteRequest}
                onOpenInNewTab={onOpenInNewTab}
              />
            ))}
          </ul>
        </section>
      ) : null,
    )}
    {allChatsCount > 0 && Object.values(groupedChats).every((g) => g.length === 0) && (
      <div className="text-center py-10">
        <p className="text-sm text-muted-foreground">No results found for "{searchTerm}"</p>
      </div>
    )}
  </ScrollArea>
);

export function ChatHistoryPage() {
  const [searchTerm, setSearchTerm] = useState("");
  const [chatToDelete, setChatToDelete] = useState<SavedChat | null>(null);

  const { chats, isLoading, error, fetchAllChats, deleteChat } = useChatStore((state) => state);
  const navigate = useNavigate();

  useEffect(() => {
    fetchAllChats();
  }, [fetchAllChats]);

  const handleConfirmDelete = async () => {
    if (!chatToDelete) return;
    await deleteChat(chatToDelete.id);
    setChatToDelete(null);
  };

  const handleOpenInNewTab = (chatId: string) => {
    void openChatInNewTab(chatId, navigate);
  };

  const groupedChats = useMemo(() => {
    const filteredChats = (chats as SavedChat[]).filter((chat) =>
      chat.name.toLowerCase().includes(searchTerm.toLowerCase()),
    );

    const groups: Record<string, SavedChat[]> = {
      Today: [],
      Yesterday: [],
      "This Week": [],
      All: [],
    };

    const sortedChats = [...filteredChats].sort((a, b) => b.createdAt - a.createdAt);

    for (const chat of sortedChats) {
      const chatDate = new Date(chat.createdAt);
      if (isToday(chatDate)) {
        groups["Today"].push(chat);
      } else if (isYesterday(chatDate)) {
        groups["Yesterday"].push(chat);
      } else if (isThisWeek(chatDate)) {
        groups["This Week"].push(chat);
      } else {
        groups["All"].push(chat);
      }
    }
    return groups;
  }, [chats, searchTerm]);

  return (
    <div className="h-full flex flex-col bg-background text-foreground">
      <header className="flex-shrink-0 p-3 flex items-center gap-2">
        <Link to="/">
          <SimpleButton icon={Home} label="Back to main page" size="md" className="p-1.5" />
        </Link>
        <SearchBar
          searchTerm={searchTerm}
          setSearchTerm={setSearchTerm}
          placeholder="Search threads..."
          className="flex-grow"
        />
      </header>

      {isLoading ? (
        <div className="flex-grow flex items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      ) : error ? (
        <div className="flex-grow flex items-center justify-center">
          <p className="text-sm text-destructive">{error}</p>
        </div>
      ) : (
        <ChatList
          groupedChats={groupedChats}
          allChatsCount={chats.length}
          searchTerm={searchTerm}
          onDeleteRequest={setChatToDelete}
          onOpenInNewTab={handleOpenInNewTab}
        />
      )}

      <DeleteChatDialog
        isOpen={!!chatToDelete}
        onClose={() => setChatToDelete(null)}
        onConfirm={handleConfirmDelete}
        chatName={chatToDelete?.name}
      />
    </div>
  );
}
