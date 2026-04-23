import { useCallback, useMemo } from 'react';
import { File, Folder } from 'lucide-react';
import { toast } from 'sonner';
import { CommandDropdownProps } from '@/commands/types';
import { FileTreeItem } from '@/types/TFileTree';
import { CommandList } from '@/commands/components/command-list';
import { CommandItem } from '@/commands/components/command-item';
import { highlightMatch } from '@/commands/components/highlight-match';
import { useFileTree } from '@/commands/lib/use-file-tree';
import { useDropdownNav } from '@/commands/lib/use-dropdown-nav';
import { insertFileNode, insertFolderNode } from '@/commands/lib/insert-nodes';
import { flattenFileTree, getTopLevelFiles, searchFiles } from '@/commands/lib/file-search';

export function FileDropdown({ query, editor, worktree, fileExclusions, onSubmit }: CommandDropdownProps) {
    const { tree, isLoading } = useFileTree(worktree, fileExclusions);

    const items = useMemo(() => {
        if (!query.trim()) return getTopLevelFiles(tree);
        return searchFiles(flattenFileTree(tree), query, { fields: ['name', 'path'] });
    }, [tree, query]);

    const handleSelect = useCallback(async (item: FileTreeItem) => {
        if (!worktree) return;
        try {
            if (item.type === 'file') await insertFileNode(editor, onSubmit, item, worktree);
            else await insertFolderNode(editor, onSubmit, item, worktree, { icon: 'Folder', label: 'folder' });
        } catch (error) {
            toast.error(error instanceof Error ? error.message : 'Failed to insert');
        }
    }, [editor, worktree, onSubmit]);

    const { selectedIndex, setSelectedIndex, selectedItemRef } = useDropdownNav(editor, items, handleSelect, query);

    if (!worktree || worktree === '/no/worktree/selected') {
        return (
            <div className="px-2 py-3 text-xs text-muted-foreground">
                No worktree selected. Set a worktree in settings.
            </div>
        );
    }

    return (
        <CommandList
            isLoading={isLoading}
            loadingMessage="Loading files…"
            isEmpty={items.length === 0}
            emptyMessage="No files found"
            maxHeight={280}
        >
            {items.map((item, i) => (
                <CommandItem
                    key={item.path}
                    ref={i === selectedIndex ? selectedItemRef : undefined}
                    isSelected={i === selectedIndex}
                    icon={item.type === 'folder' ? <Folder size={12} /> : <File size={12} />}
                    label={highlightMatch(item.name, query)}
                    description={item.displayPath ? highlightMatch(item.displayPath, query) : undefined}
                    onClick={() => handleSelect(item)}
                    onMouseEnter={() => setSelectedIndex(i)}
                />
            ))}
        </CommandList>
    );
}