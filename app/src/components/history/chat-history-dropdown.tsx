import { useEffect, MouseEvent } from 'react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Link, useNavigate } from '@tanstack/react-router';
import { useChatStore } from '@/providers/store-provider';
import { openChatInNewTab } from '@/lib/tab-navigation';
import { controlOrMeta } from '@/editor/shortcuts/shortcuts';

interface ChatHistoryDropdownProps {
  children: React.ReactNode;
}

const formatTime = (timestamp: number): string => {
  const date = new Date(timestamp);
  const hours = date.getHours().toString().padStart(2, "0");
  const minutes = date.getMinutes().toString().padStart(2, "0");
  return `${hours}:${minutes}`;
};

export const ChatHistoryDropdown = ({ children }: ChatHistoryDropdownProps) => {
  const { chats, fetchAllChats } = useChatStore((state) => state);
  const navigate = useNavigate();

  useEffect(() => {
    if (chats.length === 0) {
      fetchAllChats();
    }
  }, [chats.length, fetchAllChats]);

  const recentChats = chats.slice(0, 5);

  const handleChatClick = (e: MouseEvent<HTMLAnchorElement>, chatId: string) => {
    // Cmd+click (macOS) / Ctrl+click (other): open in new in-app tab.
    // Without this, the browser/Electron default would open a new OS window.
    if (controlOrMeta(e.metaKey, e.ctrlKey) && !e.shiftKey && !e.altKey) {
      e.preventDefault();
      e.stopPropagation();
      void openChatInNewTab(chatId, navigate);
    }
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <div className="outline-none">{children}</div>
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" className="w-64 bg-card border border-border shadow-md">
        <DropdownMenuLabel className="px-2 py-1 text-xs text-muted-foreground">
          Recent Chats
        </DropdownMenuLabel>
        <DropdownMenuSeparator className="my-0.5" />
        {recentChats.length > 0 ? (
          recentChats.map((chat) => (
            <DropdownMenuItem
              key={chat.id}
              asChild
              className="cursor-pointer py-1 text-xs text-card-foreground hover:bg-accent focus:bg-accent outline-none"
            >
              <Link
                to="/chat/$id"
                params={{ id: chat.id }}
                onClick={(e) => handleChatClick(e, chat.id)}
              >
                <div className="flex justify-between items-center w-full">
                  <span className="truncate pr-4" title={chat.name}>
                    {chat.name}
                  </span>
                  <span className="text-[10px] text-muted-foreground shrink-0">
                    {formatTime(chat.createdAt)}
                  </span>
                </div>
              </Link>
            </DropdownMenuItem>
          ))
        ) : (
          <DropdownMenuItem disabled className="py-1 text-xs outline-none text-muted-foreground">
            No recent chats
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator className="my-0.5" />
        <DropdownMenuItem
          asChild
          className="cursor-pointer py-1 text-xs italic text-muted-foreground hover:bg-accent hover:text-accent-foreground focus:bg-accent focus:text-accent-foreground outline-none"
        >
          <Link to="/chats">View all chats...</Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
