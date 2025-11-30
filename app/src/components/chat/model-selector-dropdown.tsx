import { useEffect, useState, useRef } from 'react';
import { Check, Loader2, Search } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useChatStore } from '@/providers/store-provider';
import { Model as OpenRouterModel } from '@openrouter/sdk/models';

interface ModelSearchInputProps {
  searchTerm: string;
  setSearchTerm: (term: string) => void;
  onKeyDown: (e: React.KeyboardEvent<HTMLInputElement>) => void;
}

const ModelSearchInput = ({ searchTerm, setSearchTerm, onKeyDown }: ModelSearchInputProps) => (
  <div className="p-2 border-b border-border">
    <div className="relative" onClick={(e) => e.preventDefault()}>
      <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
      <input
        type="text"
        placeholder="Search model..."
        value={searchTerm}
        onChange={(e) => setSearchTerm(e.target.value)}
        onKeyDown={onKeyDown}
        className="pl-8 w-full h-9 rounded-md bg-transparent border border-input text-xs text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring"
        autoFocus
      />
    </div>
  </div>
);

interface ModelListItemProps {
  model: OpenRouterModel;
  isSelected: boolean;
  onSelect: () => void;
}

const ModelListItem = ({ model, isSelected, onSelect }: ModelListItemProps) => (
  <DropdownMenuItem
    key={model.id}
    onClick={onSelect}
    className="cursor-pointer px-3 py-2 text-sm hover:bg-accent focus:bg-accent outline-none flex items-center justify-between"
  >
    <div className="text-xs truncate text-foreground/70">{model.name}</div>
    {isSelected && <Check className="h-4 w-4 text-primary flex-shrink-0 ml-2" />}
  </DropdownMenuItem>
);

interface ModelListProps {
  isLoading: boolean;
  error: string | null;
  models: OpenRouterModel[];
  selectedModelId?: string;
  onSelectModel: (modelId: string) => void;
}

const ModelList = ({ isLoading, error, models, selectedModelId, onSelectModel }: ModelListProps) => {
  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-8 text-muted-foreground">
        <Loader2 className="h-5 w-5 animate-spin mr-2" />
        <span className="text-sm">Loading models...</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="px-4 py-6 text-center">
        <p className="text-sm text-destructive mb-2">Failed to load models</p>
        <p className="text-xs text-muted-foreground">{error}</p>
      </div>
    );
  }

  if (models.length === 0) {
    return (
      <div className="px-4 py-6 text-center">
        <p className="text-sm text-muted-foreground">No models found</p>
      </div>
    );
  }

  return (
    <>
      {models.map((model) => (
        <ModelListItem
          key={model.id}
          model={model}
          isSelected={model.id === selectedModelId}
          onSelect={() => onSelectModel(model.id)}
        />
      ))}
    </>
  );
};

interface ModelSelectorDropdownProps {
  children: React.ReactNode;
  disabled?: boolean;
}

export const ModelSelectorDropdown = ({ children, disabled }: ModelSelectorDropdownProps) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const contentRef = useRef<HTMLDivElement>(null);

  const { 
      models, 
      isLoadingModels, 
      modelsError, 
      setLLMModel,
      getModel
  } = useChatStore((state) => state);

  useEffect(() => {
    if (!isOpen) {
      setSearchTerm('');
    }
  }, [isOpen]);

  const filteredModels = models.filter((model) =>
    model.name.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const handleSelectModel = (modelId: string) => {
    setLLMModel(modelId);
    setIsOpen(false);
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    e.stopPropagation();
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      const firstItem = contentRef.current?.querySelector('[role="menuitem"]');
      if (firstItem) {
        (firstItem as HTMLElement).focus();
      }
    }
  };

  const activeModel = getModel();

  return (
    <DropdownMenu open={isOpen} onOpenChange={setIsOpen}>
      <DropdownMenuTrigger asChild disabled={disabled}>
        <div>{children}</div>
      </DropdownMenuTrigger>

      <DropdownMenuContent
        ref={contentRef}
        align="end"
        className="w-96 bg-card border border-border shadow-md p-0"
      >
        <ModelSearchInput
          searchTerm={searchTerm}
          setSearchTerm={setSearchTerm}
          onKeyDown={handleInputKeyDown}
        />
        <ScrollArea className="h-[400px]">
          <ModelList
            isLoading={isLoadingModels}
            error={modelsError}
            models={filteredModels}
            selectedModelId={activeModel?.id}
            onSelectModel={handleSelectModel}
          />
        </ScrollArea>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};