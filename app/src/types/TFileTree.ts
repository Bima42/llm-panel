export interface FileTreeItem {
  name: string;
  path: string;
  type: "file" | "folder";
  displayPath?: string;
  children?: FileTreeItem[];
}

export interface FileContent {
  path: string;
  name: string;
  extension: string;
  content: string;
  converted?: boolean;
}