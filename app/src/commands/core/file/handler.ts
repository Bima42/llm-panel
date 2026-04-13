import { FileTreeItem } from '@/types/TFileTree';
import { ChildSection } from '@/editor/nodes/collapsible-node';

export interface PreparedInsert {
    icon: string;
    label: string;
    metadata: string;
    content: string;
    childSections: ChildSection[];
}

export interface StreamedEntry {
    icon: string;
    label: string;
    metadata: string;
    content: string;
    children: ChildSection[];
}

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

function buildFencedContent(extension: string, relativePath: string, content: string): string {
    return `\`\`\`${extension} ${relativePath}\n${content.trimEnd()}\n\`\`\``;
}

interface FolderResult {
    content: string;
    childSections: ChildSection[];
}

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

        if (i < entries.length - 1) {
            content += '\n';
        }
    });

    return { content, childSections };
}

export function flattenFileTree(items: FileTreeItem[], basePath: string = ''): FileTreeItem[] {
    const flat: FileTreeItem[] = [];
    for (const item of items) {
        const displayPath = basePath ? `${basePath}/${item.name}` : item.name;
        flat.push({ ...item, displayPath });
        if (item.children) {
            flat.push(...flattenFileTree(item.children, displayPath));
        }
    }
    return flat;
}

export async function prepareFileInsert(
    item: FileTreeItem,
    worktree: string
): Promise<PreparedInsert> {
    if (!worktree || worktree.trim() === '' || worktree === '/no/worktree/selected') {
        throw new Error('No worktree defined. Please set a worktree in settings.');
    }

    const file = await window.electronAPI.system.readFileContent(item.path);
    const relativePath = item.path.replace(worktree, '').replace(/^\//, '');
    const dotParts = relativePath.split('.');
    const extension = dotParts.length > 1 ? dotParts.pop()! : 'txt';
    const content = buildFencedContent(extension, relativePath, file.content);
    return { icon: 'File', label: 'file', metadata: relativePath, content, childSections: [] };
}

export async function* streamFolderContents(
    item: FileTreeItem,
    worktree: string
): AsyncGenerator<StreamedEntry> {
    if (!item.children) return;

    for (const child of item.children) {
        const relativePath = child.path.replace(worktree, '').replace(/^\//, '');

        if (child.type === 'file') {
            try {
                const file = await window.electronAPI.system.readFileContent(child.path);
                const dotParts = relativePath.split('.');
                const extension = dotParts.length > 1 ? dotParts.pop()! : 'txt';
                const content = buildFencedContent(extension, relativePath, file.content);
                yield { icon: 'File', label: 'file', metadata: relativePath, content, children: [] };
            } catch {
                // skip unreadable files
            }
        } else if (child.type === 'folder') {
            const entries = await collectFolderContents(child, worktree);
            if (entries.length > 0) {
                const totalFiles = countFiles(entries);
                const { content, childSections } = buildFolderResult(entries);
                const metadata = `${relativePath} (${totalFiles} file${totalFiles !== 1 ? 's' : ''})`;
                yield { icon: 'Folder', label: 'folder', metadata, children: childSections, content };
            }
        }
    }
}

export function countFilesInSections(sections: ChildSection[]): number {
    return sections.reduce((n, s) => {
        if (s.children.length === 0) return n + 1;
        return n + countFilesInSections(s.children);
    }, 0);
}