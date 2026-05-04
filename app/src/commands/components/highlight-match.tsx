import * as React from 'react';

export function highlightMatch(text: string, query: string): React.ReactNode {
    if (!query.trim()) return text;
    try {
        const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const parts = text.split(new RegExp(`(${escaped})`, 'gi'));
        if (parts.length === 1) return text;
        return (
            <>
                {parts.map((part, i) =>
                    i % 2 === 1 ? (
                        <span key={i} className="text-blue-400">{part}</span>
                    ) : (
                        part || null
                    )
                )}
            </>
        );
    } catch {
        return text;
    }
}

export function highlightPositions(text: string, positions: Set<number>): React.ReactNode {
    if (positions.size === 0) return text;

    const nodes: React.ReactNode[] = [];
    let i = 0;

    while (i < text.length) {
        if (positions.has(i)) {
            let end = i;
            while (end < text.length && positions.has(end)) end++;
            nodes.push(
                <span key={i} className="text-blue-400">{text.slice(i, end)}</span>
            );
            i = end;
        } else {
            let end = i;
            while (end < text.length && !positions.has(end)) end++;
            nodes.push(text.slice(i, end));
            i = end;
        }
    }

    return <>{nodes}</>;
}