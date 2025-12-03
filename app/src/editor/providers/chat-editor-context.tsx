import { createContext, useContext, ReactNode } from 'react';
import { MessageMetadata } from '@/types/TMessage';
import { SlashCommandOutputSection } from '@/types/TSlashCommand';
import { BaseChat } from '@/types/TChat';

interface MessageContextType {
    chat: BaseChat;
    messages: MessageMetadata[];
    slashCommandSections: SlashCommandOutputSection[];
    onChatUpdate: (text: string) => void;
    onSlashCommandSectionsChange: (sections: SlashCommandOutputSection[]) => void;
    onMessagesChange: (messages: MessageMetadata[]) => void;
    worktree?: string;
}

const ChatEditorContext = createContext<MessageContextType | null>(null);

export function ChatEditorProvider({
    chat,
    onChatUpdate,
    onSlashCommandSectionsChange,
    onMessagesChange,
    children
}: {
    chat: BaseChat;
    onChatUpdate: (text: string) => void;
    onSlashCommandSectionsChange: (sections: SlashCommandOutputSection[]) => void;
    onMessagesChange: (messages: MessageMetadata[]) => void;
    children: ReactNode;
}) {
    return (
        <ChatEditorContext.Provider
            value={{
                chat,
                messages: chat.messages,
                onChatUpdate: onChatUpdate,
                slashCommandSections: chat.slash_command_output_sections,
                onSlashCommandSectionsChange: onSlashCommandSectionsChange,
                onMessagesChange: onMessagesChange,
                worktree: chat.worktree
            }}
        >
            {children}
        </ChatEditorContext.Provider>
    );
}

export function useChatEditor() {
    const context = useContext(ChatEditorContext);
    if (!context) {
        throw new Error('useChatEditor must be used within ChatEditorProvider');
    }
    return context;
}
