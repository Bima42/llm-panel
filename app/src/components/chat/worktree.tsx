import { Folder } from 'lucide-react';

interface WorktreeBarProps {
  path: string;
  onSelect: () => void;
}

export const WorktreeBar = ({ path, onSelect }: WorktreeBarProps) => {
  return (
    <div 
      onClick={onSelect}
      className="w-full bg-muted border-b border-border px-3 py-1.5 cursor-pointer hover:bg-accent transition-colors"
    >
      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Folder size={12} />
        <span>
          {path || 'No worktree selected - Click to select'}
        </span>
      </div>
    </div>
  );
};