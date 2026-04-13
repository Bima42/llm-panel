import * as React from 'react';
import { cn } from '@/lib/utils';

interface CommandMenuProps {
    children: React.ReactNode;
    className?: string;
}

export function CommandMenu({ children, className }: CommandMenuProps) {
    return (
        <div
            className={cn(
                'z-[100] w-[560px] overflow-hidden p-1',
                'bg-card rounded-md font-mono text-foreground',
                'border border-border shadow-lg',
                className
            )}
        >
            {children}
        </div>
    );
}