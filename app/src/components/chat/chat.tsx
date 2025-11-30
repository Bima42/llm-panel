import { BaseChat, Chat as TChat } from '@/types/TChat';
import Editor from '@/components/editor';
import { useCallback, useRef, useEffect } from 'react';
import { SlashCommandOutputSection } from '@/types/TSlashCommand';
import { MessageMetadata } from '@/types/TMessage';
import { ScrollArea } from '@/components/ui/scroll-area';

interface ChatProps {
    chat: BaseChat | TChat | null;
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
            }, 100);
        },
        [onChatUpdate]
    );

    const handleSlashCommandSectionsChange = useCallback(
        (sections: SlashCommandOutputSection[]) => {
            const chat = chatRef.current;
            if (!chat) return;

            // Simple equality check to prevent infinite loops
            if (JSON.stringify(chat.slash_command_output_sections) === JSON.stringify(sections)) {
                return;
            }

            onChatUpdate({ slash_command_output_sections: sections });
        },
        [onChatUpdate]
    );

    const handleMessagesChange = useCallback(
        (messages: MessageMetadata[]) => {
            const chat = chatRef.current;
            if (!chat) return;

            // Simple equality check to prevent infinite loops
            if (JSON.stringify(chat.messages) === JSON.stringify(messages)) {
                return;
            }

            onChatUpdate({ messages });
        },
        [onChatUpdate]
    );

    if (!chat) {
        return null;
    }

    return (
        <div className="flex-1 min-h-0 overflow-hidden bg-chat-background">
            <ScrollArea className="h-full">
                <div className="pl-3.5 pt-2">
                    <Editor
                        key={`${'id' in chat ? chat.id : 'draft'}`}
                        chat={chat}
                        onChange={handleEditorChange}
                        onSlashCommandSectionsChange={handleSlashCommandSectionsChange}
                        onMessagesChange={handleMessagesChange}
                    />
                </div>
            </ScrollArea>
        </div>
    );
};