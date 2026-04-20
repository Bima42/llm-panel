import { describe, it, expect } from 'vitest';
import { MessageMetadata } from '@/types/TMessage';
import { exportChatContent, messagesToText } from '@/ipc/handlers/messages/message-serializer';

const createMsg = (start: number, role: 'user' | 'assistant'): MessageMetadata => ({
    id: { replica_id: 0, value: 0 },
    start,
    metadata: { role, status: 'Done', timestamp: { replica_id: 0, value: 0 } }
});

describe('exportChatContent', () => {
    it('handles single user message', () => {
        const text = 'few\n```.ts /path/to/file.ts\nconst a = 8;\n```';
        const messages = [createMsg(0, 'user')];

        const result = exportChatContent(text, messages);

        expect(result).toEqual([
            { role: 'user', content: [{ type: 'text', text: 'few\n```.ts /path/to/file.ts\nconst a = 8;\n```' }] }
        ]);
    });

    it('handles a multi-turn conversation', () => {
        const text = 'HelloHi there';
        const messages = [createMsg(0, 'user'), createMsg(5, 'assistant')];

        const result = exportChatContent(text, messages);

        expect(result).toEqual([
            { role: 'user', content: [{ type: 'text', text: 'Hello' }] },
            { role: 'assistant', content: [{ type: 'text', text: 'Hi there' }] }
        ]);
    });

    it('handles empty text', () => {
        const result = exportChatContent('', [createMsg(0, 'user')]);

        expect(result).toEqual([
            { role: 'user', content: [{ type: 'text', text: '' }] }
        ]);
    });

    it('handles text with no messages', () => {
        const result = exportChatContent('Just some raw notes.', []);
        expect(result).toEqual([]);
    });

    it('handles out-of-order messages array', () => {
        const text = 'FirstSecond';
        const messages = [
            createMsg(5, 'assistant'),
            createMsg(0, 'user')
        ];

        const result = exportChatContent(text, messages);

        expect(result).toEqual([
            { role: 'user', content: [{ type: 'text', text: 'First' }] },
            { role: 'assistant', content: [{ type: 'text', text: 'Second' }] }
        ]);
    });

    it('interleaves images in the correct turn', () => {
        const text = 'Describe this:And here is my answer';
        const messages = [createMsg(0, 'user'), createMsg(14, 'assistant')];
        const images = [{ id: 'img-1', start: 14, extension: 'png' as const, width: 100, height: 100 }];

        const result = exportChatContent(text, messages, images);

        expect(result).toEqual([
            { role: 'user', content: [{ type: 'text', text: 'Describe this:' }] },
            { role: 'assistant', content: [
                { type: 'image', imageId: 'img-1', extension: 'png' },
                { type: 'text', text: 'And here is my answer' }
            ]}
        ]);
    });
});

describe('messagesToText', () => {
    it('joins text parts across messages', () => {
        const result = messagesToText([
            { role: 'user', content: [{ type: 'text', text: 'Hello' }] },
            { role: 'assistant', content: [{ type: 'text', text: 'Hi' }] }
        ]);
        expect(result).toBe('Hello\n\nHi');
    });

    it('ignores image parts', () => {
        const result = messagesToText([
            { role: 'user', content: [
                { type: 'text', text: 'Look: ' },
                { type: 'image', imageId: 'x', extension: 'png' },
                { type: 'text', text: ' cool right?' }
            ]}
        ]);
        expect(result).toBe('Look:  cool right?');
    });
});