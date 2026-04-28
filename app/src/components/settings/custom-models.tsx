import { useState, useEffect } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { useSettingsStore } from '@/providers/store-provider';
import { CustomModel } from '@/types/TModel';
import { Button } from '@/components/ui/button';
import { CustomModelDialog } from '@/components/dialog/dialog-custom-model';
import { ConfirmationDialog } from '@/components/dialog/dialog-confirmation';

export function CustomModelsManager() {
    const { settings, loadSettings, addCustomModel, updateCustomModel, deleteCustomModel } =
        useSettingsStore((state) => state);

    const [isDialogOpen, setIsDialogOpen] = useState(false);
    const [editingModel, setEditingModel] = useState<CustomModel | undefined>(undefined);
    const [deletingModel, setDeletingModel] = useState<CustomModel | null>(null);

    useEffect(() => {
        if (!settings) {
            loadSettings();
        }
    }, [settings, loadSettings]);

    const handleAdd = () => {
        setEditingModel(undefined);
        setIsDialogOpen(true);
    };

    const handleEdit = (model: CustomModel) => {
        setEditingModel(model);
        setIsDialogOpen(true);
    };

    const handleSave = async (model: CustomModel) => {
        if (editingModel) {
            await updateCustomModel(editingModel.id, model);
        } else {
            await addCustomModel(model);
        }
    };

    const handleConfirmDelete = async () => {
        if (!deletingModel) return;
        await deleteCustomModel(deletingModel.id);
        setDeletingModel(null);
    };

    if (!settings) {
        return <div className="h-10 w-full animate-pulse bg-muted rounded" />;
    }

    const customModels = settings.customModels ?? [];

    return (
        <section>
            <h2 className="text-base font-semibold text-foreground mb-1">Custom Models</h2>
            <p className="text-sm text-muted-foreground mb-3">
                Add models served by OpenAI-compatible endpoints (Ollama, vLLM, local deployments).
            </p>

            <div className="space-y-2">
                {customModels.length === 0 ? (
                    <div className="rounded-md border border-border bg-muted/40 px-3 py-4 text-sm text-muted-foreground italic text-center">
                        No custom models configured.
                    </div>
                ) : (
                    <div className="rounded-md border border-border bg-muted/40 divide-y divide-border">
                        {customModels.map((model) => (
                            <div
                                key={model.id}
                                className="flex items-center justify-between px-3 py-2.5 group"
                            >
                                <div className="min-w-0">
                                    <p className="text-sm font-medium text-foreground truncate">
                                        {model.name}
                                    </p>
                                    <p className="text-xs text-muted-foreground truncate mt-0.5">
                                        {model.modelId} · {model.baseUrl}
                                    </p>
                                </div>
                                <div className="flex items-center gap-1 shrink-0 ml-4 opacity-0 group-hover:opacity-100 transition-opacity">
                                    <Button
                                        variant="ghost"
                                        size="custom"
                                        onClick={() => handleEdit(model)}
                                        className="p-1.5 text-muted-foreground hover:text-foreground hover:bg-accent [&_svg]:size-3.5"
                                    >
                                        <Pencil />
                                    </Button>
                                    <Button
                                        variant="ghost"
                                        size="custom"
                                        onClick={() => setDeletingModel(model)}
                                        className="p-1.5 text-muted-foreground hover:text-destructive hover:bg-accent [&_svg]:size-3.5"
                                    >
                                        <Trash2 />
                                    </Button>
                                </div>
                            </div>
                        ))}
                    </div>
                )}

                <Button variant="secondary" onClick={handleAdd}>
                    Add model
                </Button>
            </div>

            <CustomModelDialog
                isOpen={isDialogOpen}
                onClose={() => setIsDialogOpen(false)}
                onSave={handleSave}
                initialModel={editingModel}
            />

            <ConfirmationDialog
                isOpen={!!deletingModel}
                onClose={() => setDeletingModel(null)}
                onConfirm={handleConfirmDelete}
                title="Delete Custom Model?"
                description={
                    <>
                        Are you sure you want to delete <strong>{deletingModel?.name}</strong>?
                        <br />
                        This action cannot be undone.
                    </>
                }
                confirmButtonText="Delete"
            />
        </section>
    );
}