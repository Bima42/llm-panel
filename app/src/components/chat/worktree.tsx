import { Folder } from 'lucide-react';

interface WorktreeBarProps {
  path: string;
  onSelect: () => void;
}

export const WorktreeBar = ({ path, onSelect }: WorktreeBarProps) => {
  return (
    <div 
      onClick={onSelect}
      className="w-full bg-neutral-100 border-b border-neutral-200 px-3 py-1.5 cursor-pointer hover:bg-neutral-200 transition-colors"
    >
      <div className="flex items-center gap-1.5 text-xs text-neutral-600">
        <Folder size={12} />
        <span className="font-mono">
          {path || 'No worktree selected - Click to select'}
        </span>
      </div>
    </div>
  );
};