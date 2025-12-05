import { getEncoding } from 'js-tiktoken';

const enc = getEncoding('cl100k_base');

export const countTokens = (text: string): number => {
    if (!text) return 0;
    try {
        return enc.encode(text).length;
    } catch (e) {
        console.error('Token counting error', e);
        return 0;
    }
};

export const formatTokenCount = (count: number): string => {
    if (count >= 1000) {
        return `${(count / 1000).toFixed(1)}k`;
    }
    return count.toString();
};
