import { BaseChat, Chat as TChat, ChatImage } from '@/types/TChat';
import Editor from '@/editor';
import { useCallback, useRef, useEffect } from 'react';
import { CollapsibleBlockSection } from '@/types/TCollapsibleBlock';
import { MessageMetadata } from '@/types/TMessage';
import { ScrollArea } from '@/components/ui/scroll-area';

interface ChatProps {
    chat: BaseChat | TChat | null;
    onChatUpdate: (updates: Partial<BaseChat>) => void;
}

export const Chat = ({ chat, onChatUpdate }: ChatProps) => {
    const chatRef = useRef(chat);
    const pendingUpdatesRef = useRef<Partial<BaseChat>>({});
    const debounceTimerRef = useRef<NodeJS.Timeout | null>(null);
    const onChatUpdateRef = useRef(onChatUpdate);

    useEffect(() => {
        chatRef.current = chat;
    }, [chat]);
    useEffect(() => {
        onChatUpdateRef.current = onChatUpdate;
    }, [onChatUpdate]);

    const isSavedChat = chat && 'id' in chat;
    const DEBOUNCE_MS = isSavedChat ? 500 : 50;

    const flushUpdates = useCallback(() => {
        const pending = pendingUpdatesRef.current;
        if (Object.keys(pending).length === 0) return;
        pendingUpdatesRef.current = {};
        onChatUpdateRef.current(pending);
    }, []);

    const scheduleFlush = useCallback(() => {
        if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = setTimeout(flushUpdates, DEBOUNCE_MS);
    }, [flushUpdates, DEBOUNCE_MS]);

    useEffect(() => {
        return () => {
            if (debounceTimerRef.current) {
                clearTimeout(debounceTimerRef.current);
                flushUpdates();
            }
        };
    }, [flushUpdates]);

    const handleEditorChange = useCallback(
        (newText: string) => {
            if (!chatRef.current) return;
            pendingUpdatesRef.current = { ...pendingUpdatesRef.current, text: newText };
            scheduleFlush();
        },
        [scheduleFlush]
    );

    const handleCollapsibleBlocksChange = useCallback(
        (blocks: CollapsibleBlockSection[]) => {
            if (!chatRef.current) return;
            pendingUpdatesRef.current = { ...pendingUpdatesRef.current, collapsible_blocks: blocks };
            scheduleFlush();
        },
        [scheduleFlush]
    );

    const handleMessagesChange = useCallback(
        (messages: MessageMetadata[]) => {
            if (!chatRef.current) return;
            pendingUpdatesRef.current = { ...pendingUpdatesRef.current, messages };
            scheduleFlush();
        },
        [scheduleFlush]
    );

    const handleImagesChange = useCallback(
        (images: ChatImage[]) => {
            if (!chatRef.current) return;
            pendingUpdatesRef.current = { ...pendingUpdatesRef.current, images };
            scheduleFlush();
        },
        [scheduleFlush]
    );

    if (!chat) {
        return null;
    }

    return (
        <div className="flex-1 min-h-0 overflow-hidden bg-chat-background">
            <ScrollArea className="h-full">
                <div className="pl-3.5 pt-2 pb-[95vh]">
                    <Editor
                        key={`${'id' in chat ? chat.id : 'draft'}`}
                        chat={chat}
                        onChange={handleEditorChange}
                        onCollapsibleBlocksChange={handleCollapsibleBlocksChange}
                        onMessagesChange={handleMessagesChange}
                        onImagesChange={handleImagesChange}
                    />
                </div>
            </ScrollArea>
        </div>
    );
};