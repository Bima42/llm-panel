import { FileTreeItem } from '@/types/TFileTree';

export function getTopLevelItems(tree: FileTreeItem[]): FileTreeItem[] {
    return tree.map((item) => ({
        ...item,
        displayPath: item.name,
    }));
}

export function filterFiles(
    files: FileTreeItem[],
    query: string,
    maxResults = 200
): FileTreeItem[] {
    if (!query.trim()) return files.slice(0, maxResults);

    try {
        const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const regex = new RegExp(escaped, 'i');
        const results: FileTreeItem[] = [];

        for (const item of files) {
            if (regex.test(item.name) || regex.test(item.displayPath || item.path)) {
                results.push(item);
                if (results.length >= maxResults) break;
            }
        }

        return results;
    } catch {
        return files.slice(0, maxResults);
    }
}