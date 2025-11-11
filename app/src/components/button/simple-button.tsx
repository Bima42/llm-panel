import { LucideIcon } from 'lucide-react';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from './tooltip';
import { LoadingSpinner } from './loading-spinner';

interface SimpleButtonProps {
    icon?: LucideIcon;
    onClick: () => void;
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
    xs: 'w-2.5 h-2.5',   // 10px
    sm: 'w-3 h-3',       // 12px
    md: 'w-3.5 h-3.5',   // 14px
    lg: 'w-4 h-4',       // 16px
    xl: 'w-5 h-5'        // 20px
} as const;

const buttonSizes = {
    xs: 'p-0.5',   // 2px
    sm: 'p-1',     // 4px
    md: 'p-1.5',   // 6px
    lg: 'p-2',     // 8px
    xl: 'p-2.5'    // 10px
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

export const SimpleButton: React.FC<SimpleButtonProps> = ({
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
    isLoading
}) => {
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

    // Loading state
    if (isLoading) {
        return (
            <button disabled className={buttonClassName}>
                <div className="flex items-center justify-center">
                    <LoadingSpinner size={size === 'xs' || size === 'sm' ? 'sm' : 'md'} />
                </div>
            </button>
        );
    }

    // Button sans tooltip
    if (!label) {
        return (
            <button
                onClick={onClick}
                onMouseDown={onMouseDown}
                disabled={disabled}
                type={type}
                className={buttonClassName}
            >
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
            </button>
        );
    }

    // Button avec tooltip
    return (
        <TooltipProvider delayDuration={0}>
            <Tooltip>
                <TooltipTrigger asChild>
                    <button
                        onClick={onClick}
                        onMouseDown={onMouseDown}
                        disabled={disabled}
                        type={type}
                        className={buttonClassName}
                    >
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
};