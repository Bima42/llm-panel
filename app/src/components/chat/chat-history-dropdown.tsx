import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Chat as ChatType } from '@/types/TChat';
import { Link } from '@tanstack/react-router';

interface ChatHistoryDropdownProps {
  allChats: ChatType[];
  // REMOVED: onSelectChat is no longer needed as we use <Link /> for navigation.
  children: React.ReactNode;
}

const formatTime = (date: Date): string => {
  const hours = date.getHours().toString().padStart(2, '0');
  const minutes = date.getMinutes().toString().padStart(2, '0');
  return `${hours}:${minutes}`;
};

export const ChatHistoryDropdown = ({
  allChats,
  children,
}: ChatHistoryDropdownProps) => {
  const recentChats = allChats.slice(0, 5);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <div className="outline-none">{children}</div>
      </DropdownMenuTrigger>

      <DropdownMenuContent
        align="end"
        className="w-64 bg-white border shadow-md"
      >
        <DropdownMenuLabel className="px-2 py-1 text-xs font-normal text-neutral-500">
          Recent Chats
        </DropdownMenuLabel>
        <DropdownMenuSeparator className="my-0.5" />
        {recentChats.length > 0 ? (
          recentChats.map((chat) => (
            <DropdownMenuItem
              key={chat.id}
              asChild
              className="cursor-pointer py-1 text-xs hover:bg-neutral-100 focus:bg-neutral-100 outline-none"
            >
              <Link to="/chat/$id" params={{ id: chat.id }}>
                <div className="flex justify-between items-center w-full">
                  <span className="truncate pr-4" title={chat.name}>
                    {chat.name}
                  </span>
                  <span className="text-[10px] text-neutral-400 shrink-0">
                    {chat.createdAt ? formatTime(new Date(chat.createdAt)) : ''}
                  </span>
                </div>
              </Link>
            </DropdownMenuItem>
          ))
        ) : (
          <DropdownMenuItem disabled className="py-1 text-xs outline-none">
            No recent chats
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator className="my-0.5" />
        <DropdownMenuItem
          asChild
          className="cursor-pointer py-1 text-xs italic text-neutral-500 hover:bg-neutral-50 hover:text-neutral-700 focus:bg-neutral-50 focus:text-neutral-700 outline-none"
        >
          <Link to="/chats">
            View all chats...
          </Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};