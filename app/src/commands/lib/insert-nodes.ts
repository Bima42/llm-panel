import { $getNodeByKey, $getSelection, $isRangeSelection, LexicalEditor } from 'lexical';
import { FileTreeItem } from '@/types/TFileTree';
import { $createCollapsibleNode, $isCollapsibleNode } from '@/editor/nodes/collapsible/collapsible-node';
import { prepareFileInsert, streamFolderContents, countFilesInSections } from './file-insert';

export async function captureNodeKey(
    onSubmit: (insertFn: () => void) => void,
    icon: string,
    label: string,
    metadata: string
): Promise<string | null> {
    return new Promise<string | null>((resolve) => {
        onSubmit(() => {
            const sel = $getSelection();
            if (!$isRangeSelection(sel)) {
                resolve(null);
                return;
            }
            const node = $createCollapsibleNode(icon, label, metadata, '', true, [], 'loading');
            sel.insertNodes([node]);
            resolve(node.getKey());
        });
    });
}

export async function insertFileNode(
    editor: LexicalEditor,
    onSubmit: (insertFn: () => void) => void,
    item: FileTreeItem,
    basePath: string
): Promise<void> {
    const relativePath = item.path.replace(basePath, '').replace(/^\//, '');
    const capturedKey = await captureNodeKey(onSubmit, 'File', 'file', relativePath);
    if (!capturedKey) return;

    try {
        const prepared = await prepareFileInsert(item, basePath);
        editor.update(() => {
            const node = $getNodeByKey(capturedKey);
            if (!$isCollapsibleNode(node)) return;
            node.setContent(prepared.content);
            node.setMetadata(prepared.metadata);
            node.setStatus('ready');
        });
    } catch {
        editor.update(() => {
            const node = $getNodeByKey(capturedKey);
            if ($isCollapsibleNode(node)) node.remove();
        });
        throw new Error(`Failed to insert file: ${relativePath}`);
    }
}

export interface FolderNodeOptions {
    icon: string;
    label: string;
}

export async function insertFolderNode(
    editor: LexicalEditor,
    onSubmit: (insertFn: () => void) => void,
    item: FileTreeItem,
    basePath: string,
    options: FolderNodeOptions,
    blockedExtensions: string[] = []
): Promise<void> {
    const relativePath = item.path.replace(basePath, '').replace(/^\//, '');
    const capturedKey = await captureNodeKey(onSubmit, options.icon, options.label, relativePath);
    if (!capturedKey) return;

    try {
        editor.update(() => {
            const node = $getNodeByKey(capturedKey);
            if (!$isCollapsibleNode(node)) return;
            node.setStatus('streaming');
            node.setCollapsed(false);
        }, { tag: 'streaming' });

        for await (const entry of streamFolderContents(item, basePath, blockedExtensions)) {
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
    } catch {
        editor.update(() => {
            const node = $getNodeByKey(capturedKey);
            if ($isCollapsibleNode(node)) node.remove();
        });
        throw new Error(`Failed to insert folder: ${relativePath}`);
    }
}