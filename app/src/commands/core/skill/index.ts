import { Command } from '@/commands/types';
import { SkillDropdown } from './skill-dropdown';
import { SkillSettings } from './skill-settings';

export const skillCommand: Command = {
    type: 'core',
    name: 'skill',
    description: 'Insert a skill folder',
    icon: 'Library',
    DropdownComponent: SkillDropdown,
    SettingsComponent: SkillSettings,
};