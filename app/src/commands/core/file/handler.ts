import { LexicalEditor, $getSelection, $isRangeSelection, $createParagraphNode, $createTextNode } from 'lexical';
import { toast } from 'sonner';
import { FileTreeItem } from '@/types/TFileTree';
import { FILE_CONSTANTS } from './index';
import { insertCollapsibleBlock, FENCES_PATTERN } from '@/editor/utils/insert-collapsible-block';
import { $createFolderContentNode } from '@/editor/nodes/folder-node';
import { $createCollapsibleBlockNode } from '@/editor/nodes/collapsible-block-node';

/**
 * Handles the selection of a file or folder from the file picker.
 * 
 * If a file is selected, inserts it as a CollapsibleBlockNode.
 * If a folder is selected, inserts it as a FolderContentNode with all its files.
 * 
 * @param editor - Lexical editor instance
 * @param item - Selected file tree item
 * @param worktree - Root worktree path
 * @param onClose - Callback to close the file picker modal
 */
export async function handleFileSelect(
    editor: LexicalEditor,
    item: FileTreeItem,
    worktree: string,
    onClose: () => void
): Promise<void> {
    try {
        // Validate worktree
        if (!worktree || worktree.trim() === '' || worktree === '/no/worktree/selected') {
            toast.error('No worktree defined. Please set a worktree in settings.');
            return;
        }
        
        if (item.type === 'file') {
            // Read file content from filesystem
            const file = await window.electronAPI.system.readFileContent(item.path);
            
            // Calculate relative path to worktree
            const relativePath = item.path.replace(worktree, '').replace(/^\//, '');
            
            // Insert as CollapsibleBlockNode
            insertCollapsibleBlock(
                editor,
                FILE_CONSTANTS.ICON,
                FILE_CONSTANTS.LABEL,
                relativePath,
                file.content
            );
        } else if (item.type === 'folder') {
            // Collect all files in the folder (recursively)
            const files = collectFilesFromFolder(item);
            
            if (files.length === 0) {
                toast.warning('This folder is empty or contains only subfolders');
                return;
            }
            
            // Insert as FolderContentNode
            await handleFolderInsert(editor, item, files, worktree);
        }
        
        // Close the modal on success
        onClose();
    } catch (error: unknown) {
        console.error('[handleFileSelect] Failed to insert file/folder:', error);
        const errorMessage = error instanceof Error ? error.message : 'Failed to insert file/folder';
        toast.error(errorMessage);
    }
}

/**
 * Inserts a folder as a FolderContentNode containing multiple CollapsibleBlockNodes.
 * 
 * @param editor - Lexical editor instance
 * @param folder - Folder tree item
 * @param files - Array of file items in the folder
 * @param worktree - Root worktree path
 */
async function handleFolderInsert(
    editor: LexicalEditor,
    folder: FileTreeItem,
    files: FileTreeItem[],
    worktree: string
): Promise<void> {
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
        if (!$isRangeSelection(selection)) {
            console.warn('[handleFolderInsert] No valid range selection');
            return;
        }
        
        // Create FolderContentNode
        const folderNode = $createFolderContentNode(folder.path, folder.name);
        
        // Add each file as a CollapsibleBlockNode inside the folder
        fileContents.forEach((file) => {
            // Calculate relative path to worktree
            const relativePath = file.path.replace(worktree, '').replace(/^\//, '');
            
            // Create CollapsibleBlockNode for the file
            const fileNode = $createCollapsibleBlockNode(
                FILE_CONSTANTS.ICON,
                FILE_CONSTANTS.LABEL,
                relativePath,
                true  // collapsed by default
            );
            
            // Add wrapper start: ```md relativePath
            const startNode = $createParagraphNode();
            startNode.append($createTextNode(`${FENCES_PATTERN}md ${relativePath}`));
            fileNode.append(startNode);
            
            // Add content lines
            const lines = file.content.split('\n');
            lines.forEach((line: string) => {
                const p = $createParagraphNode();
                p.append($createTextNode(line));
                fileNode.append(p);
            });
            
            // Add wrapper end: ```
            const endNode = $createParagraphNode();
            endNode.append($createTextNode(FENCES_PATTERN));
            fileNode.append(endNode);
            
            // Append to folder
            folderNode.append(fileNode);
        });
        
        // Insert folder node followed by empty paragraph
        selection.insertNodes([folderNode, $createParagraphNode()]);
    });
}

/**
 * Recursively collects all files from a folder tree item.
 * Ignores subfolders (only returns direct files).
 * 
 * @param item - Folder tree item
 * @returns Array of file tree items
 */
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