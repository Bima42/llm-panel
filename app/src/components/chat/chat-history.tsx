import { useState, useMemo, useEffect } from 'react';
import { Link } from '@tanstack/react-router';
import { Chat } from '@/types/TChat';
import { ArrowLeft, Search, Trash2 } from 'lucide-react';
import { useDatabase } from '@/hooks/use-database';
import { isToday, isYesterday, isThisWeek, formatTime, formatDateTime } from '@/lib/date';

const ChatHistoryHeader = () => (
  <header className="flex-shrink-0 flex items-center justify-between px-4 py-1.5 border-b border-neutral-200">
    <div className="flex items-center gap-2">
      <Link
        to="/"
        className="p-1 rounded-md hover:bg-neutral-100 transition-colors"
      >
        <ArrowLeft size={16} />
      </Link>
      <h1 className="text-sm font-semibold">History</h1>
    </div>
  </header>
);

interface SearchBarProps {
  searchTerm: string;
  setSearchTerm: (value: string) => void;
}

const SearchBar = ({ searchTerm, setSearchTerm }: SearchBarProps) => (
  <div className="flex-shrink-0 p-3">
    <div className="relative">
      <Search
        size={15}
        className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400"
      />
      <input
        type="text"
        placeholder="Search threads..."
        value={searchTerm}
        onChange={(e) => setSearchTerm(e.target.value)}
        className="w-full pl-9 pr-3 py-1.5 text-sm bg-neutral-100 border border-neutral-200 rounded-md focus:outline-none focus:ring-1 focus:ring-neutral-400 transition-colors"
      />
    </div>
  </div>
);

interface ChatItemProps {
  chat: Chat;
  groupName: string;
}

const ChatItem = ({ chat, groupName }: ChatItemProps) => (
  <Link to="/chat/$id" params={{ id: chat.id }}>
    <li
      className="group flex items-center justify-between px-4 py-1.5 hover:bg-neutral-100 cursor-pointer transition-colors"
    >
      <span className="text-xs truncate pr-4">{chat.name}</span>
      <div className="flex items-center shrink-0">
        <span className="text-xs text-neutral-400">
          {groupName === 'Today' || groupName === 'Yesterday'
            ? formatTime(chat.createdAt)
            : formatDateTime(chat.createdAt)}
        </span>
        <button className="flex items-center justify-center w-0 group-hover:w-5 group-hover:ml-1.5 overflow-hidden transition-all duration-200 ease-in-out text-neutral-500 hover:text-neutral-800">
          <Trash2 size={14} />
        </button>
      </div>
    </li>
  </Link>
);

interface ChatListProps {
  groupedChats: Record<string, Chat[]>;
  allChatsCount: number;
  searchTerm: string;
}

const ChatList = ({ groupedChats, allChatsCount, searchTerm }: ChatListProps) => (
  <main className="flex-grow overflow-y-auto">
    {Object.entries(groupedChats).map(([groupName, chats]) =>
      chats.length > 0 ? (
        <section key={groupName} className="pt-2">
          <h2 className="px-4 pb-1 pt-2 text-xs font-semibold text-neutral-500 uppercase tracking-wider">
            {groupName}
          </h2>
          <ul>
            {chats.map((chat) => (
              <ChatItem key={chat.id} chat={chat} groupName={groupName} />
            ))}
          </ul>
        </section>
      ) : null
    )}
    {allChatsCount > 0 && Object.values(groupedChats).every((g) => g.length === 0) && (
        <div className="text-center py-10">
          <p className="text-sm text-neutral-500">
            No results found for "{searchTerm}"
          </p>
        </div>
      )}
  </main>
);

export function ChatHistoryPage() {
  const [allChats, setAllChats] = useState<Chat[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const { getAllChats } = useDatabase();

  useEffect(() => {
    const fetchChats = async () => {
      const chatsFromDb = await getAllChats();
      const sortedChats = chatsFromDb.sort((a, b) => b.createdAt - a.createdAt);
      setAllChats(sortedChats);
    };
    fetchChats();
  }, [getAllChats]);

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
    <div className="h-screen flex flex-col bg-white text-neutral-800">
      <ChatHistoryHeader />
      <SearchBar searchTerm={searchTerm} setSearchTerm={setSearchTerm} />
      <ChatList 
        groupedChats={groupedChats}
        allChatsCount={allChats.length}
        searchTerm={searchTerm}
      />
    </div>
  );
}