import { Folder } from 'lucide-react';
import { Chat as ChatType } from '../types/TChat';
import { Link } from '@tanstack/react-router';
import { cn } from '../lib/utils';

interface ChatProps {
    worktreePath: string;
    files: string[];
    currentChat: ChatType | null;
    allChats: ChatType[];
}

export const Chat = ({ worktreePath, files, currentChat, allChats }: ChatProps) => {
    // Si pas de worktree et pas de chat actuel
    if (!worktreePath && !currentChat) {
        return (
            <div className="flex-1 flex items-center justify-center bg-white">
                <div className="text-center text-gray-400">
                    <Folder size={32} className="mx-auto mb-3 opacity-50" />
                    <p className="text-sm">Select a worktree or create a new chat to get started</p>
                </div>
            </div>
        );
    }

    return (
        <div className="flex-1 bg-white overflow-y-auto">
            <div className="p-4 space-y-6">
                {/* Current Chat Info */}
                {currentChat && (
                    <div className="border border-green-200 bg-green-50 rounded-lg p-4">
                        <h2 className="text-xs font-semibold text-green-700 mb-2 uppercase tracking-wide">
                            📝 Current Chat
                        </h2>
                        <div className="space-y-1 text-xs font-mono text-gray-700">
                            <p>
                                <span className="font-semibold">ID:</span> {currentChat.id}
                            </p>
                            <p>
                                <span className="font-semibold">Name:</span> {currentChat.name}
                            </p>
                            <p>
                                <span className="font-semibold">Worktree:</span> {currentChat.worktree}
                            </p>
                            <p>
                                <span className="font-semibold">Model:</span> {currentChat.model}
                            </p>
                            <p>
                                <span className="font-semibold">Messages:</span> {currentChat.messages.length}
                            </p>
                            <p>
                                <span className="font-semibold">Created:</span>{' '}
                                {new Date(currentChat.createdAt).toLocaleString()}
                            </p>
                            <Link to="/chat/$id" params={{ id: currentChat.id }}>
                                Open Chat
                            </Link>
                        </div>
                    </div>
                )}

                {/* All Chats List */}
                <div>
                    <h2 className="text-xs font-semibold text-gray-500 mb-3 uppercase tracking-wide">
                        💬 All Chats ({allChats.length})
                    </h2>

                    {allChats.length === 0 ? (
                        <p className="text-xs text-gray-400 italic">No chats yet. Click the + button to create one!</p>
                    ) : (
                        <ul className="space-y-2">
                            {allChats.map((chat) => (
                                <li
                                    key={chat.id}
                                    className={cn(
                                        'px-3 py-2 text-xs rounded border transition-colors',
                                        currentChat?.id === chat.id
                                            ? 'bg-blue-50 border-blue-200'
                                            : 'bg-gray-50 border-gray-200 hover:bg-gray-100'
                                    )}
                                >
                                    <div className="font-semibold text-gray-800">{chat.name}</div>
                                    <div className="font-mono text-gray-500 text-[10px] mt-1">{chat.worktree}</div>
                                    <div className="text-gray-400 text-[10px] mt-1">
                                        {new Date(chat.createdAt).toLocaleString()}
                                    </div>
                                </li>
                            ))}
                        </ul>
                    )}
                </div>

                {worktreePath && (
                    <div>
                        <h2 className="text-xs font-semibold text-gray-500 mb-3 uppercase tracking-wide">
                            📁 Worktree Contents ({files.length} items)
                        </h2>

                        <ul className="space-y-0.5">
                            {files.map((file, index) => (
                                <li
                                    key={index}
                                    className="px-2 py-1.5 text-xs font-mono text-gray-700 hover:bg-gray-50 rounded transition-colors"
                                >
                                    {file}
                                </li>
                            ))}
                        </ul>
                    </div>
                )}
            </div>
        </div>
    );
};
