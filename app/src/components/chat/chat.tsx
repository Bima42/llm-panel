import { Folder } from 'lucide-react';
import { Chat as ChatType } from '@/types/TChat';
import { Message } from '@/types/TMessage';
import { cn } from '@/lib/utils';

interface ChatProps {
    worktreePath: string;
    files: string[];
    currentChat: ChatType | null;
}

const ChatMessage = ({ message }: { message: Message }) => {
    const isUser = message.type === 'user';
    return (
        <div className={cn('p-4 rounded-lg', isUser ? 'bg-blue-50' : 'bg-neutral-100')}>
            <div className="text-xs font-semibold mb-2 uppercase tracking-wide text-neutral-600">
                {isUser ? 'You' : 'Agent'}
            </div>
            <p className="text-sm text-neutral-800 whitespace-pre-wrap font-mono">{message.content}</p>
        </div>
    );
};

export const Chat = ({ worktreePath, files, currentChat }: ChatProps) => {
    // If no chat is selected, show a welcome/instruction message
    if (!currentChat) {
        return (
            <div className="flex-1 flex items-center justify-center bg-neutral-0">
                <div className="text-center text-neutral-400">
                    <Folder size={32} className="mx-auto mb-3 opacity-50" />
                    <p className="text-sm">Select a chat from the history or create a new one to begin.</p>
                </div>
            </div>
        );
    }

    // Display all details for the currently selected chat
    return (
        <div className="flex-1 bg-neutral-0 overflow-y-auto">
            <div className="p-6 space-y-8">
                {/* Chat Details Section */}
                <div>
                    <h2 className="text-xs font-semibold text-neutral-500 mb-3 uppercase tracking-wide">
                        ⚙️ Chat Configuration
                    </h2>
                    <div className="border border-neutral-200 bg-neutral-50 rounded-lg p-4 space-y-2 text-xs font-mono text-neutral-700">
                        <p><span className="font-semibold text-neutral-800">ID:</span> {currentChat.id}</p>
                        <p><span className="font-semibold text-neutral-800">Name:</span> {currentChat.name}</p>
                        <p><span className="font-semibold text-neutral-800">Worktree:</span> {currentChat.worktree}</p>
                        <p><span className="font-semibold text-neutral-800">Model:</span> {currentChat.model}</p>
                        <p><span className="font-semibold text-neutral-800">Created:</span> {new Date(currentChat.createdAt).toLocaleString()}</p>
                        <div>
                            <p className="font-semibold text-neutral-800 mb-1">File Exclusions:</p>
                            {currentChat.fileExclusions.length > 0 ? (
                                <ul className="list-disc list-inside pl-2 text-neutral-600">
                                    {currentChat.fileExclusions.map((exclusion, index) => (
                                        <li key={index}>{exclusion}</li>
                                    ))}
                                </ul>
                            ) : (
                                <p className="italic text-neutral-500">No file exclusions for this chat.</p>
                            )}
                        </div>
                    </div>
                </div>

                {/* Messages Section */}
                <div>
                    <h2 className="text-xs font-semibold text-neutral-500 mb-3 uppercase tracking-wide">
                        📝 Messages ({currentChat.messages.length})
                    </h2>
                    <div className="space-y-4">
                        {currentChat.messages.length > 0 ? (
                            currentChat.messages.map((message, index) => <ChatMessage key={index} message={message} />)
                        ) : (
                            <div className="text-center py-8 border-2 border-dashed border-neutral-200 rounded-lg">
                                <p className="text-xs text-neutral-400 italic">No messages in this chat yet.</p>
                            </div>
                        )}
                    </div>
                </div>
                
                {/* Worktree contents section (if applicable) */}
                {worktreePath && (
                    <div>
                        <h2 className="text-xs font-semibold text-neutral-500 mb-3 uppercase tracking-wide">
                            📁 Worktree Contents ({files.length} items)
                        </h2>
                        <div className="border border-neutral-200 rounded-lg max-h-60 overflow-y-auto p-2">
                            <ul className="space-y-0.5">
                                {files.map((file, index) => (
                                    <li
                                        key={index}
                                        className="px-2 py-1.5 text-xs font-mono text-neutral-700 hover:bg-neutral-50 rounded transition-colors"
                                    >
                                        {file}
                                    </li>
                                ))}
                            </ul>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};