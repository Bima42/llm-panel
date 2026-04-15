import {
    DecoratorNode,
    NodeKey,
    LexicalNode,
    SerializedLexicalNode,
    Spread,
    EditorConfig,
    DOMExportOutput,
    DOMConversionMap,
    DOMConversionOutput,
    LexicalEditor,
    $applyNodeReplacement
} from 'lexical';
import { ReactNode } from 'react';
import { CollapsibleNodeComponent } from '@/editor/nodes/collapsible/collapsible-node-component';

export type CollapsibleNodeStatus = 'loading' | 'streaming' | 'ready';

export interface ChildSection {
    icon: string;
    label: string;
    metadata: string;
    start: number;
    end: number;
    collapsed: boolean;
    children: ChildSection[];
}

export type SerializedCollapsibleNode = Spread<
    {
        icon: string;
        label: string;
        metadata: string;
        content: string;
        collapsed: boolean;
        childSections: ChildSection[];
        status: CollapsibleNodeStatus;
    },
    SerializedLexicalNode
>;

function $convertCollapsibleElement(domNode: HTMLElement): DOMConversionOutput | null {
    const icon = domNode.getAttribute('data-icon') || 'File';
    const label = domNode.getAttribute('data-label') || 'file';
    const metadata = domNode.getAttribute('data-metadata') || '';
    const content = domNode.getAttribute('data-content') || '';
    const collapsed = domNode.getAttribute('data-collapsed') !== 'false';

    let childSections: ChildSection[] = [];
    try {
        const raw = domNode.getAttribute('data-child-sections');
        if (raw) childSections = JSON.parse(raw);
    } catch { /* ignore */ }

    const node = $createCollapsibleNode(
        icon, label, metadata, content, collapsed, childSections, 'ready'
    );
    return { node };
}

export class CollapsibleNode extends DecoratorNode<ReactNode> {
    __icon: string;
    __label: string;
    __metadata: string;
    __content: string;
    __collapsed: boolean;
    __childSections: ChildSection[];
    __status: CollapsibleNodeStatus;

    static getType(): string {
        return 'collapsible-node';
    }

    static clone(node: CollapsibleNode): CollapsibleNode {
        return new CollapsibleNode(
            node.__icon,
            node.__label,
            node.__metadata,
            node.__content,
            node.__collapsed,
            node.__childSections,
            node.__status,
            node.__key
        );
    }

    constructor(
        icon: string,
        label: string,
        metadata: string,
        content: string,
        collapsed: boolean = true,
        childSections: ChildSection[] = [],
        status: CollapsibleNodeStatus = 'ready',
        key?: NodeKey
    ) {
        super(key);
        this.__icon = icon;
        this.__label = label;
        this.__metadata = metadata;
        this.__content = content;
        this.__collapsed = collapsed;
        this.__childSections = childSections;
        this.__status = status;
    }

    isInline(): boolean {
        return true;
    }

    createDOM(_config: EditorConfig): HTMLElement {
        const span = document.createElement('span');
        span.className = 'inline';
        return span;
    }

    updateDOM(): boolean {
        return false;
    }

    exportDOM(): DOMExportOutput {
        const span = document.createElement('span');
        span.setAttribute('data-lexical-collapsible', 'true');
        span.setAttribute('data-icon', this.__icon);
        span.setAttribute('data-label', this.__label);
        span.setAttribute('data-metadata', this.__metadata);
        span.setAttribute('data-content', this.__content);
        span.setAttribute('data-collapsed', String(this.__collapsed));
        if (this.__childSections.length > 0) {
            span.setAttribute('data-child-sections', JSON.stringify(this.__childSections));
        }
        span.textContent = `${this.__label}: ${this.__metadata}`;
        return { element: span };
    }

    static importDOM(): DOMConversionMap | null {
        return {
            span: (domNode: HTMLElement) => {
                if (!domNode.hasAttribute('data-lexical-collapsible')) return null;
                return {
                    conversion: $convertCollapsibleElement,
                    priority: 1
                };
            }
        };
    }

    static importJSON(serializedNode: SerializedCollapsibleNode): CollapsibleNode {
        return $createCollapsibleNode(
            serializedNode.icon,
            serializedNode.label,
            serializedNode.metadata,
            serializedNode.content,
            serializedNode.collapsed,
            serializedNode.childSections || [],
            'ready'
        );
    }

    exportJSON(): SerializedCollapsibleNode {
        return {
            ...super.exportJSON(),
            icon: this.__icon,
            label: this.__label,
            metadata: this.__metadata,
            content: this.__content,
            collapsed: this.__collapsed,
            childSections: this.__childSections,
            status: 'ready',
            type: 'collapsible-node',
            version: 1
        };
    }

    decorate(editor: LexicalEditor, _config: EditorConfig): ReactNode {
        return (
            <CollapsibleNodeComponent
                nodeKey={this.__key}
                icon={this.__icon}
                label={this.__label}
                metadata={this.__metadata}
                content={this.__content}
                collapsed={this.__collapsed}
                childSections={this.__childSections}
                status={this.__status}
                parentEditor={editor}
            />
        );
    }

    getTextContent(): string {
        if (this.__status !== 'ready') return '';
        return this.__content;
    }

    setCollapsed(collapsed: boolean): void {
        const writable = this.getWritable();
        writable.__collapsed = collapsed;
    }

    setContent(content: string): void {
        const writable = this.getWritable();
        writable.__content = content;
    }

    setChildSections(childSections: ChildSection[]): void {
        const writable = this.getWritable();
        writable.__childSections = childSections;
    }

    setStatus(status: CollapsibleNodeStatus): void {
        const writable = this.getWritable();
        writable.__status = status;
    }

    setMetadata(metadata: string): void {
        const writable = this.getWritable();
        writable.__metadata = metadata;
    }

    appendStreamedEntry(
        entryIcon: string,
        entryLabel: string,
        entryMetadata: string,
        entryContent: string,
        entryChildren: ChildSection[] = []
    ): void {
        const writable = this.getWritable();
        const separator = writable.__content.length > 0 ? '\n' : '';
        const start = writable.__content.length + separator.length;

        writable.__content = writable.__content + separator + entryContent;

        writable.__childSections = [
            ...writable.__childSections,
            {
                icon: entryIcon,
                label: entryLabel,
                metadata: entryMetadata,
                start,
                end: writable.__content.length,
                collapsed: true,
                children: entryChildren
            }
        ];
    }
}

export function $createCollapsibleNode(
    icon: string,
    label: string,
    metadata: string,
    content: string,
    collapsed: boolean = true,
    childSections: ChildSection[] = [],
    status: CollapsibleNodeStatus = 'ready'
): CollapsibleNode {
    return $applyNodeReplacement(
        new CollapsibleNode(icon, label, metadata, content, collapsed, childSections, status)
    );
}

export function $isCollapsibleNode(
    node: LexicalNode | null | undefined
): node is CollapsibleNode {
    return node instanceof CollapsibleNode;
}

export function wrapInFences(extension: string, metadata: string, content: string): string {
    return `\`\`\`${extension} ${metadata}\n${content.trimEnd()}\n\`\`\``;
}

export function $createFencedCollapsibleNode(
    icon: string,
    label: string,
    metadata: string,
    extension: string,
    rawContent: string,
    collapsed: boolean = true,
    childSections: ChildSection[] = [],
    status: CollapsibleNodeStatus = 'ready'
): CollapsibleNode {
    const content = wrapInFences(extension, metadata, rawContent);
    return $createCollapsibleNode(icon, label, metadata, content, collapsed, childSections, status);
}

export function $createPlainCollapsibleNode(
    icon: string,
    label: string,
    metadata: string,
    content: string,
    collapsed: boolean = true,
    childSections: ChildSection[] = [],
    status: CollapsibleNodeStatus = 'ready'
): CollapsibleNode {
    return $createCollapsibleNode(icon, label, metadata, content, collapsed, childSections, status);
}