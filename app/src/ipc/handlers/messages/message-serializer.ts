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
        const turnEnd = i + 1 < sortedMessages.length ? sortedMessages[i + 1].start : text.length;

        const turnImages = sortedImages.filter(
            (img) => img.start >= turnStart && img.start < turnEnd
        );

        const parts: ContentPart[] = [];
        let cursor = turnStart;

        for (const img of turnImages) {
            const textBefore = text.slice(cursor, img.start);
            if (textBefore) parts.push({ type: 'text', text: textBefore });
            parts.push({ type: 'image', imageId: img.id, extension: img.extension });
            cursor = img.start;
        }

        const remaining = text.slice(cursor, turnEnd);
        if (remaining) parts.push({ type: 'text', text: remaining });

        result.push({
            role: msg.metadata.role,
            content: parts
        });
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