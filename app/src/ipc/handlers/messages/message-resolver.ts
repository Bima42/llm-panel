import { readImage } from '../images';
import { Message, ContentPart } from '@/agent/types/TMessage';
import { EXT_TO_MIME } from '@/editor/utils/image-utils';

type ResolvedPart =
    | { type: 'text'; text: string }
    | { type: 'image_url'; image_url: { url: string } };

function isContentPartArray(content: unknown): content is ContentPart[] {
    return (
        Array.isArray(content) &&
        content.every((p: any) => p && (p.type === 'text' || p.type === 'image'))
    );
}

async function resolvePart(part: ContentPart): Promise<ResolvedPart> {
    if (part.type === 'text') {
        return { type: 'text', text: part.text };
    }

    const mime = EXT_TO_MIME[part.extension.toLowerCase()];
    if (!mime) {
        throw new Error(`Unsupported image extension: ${part.extension}`);
    }

    const buffer = await readImage(part.imageId, part.extension);
    const base64 = buffer.toString('base64');

    return {
        type: 'image_url',
        image_url: { url: `data:${mime};base64,${base64}` }
    };
}

export async function resolveMessages(messages: Message[]): Promise<Message[]> {
    return Promise.all(
        messages.map(async (msg) => {
            if (!isContentPartArray(msg.content)) {
                return msg;
            }

            const resolvedContent = await Promise.all(msg.content.map(resolvePart));

            return {
                ...msg,
                content: resolvedContent as unknown as Message['content']
            };
        })
    );
}