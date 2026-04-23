export interface FileContent {
    path: string;
    name: string;
    extension: string;
    content: string;
}

export interface FileTreeItem {
    name: string;
    path: string;
    type: 'file' | 'folder';
    children?: FileTreeItem[];
    displayPath?: string;
}