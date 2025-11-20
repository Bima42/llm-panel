import { useState, useEffect, useMemo } from 'react';
import { usePromptStore } from '@/providers/store-provider';
import { Prompt, UpdatePromptInput } from '@/types/TPrompt';
import { PromptList } from './prompt-list';
import { PromptEditor } from './prompt-editor';
import { DeletePromptDialog } from '@/components/dialog/dialog-delete-prompt';

export function PromptsPage() {
    const { prompts, fetchAllPrompts, createPrompt, updatePrompt, deletePrompt } = usePromptStore((state) => state);

    const [selectedPrompt, setSelectedPrompt] = useState<Prompt | null>(null);
    const [searchTerm, setSearchTerm] = useState('');
    const [promptToDelete, setPromptToDelete] = useState<Prompt | null>(null);

    useEffect(() => {
        fetchAllPrompts();
    }, [fetchAllPrompts]);

    // Sync selected prompt with store updates
    useEffect(() => {
        if (prompts.length > 0 && !selectedPrompt) {
            const sorted = [...prompts].sort((a, b) => a.name.localeCompare(b.name));
            setSelectedPrompt(sorted[0]);
        } else if (selectedPrompt) {
            const updated = prompts.find((p) => p.id === selectedPrompt.id);
            if (updated && updated !== selectedPrompt) {
                setSelectedPrompt(updated);
            }
        }
    }, [prompts, selectedPrompt]);

    const handleCreatePrompt = async () => {
        const newPromptData = {
            name: `New Prompt ${prompts.length + 1}`,
            content: ''
        };

        // Direct usage of the returned object
        const newPrompt = await createPrompt(newPromptData);

        if (newPrompt) {
            setSelectedPrompt(newPrompt);
            setSearchTerm(''); // Clear search to ensure new prompt is visible
        }
    };

    const handleUpdatePrompt = (id: string, updates: UpdatePromptInput) => {
        updatePrompt(id, updates);
    };

    const handleConfirmDelete = async () => {
        if (!promptToDelete) return;

        await deletePrompt(promptToDelete.id);

        if (selectedPrompt?.id === promptToDelete.id) {
            setSelectedPrompt(null); // Effect will select next available
        }
        setPromptToDelete(null);
    };

    const sortedPrompts = useMemo(() => {
        return [...prompts].sort((a, b) => a.name.localeCompare(b.name));
    }, [prompts]);

    const filteredPrompts = useMemo(() => {
        return sortedPrompts.filter((prompt) => prompt.name.toLowerCase().includes(searchTerm.toLowerCase()));
    }, [sortedPrompts, searchTerm]);

    return (
        <div className="h-screen flex bg-background text-foreground">
            <PromptList
                prompts={filteredPrompts}
                selectedPrompt={selectedPrompt}
                onSelectPrompt={setSelectedPrompt}
                onCreatePrompt={handleCreatePrompt}
                onDeleteRequest={setPromptToDelete}
                searchTerm={searchTerm}
                setSearchTerm={setSearchTerm}
            />

            <PromptEditor prompt={selectedPrompt} onUpdate={handleUpdatePrompt} onDelete={setPromptToDelete} />

            <DeletePromptDialog
                isOpen={!!promptToDelete}
                onClose={() => setPromptToDelete(null)}
                onConfirm={handleConfirmDelete}
                promptName={promptToDelete?.name}
            />
        </div>
    );
}
