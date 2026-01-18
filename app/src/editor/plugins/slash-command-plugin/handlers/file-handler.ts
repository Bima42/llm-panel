import { toast } from 'sonner';
import { FileCommandContext } from './types';

/**
 * Handler for the /file core command.
 * 
 * Loads the worktree file tree and opens the File Picker Modal,
 * allowing the user to select files or folders to insert into the editor.
 * 
 * The icon from the registry is passed to the modal so it can be used
 * when inserting the selected file/folder.
 * 
 * @param context - File command context with modal callbacks
 */
export async function handleFileCommand(context: FileCommandContext): Promise<void> {
    const { worktree, fileExclusions, icon, setFileTree, setShowFilePicker } = context;
    
    if (!worktree) {
        console.error('No worktree defined');
        toast.error('No worktree defined. Please set a worktree in settings.');
        return;
    }

    try {
        const tree = await window.electronAPI.system.readFileTree(worktree, fileExclusions);
        setFileTree(tree);
        setShowFilePicker(true);
        // Note: The icon will be passed to FilePickerModal via props in the next step
    } catch (error) {
        console.error('Failed to read file tree:', error);
        toast.error('Failed to load file tree');
    }
}