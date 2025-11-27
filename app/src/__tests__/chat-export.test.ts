import { describe, it, expect } from 'vitest'; // or 'jest'
import { MessageMetadata } from '@/types/TMessage';
import { exportChatToString } from '@/lib/chat-helpers';

// Mock helper
const createMsg = (start: number, role: 'user' | 'assistant'): MessageMetadata => ({
    id: { replica_id: 0, value: 0 },
    start,
    metadata: { role, status: 'Done', timestamp: { replica_id: 0, value: 0 } }
});

describe('exportChatToString', () => {
    it('handles the provided PRD example (Single User at 0)', () => {
        const text = 'few\n```.ts /path/to/file.ts\nconst a = 8;\n```';
        const messages = [createMsg(0, 'user')];

        const result = exportChatToString(text, messages);

        expect(result).toBe('USER\n\nfew\n```.ts /path/to/file.ts\nconst a = 8;\n```');
    });

    it('handles a multi-turn conversation', () => {
        // "Hello" (0-5), "Hi there" (5-13)
        const text = 'HelloHi there';
        const messages = [createMsg(0, 'user'), createMsg(5, 'assistant')];

        const result = exportChatToString(text, messages);

        // Expect: USER header, then "Hello", then newlines + ASSISTANT header, then "Hi there"
        expect(result).toBe('USER\n\nHello\n\nASSISTANT\n\nHi there');
    });

    it('preserves orphan text before the first message', () => {
        const text = 'PREAMBLE...Hello';
        const messages = [createMsg(11, 'user')]; // Message starts at "Hello"

        const result = exportChatToString(text, messages);

        expect(result).toBe('PREAMBLE...\n\nUSER\n\nHello');
    });

    it('handles empty text', () => {
        const result = exportChatToString('', [createMsg(0, 'user')]);
        expect(result).toBe('');
    });

    it('handles text with no messages', () => {
        const text = 'Just some raw notes.';
        const result = exportChatToString(text, []);
        expect(result).toBe(text);
    });

    it('handles out-of-order messages array', () => {
        const text = 'FirstSecond';
        const messages = [
            createMsg(5, 'assistant'), // "Second"
            createMsg(0, 'user') // "First"
        ];

        const result = exportChatToString(text, messages);

        expect(result).toBe('USER\n\nFirst\n\nASSISTANT\n\nSecond');
    });
});
