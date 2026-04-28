import { MessageMetadata } from '@/types/TMessage';
import { ChatImage } from '@/types/TChat';
import { Message, ContentPart } from '@/agent/types/TMessage';

export function exportChatContent(
    text: string,
    messages: MessageMetadata[],
    images: ChatImage[] = []
): Message[] {
    if (!messages || messages.length === 0) {
        if (!text || text.trim().length === 0) return [];
        return [{ role: 'user', content: [{ type: 'text', text }] }];
    }

    const sortedMessages = [...messages].sort((a, b) => a.start - b.start);
    const sortedImages = [...images].sort((a, b) => a.start - b.start);

    const result: Message[] = [];

    for (let i = 0; i < sortedMessages.length; i++) {
        const msg = sortedMessages[i];
        const turnStart = msg.start;
        const isLastTurn = i + 1 >= sortedMessages.length;
        const turnEnd = isLastTurn ? text.length : sortedMessages[i + 1].start;

        const imageUpperBound = isLastTurn ? Infinity : sortedMessages[i + 1].start;

        const turnImages = sortedImages.filter(
            (img) => img.start >= turnStart && img.start < imageUpperBound
        );

        const parts: ContentPart[] = [];
        let cursor = turnStart;

        for (const img of turnImages) {
            const textBefore = text.slice(cursor, img.start);
            if (textBefore.trim()) parts.push({ type: 'text', text: textBefore });
            parts.push({ type: 'image', imageId: img.id, extension: img.extension });
            cursor = img.start;
        }

        const remaining = text.slice(cursor, turnEnd);
        if (remaining.trim()) parts.push({ type: 'text', text: remaining });

        if (parts.length > 0) {
            result.push({
                role: msg.metadata.role,
                content: parts
            });
        }
    }

    return result;
}

export function messagesToText(messages: Message[]): string {
    return messages
        .map((m) => {
            if (Array.isArray(m.content)) {
                return m.content
                    .map((p: any) => (p?.type === 'text' ? String(p.text ?? '') : ''))
                    .join('');
            }
            if (typeof m.content === 'string') return m.content;
            return '';
        })
        .join('\n\n');
}