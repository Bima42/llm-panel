import { SimpleButton } from '@/components/ui/simple-button';
import { ArrowUp, ChevronDown } from 'lucide-react';
import { ModelSelectorDropdown } from './model-selector-dropdown';
import { useChatStore } from '@/providers/store-provider';

export const Footer = () => {
  const { currentChat, models } = useChatStore((state) => state);

  const selectedModelName = models.find((m) => m.id === currentChat?.model)?.name || 'Select model';

  return (
    <div className="w-full bg-background border-t border-border px-4 py-1.5">
      <div className="flex items-center justify-end gap-3">
        {/* Token counter */}
        <div className="text-xs text-muted-foreground">
          2.8k / 200k
        </div>
        
        {/* Model selector */}
        <ModelSelectorDropdown disabled={!currentChat}>
          <SimpleButton 
            icon={ChevronDown}
            text={selectedModelName}
            label="Select model"
            size="sm"
            textSize="xs"
            rounded="md"
            className="text-muted-foreground hover:bg-secondary-hover"
            onClick={() => {}}
            disabled={!currentChat}
          />
        </ModelSelectorDropdown>
        
        <SimpleButton 
          icon={ArrowUp}
          text="Send"
          label="Send message"
          size="sm"
          textSize="xs"
          rounded="md"
          className="text-secondary-foreground hover:bg-secondary-hover"
          disabled
          onClick={() => console.log('Send message')}
        />
      </div>
    </div>
  );
};