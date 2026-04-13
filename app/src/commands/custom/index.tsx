import { Command, CommandDropdownProps } from '@/commands/types';
import { CommandManifest } from '@/types/TCommand';
import { CustomDropdown } from './custom-dropdown';

export function createCustomCommand(manifest: CommandManifest): Command {
    return {
        type: 'custom',
        name: manifest.name,
        description: manifest.description,
        icon: manifest.icon,
        DropdownComponent: (props: CommandDropdownProps) => (
            <CustomDropdown {...props} manifest={manifest} />
        ),
    };
}