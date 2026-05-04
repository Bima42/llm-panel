import { useMemo, useRef } from 'react';
import { Fzf } from 'fzf';
import { FileTreeItem } from '@/types/TFileTree';
import { FzfResult } from './file-search';

export function useFzfSearch(
    items: FileTreeItem[],
    query: string,
    selector: (item: FileTreeItem) => string = (i) => i.displayPath || i.name,
    maxResults = 200
): FzfResult[] {
    const selectorRef = useRef(selector);
    selectorRef.current = selector;

    const fzf = useMemo(
        () => new Fzf(items, { selector: (i) => selectorRef.current(i), limit: maxResults }),
        [items, maxResults]
    );

    return useMemo(() => {
        if (!query.trim()) return [];
        return fzf.find(query).map((entry) => ({
            item: entry.item,
            positions: entry.positions,
        }));
    }, [fzf, query]);
}