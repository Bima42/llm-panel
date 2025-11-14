import { SimpleButton } from '@/components/ui/simple-button';
import { ArrowUp, ChevronDown } from 'lucide-react';

export const Footer = () => {
  return (
    <div className="w-full bg-background border-t border-border px-4 py-1.5">
      <div className="flex items-center justify-end gap-3">
        {/* Token counter */}
        <div className="text-xs text-muted-foreground">
          2.8k / {' '} 200k
        </div>
        
        <SimpleButton 
          icon={ChevronDown}
          text="Claude Sonnet 4.5"
          label="Select model"
          size="md"
          rounded="md"
          className="text-secondary-foreground hover:bg-secondary-hover"
          disabled
          onClick={() => console.log('Select model')}
        />
        
        <SimpleButton 
          icon={ArrowUp}
          text="Send"
          label="Send message"
          size="md"
          rounded="md"
          className="text-secondary-foreground hover:bg-secondary-hover"
          disabled
          onClick={() => console.log('Send message')}
        />
      </div>
    </div>
  );
};