import { MouseEvent } from 'react';
import { Link } from '@tanstack/react-router';
import { Prompt } from '@/types/TPrompt';
import { Plus, Trash2, Home } from 'lucide-react';
import { SearchBar } from '../ui/search-bar';
import { SimpleButton } from '../ui/simple-button';

interface PromptListProps {
  prompts: Prompt[];
  selectedPrompt: Prompt | null;
  onSelectPrompt: (prompt: Prompt) => void;
  onCreatePrompt: () => void;
  onDeleteRequest: (prompt: Prompt) => void;
  searchTerm: string;
  setSearchTerm: (term: string) => void;
}

const PromptItem = ({ 
  prompt, 
  isSelected, 
  onSelect,
  onDeleteRequest,
}: { 
  prompt: Prompt; 
  isSelected: boolean; 
  onSelect: () => void; 
  onDeleteRequest: (prompt: Prompt) => void;
}) => {
  const handleDeleteClick = (e: MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    onDeleteRequest(prompt);
  };

  return (
    <li
      onClick={onSelect}
      className={`group flex items-center justify-between px-3 py-1.5 text-sm truncate cursor-pointer rounded-md transition-colors ${
        isSelected
          ? 'bg-accent font-medium text-accent-foreground'
          : 'text-muted-foreground hover:bg-accent'
      }`}
    >
      <span className="truncate pr-2">{prompt.name}</span>
      <button 
        onClick={handleDeleteClick}
        className="flex-shrink-0 flex items-center justify-center w-0 group-hover:w-6 opacity-0 group-hover:opacity-100 overflow-hidden transition-all duration-200 ease-in-out text-muted-foreground hover:text-destructive"
        aria-label={`Delete prompt ${prompt.name}`}
      >
        <Trash2 size={14} />
      </button>
    </li>
  );
};

export function PromptList({ 
  prompts, 
  selectedPrompt, 
  onSelectPrompt, 
  onCreatePrompt,
  onDeleteRequest,
  searchTerm,
  setSearchTerm,
}: PromptListProps) {
  return (
    <aside className="w-80 border-r border-border flex flex-col bg-muted">
      {/* Search and Controls bar */}
      <header className="flex-shrink-0 p-3 flex items-center gap-2 border-b border-border">
        <Link to="/">
            <SimpleButton 
                icon={Home} 
                label="Back to chat" 
                size="md" 
                className="p-1.5"
            />
        </Link>
        <SearchBar 
          searchTerm={searchTerm}
          setSearchTerm={setSearchTerm}
          placeholder="Search prompts..."
          className="flex-grow"
        />
        <SimpleButton
            icon={Plus}
            onClick={onCreatePrompt}
            label="Create new prompt"
            size="md"
            className="p-1.5"
        />
      </header>
      
      <main className="flex-grow overflow-y-auto p-2">
        {prompts.length > 0 ? (
          <ul className="space-y-1">
            {prompts.map((prompt) => (
              <PromptItem 
                key={prompt.id}
                prompt={prompt}
                isSelected={selectedPrompt?.id === prompt.id}
                onSelect={() => onSelectPrompt(prompt)}
                onDeleteRequest={onDeleteRequest}
              />
            ))}
          </ul>
        ) : (
          <div className="text-center py-10">
            <p className="text-sm text-muted-foreground">
              {searchTerm ? `No results for "${searchTerm}"` : "No prompts found."}
            </p>
          </div>
        )}
      </main>
    </aside>
  );
}