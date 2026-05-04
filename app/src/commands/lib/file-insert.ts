import { FileTreeItem } from '@/types/TFileTree';
import { ChildSection, wrapInFences } from '@/editor/nodes/collapsible/collapsible-node';
import { isExtensionBlocked } from './file-search';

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

interface FolderResult {
    content: string;
    childSections: ChildSection[];
}

function countFiles(entries: CollectedEntry[]): number {
    return entries.reduce((n, e) => n + (e.kind === 'file' ? 1 : e.totalFiles), 0);
}

async function collectFolderContents(
    item: FileTreeItem,
    worktree: string,
    blockedExtensions: string[]
): Promise<CollectedEntry[]> {
    const entries: CollectedEntry[] = [];
    if (!item.children) return entries;

    for (const child of item.children) {
        const relativePath = child.path.replace(worktree, '').replace(/^\//, '');

        if (child.type === 'file') {
            if (isExtensionBlocked(child.name, blockedExtensions)) continue;
            try {
                const file = await window.electronAPI.system.readFileContent(child.path);
                const dotParts = relativePath.split('.');
                const extension = dotParts.length > 1 ? dotParts.pop()! : 'txt';
                entries.push({ kind: 'file', relativePath, extension, content: file.content });
            } catch (error) {
                console.warn(`Skipping unreadable file: ${relativePath}`, error);
            }
        } else if (child.type === 'folder') {
            const subEntries = await collectFolderContents(child, worktree, blockedExtensions);
            if (subEntries.length > 0) {
                entries.push({ kind: 'folder', relativePath, totalFiles: countFiles(subEntries), children: subEntries });
            }
        }
    }
    return entries;
}

function buildFolderResult(entries: CollectedEntry[]): FolderResult {
    let content = '';
    const childSections: ChildSection[] = [];

    entries.forEach((entry, i) => {
        const start = content.length;

        if (entry.kind === 'file') {
            const fenced = wrapInFences(entry.extension, entry.relativePath, entry.content);
            content += fenced;
            childSections.push({
                icon: 'File',
                label: 'file',
                metadata: entry.relativePath,
                start,
                end: content.length,
                collapsed: true,
                children: [],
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
                children: sub.childSections,
            });
        }

        if (i < entries.length - 1) {
            content += '\n';
        }
    });

    return { content, childSections };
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
    const content = wrapInFences(extension, relativePath, file.content);
    return { icon: 'File', label: 'file', metadata: relativePath, content, childSections: [] };
}

export async function* streamFolderContents(
    item: FileTreeItem,
    worktree: string,
    blockedExtensions: string[]
): AsyncGenerator<StreamedEntry> {
    if (!item.children) return;

    for (const child of item.children) {
        const relativePath = child.path.replace(worktree, '').replace(/^\//, '');

        if (child.type === 'file') {
            if (isExtensionBlocked(child.name, blockedExtensions)) continue;
            try {
                const file = await window.electronAPI.system.readFileContent(child.path);
                const dotParts = relativePath.split('.');
                const extension = dotParts.length > 1 ? dotParts.pop()! : 'txt';
                const content = wrapInFences(extension, relativePath, file.content);
                yield { icon: 'File', label: 'file', metadata: relativePath, content, children: [] };
            } catch {
            }
        } else if (child.type === 'folder') {
            const entries = await collectFolderContents(child, worktree, blockedExtensions);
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