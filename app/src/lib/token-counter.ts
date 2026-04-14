import { getEncoding } from 'js-tiktoken';

const CHARS_PER_TOKEN = 4;

let _enc: ReturnType<typeof getEncoding> | null = null;

function getEncoder() {
    if (!_enc) {
        _enc = getEncoding('cl100k_base');
    }
    return _enc;
}

export const countTokens = (text: string): number => {
    if (!text) return 0;
    return Math.ceil(text.length / CHARS_PER_TOKEN);
};

export const countTokensExact = (text: string): number => {
    if (!text) return 0;
    try {
        return getEncoder().encode(text).length;
    } catch {
        return countTokens(text);
    }
};

export const formatTokenCount = (count: number): string => {
    if (count >= 1_000_000) {
        return `${Math.round(count / 100_000) / 10}M`;
    }
    if (count >= 1_000) {
        return `${Math.round(count / 100) / 10}k`;
    }
    return String(count);
};
