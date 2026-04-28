import { useState } from 'react';
import { Check, Star } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
    Command,
    CommandEmpty,
    CommandGroup,
    CommandInput,
    CommandItem,
    CommandList,
    CommandSeparator,
} from '@/components/ui/command';
import { Badge } from '@/components/ui/badge';
import { useChatStore, useSettingsStore } from '@/providers/store-provider';
import { Model } from '@/types/TModel';
import { cn } from '@/lib/utils';

interface ModelRowProps {
    model: Model;
    prefix: 'fav' | 'all';
    isSelected: boolean;
    isFavorite: boolean;
    onSelect: (id: string) => void;
    onToggleFavorite: (id: string) => void;
}

const ModelRow = ({
    model,
    prefix,
    isSelected,
    isFavorite,
    onSelect,
    onToggleFavorite,
}: ModelRowProps) => (
    <CommandItem
        value={`${prefix}-${model.id}`}
        keywords={[model.name]}
        onSelect={() => onSelect(model.id)}
        className="group flex items-center justify-between gap-2 py-2 rounded-sm"
    >
        <div className="flex items-center gap-2 min-w-0">
            <span className="truncate text-xs">{model.name}</span>
            {model.source === 'custom' && (
                <Badge variant="secondary" className="text-[8px] px-1 rounded">
                    custom
                </Badge>
            )}
        </div>
        <div className="flex items-center gap-2 shrink-0">
            <div
                role="button"
                tabIndex={-1}
                onPointerDown={(e) => {
                    e.stopPropagation();
                    e.preventDefault();
                    onToggleFavorite(model.id);
                }}
                className={cn(
                    'p-0.5 rounded cursor-pointer transition-colors',
                    'opacity-0 group-hover:opacity-100 group-data-[selected=true]:opacity-100',
                    isFavorite
                        ? 'text-blue-500 hover:text-blue-400'
                        : 'text-muted-foreground hover:text-foreground'
                )}
            >
                <Star className={cn('!h-3.5 !w-3.5', isFavorite && 'fill-blue-500')} />
            </div>
            <Check
                className={cn(
                    '!h-3.5 !w-3.5 transition-opacity',
                    isSelected ? 'opacity-100 text-blue-500' : 'opacity-0'
                )}
            />
        </div>
    </CommandItem>
);

interface ModelSelectorDropdownProps {
    children: React.ReactNode;
    disabled?: boolean;
}

export const ModelSelectorDropdown = ({ children, disabled }: ModelSelectorDropdownProps) => {
    const [open, setOpen] = useState(false);
    const { models, isLoadingModels, modelsError, setLLMModel, getModel } = useChatStore((s) => s);
    const { settings, toggleFavoriteModel } = useSettingsStore((s) => s);

    const activeModel = getModel();
    const favoriteIds = settings?.favoriteModelIds ?? [];
    const customModels = settings?.customModels ?? [];

    const allModels: Model[] = [...customModels, ...models];

    const favorites = favoriteIds
        .map((id) => allModels.find((m) => m.id === id))
        .filter((m): m is Model => !!m);

    const handleSelect = (modelId: string) => {
        setLLMModel(modelId);
        setOpen(false);
    };

    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild disabled={disabled}>
                {children}
            </PopoverTrigger>
            <PopoverContent
                align="end"
                className={cn(
                    'w-96 p-0 gap-0 rounded-md',
                    'bg-card text-foreground',
                    'border border-border shadow-xl ring-0'
                )}
            >
                <Command
                    className={cn(
                        'bg-transparent',
                        '[&_[cmdk-input-wrapper]]:border-b-border',
                        '[&_[cmdk-group-heading]]:text-[10px] [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:text-muted-foreground [&_[cmdk-group-heading]]:font-medium'
                    )}
                >
                    <CommandInput placeholder="Search model..." />
                    <CommandList className="max-h-[400px] p-1">
                        {isLoadingModels && (
                            <div className="py-6 text-center text-xs text-muted-foreground">
                                Loading models...
                            </div>
                        )}
                        {modelsError && (
                            <div className="py-6 px-4 text-center text-xs text-destructive">
                                {modelsError}
                            </div>
                        )}
                        {!isLoadingModels && !modelsError && (
                            <>
                                <CommandEmpty>No model found.</CommandEmpty>
                                {favorites.length > 0 && (
                                    <>
                                        <CommandGroup heading="Favorites">
                                            {favorites.map((m) => (
                                                <ModelRow
                                                    key={`fav-${m.id}`}
                                                    model={m}
                                                    prefix="fav"
                                                    isSelected={m.id === activeModel?.id}
                                                    isFavorite
                                                    onSelect={handleSelect}
                                                    onToggleFavorite={toggleFavoriteModel}
                                                />
                                            ))}
                                        </CommandGroup>
                                        <CommandSeparator className="my-1" />
                                    </>
                                )}
                                <CommandGroup>
                                    {allModels.map((m) => (
                                        <ModelRow
                                            key={m.id}
                                            model={m}
                                            prefix="all"
                                            isSelected={m.id === activeModel?.id}
                                            isFavorite={favoriteIds.includes(m.id)}
                                            onSelect={handleSelect}
                                            onToggleFavorite={toggleFavoriteModel}
                                        />
                                    ))}
                                </CommandGroup>
                            </>
                        )}
                    </CommandList>
                </Command>
            </PopoverContent>
        </Popover>
    );
};