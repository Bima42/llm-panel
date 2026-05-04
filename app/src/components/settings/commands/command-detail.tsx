import { ArrowLeft } from 'lucide-react';
import { CommandEntry } from '@/commands/types';
import { getIconComponent } from '@/components/ui/icon-mapper';
import { CommandBadge } from './command-badge';
import { CommandCoreDetail } from './command-core-detail';
import { CommandCustomDetail } from './command-custom-detail';

interface CommandDetailProps {
    command: CommandEntry;
    onBack: () => void;
}

export function CommandDetail({ command, onBack }: CommandDetailProps) {
    return (
        <div className="space-y-6">
            <button
                onClick={onBack}
                className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors"
            >
                <ArrowLeft className="h-4 w-4" />
                Commands
            </button>

            <div>
                <div className="flex items-center gap-2">
                    <span className="text-muted-foreground">
                        {getIconComponent(command.icon, 16)}
                    </span>
                    <h2 className="text-base font-semibold text-foreground">/{command.name}</h2>
                    <CommandBadge type={command.type} />
                </div>
                <p className="text-sm text-muted-foreground mt-1">{command.description}</p>
            </div>

            {command.type === 'custom' && command.manifest
                ? <CommandCustomDetail manifest={command.manifest} />
                : <CommandCoreDetail SettingsComponent={command.SettingsComponent} />
            }
        </div>
    );
}