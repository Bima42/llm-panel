import { useCallback, useEffect, useRef } from 'react';
import { $getNodeByKey, $getSelection, $isRangeSelection, KEY_DOWN_COMMAND, COMMAND_PRIORITY_HIGH } from 'lexical';
import { toast } from 'sonner';
import { CommandDropdownProps } from '@/commands/types';
import { $createCollapsibleNode, $isCollapsibleNode } from '@/editor/nodes/collapsible/collapsible-node';
import { prepareTreeInsert } from './handler';

export function TreeDropdown({ editor, worktree, fileExclusions, onSubmit }: CommandDropdownProps) {
    const isLoadingRef = useRef(false);
    const worktreeRef = useRef(worktree);
    const fileExclusionsRef = useRef(fileExclusions);
    worktreeRef.current = worktree;
    fileExclusionsRef.current = fileExclusions;

    const handleInsert = useCallback(async () => {
        if (isLoadingRef.current) return;
        isLoadingRef.current = true;

        const capturedKey = await new Promise<string | null>((resolve) => {
            onSubmit(() => {
                const sel = $getSelection();
                if (!$isRangeSelection(sel)) {
                    resolve(null);
                    return;
                }
                const node = $createCollapsibleNode(
                    'GitGraph', 'tree', worktreeRef.current || '', '', true, [], 'loading'
                );
                sel.insertNodes([node]);
                resolve(node.getKey());
            });
        });

        if (!capturedKey) {
            isLoadingRef.current = false;
            return;
        }

        try {
            const prepared = await prepareTreeInsert(worktreeRef.current, fileExclusionsRef.current);
            editor.update(() => {
                const node = $getNodeByKey(capturedKey);
                if (!$isCollapsibleNode(node)) return;
                node.setContent(prepared.content);
                node.setMetadata(prepared.metadata);
                node.setStatus('ready');
            });
            toast.success('Tree structure inserted');
        } catch (error: unknown) {
            editor.update(() => {
                const node = $getNodeByKey(capturedKey);
                if ($isCollapsibleNode(node)) node.remove();
            });

            const msg = error instanceof Error ? error.message : String(error);
            if (msg.includes('ENOENT') || msg.includes('command not found')) {
                toast.error('Failed to generate tree. Ensure the "tree" command is installed.', { duration: 5000 });
            } else if (msg.includes('EACCES')) {
                toast.error('Permission denied while reading the worktree.', { duration: 5000 });
            } else {
                toast.error(msg || 'Failed to generate tree structure', { duration: 5000 });
            }
        } finally {
            isLoadingRef.current = false;
        }
    }, [editor, onSubmit]);

    const handleInsertRef = useRef(handleInsert);
    handleInsertRef.current = handleInsert;

    useEffect(() => {
        const unregister = editor.registerCommand(
            KEY_DOWN_COMMAND,
            (event: KeyboardEvent) => {
                if (event.key === 'Enter') {
                    event.preventDefault();
                    handleInsertRef.current();
                    return true;
                }
                return false;
            },
            COMMAND_PRIORITY_HIGH
        );

        return () => { unregister(); };
    }, [editor]);

    if (!worktree || worktree === '/no/worktree/selected') {
        return (
            <div className="px-2 py-3 text-xs text-muted-foreground">
                No worktree selected. Set a worktree in settings.
            </div>
        );
    }

    return (
        <div className="flex items-center justify-between gap-4 px-2 py-2">
            <span className="text-xs text-muted-foreground truncate min-w-0">
                {worktree}
            </span>
            <span className="text-xs text-muted-foreground flex-shrink-0">
                Press Enter to insert
            </span>
        </div>
    );
}