import { useCallback, useState } from 'react';
import * as React from 'react';
import { $getNodeByKey, $getSelection, $isRangeSelection } from 'lexical';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { CommandDropdownProps } from '@/commands/types';
import { CommandManifest } from '@/types/TCommand';
import { $createCollapsibleNode, $isCollapsibleNode, wrapInFences } from '@/editor/nodes/collapsible/collapsible-node';

interface CustomDropdownProps extends CommandDropdownProps {
    manifest: CommandManifest;
}

function buildCliArgs(manifest: CommandManifest, inputValues: Record<string, string>): string[] {
    const args: string[] = [];
    manifest.inputs.forEach((input) => {
        const value = inputValues[input.key];
        if (value?.trim()) args.push(`--${input.key}`, value);
    });
    return args;
}

export function CustomDropdown({ editor, onSubmit, manifest }: CustomDropdownProps) {
    const [inputValues, setInputValues] = useState<Record<string, string>>(() => {
        const defaults: Record<string, string> = {};
        manifest.inputs.forEach((input) => {
            defaults[input.key] = input.default ?? (input.type === 'checkbox' ? 'false' : '');
        });
        return defaults;
    });
    const [isExecuting, setIsExecuting] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const handleInputChange = useCallback((key: string, value: string) => {
        setInputValues((prev) => ({ ...prev, [key]: value }));
    }, []);

    const handleExecute = useCallback(async () => {
        for (const input of manifest.inputs) {
            if (input.required && !inputValues[input.key]?.trim()) {
                setError(`Field "${input.label}" is required`);
                return;
            }
        }

        setIsExecuting(true);
        setError(null);

        const metadata = inputValues[manifest.inputs[0]?.key] || '';

        const capturedKey = await new Promise<string | null>((resolve) => {
            onSubmit(() => {
                const sel = $getSelection();
                if (!$isRangeSelection(sel)) {
                    resolve(null);
                    return;
                }
                const node = $createCollapsibleNode(
                    manifest.icon, manifest.name, metadata, '', true, [], 'loading'
                );
                sel.insertNodes([node]);
                resolve(node.getKey());
            });
        });

        if (!capturedKey) return;

        try {
            const args = buildCliArgs(manifest, inputValues);
            const output = await window.electronAPI.commands.executeCustom(
                manifest.name,
                manifest.executable,
                args
            );

            const content = wrapInFences('txt', metadata, output);

            editor.update(() => {
                const node = $getNodeByKey(capturedKey);
                if (!$isCollapsibleNode(node)) return;
                node.setContent(content);
                node.setMetadata(metadata);
                node.setStatus('ready');
            });
        } catch (err: unknown) {
            editor.update(() => {
                const node = $getNodeByKey(capturedKey);
                if ($isCollapsibleNode(node)) node.remove();
            });
            const msg = err instanceof Error ? err.message : 'Command execution failed';
            toast.error(msg);
        }
    }, [editor, manifest, inputValues, onSubmit]);

    const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
        if (e.key === 'Escape') {
            e.preventDefault();
            editor.focus();
        }
        if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !isExecuting) {
            e.preventDefault();
            handleExecute();
        }
    }, [editor, isExecuting, handleExecute]);

    return (
        <div className="flex flex-col gap-3 p-2" onKeyDown={handleKeyDown}>
            <div className="flex flex-col gap-1">
                <span className="text-xs font-medium text-foreground">{manifest.name}</span>
                <span className="text-xs text-muted-foreground">{manifest.description}</span>
            </div>

            <ScrollArea>
                <div className="flex flex-col gap-3">
                    {manifest.inputs.map((input, idx) => (
                        <div key={input.key} className="flex flex-col gap-1">
                            <label htmlFor={input.key} className="text-xs text-muted-foreground">
                                {input.label}
                                {input.required && <span className="text-red-500 ml-0.5">*</span>}
                            </label>

                            {input.type === 'text' && (
                                <Input
                                    id={input.key}
                                    value={inputValues[input.key] || ''}
                                    onChange={(e) => handleInputChange(input.key, e.target.value)}
                                    placeholder={input.default || `Enter ${input.label.toLowerCase()}`}
                                    disabled={isExecuting}
                                    autoFocus={idx === 0}
                                    className="h-7 text-xs"
                                />
                            )}

                            {input.type === 'select' && input.options && (
                                <select
                                    id={input.key}
                                    value={inputValues[input.key] || ''}
                                    onChange={(e) => handleInputChange(input.key, e.target.value)}
                                    className={cn(
                                        'w-full px-2 py-1 bg-muted text-xs border border-border rounded-sm',
                                        'focus:outline-none focus:ring-1 focus:ring-ring',
                                        'disabled:opacity-50 text-foreground'
                                    )}
                                    disabled={isExecuting}
                                >
                                    <option value="">Select an option</option>
                                    {input.options.map((opt) => (
                                        <option key={opt} value={opt}>{opt}</option>
                                    ))}
                                </select>
                            )}

                            {input.type === 'checkbox' && (
                                <div className="flex items-center gap-2">
                                    <input
                                        id={input.key}
                                        type="checkbox"
                                        checked={inputValues[input.key] === 'true'}
                                        onChange={(e) => handleInputChange(input.key, e.target.checked ? 'true' : 'false')}
                                        className="w-3 h-3 rounded border-border disabled:opacity-50"
                                        disabled={isExecuting}
                                    />
                                    <span className="text-xs text-muted-foreground">{input.label}</span>
                                </div>
                            )}
                        </div>
                    ))}
                </div>
            </ScrollArea>

            {error && (
                <div className="px-2 py-1.5 bg-red-500/10 border border-red-500/30 rounded-sm text-red-500 text-xs">
                    {error}
                </div>
            )}

            <div className="flex items-center justify-between pt-1 border-t border-border">
                <span className="text-xs text-muted-foreground">
                    <kbd className="px-1 py-0.5 bg-muted rounded text-xs">Esc</kbd> back ·{' '}
                    <kbd className="px-1 py-0.5 bg-muted rounded text-xs">⌘↵</kbd> execute
                </span>
                <button
                    onClick={handleExecute}
                    disabled={isExecuting}
                    className={cn(
                        'flex items-center gap-1.5 px-2.5 py-1 text-xs rounded-sm transition-colors',
                        'bg-blue-600 text-white hover:bg-blue-700',
                        isExecuting && 'opacity-50 cursor-not-allowed'
                    )}
                >
                    {isExecuting ? 'Executing…' : 'Execute'}
                </button>
            </div>
        </div>
    );
}
