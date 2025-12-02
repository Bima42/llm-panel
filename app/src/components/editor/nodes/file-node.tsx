import {
    ElementNode,
    NodeKey,
    LexicalNode,
    SerializedElementNode,
    Spread,
    EditorConfig,
    DOMExportOutput,
    LexicalEditor,
    RangeSelection,
    $createParagraphNode
} from 'lexical';
import { renderToStaticMarkup } from 'react-dom/server';
import { File as FileIcon, ChevronRight } from 'lucide-react';

export type SerializedFileContentNode = Spread<
    {
        filePath: string;
        fileName: string;
        extension: string;
        collapsed: boolean; // Persist collapsed state
    },
    SerializedElementNode
>;

export class FileContentNode extends ElementNode {
    __filePath: string;
    __fileName: string;
    __extension: string;
    __collapsed: boolean;

    static getType(): string {
        return 'file-content';
    }

    static clone(node: FileContentNode): FileContentNode {
        const clone = new FileContentNode(
            node.__filePath,
            node.__fileName,
            node.__extension,
            node.__collapsed, // Pass collapsed state
            node.__key
        );
        return clone;
    }

    constructor(filePath: string, fileName: string, extension: string, collapsed: boolean = true, key?: NodeKey) {
        super(key);
        this.__filePath = filePath;
        this.__fileName = fileName;
        this.__extension = extension;
        this.__collapsed = collapsed;
    }

    createDOM(config: EditorConfig, editor: LexicalEditor): HTMLElement {
        const container = document.createElement('div');
        container.className = 'file-content-node relative my-2 border-l-2 border-transparent transition-colors';

        // Apply initial state immediately
        if (this.__collapsed) {
            container.classList.add('is-collapsed');
        }

        // 1. Toggle Button
        const toggleBtn = document.createElement('div');
        toggleBtn.contentEditable = 'false';
        toggleBtn.className =
            'absolute -left-5 top-0.5 w-5 h-5 flex items-center justify-center cursor-pointer text-muted-foreground hover:text-foreground transition-colors select-none z-10 chevron-wrapper';

        // Rotate chevron initially if collapsed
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

        // 2. Collapsed Placeholder
        const placeholder = document.createElement('div');
        // Set initial visibility based on state
        const initialDisplay = this.__collapsed ? 'flex' : 'hidden';
        placeholder.className = `collapsed-placeholder ${initialDisplay} items-center gap-2 px-2 py-0.5 bg-muted/50 hover:bg-muted/80 rounded-sm text-xs font-mono text-muted-foreground select-none cursor-pointer`;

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
            chevron?.classList.remove('rotate-90');
            chevron?.classList.add('text-blue-500');

            if (placeholder) {
                placeholder.classList.remove('hidden');
                placeholder.classList.add('flex');
            }
        } else {
            dom.classList.remove('is-collapsed');
            chevron?.classList.add('rotate-90');
            chevron?.classList.remove('text-blue-500');

            if (placeholder) {
                placeholder.classList.add('hidden');
                placeholder.classList.remove('flex');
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
        return $createFileContentNode(
            serializedNode.filePath,
            serializedNode.fileName,
            serializedNode.extension,
            serializedNode.collapsed
        );
    }

    exportJSON(): SerializedFileContentNode {
        return {
            ...super.exportJSON(),
            filePath: this.__filePath,
            fileName: this.__fileName,
            extension: this.__extension,
            collapsed: this.__collapsed,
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

    insertNewAfter(selection: RangeSelection, restoreSelection?: boolean): null | LexicalNode {
        console.log('Inserting new after FileContentNode');
        const lastChild = this.getLastDescendant();
        const anchorNode = selection.anchor.getNode();

        // Check if cursor is at the very end of the node's content
        if (anchorNode === lastChild || anchorNode.getParent() === this) {
            // If at the end or in end line, exit the block
            const newParagraph = $createParagraphNode();
            this.insertAfter(newParagraph);
            return newParagraph;
        }

        // Otherwise, allow normal behavior (new line within content)
        return super.insertNewAfter(selection, restoreSelection);
    }
}

export function $createFileContentNode(
    filePath: string,
    fileName?: string,
    extension?: string,
    collapsed: boolean = true
): FileContentNode {
    const name = fileName || filePath.split('/').pop() || 'unknown';
    const ext = extension || name.split('.').pop() || 'txt';
    return new FileContentNode(filePath, name, ext, collapsed);
}

export function $isFileContentNode(node: LexicalNode | null | undefined): node is FileContentNode {
    return node instanceof FileContentNode;
}
