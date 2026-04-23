import { FileTreeItem } from '@/types/TFileTree';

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

interface SearchOptions {
    fields?: ('name' | 'path')[];
    maxResults?: number;
}

export function searchFiles(
    items: FileTreeItem[],
    query: string,
    options?: SearchOptions
): FileTreeItem[] {
    const { fields = ['name', 'path'], maxResults = 200 } = options ?? {};

    if (!query.trim()) return items.slice(0, maxResults);

    try {
        const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const regex = new RegExp(escaped, 'i');
        const results: FileTreeItem[] = [];

        for (const item of items) {
            const matchesName = fields.includes('name') && regex.test(item.name);
            const matchesPath = fields.includes('path') && regex.test(item.displayPath || item.path);

            if (matchesName || matchesPath) {
                results.push(item);
                if (results.length >= maxResults) break;
            }
        }

        return results;
    } catch {
        return items.slice(0, maxResults);
    }
}