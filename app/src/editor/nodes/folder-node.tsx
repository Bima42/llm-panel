import {
    ElementNode,
    NodeKey,
    LexicalNode,
    SerializedElementNode,
    Spread,
    EditorConfig,
    DOMExportOutput,
    LexicalEditor
} from 'lexical';
import { renderToStaticMarkup } from 'react-dom/server';
import { ChevronRight, Folder as FolderIcon } from 'lucide-react';

export type SerializedFolderContentNode = Spread<
    {
        folderPath: string;
        folderName: string;
    },
    SerializedElementNode
>;

export class FolderContentNode extends ElementNode {
    __folderPath: string;
    __folderName: string;
    __collapsed: boolean = false;

    static getType(): string {
        return 'folder-content';
    }

    static clone(node: FolderContentNode): FolderContentNode {
        const clone = new FolderContentNode(node.__folderPath, node.__folderName, node.__key);
        clone.__collapsed = node.__collapsed;
        return clone;
    }

    constructor(folderPath: string, folderName: string, key?: NodeKey) {
        super(key);
        this.__folderPath = folderPath;
        this.__folderName = folderName;
    }

    createDOM(config: EditorConfig, editor: LexicalEditor): HTMLElement {
        const container = document.createElement('div');
        container.className = 'folder-content-node relative my-2 border-l-2 border-muted transition-colors';

        // 1. Toggle Button
        const toggleBtn = document.createElement('div');
        toggleBtn.contentEditable = 'false';
        toggleBtn.className =
            'absolute -left-5 top-0.5 w-5 h-5 flex items-center justify-center cursor-pointer text-muted-foreground hover:text-foreground transition-colors select-none z-10';

        const rotateClass = this.__collapsed ? '' : 'rotate-90';

        toggleBtn.innerHTML = renderToStaticMarkup(
            <ChevronRight
                size={14}
                className={`chevron-icon transition-transform duration-200 text-blue-500 ${rotateClass}`}
            />
        );

        toggleBtn.addEventListener('click', (e) => {
            e.preventDefault();
            editor.update(() => {
                const node = this.getWritable();
                node.__collapsed = !node.__collapsed;
            });
        });
        container.appendChild(toggleBtn);

        // 2. Folder Header (always visible)
        const header = document.createElement('div');
        header.className =
            'folder-header flex items-center gap-2 px-2 py-0.5 bg-muted/30 rounded-sm text-xs font-mono text-muted-foreground select-none cursor-pointer mb-1';
        header.contentEditable = 'false';

        const iconHtml = renderToStaticMarkup(<FolderIcon size={14} />);
        header.innerHTML = `
        <span class="flex items-center text-muted-foreground">${iconHtml}</span>
        <span class="folder-name-label truncate">${this.__folderName}</span>
        <span class="file-count text-muted-foreground/60 ml-auto"></span>
    `;
        header.addEventListener('click', (e) => {
            e.preventDefault();
            editor.update(() => {
                const node = this.getWritable();
                node.__collapsed = !node.__collapsed;
            });
        });
        container.appendChild(header);

        // 3. Content wrapper for files
        const contentWrapper = document.createElement('div');
        contentWrapper.className = 'folder-files-wrapper pl-2';
        container.appendChild(contentWrapper);

        return container;
    }

    updateDOM(prevNode: FolderContentNode, dom: HTMLElement, config: EditorConfig): boolean {
        const isCollapsed = this.__collapsed;
        const chevron = dom.querySelector('.chevron-icon');
        const fileCount = dom.querySelector('.file-count') as HTMLElement;

        // Update file count
        if (fileCount) {
            const childCount = this.getChildrenSize();
            fileCount.textContent = `${childCount} file${childCount !== 1 ? 's' : ''}`;
        }

        if (isCollapsed) {
            dom.classList.add('is-collapsed');
            chevron?.classList.remove('rotate-90');
            chevron?.classList.add('text-blue-500');
        } else {
            dom.classList.remove('is-collapsed');
            chevron?.classList.add('rotate-90');
            chevron?.classList.remove('text-blue-500');
        }

        // Hide/show file-content-node children
        Array.from(dom.children).forEach((child) => {
            const el = child as HTMLElement;
            if (el.classList?.contains('file-content-node')) {
                el.style.display = isCollapsed ? 'none' : '';
            }
        });

        return false;
    }

    exportDOM(): DOMExportOutput {
        const element = document.createElement('div');
        element.setAttribute('data-lexical-folder-content', 'true');
        element.setAttribute('data-folder-path', this.__folderPath);
        return { element };
    }

    static importJSON(serializedNode: SerializedFolderContentNode): FolderContentNode {
        return $createFolderContentNode(serializedNode.folderPath, serializedNode.folderName);
    }

    exportJSON(): SerializedFolderContentNode {
        return {
            ...super.exportJSON(),
            folderPath: this.__folderPath,
            folderName: this.__folderName,
            type: 'folder-content',
            version: 1
        };
    }

    getTextContent(): string {
        const children = this.getChildren();
        return children.map((child) => child.getTextContent()).join('\n');
    }

    isInline(): boolean {
        return false;
    }

    getFolderPath(): string {
        return this.__folderPath;
    }

    getFolderName(): string {
        return this.__folderName;
    }
}

export function $createFolderContentNode(folderPath: string, folderName?: string): FolderContentNode {
    const name = folderName || folderPath.split('/').pop() || 'unknown';
    return new FolderContentNode(folderPath, name);
}

export function $isFolderContentNode(node: LexicalNode | null | undefined): node is FolderContentNode {
    return node instanceof FolderContentNode;
}
