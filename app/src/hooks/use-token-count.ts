import { useMemo } from 'react';
import { countTokens } from '@/lib/token-counter';

export function useTokenCount(text: string) {
    return useMemo(() => countTokens(text), [text]);
}
