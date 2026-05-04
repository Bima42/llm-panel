import { CommandEntry } from '@/commands/types';
import { getIconComponent } from '@/components/ui/icon-mapper';
import { CommandBadge } from './command-badge';
import { FileExclusionsSet } from '../file-ignore';
import { cn } from '@/lib/utils';

interface CommandsHomeProps {
    commands: CommandEntry[];
    isLoading: boolean;
    onSelect: (name: string) => void;
}

export function CommandsHome({ commands, isLoading, onSelect }: CommandsHomeProps) {
    return (
        <>
            <FileExclusionsSet />

            <section>
                <h2 className="text-base font-semibold text-foreground mb-1">Commands</h2>
                <p className="text-sm text-muted-foreground mb-3">
                    Registered commands available in the editor. Click to configure.
                </p>

                {isLoading ? (
                    <div className="grid grid-cols-2 gap-2">
                        {Array.from({ length: 4 }).map((_, i) => (
                            <div key={i} className="h-20 rounded-md bg-muted animate-pulse" />
                        ))}
                    </div>
                ) : (
                    <div className="grid grid-cols-2 gap-2">
                        {commands.map((command) => (
                            <button
                                key={command.name}
                                onClick={() => onSelect(command.name)}
                                className={cn(
                                    'flex flex-col gap-1.5 px-3 py-2.5 rounded-md border border-border',
                                    'bg-muted/40 hover:bg-muted/60 transition-colors text-left w-full'
                                )}
                            >
                                <div className="flex items-center gap-2">
                                    <span className="text-muted-foreground flex-shrink-0">
                                        {getIconComponent(command.icon, 14)}
                                    </span>
                                    <span className="text-sm font-medium text-foreground">
                                        /{command.name}
                                    </span>
                                    <span className="ml-auto shrink-0">
                                        <CommandBadge type={command.type} />
                                    </span>
                                </div>
                                <p className="text-xs text-muted-foreground truncate">
                                    {command.description}
                                </p>
                            </button>
                        ))}
                    </div>
                )}
            </section>
        </>
    );
}