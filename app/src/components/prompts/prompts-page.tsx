import { useState, useEffect, useMemo } from 'react';
import { useDatabase } from '@/hooks/use-database';
import { Prompt, UpdatePromptInput } from '@/types/TPrompt';
import { PromptList } from './prompt-list';
import { PromptEditor } from './prompt-editor';
import { DeletePromptDialog } from '@/components/dialog/dialog-delete-prompt';

export function PromptsPage() {
  const [allPrompts, setAllPrompts] = useState<Prompt[]>([]);
  const [selectedPrompt, setSelectedPrompt] = useState<Prompt | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [promptToDelete, setPromptToDelete] = useState<Prompt | null>(null);

  const { getAllPrompts, createPrompt, updatePrompt, deletePrompt } = useDatabase();

  useEffect(() => {
    const fetchPrompts = async () => {
      try {
        const promptsFromDb = await getAllPrompts();
        const sortedPrompts = promptsFromDb.sort((a, b) => a.name.localeCompare(b.name));
        setAllPrompts(sortedPrompts);
        if (sortedPrompts.length > 0 && !selectedPrompt) {
          setSelectedPrompt(sortedPrompts[0]);
        }
      } catch (error) {
        console.error("❌ Error fetching prompts:", error);
      }
    };
    fetchPrompts();
  }, [getAllPrompts]);

  const handleCreatePrompt = async () => {
    try {
      const newPromptData = {
        name: `New Prompt ${allPrompts.length + 1}`,
        content: '',
      };
      const newPrompt = await createPrompt(newPromptData);
      const updatedPrompts = [...allPrompts, newPrompt].sort((a, b) => a.name.localeCompare(b.name));
      setAllPrompts(updatedPrompts);
      setSelectedPrompt(newPrompt);
      setSearchTerm(''); // Clear search to show the new prompt
    } catch (error) {
      console.error("❌ Error creating prompt:", error);
    }
  };

  const handleUpdatePrompt = (id: string, updates: UpdatePromptInput) => {
    // Update DB (this is handled by the debounced call in the editor)
    updatePrompt(id, updates);
    
    // Optimistically update local state for a responsive UI
    setAllPrompts(currentPrompts =>
      currentPrompts
        .map(p => (p.id === id ? { ...p, ...updates } : p))
        .sort((a, b) => a.name.localeCompare(b.name))
    );

    if (selectedPrompt?.id === id) {
      setSelectedPrompt(prev => (prev ? { ...prev, ...updates } : null));
    }
  };

  const handleConfirmDelete = async () => {
    if (!promptToDelete) return;
    try {
      await deletePrompt(promptToDelete.id);
      setAllPrompts(currentPrompts =>
        currentPrompts.filter(p => p.id !== promptToDelete.id)
      );
      // If the deleted prompt was the selected one, select the first one in the list or null
      if (selectedPrompt?.id === promptToDelete.id) {
          const remainingPrompts = allPrompts.filter(p => p.id !== promptToDelete.id);
          setSelectedPrompt(remainingPrompts.length > 0 ? remainingPrompts[0] : null);
      }
      setPromptToDelete(null);
    } catch (error) {
      console.error('❌ Failed to delete prompt:', error);
    }
  };


  const filteredPrompts = useMemo(() => {
    return allPrompts.filter(prompt =>
      prompt.name.toLowerCase().includes(searchTerm.toLowerCase())
    );
  }, [allPrompts, searchTerm]);

  return (
    <div className="h-screen flex bg-neutral-0 text-neutral-800">
      <PromptList
        prompts={filteredPrompts}
        selectedPrompt={selectedPrompt}
        onSelectPrompt={setSelectedPrompt}
        onCreatePrompt={handleCreatePrompt}
        onDeleteRequest={setPromptToDelete}
        searchTerm={searchTerm}
        setSearchTerm={setSearchTerm}
      />

      <PromptEditor 
        prompt={selectedPrompt}
        onUpdate={handleUpdatePrompt}
        onDelete={setPromptToDelete}
      />

      <DeletePromptDialog
        isOpen={!!promptToDelete}
        onClose={() => setPromptToDelete(null)}
        onConfirm={handleConfirmDelete}
        promptName={promptToDelete?.name}
      />
    </div>
  );
}