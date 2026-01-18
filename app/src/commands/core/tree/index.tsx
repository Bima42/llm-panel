import { Command, CommandContext } from '@/commands/types';
import { handleTreeCommand } from './handler';

const ICON = 'GitGraph';
const LABEL = 'Tree';
const NAME = 'tree';
const DESCRIPTION = 'Insert project file structure';

export const treeCommand: Command = {
    type: 'core',
    name: NAME,
    description: DESCRIPTION,
    icon: ICON,
    
    execute: async (context: CommandContext) => {
        // ✅ Pass worktree and fileExclusions to handler
        await handleTreeCommand(context.editor, context.worktree, context.fileExclusions);
    }
};

export const TREE_CONSTANTS = {
    ICON,
    LABEL
};