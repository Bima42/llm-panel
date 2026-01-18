import { createContext, useContext, ReactNode } from 'react';
import { MessageMetadata } from '@/types/TMessage';
import { CollapsibleBlockSection } from '@/types/TCollapsibleBlock';
import { BaseChat } from '@/types/TChat';

interface MessageContextType {
    chat: BaseChat;
    messages: MessageMetadata[];
    collapsibleBlocks: CollapsibleBlockSection[];
    onChatUpdate: (text: string) => void;
    onCollapsibleBlocksChange: (blocks: CollapsibleBlockSection[]) => void;
    onMessagesChange: (messages: MessageMetadata[]) => void;
    worktree?: string;
}

const ChatEditorContext = createContext<MessageContextType | null>(null);

export function ChatEditorProvider({
    chat,
    onChatUpdate,
    onCollapsibleBlocksChange,
    onMessagesChange,
    children
}: {
    chat: BaseChat;
    onChatUpdate: (text: string) => void;
    onCollapsibleBlocksChange: (blocks: CollapsibleBlockSection[]) => void;
    onMessagesChange: (messages: MessageMetadata[]) => void;
    children: ReactNode;
}) {
    return (
        <ChatEditorContext.Provider
            value={{
                chat,
                messages: chat.messages,
                onChatUpdate: onChatUpdate,
                collapsibleBlocks: chat.collapsible_blocks || [],
                onCollapsibleBlocksChange: onCollapsibleBlocksChange,
                onMessagesChange: onMessagesChange,
                worktree: chat.worktree
            }} >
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