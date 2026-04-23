import { useMemo, useCallback } from 'react';
import { Folder } from 'lucide-react';
import { toast } from 'sonner';
import { CommandDropdownProps } from '@/commands/types';
import { FileTreeItem } from '@/types/TFileTree';
import { CommandList } from '@/commands/components/command-list';
import { CommandItem } from '@/commands/components/command-item';
import { highlightMatch } from '@/commands/components/highlight-match';
import { useFileTree } from '@/commands/lib/use-file-tree';
import { useDropdownNav } from '@/commands/lib/use-dropdown-nav';
import { insertFolderNode } from '@/commands/lib/insert-nodes';
import { getTopLevelFolders, searchFiles } from '@/commands/lib/file-search';
import { useSettingsStore } from '@/providers/store-provider';

const EMPTY_EXCLUSIONS: string[] = [];

export function SkillDropdown({ query, editor, onSubmit }: CommandDropdownProps) {
    const skillsPath = useSettingsStore((state) => state.settings?.skillsPath);

    const { tree: rawTree, isLoading } = useFileTree(skillsPath, EMPTY_EXCLUSIONS);
    const tree = useMemo(() => rawTree.filter((i) => i.type === 'folder'), [rawTree]);

    const items = useMemo(() => {
        if (!query.trim()) return getTopLevelFolders(tree);
        return searchFiles(getTopLevelFolders(tree), query, { fields: ['name'] });
    }, [tree, query]);

    const handleSelect = useCallback(async (item: FileTreeItem) => {
        if (!skillsPath) return;
        try {
            await insertFolderNode(editor, onSubmit, item, skillsPath, { icon: 'Library', label: 'skill' });
        } catch (error) {
            toast.error(error instanceof Error ? error.message : 'Failed to insert skill');
        }
    }, [editor, skillsPath, onSubmit]);

    const { selectedIndex, setSelectedIndex, selectedItemRef } = useDropdownNav(editor, items, handleSelect, query);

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
            isEmpty={items.length === 0}
            emptyMessage="No skills found"
            maxHeight={280}
        >
            {items.map((item, i) => (
                <CommandItem
                    key={item.path}
                    ref={i === selectedIndex ? selectedItemRef : undefined}
                    isSelected={i === selectedIndex}
                    icon={<Folder size={12} />}
                    label={highlightMatch(item.name, query)}
                    onClick={() => handleSelect(item)}
                    onMouseEnter={() => setSelectedIndex(i)}
                />
            ))}
        </CommandList>
    );
}
