import { useState, useEffect } from 'react';
import { Prompt } from '@/types/TPrompt';
import { Trash2 } from 'lucide-react';
import { SimpleButton } from '../ui/simple-button';

interface PromptEditorProps {
  prompt: Prompt | null;
  onUpdate: (id: string, updates: Partial<Prompt>) => void;
  onDelete: (prompt: Prompt) => void;
}

export function PromptEditor({ prompt, onUpdate, onDelete }: PromptEditorProps) {
  const [name, setName] = useState('');
  const [content, setContent] = useState('');

  // Update local state when the selected prompt from props changes
  useEffect(() => {
    if (prompt) {
      setName(prompt.name);
      setContent(prompt.content);
    } else {
      setName('');
      setContent('');
    }
  }, [prompt]);
  
  // Auto-save logic using a simple useEffect with a timeout
  useEffect(() => {
    if (!prompt || (name === prompt.name && content === prompt.content)) {
      return;
    }
    const handler = setTimeout(() => {
      onUpdate(prompt.id, { name, content });
    }, 500);
    return () => {
      clearTimeout(handler);
    };
  }, [name, content, prompt, onUpdate]);


  if (!prompt) {
    return (
      <main className="flex-1 flex items-center justify-center bg-background">
        <div className="text-center">
          <p className="text-sm text-muted-foreground">Select a prompt to start editing</p>
          <p className="text-xs text-muted-foreground">or create a new one from the sidebar.</p>
        </div>
      </main>
    );
  }

  return (
    <main className="flex-1 flex flex-col p-4 bg-background">
      {/* Header with Title and Controls */}
      <header className="flex items-center justify-between mb-4">
        {/* Editable Name */}
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Untitled Prompt"
          className="flex-grow text-lg font-semibold text-foreground bg-transparent border-none outline-none placeholder:text-muted-foreground hover:bg-accent px-2 py-1 rounded transition-colors"
        />
        {/* Top right controls: Tokens and Delete button */}
        <div className="flex-shrink-0 flex items-center gap-4 ml-4">
          <span className="text-xs text-muted-foreground">
            458 tokens
          </span>
          <SimpleButton
            icon={Trash2}
            onClick={() => onDelete(prompt)}
            label="Delete prompt"
            hoverClassName="hover:bg-red-50"
            className="group"
            iconClassName="text-muted-foreground group-hover:text-destructive"
            size="md"
          />
        </div>
      </header>
      
      {/* Text Area */}
      <div className="flex-grow flex">
        <textarea
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder="Enter your prompt instructions here..."
          className="w-full h-full resize-none border-none outline-none focus:ring-0 p-2 text-sm leading-6 bg-transparent"
        />
      </div>
    </main>
  );
}