import { useMemo, useCallback } from 'react';
import { Folder } from 'lucide-react';
import { toast } from 'sonner';
import { CommandDropdownProps } from '@/commands/types';
import { FzfResult } from '@/commands/lib/file-search';
import { CommandList } from '@/commands/components/command-list';
import { CommandItem } from '@/commands/components/command-item';
import { highlightPositions } from '@/commands/components/highlight-match';
import { useFileTree } from '@/commands/lib/use-file-tree';
import { useDropdownNav } from '@/commands/lib/use-dropdown-nav';
import { useFzfSearch } from '@/commands/lib/use-fzf-search';
import { insertFolderNode } from '@/commands/lib/insert-nodes';
import { getTopLevelFolders } from '@/commands/lib/file-search';
import { useSettingsStore } from '@/providers/store-provider';

const EMPTY_EXCLUSIONS: string[] = [];
const NAME_SELECTOR = (i: { name: string }) => i.name;

export function SkillDropdown({ query, editor, onSubmit }: CommandDropdownProps) {
    const skillsPath = useSettingsStore((state) => state.settings?.skillsPath);

    const { tree: rawTree, isLoading } = useFileTree(skillsPath, EMPTY_EXCLUSIONS);
    const folders = useMemo(() => getTopLevelFolders(rawTree), [rawTree]);

    const fzfResults = useFzfSearch(folders, query, NAME_SELECTOR);

    const results = useMemo(() => {
        if (!query.trim()) {
            return folders.map(item => ({ item, positions: new Set<number>() }));
        }
        return fzfResults;
    }, [folders, query, fzfResults]);

    const handleSelect = useCallback(async (result: FzfResult) => {
        if (!skillsPath) return;
        try {
            await insertFolderNode(editor, onSubmit, result.item, skillsPath, { icon: 'Library', label: 'skill' });
        } catch (error) {
            toast.error(error instanceof Error ? error.message : 'Failed to insert skill');
        }
    }, [editor, skillsPath, onSubmit]);

    const { selectedIndex, setSelectedIndex, selectedItemRef } = useDropdownNav(editor, results, handleSelect, query);

    if (!skillsPath) {
        return (
            <div className="px-2 py-3 text-xs text-muted-foreground">
                No skills path configured. Set it in Settings.
            </div>
        );
    }

    return (
        <CommandList
            isLoading={isLoading}
            loadingMessage="Loading skills…"
            isEmpty={results.length === 0}
            emptyMessage="No skills found"
            maxHeight={280}
        >
            {results.map((result, i) => (
                <CommandItem
                    key={result.item.path}
                    ref={i === selectedIndex ? selectedItemRef : undefined}
                    isSelected={i === selectedIndex}
                    icon={<Folder size={12} />}
                    label={highlightPositions(result.item.name, result.positions)}
                    onClick={() => handleSelect(result)}
                    onMouseEnter={() => setSelectedIndex(i)}
                />
            ))}
        </CommandList>
    );
}