import { Command } from '@/commands/types';
import { SkillDropdown } from './skill-dropdown';

export const skillCommand: Command = {
    type: 'core',
    name: 'skill',
    description: 'Insert a skill folder',
    icon: 'Library',
    DropdownComponent: SkillDropdown,
};