import { MouseEvent } from 'react';
import { Link } from '@tanstack/react-router';
import { Prompt } from '@/types/TPrompt';
import { Plus, Trash2, ArrowLeft } from 'lucide-react';
import { SearchBar } from '../ui/search-bar';

// Header component for the prompt list panel
const PromptListHeader = () => (
  <header className="flex-shrink-0 flex items-center gap-2 px-4 py-1.5 border-b border-neutral-200">
    <Link
      to="/"
      className="p-1 rounded-md hover:bg-neutral-100 transition-colors"
      aria-label="Back to chat"
    >
      <ArrowLeft size={16} />
    </Link>
    <h1 className="text-sm font-semibold">Prompts</h1>
  </header>
);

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
          ? 'bg-neutral-200/60 font-medium text-neutral-800'
          : 'text-neutral-600 hover:bg-neutral-100'
      }`}
    >
      <span className="truncate pr-2">{prompt.name}</span>
      <button 
        onClick={handleDeleteClick}
        className="flex-shrink-0 flex items-center justify-center w-0 group-hover:w-6 opacity-0 group-hover:opacity-100 overflow-hidden transition-all duration-200 ease-in-out text-neutral-500 hover:text-red-500"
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
    <aside className="w-80 border-r border-neutral-200 flex flex-col bg-neutral-50/50">
      <PromptListHeader />
      
      {/* Search and Create bar */}
      <div className="flex-shrink-0 p-3 flex items-center gap-2 border-b border-neutral-200">
        <SearchBar 
          searchTerm={searchTerm}
          setSearchTerm={setSearchTerm}
          placeholder="Search prompts..."
          className="flex-grow"
        />
        <button
          onClick={onCreatePrompt}
          className="flex-shrink-0 p-2 rounded-md hover:bg-neutral-200 transition-colors text-neutral-600"
          aria-label="Create new prompt"
        >
          <Plus size={16} />
        </button>
      </div>
      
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
            <p className="text-sm text-neutral-500">
              {searchTerm ? `No results for "${searchTerm}"` : "No prompts found."}
            </p>
          </div>
        )}
      </main>
    </aside>
  );
}