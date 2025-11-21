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
import { File as FileIcon } from 'lucide-react';

export type SerializedFileContentNode = Spread<
    {
        filePath: string;
        fileName: string;
        extension: string;
    },
    SerializedElementNode
>;

export class FileContentNode extends ElementNode {
    __filePath: string;
    __fileName: string;
    __extension: string;
    __collapsed: boolean = false;

    static getType(): string {
        return 'file-content';
    }

    static clone(node: FileContentNode): FileContentNode {
        const clone = new FileContentNode(node.__filePath, node.__fileName, node.__extension, node.__key);
        clone.__collapsed = node.__collapsed;
        return clone;
    }

    constructor(filePath: string, fileName: string, extension: string, key?: NodeKey) {
        super(key);
        this.__filePath = filePath;
        this.__fileName = fileName;
        this.__extension = extension;
    }

    createDOM(config: EditorConfig, editor: LexicalEditor): HTMLElement {
        const container = document.createElement('div');
        container.className = 'file-content-node relative my-2 border-l-2 border-transparent transition-colors';

        // 1. Toggle Button
        const toggleBtn = document.createElement('div');
        toggleBtn.contentEditable = 'false';
        toggleBtn.className =
            'absolute -left-5 top-0.5 w-5 h-5 flex items-center justify-center cursor-pointer text-muted-foreground hover:text-foreground transition-colors select-none z-10';
        toggleBtn.innerHTML = `
        <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="chevron-icon transition-transform duration-200">
            <polyline points="6 9 12 15 18 9"></polyline>
        </svg>
    `;
        toggleBtn.addEventListener('click', (e) => {
            e.preventDefault();
            editor.update(() => {
                const node = this.getWritable();
                node.__collapsed = !node.__collapsed;
            });
        });
        container.appendChild(toggleBtn);

        // 2. Collapsed Placeholder
        const placeholder = document.createElement('div');
        placeholder.className =
            'collapsed-placeholder hidden items-center gap-2 px-2 py-0.5 bg-muted/50 hover:bg-muted/80 rounded-sm text-xs font-mono text-muted-foreground select-none cursor-pointer';

        const iconHtml = renderToStaticMarkup(<FileIcon size={14} />);

        placeholder.innerHTML = `
        <span class="flex items-center text-muted-foreground">${iconHtml}</span>
        <span class="file-path-label truncate">${this.__fileName}</span>
    `;
        placeholder.addEventListener('click', (e) => {
            e.preventDefault();
            editor.update(() => {
                const node = this.getWritable();
                node.__collapsed = !node.__collapsed;
            });
        });
        container.appendChild(placeholder);

        return container;
    }

    updateDOM(prevNode: FileContentNode, dom: HTMLElement, config: EditorConfig): boolean {
        const isCollapsed = this.__collapsed;
        const placeholder = dom.querySelector('.collapsed-placeholder') as HTMLElement;
        const chevron = dom.querySelector('.chevron-icon');

        if (isCollapsed) {
            dom.classList.add('is-collapsed');
            if (placeholder) {
                placeholder.classList.remove('hidden');
                placeholder.classList.add('flex');

                // Update label from text content
                const firstLine = this.getTextContent().split('\n')[0];
                const match = firstLine.match(/^```\S+\s+(.+)$/);
                if (match && match[1]) {
                    const label = placeholder.querySelector('.file-path-label');
                    if (label) label.textContent = match[1].split('/').pop() || match[1];
                }
            }
            chevron?.classList.add('-rotate-90');

            // HIDE CONTENT CHILDREN MANUALLY
            for (let i = 2; i < dom.children.length; i++) {
                (dom.children[i] as HTMLElement).style.display = 'none';
            }
        } else {
            dom.classList.remove('is-collapsed');
            if (placeholder) {
                placeholder.classList.add('hidden');
                placeholder.classList.remove('flex');
            }
            chevron?.classList.remove('-rotate-90');

            // SHOW CONTENT CHILDREN
            for (let i = 2; i < dom.children.length; i++) {
                (dom.children[i] as HTMLElement).style.display = 'block';
            }
        }

        return false;
    }

    exportDOM(): DOMExportOutput {
        const element = document.createElement('div');
        element.setAttribute('data-lexical-file-content', 'true');
        element.setAttribute('data-file-path', this.__filePath);
        return { element };
    }

    static importJSON(serializedNode: SerializedFileContentNode): FileContentNode {
        return $createFileContentNode(serializedNode.filePath, serializedNode.fileName, serializedNode.extension);
    }

    exportJSON(): SerializedFileContentNode {
        return {
            ...super.exportJSON(),
            filePath: this.__filePath,
            fileName: this.__fileName,
            extension: this.__extension,
            type: 'file-content',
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
}

export function $createFileContentNode(filePath: string, fileName?: string, extension?: string): FileContentNode {
    const name = fileName || filePath.split('/').pop() || 'unknown';
    const ext = extension || name.split('.').pop() || 'txt';
    return new FileContentNode(filePath, name, ext);
}

export function $isFileContentNode(node: LexicalNode | null | undefined): node is FileContentNode {
    return node instanceof FileContentNode;
}
