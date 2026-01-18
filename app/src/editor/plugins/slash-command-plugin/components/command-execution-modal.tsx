import * as ReactDOM from 'react-dom';
import { LexicalEditor } from 'lexical';
import { RegisteredCommand } from '@/types/TCommand';
import { useCallback, useState } from 'react';
import { SimpleButton } from '@/components/ui/simple-button';
import { cn } from '@/lib/utils';
import { insertSlashCommandOutput } from '@/editor/utils/insert-output';
import { Loader2 } from 'lucide-react';

interface CommandExecutionModalProps {
    editor: LexicalEditor;
    command: RegisteredCommand;
    onClose: () => void;
}

export const CommandExecutionModal = ({ editor, command, onClose }: CommandExecutionModalProps) => {
    // State for form inputs (key-value pairs)
    const [inputValues, setInputValues] = useState<Record<string, string>>(() => {
        // Initialize with default values from manifest
        const defaults: Record<string, string> = {};
        command.manifest?.inputs.forEach((input) => {
            if (input.default) {
                defaults[input.key] = input.default;
            } else if (input.type === 'checkbox') {
                defaults[input.key] = 'false';
            } else {
                defaults[input.key] = '';
            }
        });
        return defaults;
    });

    const [isExecuting, setIsExecuting] = useState(false);
    const [error, setError] = useState<string | null>(null);

    // Update input value
    const handleInputChange = (key: string, value: string) => {
        setInputValues((prev) => ({ ...prev, [key]: value }));
    };

    // Validate required fields
    const validateInputs = (): boolean => {
        if (!command.manifest) return false;

        for (const input of command.manifest.inputs) {
            if (input.required) {
                const value = inputValues[input.key];
                if (!value || value.trim() === '') {
                    setError(`Field "${input.label}" is required`);
                    return false;
                }
            }
        }
        return true;
    };

    // Execute the command
    const handleExecute = useCallback(async () => {
        if (!command.manifest) return;

        // Validate inputs
        if (!validateInputs()) return;

        setIsExecuting(true);
        setError(null);

        try {
            // 1. Build CLI arguments from input values
            const args: string[] = [];
            command.manifest.inputs.forEach((input) => {
                const value = inputValues[input.key];
                if (value && value.trim() !== '') {
                    args.push(`--${input.key}`, value);
                }
            });

            // 2. Execute the command via IPC (using specialized executeCustom handler)
            // The backend will automatically resolve the CWD to commands/{commandName}/
            const output = await window.electronAPI.commands.executeCustom(
                command.name,
                command.manifest.executable,
                args
            );

            // 3. Determine metadata for display
            // Use the first input value as metadata (e.g., URL for crawl command)
            const firstInputKey = command.manifest.inputs[0]?.key;
            const metadata = firstInputKey ? inputValues[firstInputKey] : '';

            // 4. Insert output into editor with icon from manifest
            // fenceInfo is omitted to use the default "md ${metadata}" from insert-output
            insertSlashCommandOutput(
                editor,
                command.name,
                metadata,
                output,
                undefined,      // fenceInfo - use default "md ${metadata}"
                'txt',          // Default extension for custom commands
                command.icon    // Icon from manifest (e.g., "Globe")
            );

            // Close modal on success
            onClose();
        } catch (err: any) {
            const errorMessage = err.message || 'Command execution failed';
            setError(errorMessage);
            console.error('Command execution error:', err);
        } finally {
            setIsExecuting(false);
        }
    }, [command, inputValues, editor, onClose]);

    // Handle keyboard shortcuts
    const handleKeyDown = useCallback(
        (e: React.KeyboardEvent) => {
            if (e.key === 'Escape' && !isExecuting) {
                e.preventDefault();
                onClose();
            } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !isExecuting) {
                e.preventDefault();
                handleExecute();
            }
        },
        [isExecuting, onClose, handleExecute]
    );

    if (!command.manifest) {
        return null; // Should never happen for custom commands
    }

    return ReactDOM.createPortal(
        <div
            className="fixed inset-0 z-[200] flex items-center justify-center bg-black/50 backdrop-blur-sm"
            onKeyDown={handleKeyDown}
        >
            <div className="w-[600px] max-h-[600px] flex flex-col bg-card rounded-sm font-mono text-foreground border border-border shadow-lg">
                {/* Header */}
                <div className="p-4 border-b border-border">
                    <h2 className="text-lg font-semibold">{command.name}</h2>
                    <p className="text-sm text-muted-foreground mt-1">{command.description}</p>
                </div>

                {/* Body - Dynamic Form */}
                <div className="flex-1 overflow-y-auto p-4 space-y-4">
                    {command.manifest.inputs.map((input) => (
                        <div key={input.key} className="space-y-2">
                            <label htmlFor={input.key} className="text-sm font-medium flex items-center gap-1">
                                {input.label}
                                {input.required && <span className="text-red-500">*</span>}
                            </label>

                            {/* Text Input */}
                            {input.type === 'text' && (
                                <input
                                    id={input.key}
                                    type="text"
                                    value={inputValues[input.key] || ''}
                                    onChange={(e) => handleInputChange(input.key, e.target.value)}
                                    className={cn(
                                        'w-full p-2 bg-muted text-sm border border-border rounded-sm',
                                        'focus:outline-none focus:ring-1 focus:ring-ring',
                                        'disabled:opacity-50 disabled:cursor-not-allowed'
                                    )}
                                    placeholder={input.default || `Enter ${input.label.toLowerCase()}`}
                                    disabled={isExecuting}
                                    autoFocus={command.manifest.inputs[0].key === input.key}
                                />
                            )}

                            {/* Select Input */}
                            {input.type === 'select' && input.options && (
                                <select
                                    id={input.key}
                                    value={inputValues[input.key] || ''}
                                    onChange={(e) => handleInputChange(input.key, e.target.value)}
                                    className={cn(
                                        'w-full p-2 bg-muted text-sm border border-border rounded-sm',
                                        'focus:outline-none focus:ring-1 focus:ring-ring',
                                        'disabled:opacity-50 disabled:cursor-not-allowed'
                                    )}
                                    disabled={isExecuting}
                                >
                                    <option value="">Select an option</option>
                                    {input.options.map((option) => (
                                        <option key={option} value={option}>
                                            {option}
                                        </option>
                                    ))}
                                </select>
                            )}

                            {/* Checkbox Input */}
                            {input.type === 'checkbox' && (
                                <div className="flex items-center gap-2">
                                    <input
                                        id={input.key}
                                        type="checkbox"
                                        checked={inputValues[input.key] === 'true'}
                                        onChange={(e) => handleInputChange(input.key, e.target.checked ? 'true' : 'false')}
                                        className="w-4 h-4 rounded border-border focus:ring-1 focus:ring-ring disabled:opacity-50"
                                        disabled={isExecuting}
                                    />
                                    <span className="text-sm text-muted-foreground">
                                        {input.default === 'true' ? 'Enabled by default' : 'Enable this option'}
                                    </span>
                                </div>
                            )}
                        </div>
                    ))}

                    {/* Error Message */}
                    {error && (
                        <div className="mt-4 p-3 bg-red-500/10 border border-red-500/30 rounded-sm text-red-500 text-sm">
                            <strong>Error:</strong> {error}
                        </div>
                    )}
                </div>

                {/* Footer */}
                <div className="p-4 border-t border-border flex justify-between items-center">
                    <span className="text-xs text-muted-foreground">
                        Press <kbd className="px-1 py-0.5 bg-muted rounded text-xs">Esc</kbd> to cancel or{' '}
                        <kbd className="px-1 py-0.5 bg-muted rounded text-xs">Ctrl+Enter</kbd> to execute
                    </span>
                    <div className="flex gap-2">
                        <SimpleButton
                            onClick={onClose}
                            size="sm"
                            rounded="sm"
                            text="Cancel"
                            disabled={isExecuting}
                        />
                        <SimpleButton
                            onClick={handleExecute}
                            size="sm"
                            rounded="sm"
                            text={isExecuting ? 'Executing...' : 'Execute'}
                            disabled={isExecuting}
                            icon={isExecuting ? Loader2 : undefined}
                            className={cn(
                                'bg-blue-600 hover:bg-blue-700 text-white',
                                isExecuting && 'opacity-70 cursor-wait'
                            )}
                        />
                    </div>
                </div>
            </div>
        </div>,
        document.body
    );
};