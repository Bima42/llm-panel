import { SimpleButton } from '@/components/ui/simple-button';
import { ArrowUp, ChevronDown } from 'lucide-react';

export const Footer = () => {
  return (
    <div className="w-full bg-neutral-0 border-t border-neutral-200 px-4 py-1.5">
      <div className="flex items-center justify-end gap-3">
        {/* Token counter */}
        <div className="text-xs text-neutral-600 font-mono">
          2.8k / {' '} 200k
        </div>
        
        {/* Model selector */}
        <SimpleButton 
          icon={ChevronDown}
          text="Claude Sonnet 4.5"
          label="Select model"
          size="md"
          disabled
          onClick={() => console.log('Select model')}
        />
        
        {/* Send button */}
        <SimpleButton 
          icon={ArrowUp}
          text="Send"
          label="Send message"
          size="md"
          disabled
          onClick={() => console.log('Send message')}
        />
      </div>
    </div>
  );
};