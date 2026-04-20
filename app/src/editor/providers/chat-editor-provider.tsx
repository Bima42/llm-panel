import { createContext, useContext, ReactNode } from 'react';
import { MessageMetadata } from '@/types/TMessage';
import { CollapsibleBlockSection } from '@/types/TCollapsibleBlock';
import { BaseChat, ChatImage } from '@/types/TChat';
import { useImageCache } from '@/editor/providers/use-image-cache';

interface ChatEditorContextType {
    chat: BaseChat;
    messages: MessageMetadata[];
    collapsibleBlocks: CollapsibleBlockSection[];
    imageBlobUrls: Map<string, string>;
    imageLoadErrors: Set<string>;
    addImageToCache: (uuid: string, blob: Blob, extension: string) => string;
    onChatUpdate: (text: string) => void;
    onCollapsibleBlocksChange: (blocks: CollapsibleBlockSection[]) => void;
    onMessagesChange: (messages: MessageMetadata[]) => void;
    onImagesChange: (images: ChatImage[]) => void;
    worktree?: string;
}

const ChatEditorContext = createContext<ChatEditorContextType | null>(null);

export function ChatEditorProvider({
    chat,
    onChatUpdate,
    onCollapsibleBlocksChange,
    onMessagesChange,
    onImagesChange,
    children
}: {
    chat: BaseChat;
    onChatUpdate: (text: string) => void;
    onCollapsibleBlocksChange: (blocks: CollapsibleBlockSection[]) => void;
    onMessagesChange: (messages: MessageMetadata[]) => void;
    onImagesChange: (images: ChatImage[]) => void;
    children: ReactNode;
}) {
    const chatId = 'id' in chat ? (chat as { id: string }).id : null;

    const { imageBlobUrls, imageLoadErrors, addImageToCache } = useImageCache(
        chatId,
        chat.images
    );

    return (
        <ChatEditorContext.Provider
            value={{
                chat,
                messages: chat.messages,
                collapsibleBlocks: chat.collapsible_blocks || [],
                imageBlobUrls,
                imageLoadErrors,
                addImageToCache,
                onChatUpdate,
                onCollapsibleBlocksChange,
                onMessagesChange,
                onImagesChange,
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