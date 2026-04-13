import { Command } from '@/commands/types';
import { TreeDropdown } from './tree-dropdown';

export const treeCommand: Command = {
    type: 'core',
    name: 'tree',
    description: 'Insert project file structure',
    icon: 'GitGraph',
    DropdownComponent: TreeDropdown,
};