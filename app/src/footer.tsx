import { ArrowUp, ChevronDown } from 'lucide-react';

export const Footer = () => {
  return (
    <div className="w-full bg-white border-t border-gray-200 px-4 py-1.5">
      <div className="flex items-center justify-end gap-3">
        {/* Token counter */}
        <div className="text-xs text-gray-600 font-mono">
          2.8k {' '} / {' '} 200k
        </div>
        
        {/* Model selector */}
        <button
          disabled
          className="flex items-center gap-1.5 px-2 py-1 hover:bg-gray-50 rounded transition-colors disabled:cursor-not-allowed"
        >
          <span className="text-xs font-medium text-gray-700">
            Claude Sonnet 4.5
          </span>
          <ChevronDown size={12} className="text-gray-500" />
        </button>
        
        {/* Send button */}
        <button
          disabled
          className="flex items-center gap-1.5 px-2 py-1 hover:bg-gray-50 rounded transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <span className="text-xs font-medium text-gray-700">Send</span>
          <ArrowUp size={14} className="text-gray-600" />
        </button>
      </div>
    </div>
  );
};