import { FileTreeItem } from '@/types/TFileTree';

export interface FzfResult {
    item: FileTreeItem;
    positions: Set<number>;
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

export function getTopLevelFiles(tree: FileTreeItem[]): FileTreeItem[] {
    return tree.map((item) => ({
        ...item,
        displayPath: item.name,
    }));
}

export function getTopLevelFolders(tree: FileTreeItem[]): FileTreeItem[] {
    return tree
        .filter((item) => item.type === 'folder')
        .map((item) => ({
            ...item,
            displayPath: item.name,
        }));
}

export function isExtensionBlocked(name: string, blocked: string[]): boolean {
    const dot = name.lastIndexOf('.');
    if (dot < 1) return false;
    return blocked.includes(name.slice(dot + 1).toLowerCase());
}