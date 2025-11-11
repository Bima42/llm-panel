import { Folder } from 'lucide-react';

interface ChatProps {
  worktreePath: string;
  files: string[];
}

export const Chat = ({ worktreePath, files }: ChatProps) => {
  if (!worktreePath) {
    return (
      <div className="flex-1 flex items-center justify-center bg-white">
        <div className="text-center text-gray-400">
          <Folder size={32} className="mx-auto mb-3 opacity-50" />
          <p className="text-sm">Select a worktree to get started</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 bg-white overflow-y-auto">
      <div className="p-4">
        <h2 className="text-xs font-semibold text-gray-500 mb-3 uppercase tracking-wide">
          Worktree Contents ({files.length} items)
        </h2>
        
        <ul className="space-y-0.5">
          {files.map((file, index) => (
            <li
              key={index}
              className="px-2 py-1.5 text-xs font-mono text-gray-700 hover:bg-gray-50 rounded transition-colors"
            >
              {file}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
};