import * as ReactDOM from 'react-dom';
import * as React from 'react';
import { useCallback, useState } from 'react';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { useCommands } from '@/commands/commands-provider';
import { SimpleButton } from '@/components/ui/simple-button';
import { cn } from '@/lib/utils';
import { insertCollapsibleBlock } from '@/editor/utils/insert-collapsible-block';
import { Loader2 } from 'lucide-react';

/**
 * Generic execution modal for all Custom Commands.
 * 
 * This modal:
 * - Consumes the CommandsProvider directly (no props)
 * - Adapts to the manifest of the current command
 * - Generates a dynamic form based on manifest.inputs
 * - Validates required fields
 * - Executes the command via IPC
 * - Inserts the output into the editor
 * 
 * Supported input types:
 * - text: Simple text input
 * - select: Dropdown with predefined options
 * - checkbox: Boolean toggle
 * 
 * Keyboard shortcuts:
 * - Esc: Cancel
 * - Ctrl/Cmd + Enter: Execute
 * 
 * Usage:
 * - Opened automatically when a custom command is executed
 * - No need to import/use directly - the registry handles it
 */
export function CommandExecutionModal() {
    const [editor] = useLexicalComposerContext();
    
    // Consume the Provider directly (no props)
    const { showCustomCommandModal, selectedManifest, closeCustomCommand } = useCommands();
    
    // Don't render if modal is not active or no manifest is selected
    if (!showCustomCommandModal || !selectedManifest) {
        return null;
    }
    
    // State for form inputs (key-value pairs)
    const [inputValues, setInputValues] = useState<Record<string, string>>(() => {
        // Initialize with default values from manifest
        const defaults: Record<string, string> = {};
        selectedManifest.inputs.forEach((input) => {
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
        for (const input of selectedManifest.inputs) {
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
        // Validate inputs
        if (!validateInputs()) return;
        
        setIsExecuting(true);
        setError(null);
        
        try {
            // 1. Build CLI arguments from input values
            const args: string[] = [];
            selectedManifest.inputs.forEach((input) => {
                const value = inputValues[input.key];
                if (value && value.trim() !== '') {
                    args.push(`--${input.key}`, value);
                }
            });
            
            // 2. Execute the command via IPC
            // The backend automatically resolves the CWD to commands/{commandName}/
            const output = await window.electronAPI.commands.executeCustom(
                selectedManifest.name,
                selectedManifest.executable,
                args
            );
            
            // 3. Determine metadata for display
            // Use the first input value as metadata (e.g., URL for crawl command)
            const firstInputKey = selectedManifest.inputs[0]?.key;
            const metadata = firstInputKey ? inputValues[firstInputKey] : '';
            
            // 4. Insert output into editor
            insertCollapsibleBlock(
                editor,
                selectedManifest.icon,
                selectedManifest.name,
                metadata,
                output
            );
            
            console.log(`✅ [/${selectedManifest.name}] Command executed successfully`);
            
            // Close modal on success
            closeCustomCommand();
        } catch (err: unknown) {
            const errorMessage = err instanceof Error ? err.message : 'Command execution failed';
            setError(errorMessage);
            console.error(`❌ [/${selectedManifest.name}] Command execution error:`, err);
        } finally {
            setIsExecuting(false);
        }
    }, [selectedManifest, inputValues, editor, closeCustomCommand]);
    
    // Handle keyboard shortcuts
    const handleKeyDown = useCallback(
        (e: React.KeyboardEvent) => {
            if (e.key === 'Escape' && !isExecuting) {
                e.preventDefault();
                closeCustomCommand();
            } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !isExecuting) {
                e.preventDefault();
                handleExecute();
            }
        },
        [isExecuting, closeCustomCommand, handleExecute]
    );
    
    return ReactDOM.createPortal(
        <div
            className="fixed inset-0 z-[200] flex items-center justify-center bg-black/50 backdrop-blur-sm"
            onKeyDown={handleKeyDown}
        >
            <div className="w-[600px] max-h-[600px] flex flex-col bg-card rounded-sm font-mono text-foreground border border-border shadow-lg">
                {/* Header */}
                <div className="p-4 border-b border-border">
                    <h2 className="text-lg font-semibold">{selectedManifest.name}</h2>
                    <p className="text-sm text-muted-foreground mt-1">{selectedManifest.description}</p>
                </div>
                
                {/* Body - Dynamic Form */}
                <div className="flex-1 overflow-y-auto p-4 space-y-4">
                    {selectedManifest.inputs.map((input) => (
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
                                    autoFocus={selectedManifest.inputs[0].key === input.key}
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
                            onClick={closeCustomCommand}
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
}