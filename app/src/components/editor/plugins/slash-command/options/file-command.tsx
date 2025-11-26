import { ComponentPickerOption } from '@/components/editor/plugins/slash-command/slash-command';
import * as ReactDOM from 'react-dom';
import { cn } from '@/lib/utils';
import { SimpleButton } from '@/components/ui/simple-button';
import * as React from 'react';
import { useCallback, useMemo, useState } from 'react';
import { $createParagraphNode, $createTextNode, $getSelection, $isRangeSelection, LexicalEditor } from 'lexical';
import { $createFileContentNode } from '@/components/editor/nodes/file-node';
import { $createFolderContentNode } from '@/components/editor/nodes/folder-node';
import { File, Folder } from 'lucide-react';

const MAX_FILE_RESULTS = 10;

export interface FileTreeItem {
    name: string;
    path: string;
    type: 'file' | 'folder';
    children?: FileTreeItem[];
    displayPath?: string;
}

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

function collectFilesFromFolder(item: FileTreeItem): FileTreeItem[] {
    const files: FileTreeItem[] = [];
    if (item.type === 'file') {
        files.push(item);
    } else if (item.children) {
        for (const child of item.children) {
            files.push(...collectFilesFromFolder(child));
        }
    }
    return files;
}

export type FileContent = {
    path: string;
    name: string;
    content: string;
    extension: string;
};

function insertFileNode(
    editor: LexicalEditor,
    filePath: string,
    fileName: string,
    fileContent: string,
    extension: string
) {
    editor.update(() => {
        const selection = $getSelection();
        if (!$isRangeSelection(selection)) return;

        const fileNode = $createFileContentNode(filePath, fileName, extension);

        // 1. Wrapper Start
        const startNode = $createParagraphNode();
        startNode.append($createTextNode(`\`\`\`${extension} ${filePath}`));
        fileNode.append(startNode);

        // 2. Content
        const lines = fileContent.split('\n');
        lines.forEach((line) => {
            const p = $createParagraphNode();
            p.append($createTextNode(line));
            fileNode.append(p);
        });

        // 3. Wrapper End
        const endNode = $createParagraphNode();
        endNode.append($createTextNode('```'));
        fileNode.append(endNode);

        // Insert
        selection.insertNodes([fileNode, $createParagraphNode()]);
    });
}

async function insertFolderNode(editor: LexicalEditor, folderPath: string, folderName: string, files: FileTreeItem[]) {
    // Read all file contents in parallel
    const fileContents = await Promise.all(
        files.map(async (file) => {
            const content = await window.electronAPI.system.readFileContent(file.path);
            return {
                path: file.path,
                name: file.name,
                content: content.content,
                extension: content.extension
            };
        })
    );

    editor.update(() => {
        const selection = $getSelection();
        if (!$isRangeSelection(selection)) return;

        const folderNode = $createFolderContentNode(folderPath, folderName);

        // Create FileContentNodes for each file inside the folder
        fileContents.forEach((file) => {
            const fileNode = $createFileContentNode(file.path, file.name, file.extension);

            // 1. Wrapper Start
            const startNode = $createParagraphNode();
            startNode.append($createTextNode(`\`\`\`${file.extension} ${file.path}`));
            fileNode.append(startNode);

            // 2. Content
            const lines = file.content.split('\n');
            lines.forEach((line) => {
                const p = $createParagraphNode();
                p.append($createTextNode(line));
                fileNode.append(p);
            });

            // 3. Wrapper End
            const endNode = $createParagraphNode();
            endNode.append($createTextNode('```'));
            fileNode.append(endNode);

            folderNode.append(fileNode);
        });

        // Insert folder node followed by a paragraph
        selection.insertNodes([folderNode, $createParagraphNode()]);
    });
}

export function slashFilePickerOption() {
    return new ComponentPickerOption('file', {
        keywords: ['file', 'folder'],
        onSelect: () => {},
        desc: 'Insert file or folder'
    });
}

interface FilePickerModalProps {
    editor: LexicalEditor;
    fileTree: FileTreeItem[];
    onClose: () => void;
}

export const FilePickerModal = ({ editor, fileTree, onClose }: FilePickerModalProps) => {
    const [fileSearchQuery, setFileSearchQuery] = useState('');
    const [selectedFileIndex, setSelectedFileIndex] = useState(0);
    const [isLoading, setIsLoading] = useState(false);

    const filteredFileTree = useMemo(() => {
        const flat = flattenFileTree(fileTree);
        if (!fileSearchQuery) {
            return flat.slice(0, MAX_FILE_RESULTS);
        }
        const regex = new RegExp(fileSearchQuery, 'i');
        const filtered = flat.filter((item) => regex.test(item.displayPath || item.path) || regex.test(item.name));
        return filtered.slice(0, MAX_FILE_RESULTS);
    }, [fileTree, fileSearchQuery]);

    const handleFileSelect = useCallback(
        async (item: FileTreeItem) => {
            setIsLoading(true);
            try {
                if (item.type === 'file') {
                    const file = await window.electronAPI.system.readFileContent(item.path);
                    insertFileNode(editor, item.path, item.name, file.content, file.extension);
                } else if (item.type === 'folder') {
                    // Collect all files from the folder
                    const files = collectFilesFromFolder(item);
                    if (files.length > 0) {
                        await insertFolderNode(editor, item.path, item.name, files);
                    }
                }
            } finally {
                setIsLoading(false);
                onClose();
            }
        },
        [editor, onClose]
    );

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
                    handleFileSelect(filteredFileTree[selectedFileIndex]);
                }
            } else if (e.key === 'Escape') {
                e.preventDefault();
                onClose();
            }
        },
        [filteredFileTree, selectedFileIndex, handleFileSelect, onClose, isLoading]
    );

    return ReactDOM.createPortal(
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/50 backdrop-blur-sm">
            <div className="w-[600px] max-h-[500px] flex flex-col bg-card rounded-sm font-mono text-foreground">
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
                <div className="flex-1 overflow-y-auto p-2">
                    {isLoading ? (
                        <div className="flex items-center justify-center py-8 text-muted-foreground">
                            Loading files...
                        </div>
                    ) : (
                        filteredFileTree.map((item, idx) => (
                            <SimpleButton
                                key={idx}
                                onClick={() => handleFileSelect(item)}
                                className={cn(
                                    'w-full flex font-mono items-center gap-2 px-2 py-1 rounded-sm transition-colors text-left',
                                    idx === selectedFileIndex ? 'bg-blue-600 text-white' : 'hover:bg-accent'
                                )}
                                icon={item.type === 'folder' ? Folder : File}
                                text={item.displayPath || item.path}
                            />
                        ))
                    )}
                </div>
                <div className="p-3 border-t border-border flex justify-between items-center">
                    <span className="text-xs text-muted-foreground">
                        Use ↑↓ to navigate, Enter to select, Esc to cancel
                    </span>
                    <SimpleButton onClick={onClose} size="sm" rounded="sm" text="Cancel" disabled={isLoading} />
                </div>
            </div>
        </div>,
        document.body
    );
};
