import * as React from 'react';
import { Loader2 } from 'lucide-react';

interface CommandListProps {
    maxHeight?: number;
    isEmpty?: boolean;
    emptyMessage?: string;
    isLoading?: boolean;
    loadingMessage?: string;
    children: React.ReactNode;
}

export function CommandList({
    maxHeight = 280,
    isEmpty = false,
    emptyMessage = 'No results',
    isLoading = false,
    loadingMessage = 'Loading…',
    children,
}: CommandListProps) {
    if (isLoading) {
        return (
            <div className="flex items-center gap-2 px-2 py-3 text-xs text-muted-foreground">
                <Loader2 size={12} className="animate-spin" />
                <span>{loadingMessage}</span>
            </div>
        );
    }

    if (isEmpty) {
        return (
            <div className="px-2 py-3 text-xs text-muted-foreground">
                {emptyMessage}
            </div>
        );
    }

    return (
        <div
            role="listbox"
            className="overflow-y-auto"
            style={{ maxHeight }}
        >
            {children}
        </div>
    );
}