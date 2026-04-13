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
                        <span key={i} className="font-semibold">{part}</span>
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