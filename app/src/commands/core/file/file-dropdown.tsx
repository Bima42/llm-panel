import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    $getNodeByKey,
    $getSelection,
    $isRangeSelection,
    KEY_DOWN_COMMAND,
    COMMAND_PRIORITY_HIGH,
} from 'lexical';
import { File, Folder } from 'lucide-react';
import { toast } from 'sonner';
import { CommandDropdownProps } from '@/commands/types';
import { FileTreeItem } from '@/types/TFileTree';
import { $createCollapsibleNode, $isCollapsibleNode } from '@/editor/nodes/collapsible/collapsible-node';
import { CommandItem } from '@/components/commands/command-item';
import { CommandList } from '@/components/commands/command-list';
import { highlightMatch } from '@/components/commands/highlight-match';
import { flattenFileTree, prepareFileInsert, streamFolderContents, countFilesInSections } from './handler';
import { filterFiles, getTopLevelItems } from './search';

export function FileDropdown({ query, editor, worktree, fileExclusions, onSubmit }: CommandDropdownProps) {
    const [tree, setTree] = useState<FileTreeItem[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [selectedIndex, setSelectedIndex] = useState(0);

    const selectedItemRef = useRef<HTMLDivElement | null>(null);

    useEffect(() => {
        if (!worktree || worktree === '/no/worktree/selected') {
            setIsLoading(false);
            return;
        }

        let cancelled = false;
        setIsLoading(true);
        setTree([]);

        window.electronAPI.system.readFileTree(worktree, fileExclusions)
            .then((loaded) => {
                if (!cancelled) setTree(loaded);
            })
            .catch((err: unknown) => {
                if (!cancelled) console.error('[FileDropdown] Failed to load file tree:', err);
            })
            .finally(() => {
                if (!cancelled) setIsLoading(false);
            });

        return () => { cancelled = true; };
    }, [worktree, fileExclusions]);

    const topLevel = useMemo(() => getTopLevelItems(tree), [tree]);
    const flatFiles = useMemo(() => flattenFileTree(tree), [tree]);

    const filtered = useMemo(() => {
        if (!query.trim()) return topLevel;
        return filterFiles(flatFiles, query);
    }, [topLevel, flatFiles, query]);

    useEffect(() => {
        setSelectedIndex(0);
    }, [query]);

    useEffect(() => {
        selectedItemRef.current?.scrollIntoView({ block: 'nearest' });
    }, [selectedIndex]);

    const handleSelect = useCallback(async (item: FileTreeItem) => {
        if (!worktree) return;

        const relativePath = item.path.replace(worktree, '').replace(/^\//, '');
        const icon = item.type === 'folder' ? 'Folder' : 'File';
        const label = item.type === 'folder' ? 'folder' : 'file';

        const capturedKey = await new Promise<string | null>((resolve) => {
            onSubmit(() => {
                const sel = $getSelection();
                if (!$isRangeSelection(sel)) {
                    resolve(null);
                    return;
                }
                const node = $createCollapsibleNode(icon, label, relativePath, '', true, [], 'loading');
                sel.insertNodes([node]);
                resolve(node.getKey());
            });
        });

        if (!capturedKey) return;

        try {
            if (item.type === 'file') {
                const prepared = await prepareFileInsert(item, worktree);
                editor.update(() => {
                    const node = $getNodeByKey(capturedKey);
                    if (!$isCollapsibleNode(node)) return;
                    node.setContent(prepared.content);
                    node.setMetadata(prepared.metadata);
                    node.setStatus('ready');
                });
            } else {
                editor.update(() => {
                    const node = $getNodeByKey(capturedKey);
                    if (!$isCollapsibleNode(node)) return;
                    node.setStatus('streaming');
                    node.setCollapsed(false);
                }, { tag: 'streaming' });

                for await (const entry of streamFolderContents(item, worktree)) {
                    editor.update(() => {
                        const node = $getNodeByKey(capturedKey);
                        if (!$isCollapsibleNode(node)) return;
                        node.appendStreamedEntry(
                            entry.icon, entry.label, entry.metadata,
                            entry.content, entry.children
                        );
                    }, { tag: 'streaming' });
                }

                editor.update(() => {
                    const node = $getNodeByKey(capturedKey);
                    if (!$isCollapsibleNode(node)) return;
                    const totalFiles = countFilesInSections(node.__childSections);
                    if (totalFiles === 0) {
                        node.remove();
                        return;
                    }
                    node.setMetadata(`${relativePath} (${totalFiles} file${totalFiles !== 1 ? 's' : ''})`);
                    node.setStatus('ready');
                    node.setCollapsed(true);
                });
            }
            toast.success(`Inserted ${relativePath}`);
        } catch (error) {
            editor.update(() => {
                const node = $getNodeByKey(capturedKey);
                if ($isCollapsibleNode(node)) node.remove();
            });
            toast.error(error instanceof Error ? error.message : 'Failed to insert file');
        }
    }, [editor, worktree, onSubmit]);

    const filteredRef = useRef(filtered);
    filteredRef.current = filtered;
    const selectedIndexRef = useRef(selectedIndex);
    selectedIndexRef.current = selectedIndex;
    const handleSelectRef = useRef(handleSelect);
    handleSelectRef.current = handleSelect;

    useEffect(() => {
        const unregister = editor.registerCommand(
            KEY_DOWN_COMMAND,
            (event: KeyboardEvent) => {
                if (event.key === 'ArrowDown') {
                    event.preventDefault();
                    setSelectedIndex((i) => Math.min(i + 1, filteredRef.current.length - 1));
                    return true;
                }
                if (event.key === 'ArrowUp') {
                    event.preventDefault();
                    setSelectedIndex((i) => Math.max(i - 1, 0));
                    return true;
                }
                if (event.key === 'Enter') {
                    event.preventDefault();
                    const item = filteredRef.current[selectedIndexRef.current];
                    if (item) handleSelectRef.current(item);
                    return true;
                }
                return false;
            },
            COMMAND_PRIORITY_HIGH
        );

        return () => { unregister(); };
    }, [editor]);

    return (
        <CommandList
            isLoading={isLoading}
            loadingMessage="Loading files…"
            isEmpty={filtered.length === 0}
            emptyMessage="No files found"
            maxHeight={280}
        >
            {filtered.map((item, i) => {
                const isSelected = selectedIndex === i;
                const FileIcon = item.type === 'folder' ? Folder : File;

                return (
                    <CommandItem
                        key={`${item.path}-${i}`}
                        ref={isSelected ? selectedItemRef : undefined}
                        isSelected={isSelected}
                        icon={<FileIcon size={12} />}
                        label={highlightMatch(item.name, query)}
                        description={item.displayPath ? highlightMatch(item.displayPath, query) : undefined}
                        onClick={() => handleSelect(item)}
                        onMouseEnter={() => setSelectedIndex(i)}
                    />
                );
            })}
        </CommandList>
    );
}