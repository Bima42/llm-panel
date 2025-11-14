import { useState, useMemo, useEffect, MouseEvent } from 'react';
import { Link } from '@tanstack/react-router';
import { Chat } from '@/types/TChat';
import { Home, Trash2 } from 'lucide-react';
import { useDatabase } from '@/hooks/use-database';
import { isToday, isYesterday, isThisWeek, formatTime, formatDateTime } from '@/lib/date';
import { DeleteChatDialog } from '../dialog/dialog-delete-chat';
import { SearchBar } from '@/components/ui/search-bar';
import { SimpleButton } from '../ui/simple-button';

interface ChatItemProps {
  chat: Chat;
  groupName: string;
  onDeleteRequest: (chat: Chat) => void;
}

const ChatItem = ({ chat, groupName, onDeleteRequest }: ChatItemProps) => {
  const handleDeleteClick = (e: MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    onDeleteRequest(chat);
  };
  
  return (
    <Link to="/chat/$id" params={{ id: chat.id }}>
      <li
        className="group flex items-center justify-between px-4 py-1.5 hover:bg-accent cursor-pointer transition-colors"
      >
        <span className="text-xs truncate pr-4">{chat.name}</span>
        <div className="flex items-center shrink-0">
          <span className="text-xs text-muted-foreground">
            {groupName === 'Today' || groupName === 'Yesterday'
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
  groupedChats: Record<string, Chat[]>;
  allChatsCount: number;
  searchTerm: string;
  onDeleteRequest: (chat: Chat) => void;
}

const ChatList = ({ groupedChats, allChatsCount, searchTerm, onDeleteRequest }: ChatListProps) => (
  <main className="flex-grow overflow-y-auto">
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
              />
            ))}
          </ul>
        </section>
      ) : null
    )}
    {allChatsCount > 0 && Object.values(groupedChats).every((g) => g.length === 0) && (
        <div className="text-center py-10">
          <p className="text-sm text-muted-foreground">
            No results found for "{searchTerm}"
          </p>
        </div>
      )}
  </main>
);

export function ChatHistoryPage() {
  const [allChats, setAllChats] = useState<Chat[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [chatToDelete, setChatToDelete] = useState<Chat | null>(null);
  const { getAllChats, deleteChat } = useDatabase();

  useEffect(() => {
    const fetchChats = async () => {
      const chatsFromDb = await getAllChats();
      const sortedChats = chatsFromDb.sort((a, b) => b.createdAt - a.createdAt);
      setAllChats(sortedChats);
    };
    fetchChats();
  }, [getAllChats]);

  const handleConfirmDelete = async () => {
    if (!chatToDelete) return;
    try {
      await deleteChat(chatToDelete.id);
      setAllChats((currentChats) =>
        currentChats.filter((chat) => chat.id !== chatToDelete.id)
      );
      setChatToDelete(null);
    } catch (error) {
      console.error('Failed to delete chat:', error);
      // Optional: show an error message to the user
    }
  };

  const groupedChats = useMemo(() => {
    const filteredChats = allChats.filter((chat) =>
      chat.name.toLowerCase().includes(searchTerm.toLowerCase())
    );

    const groups: Record<string, Chat[]> = {
      Today: [],
      Yesterday: [],
      'This Week': [],
      All: [],
    };

    for (const chat of filteredChats) {
      const chatDate = new Date(chat.createdAt);
      if (isToday(chatDate)) {
        groups['Today'].push(chat);
      } else if (isYesterday(chatDate)) {
        groups['Yesterday'].push(chat);
      } else if (isThisWeek(chatDate)) {
        groups['This Week'].push(chat);
      } else {
        groups['All'].push(chat);
      }
    }
    return groups;
  }, [allChats, searchTerm]);

  return (
    <div className="h-screen flex flex-col bg-background text-foreground">
      <header className="flex-shrink-0 p-3 flex items-center gap-2">
        <Link to="/">
            <SimpleButton 
                icon={Home} 
                label="Back to main page" 
                size="md" 
                className="p-1.5"
            />
        </Link>
        <SearchBar 
          searchTerm={searchTerm} 
          setSearchTerm={setSearchTerm} 
          placeholder="Search threads..."
          className="flex-grow"
        />
      </header>
      
      <ChatList 
        groupedChats={groupedChats}
        allChatsCount={allChats.length}
        searchTerm={searchTerm}
        onDeleteRequest={setChatToDelete}
      />

      <DeleteChatDialog
        isOpen={!!chatToDelete}
        onClose={() => setChatToDelete(null)}
        onConfirm={handleConfirmDelete}
        chatName={chatToDelete?.name}
      />
    </div>
  );
}