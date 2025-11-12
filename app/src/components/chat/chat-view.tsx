import { useParams } from '@tanstack/react-router';
import { useEffect, useState, useCallback, useRef } from 'react';
import { useDatabase } from '@/hooks/use-database';
import { Chat } from '@/types/TChat';
import Editor from '@/components/editor';
// import { messagesToMarkdown } from '@/lib/chat-markdown';

export const ChatView = () => {
    const { id } = useParams({ from: '/editor/$id' });
    const { getChatById, updateChat } = useDatabase();
    const [chat, setChat] = useState<Chat | null>(null);
    const [content, setContent] = useState<string>('');
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const saveTimeoutRef = useRef<NodeJS.Timeout>(null);

    useEffect(() => {
        const loadChat = async () => {
            try {
                setLoading(true);
                setError(null);
                const data = await getChatById(id);
                if (!data) {
                    setError('Chat not found');
                    return;
                }
                setChat(data);
                setContent(data.messages.join('\n'));
            } catch (err) {
                setError(err instanceof Error ? err.message : 'Failed to load chat');
            } finally {
                setLoading(false);
            }
        };

        loadChat();
    }, [id, getChatById]);

    const debouncedSave = useCallback(
        (newContent: string) => {
            if (saveTimeoutRef.current) {
                clearTimeout(saveTimeoutRef.current);
            }

            saveTimeoutRef.current = setTimeout(async () => {
                if (!chat) return;

                try {
                    console.log(newContent);
                    // await updateChat(id, { rawContent: newContent });
                } catch (err) {
                    console.error('Failed to save:', err);
                }
            }, 800);
        },
        [id, chat, updateChat]
    );

    const handleContentChange = useCallback(
        (newContent: string) => {
            setContent(newContent);
            debouncedSave(newContent);
        },
        [debouncedSave]
    );

    // Cleanup timeout on unmount
    useEffect(() => {
        return () => {
            if (saveTimeoutRef.current) {
                clearTimeout(saveTimeoutRef.current);
            }
        };
    }, []);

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
            <header className="border-b border-neutral-700 bg-neutral-900 px-4 py-3">
                <h1 className="text-sm font-medium text-neutral-100">{chat.name}</h1>
                <p className="text-xs text-neutral-400">{chat.model}</p>
            </header>

            <div className="flex-1 overflow-y-auto px-4 py-6">
                <div className="mx-auto max-w-3xl">
                    <Editor content={content} onChange={handleContentChange} />
                </div>
            </div>
        </div>
    );
};
