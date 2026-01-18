import { LexicalEditor } from 'lexical';
import { CommandManifest } from '@/types/TCommand';
import { FileTreeItem } from '@/types/TFileTree';

/**
 * Helpers exposed by the CommandsProvider.
 * These functions allow commands to interact with the global state
 * without directly managing React state.
 */
export interface CommandsHelpers {
    openFilePicker: (data: { tree: FileTreeItem[]; worktree: string }) => void;
    closeFilePicker: () => void;
    openCustomCommand: (manifest: CommandManifest) => void;
    closeCustomCommand: () => void;
}

/**
 * Context object injected into command.execute().
 * Provides access to the editor, command helpers, and chat-specific data.
 */
export interface CommandContext {
    editor: LexicalEditor;
    commands: CommandsHelpers;
    worktree: string | undefined;
    fileExclusions: string[];
}

/**
 * Definition of a command in the registry.
 * Can be either a Core Command (built-in) or a Custom Command (user script).
 */
export interface Command {
    type: 'core' | 'custom';
    name: string;
    description: string;
    icon: string;
    execute: (context: CommandContext) => Promise<void> | void;
    UIComponent?: React.FC;
}