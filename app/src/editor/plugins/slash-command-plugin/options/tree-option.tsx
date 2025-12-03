import { ComponentPickerOption } from '@/editor/plugins/slash-command-plugin/slash-command-plugin';
import { insertSlashCommandOutput } from '@/editor/utils/insert-output';
import { LexicalEditor } from 'lexical';
import { toast } from 'sonner';

export function slashTreeOption(worktree: string | undefined, fileExclusions: string[], editor: LexicalEditor) {
    return new ComponentPickerOption('tree', {
        keywords: ['tree', 'structure'],
        desc: 'Insert project file structure',
        onSelect: async () => {
            if (!worktree) {
                console.error('No worktree defined');
                return;
            }

            try {
                const treeContent = await window.electronAPI.system.readTree(worktree, fileExclusions);

                insertSlashCommandOutput(editor, 'tree', worktree, treeContent);
            } catch {
                toast.error(
                    'Failed to generate tree structure. Ensure the "tree" command is installed, and a worktree is set.'
                );
            }
        }
    });
}
