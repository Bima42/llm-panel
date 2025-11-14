import * as React from 'react';
import { LucideIcon } from 'lucide-react';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from './tooltip';
import { LoadingSpinner } from '@/components/ui/loading-spinner';
import { cn } from '@/lib/utils';

interface SimpleButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
    icon?: LucideIcon;
    onClick?: () => void;
    onMouseDown?: (e: React.MouseEvent) => void;
    label?: string;
    disabled?: boolean;
    active?: boolean;
    className?: string;
    iconClassName?: string;
    hoverClassName?: string;
    size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
    rounded?: 'sm' | 'md' | 'lg' | 'full';
    type?: 'button' | 'submit' | 'reset';
    strokeWidth?: number;
    noHover?: boolean;
    tooltipClassName?: string;
    tooltipSide?: 'top' | 'right' | 'bottom' | 'left';
    text?: string;
    textSize?: 'xs' | 'sm' | 'base' | 'lg';
    isLoading?: boolean;
}

const iconSizes = {
    xs: 'w-2.5 h-2.5',
    sm: 'w-3 h-3',
    md: 'w-3.5 h-3.5',
    lg: 'w-4 h-4',
    xl: 'w-5 h-5'
} as const;

const buttonSizes = {
    xs: 'p-0.5',
    sm: 'p-1',
    md: 'p-1.5',
    lg: 'p-2',
    xl: 'p-2.5'
} as const;

const roundedSizes = {
    sm: 'rounded-sm',
    md: 'rounded-md',
    lg: 'rounded-lg',
    full: 'rounded-full'
} as const;

const textSizes = {
    xs: 'text-xs',
    sm: 'text-sm',
    base: 'text-base',
    lg: 'text-lg'
} as const;

export const SimpleButton = React.forwardRef<HTMLButtonElement, SimpleButtonProps>(({
    icon: Icon,
    onClick,
    label,
    onMouseDown,
    disabled,
    active,
    className,
    iconClassName,
    hoverClassName,
    size = 'md',
    rounded = 'md',
    type = 'button',
    strokeWidth = 2,
    noHover = false,
    tooltipClassName = '',
    tooltipSide = 'bottom',
    text,
    textSize,
    isLoading,
    ...props
}, ref) => {
    const buttonClassName = cn(
        'flex items-center gap-1.5 transition-colors',
        buttonSizes[size],
        roundedSizes[rounded],
        !noHover && 'hover:bg-accent',
        disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer',
        active && 'bg-accent',
        className
    );

    const textClassName = textSize ? textSizes[textSize] : 'text-sm';

    if (isLoading) {
        return (
            <button disabled className={buttonClassName} ref={ref}>
                <div className="flex items-center justify-center">
                    <LoadingSpinner size={size === 'xs' || size === 'sm' ? 'sm' : 'md'} />
                </div>
            </button>
        );
    }

    const buttonContent = (
        <>
            {Icon && (
                <Icon
                    className={cn(
                        iconSizes[size],
                        'text-muted-foreground',
                        iconClassName
                    )}
                    strokeWidth={strokeWidth}
                />
            )}
            {text && (
                <span className={cn(textClassName, 'font-medium')}>
                    {text}
                </span>
            )}
        </>
    );
    
    const buttonProps = {
        onClick,
        onMouseDown,
        disabled,
        type,
        className: buttonClassName,
        ref,
        ...props,
    };

    if (!label) {
        return (
            <button {...buttonProps}>
                {buttonContent}
            </button>
        );
    }

    return (
        <TooltipProvider delayDuration={0}>
            <Tooltip>
                <TooltipTrigger asChild>
                    <button {...buttonProps}>
                        {buttonContent}
                    </button>
                </TooltipTrigger>
                <TooltipContent
                    side={tooltipSide}
                    sideOffset={10}
                    className={`text-xs font-medium ${tooltipClassName}`}
                >
                    <p>{label}</p>
                </TooltipContent>
            </Tooltip>
        </TooltipProvider>
    );
});