/**
 * Represents an item in the file tree (file or folder).
 * Used by the File Picker modal.
 */
export interface FileTreeItem {
    name: string;
    path: string;
    type: 'file' | 'folder';
    children?: FileTreeItem[];
    displayPath?: string;  // Used for search/display (e.g., "src/components/Button.tsx")
}