import { LexicalEditor, $getSelection, $isRangeSelection } from 'lexical';
import { toast } from 'sonner';
import { TREE_CONSTANTS } from './index';
import { $createCollapsibleNode } from '@/editor/nodes/collapsible-node';

export async function handleTreeCommand(
    editor: LexicalEditor,
    worktree: string | undefined,
    fileExclusions: string[]
): Promise<void> {
    try {
        if (!worktree || worktree.trim() === '' || worktree === '/no/worktree/selected') {
            throw new Error('No worktree defined. Please set a worktree in settings.');
        }

        const content = await window.electronAPI.system.readTree(worktree, fileExclusions);
        const fenced = `\`\`\`txt ${worktree}\n${content.trimEnd()}\n\`\`\``;

        editor.update(() => {
            const selection = $getSelection();
            if (!$isRangeSelection(selection)) return;
            selection.insertNodes([
                $createCollapsibleNode(TREE_CONSTANTS.ICON, 'tree', worktree, fenced, true, [])
            ]);
        });

    } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : String(error);
        console.error('[/tree]', error);

        if (msg.includes('ENOENT') || msg.includes('command not found')) {
            toast.error('Failed to generate tree. Ensure the "tree" command is installed.', { duration: 5000 });
        } else if (msg.includes('EACCES')) {
            toast.error('Permission denied while reading the worktree.', { duration: 5000 });
        } else {
            toast.error(msg || 'Failed to generate tree structure', { duration: 5000 });
        }
    }
}