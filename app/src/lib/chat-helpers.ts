import { Chat } from '@/types/TChat';
import { MessageMetadata } from '@/types/TMessage';

/**
 * Parse chat.text into individual message segments.
 * Returns { role, content, metadata } per message.
 */
export function parseMessages(chat: Chat): Array<{
    role: 'user' | 'assistant';
    content: string;
    metadata: MessageMetadata;
}> {
    const segments = [];
    const sortedMessages = [...chat.messages].sort((a, b) => a.start - b.start);

    for (let i = 0; i < sortedMessages.length; i++) {
        const msg = sortedMessages[i];
        const nextStart = sortedMessages[i + 1]?.start ?? chat.text.length;
        const content = chat.text.slice(msg.start, nextStart);

        segments.push({
            role: msg.metadata.role,
            content,
            metadata: msg
        });
    }

    return segments;
}

/**
 * Replace the entire text content (when user edits freely).
 * Keeps existing message metadata; you may need to recalculate offsets
 * if messages shift. For now, we assume you only append.
 */
export function updateChatText(chat: Chat, newText: string): Chat {
    return {
        ...chat,
        text: newText,
        updatedAt: Date.now()
    };
}
