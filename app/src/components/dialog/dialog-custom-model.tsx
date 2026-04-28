import { useState, useEffect } from 'react';
import { AlertTriangle, Info } from 'lucide-react';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { CustomModel } from '@/types/TModel';

interface CustomModelDialogProps {
    isOpen: boolean;
    onClose: () => void;
    onSave: (model: CustomModel) => Promise<void>;
    initialModel?: CustomModel;
}

const DEFAULT_TEMPLATE = JSON.stringify(
    {
        name: 'My Local Model',
        modelId: 'model-identifier',
        baseUrl: 'http://localhost:8000/v1',
        contextLength: 128000,
    },
    null,
    2
);

function modelToJson(model: CustomModel): string {
    return JSON.stringify(
        {
            name: model.name,
            modelId: model.modelId,
            baseUrl: model.baseUrl,
            contextLength: model.contextLength,
        },
        null,
        2
    );
}

function parseAndValidate(text: string, existingId?: string): CustomModel | string {
    let parsed: unknown;
    try {
        parsed = JSON.parse(text);
    } catch {
        return 'Invalid JSON — please check the syntax.';
    }

    if (typeof parsed !== 'object' || parsed === null) {
        return 'Expected a JSON object.';
    }

    const obj = parsed as Record<string, unknown>;

    if (!obj.name || typeof obj.name !== 'string' || !obj.name.trim()) {
        return '"name" is required and must be a non-empty string.';
    }
    if (!obj.modelId || typeof obj.modelId !== 'string' || !obj.modelId.trim()) {
        return '"modelId" is required and must be a non-empty string.';
    }
    if (!obj.baseUrl || typeof obj.baseUrl !== 'string' || !obj.baseUrl.trim()) {
        return '"baseUrl" is required and must be a non-empty string.';
    }

    const contextLength =
        obj.contextLength !== undefined ? Number(obj.contextLength) : 128000;

    if (!Number.isFinite(contextLength) || contextLength <= 0) {
        return '"contextLength" must be a positive number.';
    }

    return {
        id: existingId ?? crypto.randomUUID(),
        source: 'custom',
        name: (obj.name as string).trim(),
        modelId: (obj.modelId as string).trim(),
        baseUrl: (obj.baseUrl as string).trim(),
        contextLength,
    };
}

export function CustomModelDialog({
    isOpen,
    onClose,
    onSave,
    initialModel,
}: CustomModelDialogProps) {
    const [text, setText] = useState('');
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (isOpen) {
            setText(initialModel ? modelToJson(initialModel) : DEFAULT_TEMPLATE);
            setError(null);
        }
    }, [isOpen, initialModel]);

    const handleSave = async () => {
        const result = parseAndValidate(text, initialModel?.id);
        if (typeof result === 'string') {
            setError(result);
            return;
        }
        await onSave(result);
        onClose();
    };

    return (
        <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="sm:max-w-[580px] border-border bg-background text-foreground">
                <DialogHeader>
                    <DialogTitle>
                        {initialModel ? 'Edit Custom Model' : 'Add Custom Model'}
                    </DialogTitle>
                    <DialogDescription>
                        Configure any OpenAI-compatible endpoint.
                    </DialogDescription>
                </DialogHeader>

                <div className="space-y-4 py-2">
                    <textarea
                        value={text}
                        onChange={(e) => {
                            setText(e.target.value);
                            setError(null);
                        }}
                        spellCheck={false}
                        className="w-full h-44 resize-none rounded-md border border-border bg-muted/40 px-3 py-2 font-mono text-sm outline-none focus:border-ring focus:ring-[3px] focus:ring-ring/50 transition-[border,box-shadow]"
                    />

                    {error && (
                        <div className="flex items-center gap-2 text-sm text-destructive px-1">
                            <AlertTriangle className="h-4 w-4 shrink-0" />
                            <span>{error}</span>
                        </div>
                    )}

                    <div className="bg-muted/50 rounded-md p-3 text-xs text-muted-foreground flex gap-3 items-start">
                        <Info className="h-4 w-4 mt-0.5 shrink-0" />
                        <div className="space-y-1">
                            <p className="font-medium text-foreground">Fields:</p>
                            <ul className="list-disc list-inside space-y-0.5 ml-1">
                                <li><code>name</code> — display name in the model selector</li>
                                <li><code>modelId</code> — identifier sent to the API</li>
                                <li><code>baseUrl</code> — endpoint base URL</li>
                                <li><code>contextLength</code> — context window size (default: 128000)</li>
                            </ul>
                        </div>
                    </div>
                </div>

                <DialogFooter>
                    <Button variant="secondary" onClick={onClose}>
                        Cancel
                    </Button>
                    <Button onClick={handleSave}>
                        Save
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}