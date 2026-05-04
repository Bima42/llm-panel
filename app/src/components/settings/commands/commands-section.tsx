import { useState, useEffect } from 'react';
import { CommandEntry } from '@/commands/types';
import { CORE_COMMANDS } from '@/commands/core-commands';
import { CommandsHome } from './commands-home';
import { CommandDetail } from './command-detail';

export function CommandsSection() {
    const [commands, setCommands] = useState<CommandEntry[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [selectedCommand, setSelectedCommand] = useState<string | null>(null);

    useEffect(() => {
        const core: CommandEntry[] = CORE_COMMANDS.map((cmd) => ({
            type: 'core',
            name: cmd.name,
            description: cmd.description,
            icon: cmd.icon,
            SettingsComponent: cmd.SettingsComponent,
        }));

        window.electronAPI.commands.getRegistry()
            .then((backend) => {
                const custom: CommandEntry[] = backend
                    .filter((c) => c.type === 'custom')
                    .map((c) => ({
                        type: 'custom',
                        name: c.name,
                        description: c.description,
                        icon: c.icon,
                        manifest: c.manifest,
                    }));
                setCommands([...core, ...custom]);
            })
            .catch(() => setCommands(core))
            .finally(() => setIsLoading(false));
    }, []);

    const command = commands.find((c) => c.name === selectedCommand) ?? null;

    if (selectedCommand && command) {
        return <CommandDetail command={command} onBack={() => setSelectedCommand(null)} />;
    }

    return <CommandsHome commands={commands} isLoading={isLoading} onSelect={setSelectedCommand} />;
}