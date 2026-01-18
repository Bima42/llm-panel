import { LexicalEditor } from 'lexical';
import { FileTreeItem } from '../options/file-option';

/**
 * Base context for all Core Commands.
 * Contains the minimal data needed to execute any core command.
 */
export interface CoreCommandContext {
    editor: LexicalEditor;
    worktree: string | undefined;
    fileExclusions: string[];
    icon: string;  // Icon from the command registry (e.g., "GitGraph", "File")
}

/**
 * Extended context for the /file command.
 * Includes callbacks to interact with the File Picker Modal.
 */
export interface FileCommandContext extends CoreCommandContext {
    setFileTree: (tree: FileTreeItem[]) => void;
    setShowFilePicker: (show: boolean) => void;
}

/**
 * Generic signature for a Core Command handler.
 * Handlers are async functions that perform the command logic.
 */
export type CoreCommandHandler = (context: CoreCommandContext) => Promise<void>;