import { useLocation } from '@tanstack/react-router';

export const WindowTitleBar = () => {
  const location = useLocation();

  return (
    <div 
      className="h-[30px] w-full flex items-center justify-center bg-background border-b border-border select-none"
      style={{ 
        WebkitAppRegion: 'drag' 
      } as React.CSSProperties}
    >
      <span className="text-[10px] text-muted-foreground font-mono tracking-wide">
        {location.pathname}
      </span>
    </div>
  );
};