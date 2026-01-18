import * as ReactDOM from 'react-dom';
import * as React from 'react';
import { useCallback, useMemo, useState } from 'react';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { cn } from '@/lib/utils';
import { SimpleButton } from '@/components/ui/simple-button';
import { File, Folder } from 'lucide-react';
import { FileTreeItem } from '@/types/TFileTree';
import { handleFileSelect } from './handler';

const MAX_FILE_RESULTS = 10;

interface FilePickerModalProps {
    fileTree: FileTreeItem[];
    worktree: string | undefined;
    onClose: () => void;
}

/**
 * Modal for selecting files or folders from the worktree.
 * 
 * Features:
 * - Search/filter by file name or path
 * - Keyboard navigation (↑↓ to navigate, Enter to select, Esc to cancel)
 * - Visual distinction between files and folders
 * - Loading state during insertion
 * 
 * Usage:
 * - Opened by FileCommandUI when /file command is executed
 * - Consumes fileTree and worktree from CommandsProvider
 * - Calls handleFileSelect() from handler.ts on selection
 */
export function FilePickerModal({ fileTree, worktree, onClose }: FilePickerModalProps) {
    const [editor] = useLexicalComposerContext();
    
    const [fileSearchQuery, setFileSearchQuery] = useState('');
    const [selectedFileIndex, setSelectedFileIndex] = useState(0);
    const [isLoading, setIsLoading] = useState(false);
    
    // Flatten and filter the file tree
    const filteredFileTree = useMemo(() => {
        const flat = flattenFileTree(fileTree);
        
        if (!fileSearchQuery) {
            return flat.slice(0, MAX_FILE_RESULTS);
        }
        
        const regex = new RegExp(fileSearchQuery, 'i');
        const filtered = flat.filter((item) => 
            regex.test(item.displayPath || item.path) || regex.test(item.name)
        );
        
        return filtered.slice(0, MAX_FILE_RESULTS);
    }, [fileTree, fileSearchQuery]);
    
    // Handle file/folder selection
    const onSelect = useCallback(
        async (item: FileTreeItem) => {
            if (!worktree) {
                console.warn('[FilePickerModal] No worktree defined');
                return;
            }
            
            setIsLoading(true);
            
            try {
                await handleFileSelect(editor, item, worktree, onClose);
            } catch (error) {
                console.error('[FilePickerModal] Selection failed:', error);
            } finally {
                setIsLoading(false);
            }
        },
        [editor, worktree, onClose]
    );
    
    // Keyboard navigation
    const handleKeyDown = useCallback(
        (e: React.KeyboardEvent) => {
            if (isLoading) return;
            
            if (e.key === 'ArrowDown') {
                e.preventDefault();
                setSelectedFileIndex((prev) => Math.min(prev + 1, filteredFileTree.length - 1));
            } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setSelectedFileIndex((prev) => Math.max(prev - 1, 0));
            } else if (e.key === 'Enter') {
                e.preventDefault();
                if (filteredFileTree[selectedFileIndex]) {
                    onSelect(filteredFileTree[selectedFileIndex]);
                }
            } else if (e.key === 'Escape') {
                e.preventDefault();
                onClose();
            }
        },
        [filteredFileTree, selectedFileIndex, onSelect, onClose, isLoading]
    );
    
    return ReactDOM.createPortal(
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/50 backdrop-blur-sm">
            <div className="w-[600px] max-h-[500px] flex flex-col bg-card rounded-sm font-mono text-foreground">
                {/* Header - Search Input */}
                <div className="p-4 border-b border-border">
                    <input
                        type="text"
                        placeholder="Search files and folders..."
                        value={fileSearchQuery}
                        onChange={(e) => {
                            setFileSearchQuery(e.target.value);
                            setSelectedFileIndex(0);
                        }}
                        onKeyDown={handleKeyDown}
                        className="w-full p-1 bg-muted text-sm border border-border rounded-sm focus:outline-none focus:ring-1 focus:ring-ring"
                        autoFocus
                        disabled={isLoading}
                    />
                </div>
                
                {/* Body - File List */}
                <div className="flex-1 overflow-y-auto p-2">
                    {isLoading ? (
                        <div className="flex items-center justify-center py-8 text-muted-foreground">
                            Loading files...
                        </div>
                    ) : filteredFileTree.length === 0 ? (
                        <div className="flex items-center justify-center py-8 text-muted-foreground">
                            No files found
                        </div>
                    ) : (
                        filteredFileTree.map((item, idx) => (
                            <SimpleButton
                                key={`${item.path}-${idx}`}
                                onClick={() => onSelect(item)}
                                className={cn(
                                    'w-full flex font-mono items-center gap-2 px-2 py-1 rounded-sm transition-colors text-left',
                                    idx === selectedFileIndex 
                                        ? 'bg-blue-600 text-white' 
                                        : 'hover:bg-accent'
                                )}
                                icon={item.type === 'folder' ? Folder : File}
                                text={item.displayPath || item.path}
                            />
                        ))
                    )}
                </div>
                
                {/* Footer - Help Text + Cancel Button */}
                <div className="p-3 border-t border-border flex justify-between items-center">
                    <span className="text-xs text-muted-foreground">
                        Use ↑↓ to navigate, Enter to select, Esc to cancel
                    </span>
                    <SimpleButton 
                        onClick={onClose} 
                        size="sm" 
                        rounded="sm" 
                        text="Cancel" 
                        disabled={isLoading} 
                    />
                </div>
            </div>
        </div>,
        document.body
    );
}

/**
 * Flattens a hierarchical file tree into a flat array.
 * Adds a displayPath property for each item (e.g., "src/components/Button.tsx").
 * 
 * @param items - Array of file tree items
 * @param basePath - Current path prefix (used for recursion)
 * @returns Flattened array with display paths
 */
function flattenFileTree(items: FileTreeItem[], basePath: string = ''): FileTreeItem[] {
    const flat: FileTreeItem[] = [];
    
    for (const item of items) {
        const displayPath = basePath ? `${basePath}/${item.name}` : item.name;
        flat.push({ ...item, displayPath });
        
        if (item.children) {
            flat.push(...flattenFileTree(item.children, displayPath));
        }
    }
    
    return flat;
}