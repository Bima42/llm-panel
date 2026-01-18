import { LexicalEditor } from 'lexical';
import { toast } from 'sonner';
import { TREE_CONSTANTS } from './index';
import { insertCollapsibleBlock } from '@/editor/utils/insert-collapsible-block';

export async function handleTreeCommand(
    editor: LexicalEditor,
    worktree: string | undefined,
    fileExclusions: string[]
): Promise<void> {
    try {
        // Validate worktree
        if (!worktree || worktree.trim() === '' || worktree === '/no/worktree/selected') {
            throw new Error('No worktree defined. Please set a worktree in settings.');
        }
        
        // Execute tree command via IPC
        const content = await window.electronAPI.system.readTree(worktree, fileExclusions);
        
        // Insert as CollapsibleBlockNode
        insertCollapsibleBlock(
            editor,
            TREE_CONSTANTS.ICON,
            TREE_CONSTANTS.LABEL,
            worktree,
            content
        );
        
        console.log(`✅ [/tree] Successfully inserted tree structure for ${worktree}`);
    } catch (error: unknown) {
        console.error('[/tree] Failed to generate tree structure:', error);
        
        const errorMessage = error instanceof Error ? error.message : String(error);
        
        if (errorMessage.includes('ENOENT') || errorMessage.includes('command not found')) {
            toast.error(
                'Failed to generate tree structure. Ensure the "tree" command is installed on your system.',
                { duration: 5000 }
            );
        } else if (errorMessage.includes('EACCES')) {
            toast.error(
                'Permission denied while reading the worktree. Check folder permissions.',
                { duration: 5000 }
            );
        } else {
            toast.error(
                errorMessage || 'Failed to generate tree structure',
                { duration: 5000 }
            );
        }
    }
}