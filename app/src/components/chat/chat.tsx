import { BaseChat } from '@/types/TChat';
import Editor from '@/components/editor';
import { useCallback, useRef, useEffect } from 'react';

interface ChatProps {
    chat: BaseChat | null;
    onChatUpdate: (updates: Partial<BaseChat>) => void;
}

export const Chat = ({ chat, onChatUpdate }: ChatProps) => {
    const chatRef = useRef(chat);
    const debounceTimerRef = useRef<NodeJS.Timeout | null>(null);

    useEffect(() => {
        chatRef.current = chat;
    }, [chat]);

    // Cleanup timer
    useEffect(() => {
        return () => {
            if (debounceTimerRef.current) {
                clearTimeout(debounceTimerRef.current);
            }
        };
    }, []);

    const handleEditorChange = useCallback(
        (newText: string) => {
            const current = chatRef.current;
            if (!current) return;
            
            if (current.text === newText) return;

            if (debounceTimerRef.current) {
                clearTimeout(debounceTimerRef.current);
            }

            // Debounce 500ms
            debounceTimerRef.current = setTimeout(() => {
                onChatUpdate({ text: newText });
            }, 500);
        },
        [onChatUpdate]
    );

    if (!chat) {
        return null;
    }

    return (
        <div className="flex-1 bg-background overflow-hidden flex flex-col pl-3.5 pt-2">
            <div className="flex-1 relative">
                <Editor
                    // We use a key to force remount if we switch between completely different contexts
                    key="main-editor" 
                    content={chat.text}
                    messages={chat.messages}
                    onChange={handleEditorChange}
                />
            </div>
        </div>
    );
};