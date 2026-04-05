import * as ReactDOM from 'react-dom';
import * as React from 'react';
import { useCallback, useState } from 'react';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { $getSelection, $isRangeSelection } from 'lexical';
import { useCommands } from '@/commands/commands-provider';
import { SimpleButton } from '@/components/ui/simple-button';
import { cn } from '@/lib/utils';
import { $createCollapsibleNode } from '@/editor/nodes/collapsible-node';
import { Loader2 } from 'lucide-react';

export function CommandExecutionModal() {
    const [editor] = useLexicalComposerContext();
    const { showCustomCommandModal, selectedManifest, closeCustomCommand } = useCommands();

    if (!showCustomCommandModal || !selectedManifest) return null;

    const [inputValues, setInputValues] = useState<Record<string, string>>(() => {
        const defaults: Record<string, string> = {};
        selectedManifest.inputs.forEach((input) => {
            defaults[input.key] = input.default ?? (input.type === 'checkbox' ? 'false' : '');
        });
        return defaults;
    });

    const [isExecuting, setIsExecuting] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const handleInputChange = (key: string, value: string) => {
        setInputValues(prev => ({ ...prev, [key]: value }));
    };

    const validateInputs = (): boolean => {
        for (const input of selectedManifest.inputs) {
            if (input.required && !inputValues[input.key]?.trim()) {
                setError(`Field "${input.label}" is required`);
                return false;
            }
        }
        return true;
    };

    const handleExecute = useCallback(async () => {
        if (!validateInputs()) return;
        setIsExecuting(true);
        setError(null);

        try {
            const args: string[] = [];
            selectedManifest.inputs.forEach((input) => {
                const value = inputValues[input.key];
                if (value?.trim()) args.push(`--${input.key}`, value);
            });

            const output = await window.electronAPI.commands.executeCustom(
                selectedManifest.name,
                selectedManifest.executable,
                args
            );

            const firstInputKey = selectedManifest.inputs[0]?.key;
            const metadata = firstInputKey ? inputValues[firstInputKey] : '';
            const fenced = `\`\`\`txt ${metadata}\n${output.trimEnd()}\n\`\`\``;

            editor.update(() => {
                const selection = $getSelection();
                if (!$isRangeSelection(selection)) return;
                selection.insertNodes([
                    $createCollapsibleNode(selectedManifest.icon, selectedManifest.name, metadata, fenced, true, [])
                ]);
            });

            closeCustomCommand();
        } catch (err: unknown) {
            setError(err instanceof Error ? err.message : 'Command execution failed');
        } finally {
            setIsExecuting(false);
        }
    }, [selectedManifest, inputValues, editor, closeCustomCommand]);

    const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
        if (e.key === 'Escape' && !isExecuting) { e.preventDefault(); closeCustomCommand(); }
        if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !isExecuting) { e.preventDefault(); handleExecute(); }
    }, [isExecuting, closeCustomCommand, handleExecute]);

    return ReactDOM.createPortal(
        <div
            className="fixed inset-0 z-[200] flex items-center justify-center bg-black/50 backdrop-blur-sm"
            onKeyDown={handleKeyDown}
        >
            <div className="w-[600px] max-h-[600px] flex flex-col bg-card rounded-sm font-mono text-foreground border border-border shadow-lg">
                <div className="p-4 border-b border-border">
                    <h2 className="text-lg font-semibold">{selectedManifest.name}</h2>
                    <p className="text-sm text-muted-foreground mt-1">{selectedManifest.description}</p>
                </div>

                <div className="flex-1 overflow-y-auto p-4 space-y-4">
                    {selectedManifest.inputs.map((input) => (
                        <div key={input.key} className="space-y-2">
                            <label htmlFor={input.key} className="block text-sm font-medium text-foreground">
                                {input.label}
                                {input.required && <span className="text-red-500">*</span>}
                            </label>

                            {input.type === 'text' && (
                                <input
                                    id={input.key}
                                    type="text"
                                    value={inputValues[input.key] || ''}
                                    onChange={e => handleInputChange(input.key, e.target.value)}
                                    className="w-full p-2 bg-muted text-sm border border-border rounded-sm focus:outline-none focus:ring-1 focus:ring-ring disabled:opacity-50"
                                    placeholder={input.default || `Enter ${input.label.toLowerCase()}`}
                                    disabled={isExecuting}
                                    autoFocus={selectedManifest.inputs[0].key === input.key}
                                />
                            )}

                            {input.type === 'select' && input.options && (
                                <select
                                    id={input.key}
                                    value={inputValues[input.key] || ''}
                                    onChange={e => handleInputChange(input.key, e.target.value)}
                                    className="w-full p-2 bg-muted text-sm border border-border rounded-sm focus:outline-none focus:ring-1 focus:ring-ring disabled:opacity-50"
                                    disabled={isExecuting}
                                >
                                    <option value="">Select an option</option>
                                    {input.options.map(opt => <option key={opt} value={opt}>{opt}</option>)}
                                </select>
                            )}

                            {input.type === 'checkbox' && (
                                <div className="flex items-center gap-2">
                                    <input
                                        id={input.key}
                                        type="checkbox"
                                        checked={inputValues[input.key] === 'true'}
                                        onChange={e => handleInputChange(input.key, e.target.checked ? 'true' : 'false')}
                                        className="w-4 h-4 rounded border-border disabled:opacity-50"
                                        disabled={isExecuting}
                                    />
                                    <span className="text-sm text-muted-foreground">
                                        {input.label}
                                    </span>
                                </div>
                            )}
                        </div>
                    ))}

                    {error && (
                        <div className="p-3 bg-red-500/10 border border-red-500/30 rounded-sm text-red-500 text-sm">
                            <strong>Error:</strong> {error}
                        </div>
                    )}
                </div>

                <div className="p-4 border-t border-border flex justify-between items-center">
                    <span className="text-xs text-muted-foreground">
                        <kbd className="px-1 py-0.5 bg-muted rounded text-xs">Esc</kbd> cancel ·{' '}
                        <kbd className="px-1 py-0.5 bg-muted rounded text-xs">Ctrl+Enter</kbd> execute
                    </span>
                    <div className="flex gap-2">
                        <SimpleButton onClick={closeCustomCommand} size="sm" rounded="sm" text="Cancel" disabled={isExecuting} />
                        <SimpleButton
                            onClick={handleExecute}
                            size="sm"
                            text={isExecuting ? 'Executing...' : 'Execute'}
                            disabled={isExecuting}
                            icon={isExecuting ? Loader2 : undefined}
                            className={cn('bg-blue-600 hover:bg-blue-700 text-white', isExecuting && 'opacity-70 cursor-wait')}
                        />
                    </div>
                </div>
            </div>
        </div>,
        document.body
    );
}