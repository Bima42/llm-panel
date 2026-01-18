import { Command, CommandContext } from '@/commands/types';
import { useCommands } from '@/commands/commands-provider';
import { FilePickerModal } from './file-picker-modal';
import { toast } from 'sonner';

const ICON = 'File';
const LABEL = 'File';
const NAME = 'file';
const DESCRIPTION = 'Insert a file or folder from the worktree';

export const fileCommand: Command = {
    type: 'core',
    name: NAME,
    description: DESCRIPTION,
    icon: ICON,
    
    execute: async (context: CommandContext) => {
        try {
            // ✅ Use worktree from context (no IPC needed)
            const { worktree, fileExclusions } = context;
            
            // Validate worktree
            if (!worktree || worktree.trim() === '' || worktree === '/no/worktree/selected') {
                throw new Error('No worktree defined. Please set a worktree in settings.');
            }
            
            // Load file tree from filesystem
            const tree = await window.electronAPI.system.readFileTree(worktree, fileExclusions);
            
            // Open the file picker modal via Provider
            context.commands.openFilePicker({ tree, worktree });
        } catch (error: any) {
            console.error('[/file] Failed to load file tree:', error);
            toast.error(error.message || 'Failed to load file tree');
        }
    },
    
    UIComponent: FileCommandUI
};

function FileCommandUI() {
    const { showFilePicker, fileTree, fileWorktree, closeFilePicker } = useCommands();
    
    if (!showFilePicker) return null;
    
    return (
        <FilePickerModal
            fileTree={fileTree}
            worktree={fileWorktree}
            onClose={closeFilePicker}
        />
    );
}

export const FILE_CONSTANTS = {
    ICON,
    LABEL
};