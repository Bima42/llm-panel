import {
    LexicalEditor,
    $getSelection,
    $isRangeSelection
} from 'lexical';
import { toast } from 'sonner';
import { FileTreeItem } from '@/types/TFileTree';
import { $createCollapsibleNode, ChildSection } from '@/editor/nodes/collapsible-node';

// ── Collected data structures (async phase only) ──────────────────────────────

interface CollectedFile {
    kind: 'file';
    relativePath: string;
    extension: string;
    content: string;
}

interface CollectedFolder {
    kind: 'folder';
    relativePath: string;
    totalFiles: number;
    children: CollectedEntry[];
}

type CollectedEntry = CollectedFile | CollectedFolder;

// ── Async phase ───────────────────────────────────────────────────────────────

async function collectFolderContents(item: FileTreeItem, worktree: string): Promise<CollectedEntry[]> {
    const entries: CollectedEntry[] = [];
    if (!item.children) return entries;

    for (const child of item.children) {
        const relativePath = child.path.replace(worktree, '').replace(/^\//, '');
        if (child.type === 'file') {
            try {
                const file = await window.electronAPI.system.readFileContent(child.path);
                const dotParts = relativePath.split('.');
                const extension = dotParts.length > 1 ? dotParts.pop()! : 'txt';
                entries.push({ kind: 'file', relativePath, extension, content: file.content });
            } catch (error) {
                console.warn(`[collectFolderContents] Skipping: ${relativePath}`, error);
            }
        } else if (child.type === 'folder') {
            const subEntries = await collectFolderContents(child, worktree);
            if (subEntries.length > 0) {
                entries.push({ kind: 'folder', relativePath, totalFiles: countFiles(subEntries), children: subEntries });
            }
        }
    }
    return entries;
}

function countFiles(entries: CollectedEntry[]): number {
    return entries.reduce((n, e) => n + (e.kind === 'file' ? 1 : e.totalFiles), 0);
}

// ── Sync phase ────────────────────────────────────────────────────────────────

function buildFencedContent(extension: string, relativePath: string, content: string): string {
    return `\`\`\`${extension} ${relativePath}\n${content.trimEnd()}\n\`\`\``;
}

interface FolderResult {
    content: string;
    childSections: ChildSection[];
}

/**
 * Recursively builds the fenced markdown content string and relative-offset
 * childSections for a folder node.
 */
function buildFolderResult(entries: CollectedEntry[]): FolderResult {
    let content = '';
    const childSections: ChildSection[] = [];

    entries.forEach((entry, i) => {
        const start = content.length;

        if (entry.kind === 'file') {
            const fenced = buildFencedContent(entry.extension, entry.relativePath, entry.content);
            content += fenced;
            childSections.push({
                icon: 'File',
                label: 'file',
                metadata: entry.relativePath,
                start,
                end: content.length,
                collapsed: true,
                children: []
            });
        } else {
            const sub = buildFolderResult(entry.children);
            content += sub.content;
            const label = `${entry.relativePath} (${entry.totalFiles} file${entry.totalFiles !== 1 ? 's' : ''})`;
            childSections.push({
                icon: 'Folder',
                label: 'folder',
                metadata: label,
                start,
                end: content.length,
                collapsed: true,
                children: sub.childSections
            });
        }

        // Separator between siblings (not after the last one)
        if (i < entries.length - 1) {
            content += '\n';
        }
    });

    return { content, childSections };
}

// ── Main handler ──────────────────────────────────────────────────────────────

export async function handleFileSelect(
    editor: LexicalEditor,
    item: FileTreeItem,
    worktree: string,
    onClose: () => void
): Promise<void> {
    try {
        if (!worktree || worktree.trim() === '' || worktree === '/no/worktree/selected') {
            toast.error('No worktree defined. Please set a worktree in settings.');
            return;
        }

        if (item.type === 'file') {
            const file = await window.electronAPI.system.readFileContent(item.path);
            const relativePath = item.path.replace(worktree, '').replace(/^\//, '');
            const dotParts = relativePath.split('.');
            const extension = dotParts.length > 1 ? dotParts.pop()! : 'txt';
            const fenced = buildFencedContent(extension, relativePath, file.content);

            editor.update(() => {
                const selection = $getSelection();
                if (!$isRangeSelection(selection)) return;
                selection.insertNodes([
                    $createCollapsibleNode('File', 'file', relativePath, fenced, true, [])
                ]);
            });

            toast.success(`Inserted ${relativePath}`);

        } else if (item.type === 'folder') {
            const folderRelativePath = item.path.replace(worktree, '').replace(/^\//, '');
            const entries = await collectFolderContents(item, worktree);

            if (entries.length === 0) {
                toast.warning(`Folder "${folderRelativePath}" is empty or contains no readable files.`);
                return;
            }

            const totalFiles = countFiles(entries);
            const { content, childSections } = buildFolderResult(entries);
            const label = `${folderRelativePath} (${totalFiles} file${totalFiles !== 1 ? 's' : ''})`;

            editor.update(() => {
                const selection = $getSelection();
                if (!$isRangeSelection(selection)) return;
                selection.insertNodes([
                    $createCollapsibleNode('Folder', 'folder', label, content, true, childSections)
                ]);
            });

            toast.success(`Inserted folder ${folderRelativePath} (${totalFiles} files)`);
        }

        onClose();

    } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Failed to insert file';
        console.error('[handleFileSelect]', error);
        toast.error(msg);
    }
}