import { toast } from 'sonner';
import { CoreCommandContext } from './types';
import { insertSlashCommandOutput } from '@/editor/utils/insert-output';

/**
 * Handler for the /tree core command.
 * 
 * Generates a tree structure of the worktree and inserts it into the editor
 * as a collapsible SlashCommandOutputNode.
 * 
 * Requires the "tree" command to be installed on the system.
 * 
 * @param context - Core command context
 */
export async function handleTreeCommand(context: CoreCommandContext): Promise<void> {
    const { editor, worktree, fileExclusions, icon } = context;
    
    // Check if worktree is undefined, null, empty, or the sentinel value
    if (!worktree || worktree.trim() === '' || worktree === '/no/worktree/selected') {
        console.error('[tree-handler] No worktree defined for /tree command');
        toast.error('No worktree defined. Please set a worktree in settings.');
        return;
    }

    try {
        const content = await window.electronAPI.system.readTree(worktree, fileExclusions);
        insertSlashCommandOutput(
            editor,
            'tree',
            worktree,
            content,
            undefined,  // fenceInfo (use default)
            undefined,  // extension (use default)
            icon        // Icon from registry (passed via context)
        );
    } catch (error) {
        console.error('[tree-handler] Failed to generate tree structure:', error);
        
        // More specific error message based on the error type
        const errorMessage = error instanceof Error ? error.message : String(error);
        
        if (errorMessage.includes('ENOENT') || errorMessage.includes('command not found')) {
            toast.error('Failed to generate tree structure. Ensure the "tree" command is installed on your system.');
        } else if (errorMessage.includes('EACCES')) {
            toast.error('Permission denied while reading the worktree. Check folder permissions.');
        } else {
            toast.error(`Failed to generate tree structure: ${errorMessage}`);
        }
    }
}