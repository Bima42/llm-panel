import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from './tooltip';

type TooltipSize = 'xs' | 'sm' | 'md' | 'lg';

interface TooltipWrapperProps {
    children: React.ReactNode;
    label: string;
    side?: 'top' | 'bottom' | 'left' | 'right';
    sideOffset?: number;
    delayDuration?: number;
    align?: 'start' | 'center' | 'end';
    size?: TooltipSize;
}

const sizeClasses: Record<TooltipSize, string> = {
    xs: 'text-xs font-normal',
    sm: 'text-xs font-medium',
    md: 'text-sm font-medium',
    lg: 'text-sm font-semibold'
};

export const TooltipWrapper: React.FC<TooltipWrapperProps> = ({
    children,
    label,
    side = 'bottom',
    sideOffset = 10,
    delayDuration = 0,
    align = 'center',
    size = 'sm'
}) => {
    return (
        <TooltipProvider delayDuration={delayDuration}>
            <Tooltip>
                <TooltipTrigger asChild>{children}</TooltipTrigger>
                <TooltipContent
                    side={side}
                    sideOffset={sideOffset}
                    align={align}
                    className={sizeClasses[size]}
                >
                    <p>{label}</p>
                </TooltipContent>
            </Tooltip>
        </TooltipProvider>
    );
};