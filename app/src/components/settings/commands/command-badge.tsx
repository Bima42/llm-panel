import { cn } from '@/lib/utils';

interface CommandBadgeProps {
    type: 'core' | 'custom';
}

export function CommandBadge({ type }: CommandBadgeProps) {
    return (
        <span className={cn(
            'text-[10px] px-1.5 py-0.5 rounded-full',
            type === 'core'
                ? 'bg-secondary text-muted-foreground'
                : 'bg-blue-500/10 text-blue-500'
        )}>
            {type}
        </span>
    );
}