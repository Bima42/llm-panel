import { Command } from '@/commands/types';
import { FileDropdown } from './file-dropdown';
import { FileSettings } from './file-settings';

export const fileCommand: Command = {
    type: 'core',
    name: 'file',
    description: 'Insert a file or folder from the worktree',
    icon: 'File',
    DropdownComponent: FileDropdown,
    SettingsComponent: FileSettings,
};