import { useParams } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { useDatabase } from '@/hooks/use-database';
import { Chat } from '@/types/TChat';

export const Editor = () => {
    const { id } = useParams({ from: '/chat/$id' });
    const { getChatById } = useDatabase();
    const [chat, setChat] = useState<Chat | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        const loadChat = async () => {
            try {
                setLoading(true);
                setError(null);
                const data = await getChatById(id);
                setChat(data);
            } catch (err) {
                setError(err instanceof Error ? err.message : 'Failed to load chat');
            } finally {
                setLoading(false);
            }
        };

        loadChat();
    }, [id, getChatById]);

    if (loading) {
        return <div className="flex h-screen items-center justify-center text-neutral-500">Loading chat...</div>;
    }

    if (error) {
        return <div className="flex h-screen items-center justify-center text-red-500">Error: {error}</div>;
    }

    if (!chat) {
        return <div className="flex h-screen items-center justify-center text-neutral-500">Chat not found</div>;
    }

    return (
        <div className="flex h-screen flex-col">
            {/* Header */}
            <header className="border-b border-neutral-700 bg-neutral-900 px-4 py-3">
                <h1 className="text-sm font-medium text-neutral-100">{chat.name}</h1>
                <p className="text-xs text-neutral-400">{chat.model}</p>
            </header>

            {/* Messages */}
            <div className="flex-1 overflow-y-auto px-4 py-6">
                {chat.messages.length === 0 ? (
                    <div className="flex h-full items-center justify-center text-neutral-500">No messages yet</div>
                ) : (
                    <div className="mx-auto max-w-3xl space-y-4">
                        {chat.messages.map((message) => (
                            <div
                                key={message.id}
                                className={`flex ${message.type === 'user' ? 'justify-end' : 'justify-start'}`}
                            >
                                <div
                                    className={`max-w-[80%] rounded-lg px-4 py-2 ${
                                        message.type === 'user'
                                            ? 'bg-blue-600 text-white'
                                            : 'bg-neutral-800 text-neutral-100'
                                    }`}
                                >
                                    <p className="whitespace-pre-wrap break-words text-sm">{message.content}</p>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
};
