import { Folder } from 'lucide-react';
import { Chat as ChatType } from '@/types/TChat';
import Editor from '@/components/editor';
import { parseMessages } from '@/lib/chat-helpers';
import { useState, useCallback, useRef, useEffect } from 'react';

interface ChatProps {
    worktreePath: string;
    files: string[];
    currentChat: ChatType | null;
    onChatUpdate: (updates: Partial<ChatType>) => void;
}

export const Chat = ({ worktreePath, files, currentChat, onChatUpdate }: ChatProps) => {
    const [isEditorDirty, setIsEditorDirty] = useState(false);
    const currentChatRef = useRef(currentChat);

    // Keep ref in sync with prop
    useEffect(() => {
        currentChatRef.current = currentChat;
        setIsEditorDirty(false);
    }, [currentChat?.id]);

    const handleEditorChange = useCallback(
        (newText: string) => {
            const chat = currentChatRef.current;
            if (!chat) return;
            if (chat.text === newText) return;

            setIsEditorDirty(true);

            onChatUpdate({ text: newText });

            // Clear dirty flag after a tick (optional, for UI feedback)
            setTimeout(() => setIsEditorDirty(false), 100);
        },
        [onChatUpdate]
    );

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

    const messageSegments = parseMessages(currentChat);

    return (
        <div className="flex-1 bg-neutral-0 overflow-y-auto">
            <div className="p-6 space-y-8">
                {/* Chat Details Section */}
                <div>
                    <h2 className="text-xs font-semibold text-neutral-500 mb-3 uppercase tracking-wide">
                        ⚙️ Chat Configuration
                    </h2>
                    <div className="border border-neutral-200 bg-neutral-50 rounded-lg p-4 space-y-2 text-xs font-mono text-neutral-700">
                        <p>
                            <span className="font-semibold text-neutral-800">ID:</span> {currentChat.id}
                        </p>
                        <p>
                            <span className="font-semibold text-neutral-800">Title:</span> {currentChat.name}
                        </p>
                        <p>
                            <span className="font-semibold text-neutral-800">Worktree:</span> {currentChat.worktree}
                        </p>
                        <p>
                            <span className="font-semibold text-neutral-800">Model:</span> {currentChat.model}
                        </p>
                        <p>
                            <span className="font-semibold text-neutral-800">Created:</span>{' '}
                            {new Date(currentChat.createdAt).toLocaleString()}
                        </p>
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

                {/* Editor Section */}
                <div>
                    <div className="flex items-center justify-between mb-3">
                        <h2 className="text-xs font-semibold text-neutral-500 uppercase tracking-wide">
                            📝 Conversation
                        </h2>
                        {isEditorDirty && <span className="text-xs text-amber-600">Saving...</span>}
                    </div>
                    <div className="border border-neutral-200 rounded-lg overflow-hidden">
                        <Editor
                            key={currentChat.id}
                            content={currentChat.text}
                            messages={currentChat.messages}
                            onChange={handleEditorChange}
                        />
                    </div>
                </div>

                {/* Messages Metadata (for debugging/visualization) */}
                <div>
                    <h2 className="text-xs font-semibold text-neutral-500 mb-3 uppercase tracking-wide">
                        🔍 Message Structure ({currentChat.messages.length} messages)
                    </h2>
                    <div className="space-y-2">
                        {messageSegments.map((segment) => (
                            <div
                                key={segment.metadata.id.value}
                                className={`border rounded-lg p-3 ${
                                    segment.role === 'user'
                                        ? 'bg-blue-50 border-blue-200'
                                        : 'bg-green-50 border-green-200'
                                }`}
                            >
                                <div className="flex items-center justify-between mb-2">
                                    <span className="text-xs font-semibold uppercase">
                                        {segment.role === 'user' ? '👤 User' : '🤖 Assistant'}
                                    </span>
                                    <span className="text-xs text-neutral-500">{segment.metadata.metadata.status}</span>
                                </div>
                                <div className="text-xs font-mono text-neutral-600 bg-white/50 rounded p-2 whitespace-pre-wrap">
                                    {segment.content || '(empty)'}
                                </div>
                                <div className="mt-2 text-xs text-neutral-400">
                                    Offset: {segment.metadata.start} • ID: {segment.metadata.id.value} • Time:{' '}
                                    {new Date(segment.metadata.metadata.timestamp.value).toLocaleTimeString()}
                                </div>
                            </div>
                        ))}
                    </div>
                </div>

                {/* Worktree contents section */}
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
