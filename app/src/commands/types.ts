import { LexicalEditor } from 'lexical';
import { CommandManifest } from '@/types/TCommand';

export interface CommandDropdownProps {
    query: string;
    editor: LexicalEditor;
    worktree?: string;
    fileExclusions: string[];
    onSubmit: (insertFn: () => void) => void;
}

export interface CommandContext {
    editor: LexicalEditor;
    worktree: string | undefined;
    fileExclusions: string[];
    anchorRect: DOMRect | null;
}

export interface Command {
    type: 'core' | 'custom';
    name: string;
    description: string;
    icon: string;
    DropdownComponent?: React.FC<CommandDropdownProps>;
    SettingsComponent?: React.FC;
    execute?: (context: CommandContext) => Promise<void> | void;
}

export interface CommandEntry {
    type: 'core' | 'custom';
    name: string;
    description: string;
    icon: string;
    SettingsComponent?: React.FC;
    manifest?: CommandManifest;
}