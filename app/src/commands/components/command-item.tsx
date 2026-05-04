import * as React from 'react';
import { cn } from '@/lib/utils';

interface CommandItemProps {
    icon?: React.ReactNode;
    label: React.ReactNode;
    description?: React.ReactNode;
    isSelected: boolean;
    onClick: () => void;
    onMouseEnter: () => void;
}

export const CommandItem = React.forwardRef<HTMLDivElement, CommandItemProps>(
    ({ icon, label, description, isSelected, onClick, onMouseEnter }, ref) => (
        <div
            ref={ref}
            role="option"
            aria-selected={isSelected}
            className={cn(
                'flex items-center gap-2 px-2 py-1 rounded-sm',
                'cursor-pointer transition-colors',
                isSelected ? 'bg-accent' : 'hover:bg-accent/50'
            )}
            onClick={onClick}
            onMouseEnter={onMouseEnter}
        >
            {icon && (
                <span className="flex-shrink-0 text-muted-foreground">
                    {icon}
                </span>
            )}
            <span className="font-medium text-xs text-foreground whitespace-nowrap">
                {label}
            </span>
            {description && (
                <span className="text-xs truncate text-right ml-auto min-w-0 text-muted-foreground opacity-60">
                    {description}
                </span>
            )}
        </div>
    )
);

CommandItem.displayName = 'CommandItem';