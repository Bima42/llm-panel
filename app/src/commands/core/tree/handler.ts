import { wrapInFences } from '@/editor/nodes/collapsible/collapsible-node';

export interface PreparedTreeInsert {
    icon: string;
    metadata: string;
    content: string;
}

export async function prepareTreeInsert(
    worktree: string | undefined,
    fileExclusions: string[]
): Promise<PreparedTreeInsert> {
    if (!worktree || worktree.trim() === '' || worktree === '/no/worktree/selected') {
        throw new Error('No worktree defined. Please set a worktree in settings.');
    }

    const raw = await window.electronAPI.system.readTree(worktree, fileExclusions);
    const content = wrapInFences('txt', worktree, raw);
    return { icon: 'GitGraph', metadata: worktree, content };
}