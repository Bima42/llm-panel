import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
  } from '@/components/ui/dropdown-menu';
  import { Chat as ChatType } from '@/types/TChat';
  
  interface ChatHistoryDropdownProps {
    allChats: ChatType[];
    onSelectChat: (chat: ChatType) => void;
    onViewAll: () => void;
    children: React.ReactNode;
  }
  
  // Helper function to format the date as HH:mm
  const formatTime = (date: Date): string => {
    const hours = date.getHours().toString().padStart(2, '0');
    const minutes = date.getMinutes().toString().padStart(2, '0');
    return `${hours}:${minutes}`;
  };
  
  export const ChatHistoryDropdown = ({
    allChats,
    onSelectChat,
    onViewAll,
    children,
  }: ChatHistoryDropdownProps) => {
    // We only want to show the 5 most recent chats in this dropdown
    const recentChats = allChats.slice(0, 5);
  
    return (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <div>{children}</div>
        </DropdownMenuTrigger>
  
        <DropdownMenuContent align="end" className="w-64">
          <DropdownMenuLabel>Recent Chats</DropdownMenuLabel>
          <DropdownMenuSeparator />
          {recentChats.length > 0 ? (
            recentChats.map((chat) => (
              <DropdownMenuItem key={chat.id} onSelect={() => onSelectChat(chat)}>
                <div className="flex justify-between items-center w-full">
                  <span className="truncate pr-4" title={chat.name}>
                    {chat.name}
                  </span>
                  <span className="text-xs text-gray-500 shrink-0">
                    {chat.createdAt ? formatTime(new Date(chat.createdAt)) : ''}
                  </span>
                </div>
              </DropdownMenuItem>
            ))
          ) : (
            <DropdownMenuItem disabled>No recent chats</DropdownMenuItem>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={onViewAll}>
            View all chats...
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    );
  };