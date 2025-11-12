import * as React from 'react';
import { LucideIcon } from 'lucide-react';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from './tooltip';
import { LoadingSpinner } from '@/components/ui/loading-spinner';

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
    md: 'rounded',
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
    const buttonClassName = `
        ${buttonSizes[size]} 
        ${roundedSizes[rounded]} 
        ${!noHover && (hoverClassName || 'hover:bg-gray-50')}
        transition-colors
        ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}
        ${active ? 'bg-gray-100' : ''}
        flex items-center gap-1.5
        ${className || ''}
    `.trim().replace(/\s+/g, ' ');

    const textClassName = textSize ? textSizes[textSize] : 'text-xs';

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
                    className={`${iconSizes[size]} ${iconClassName || 'text-gray-600'}`}
                    strokeWidth={strokeWidth}
                />
            )}
            {text && (
                <span className={`${textClassName} text-gray-700 font-medium`}>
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
        ...props, // Spread the rest of the props here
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