import {
    DecoratorNode,
    NodeKey,
    LexicalNode,
    SerializedLexicalNode,
    Spread,
    EditorConfig,
    DOMExportOutput,
    LexicalEditor,
    $applyNodeReplacement
} from 'lexical';
import { ReactNode } from 'react';
import { CollapsibleNodeComponent } from '@/editor/nodes/collapsible-node-component';

// ── Child section type ────────────────────────────────────────────────────────

/**
 * Represents a child section within a folder CollapsibleNode.
 *
 * start/end are RELATIVE offsets within the immediate parent's __content.
 * This means each level's coordinates are local — to get child content:
 *   childContent = parent.__content.substring(child.start, child.end)
 *
 * For sub-folders, their children's offsets are relative to *their* content.
 */
export interface ChildSection {
    icon: string;
    label: string;
    metadata: string;
    start: number;        // relative start offset within parent's __content
    end: number;          // relative end offset within parent's __content
    collapsed: boolean;
    children: ChildSection[]; // non-empty for folder children
}

// ── Serialized format ─────────────────────────────────────────────────────────

export type SerializedCollapsibleNode = Spread<
    {
        icon: string;
        label: string;
        metadata: string;
        content: string;
        collapsed: boolean;
        childSections: ChildSection[];
    },
    SerializedLexicalNode
>;

// ── Node ──────────────────────────────────────────────────────────────────────

/**
 * Inline collapsible node — the unified replacement for all previous collapsible variants.
 *
 * Architecture:
 * - DecoratorNode with isInline(): true → lives inside ParagraphNodes
 * - Content stored as __content string (fenced markdown)
 * - Folder hierarchy stored in __childSections (with RELATIVE offsets)
 * - Rendering fully delegated to CollapsibleNodeComponent (React)
 *
 * Why inline?
 * The cursor can naturally position itself before and after this node on the same
 * line, exactly like the old CollapsibleInlineNode. No gap paragraphs needed.
 *
 * Node types:
 * - File node:   __content = fenced markdown, __childSections = []
 * - Folder node: __content = concat of children separated by \n, __childSections = hierarchy
 */
export class CollapsibleNode extends DecoratorNode<ReactNode> {
    __icon: string;
    __label: string;
    __metadata: string;
    __content: string;
    __collapsed: boolean;
    __childSections: ChildSection[];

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
        key?: NodeKey
    ) {
        super(key);
        this.__icon = icon;
        this.__label = label;
        this.__metadata = metadata;
        this.__content = content;
        this.__collapsed = collapsed;
        this.__childSections = childSections;
    }

    // ── Inline behavior ───────────────────────────────────────────────────────

    isInline(): boolean {
        return true;
    }

    // ── DOM wrapper ───────────────────────────────────────────────────────────

    /**
     * The DOM element is a simple inline wrapper span.
     * All actual rendering is handled by the React component in decorate().
     */
    createDOM(_config: EditorConfig): HTMLElement {
        const span = document.createElement('span');
        span.className = 'collapsible-node-wrapper';
        return span;
    }

    updateDOM(): boolean {
        // React (via decorate) handles all DOM updates
        return false;
    }

    // ── HTML export (clipboard) ───────────────────────────────────────────────

    exportDOM(): DOMExportOutput {
        const span = document.createElement('span');
        span.setAttribute('data-lexical-collapsible', 'true');
        span.setAttribute('data-icon', this.__icon);
        span.setAttribute('data-label', this.__label);
        span.setAttribute('data-metadata', this.__metadata);
        span.textContent = `${this.__label}: ${this.__metadata}`;
        return { element: span };
    }

    // ── Serialization ─────────────────────────────────────────────────────────

    static importJSON(serializedNode: SerializedCollapsibleNode): CollapsibleNode {
        return $createCollapsibleNode(
            serializedNode.icon,
            serializedNode.label,
            serializedNode.metadata,
            serializedNode.content,
            serializedNode.collapsed,
            serializedNode.childSections || []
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
            type: 'collapsible-node',
            version: 1
        };
    }

    // ── React rendering ───────────────────────────────────────────────────────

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
                parentEditor={editor}
            />
        );
    }

    // ── Text content ──────────────────────────────────────────────────────────

    /**
     * Returns the full text content stored in __content.
     * For files: the fenced markdown string.
     * For folders: the concatenation of all children's fenced markdown.
     * This is what the sync plugin reads to build the DB text field.
     */
    getTextContent(): string {
        return this.__content;
    }

    // ── Mutations (must be called inside editor.update()) ─────────────────────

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
}

// ── Factory & type guard ──────────────────────────────────────────────────────

/**
 * Creates a new CollapsibleNode (inline DecoratorNode).
 *
 * @param icon         - Lucide icon name in PascalCase (e.g., "File", "Folder", "GitGraph")
 * @param label        - Node label (e.g., "file", "folder", "tree")
 * @param metadata     - Additional context shown in the header (path, URL, etc.)
 * @param content      - Fenced markdown string (file) or concat of children (folder)
 * @param collapsed    - Initial collapsed state (default: true)
 * @param childSections - Folder hierarchy metadata with relative offsets (default: [])
 */
export function $createCollapsibleNode(
    icon: string,
    label: string,
    metadata: string,
    content: string,
    collapsed: boolean = true,
    childSections: ChildSection[] = []
): CollapsibleNode {
    return $applyNodeReplacement(
        new CollapsibleNode(icon, label, metadata, content, collapsed, childSections)
    );
}

/**
 * Type guard for CollapsibleNode.
 */
export function $isCollapsibleNode(
    node: LexicalNode | null | undefined
): node is CollapsibleNode {
    return node instanceof CollapsibleNode;
}