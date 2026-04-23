import { useState, useEffect } from 'react';
import { FileTreeItem } from '@/types/TFileTree';

export function useFileTree(
    path: string | undefined | null,
    exclusions: string[]
): { tree: FileTreeItem[]; isLoading: boolean } {
    const [tree, setTree] = useState<FileTreeItem[]>([]);
    const [isLoading, setIsLoading] = useState(true);

    useEffect(() => {
        if (!path || path === '/no/worktree/selected') {
            setTree([]);
            setIsLoading(false);
            return;
        }

        let cancelled = false;
        setIsLoading(true);
        setTree([]);

        window.electronAPI.system.readFileTree(path, exclusions)
            .then((loaded) => {
                if (!cancelled) setTree(loaded);
            })
            .catch((err: unknown) => {
                if (!cancelled) console.error(`[useFileTree] Failed to load file tree from ${path}:`, err);
            })
            .finally(() => {
                if (!cancelled) setIsLoading(false);
            });

        return () => { cancelled = true; };
    }, [path, exclusions]);

    return { tree, isLoading };
}
