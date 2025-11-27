import { MessageMetadata } from '@/types/TMessage';

/**
 * Merges the raw chat text with message metadata to create a
 * LLM-ready transcript with Role headers.
 */
export function exportChatToString(text: string, messages: MessageMetadata[]): string {
    if (!text) return '';
    if (!messages || messages.length === 0) return text;

    const sortedMessages = [...messages].sort((a, b) => a.start - b.start);

    let result = '';
    let currentOffset = 0;

    sortedMessages.forEach((msg) => {
        // Handles orphan text at start, or text between messages
        if (msg.start > currentOffset) {
            result += text.slice(currentOffset, msg.start);
        }

        const roleLabel = msg.metadata.role.toUpperCase();

        const separator = msg.start === 0 ? `${roleLabel}\n\n` : `\n\n${roleLabel}\n\n`;

        result += separator;

        currentOffset = msg.start;
    });

    if (currentOffset < text.length) {
        result += text.slice(currentOffset);
    }

    return result;
}
