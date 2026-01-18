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
import { getIconComponent } from '@/editor/utils/icon-mapper';
import { createCollapsibleHeader, updateCollapsibleHeader } from '@/editor/nodes/collapsible-block-helpers';

/**
 * Serialized format for CollapsibleBlockNode.
 * Stored in database and used for node reconstruction.
 */
export type SerializedCollapsibleBlockNode = Spread<
    {
        icon: string;
        label: string;
        metadata: string;
        collapsed: boolean;
    },
    SerializedElementNode
>;

/**
 * Generic collapsible block node for displaying structured content.
 * 
 * This node replaces the old SlashCommandOutputNode with a simpler, more flexible design.
 * It can be used for:
 * - Slash command outputs (file, tree, custom commands)
 * - AI reasoning blocks
 * - Tool call results
 * - User annotations
 * 
 * Key simplifications:
 * - No __extension (always Markdown)
 * - No __outputType (no conditional logic)
 * - Simple properties: icon, label, metadata
 * - Consistent format: "LABEL: METADATA"
 */
export class CollapsibleBlockNode extends ElementNode {
    __icon: string;
    __label: string;
    __metadata: string;
    __collapsed: boolean;

    static getType(): string {
        return 'collapsible-block';
    }

    static clone(node: CollapsibleBlockNode): CollapsibleBlockNode {
        return new CollapsibleBlockNode(
            node.__icon,
            node.__label,
            node.__metadata,
            node.__collapsed,
            node.__key
        );
    }

    constructor(
        icon: string,
        label: string,
        metadata: string,
        collapsed: boolean = true,
        key?: NodeKey
    ) {
        super(key);
        this.__icon = icon;
        this.__label = label;
        this.__metadata = metadata;
        this.__collapsed = collapsed;
    }

    /**
     * Returns the React icon component for this block.
     * Uses the icon-mapper utility to resolve Lucide icons by name.
     */
    getIcon(): React.ReactNode {
        return getIconComponent(this.__icon);
    }

    /**
     * Returns the label for this block.
     * Simple getter - no conditional logic.
     */
    getLabel(): string {
        return this.__label;
    }

    /**
     * Returns the metadata for this block.
     * Simple getter - no conditional logic.
     */
    getMetadata(): string {
        return this.__metadata;
    }

    /**
     * Creates the DOM structure for the collapsible block.
     * 
     * Uses the existing createCollapsibleHeader utility to generate:
     * - Chevron toggle button
     * - Icon + Label display
     * - Collapsed placeholder
     * - Content wrapper
     * 
     * Format: "ICON LABEL: METADATA"
     * Example: "🌐 crawl: https://example.com"
     */
    createDOM(config: EditorConfig, editor: LexicalEditor): HTMLElement {
        const fullLabel = `${this.getLabel()}: ${this.getMetadata()}`;
        
        const { container } = createCollapsibleHeader({
            icon: this.getIcon(),
            label: fullLabel,
            collapsed: this.__collapsed,
            onToggle: () => {
                editor.update(() => {
                    const node = this.getWritable();
                    node.__collapsed = !node.__collapsed;
                });
            }
        });

        return container;
    }

    /**
     * Updates the DOM when the node state changes.
     * 
     * Only triggers re-render if the collapsed state changed.
     * Uses the existing updateCollapsibleHeader utility.
     */
    updateDOM(prevNode: CollapsibleBlockNode, dom: HTMLElement, config: EditorConfig): boolean {
        if (prevNode.__collapsed !== this.__collapsed) {
            updateCollapsibleHeader(dom, this.__collapsed);
        }
        return false;
    }

    /**
     * Exports the node to HTML for copy-paste operations.
     * Includes data attributes for potential re-import.
     */
    exportDOM(): DOMExportOutput {
        const element = document.createElement('div');
        element.setAttribute('data-lexical-collapsible-block', 'true');
        element.setAttribute('data-icon', this.__icon);
        element.setAttribute('data-label', this.__label);
        element.setAttribute('data-metadata', this.__metadata);
        return { element };
    }

    /**
     * Deserializes a CollapsibleBlockNode from JSON.
     * Used when loading chats from database.
     */
    static importJSON(serializedNode: SerializedCollapsibleBlockNode): CollapsibleBlockNode {
        return $createCollapsibleBlockNode(
            serializedNode.icon,
            serializedNode.label,
            serializedNode.metadata,
            serializedNode.collapsed
        );
    }

    /**
     * Serializes the node to JSON for database storage.
     * Includes all properties needed for reconstruction.
     */
    exportJSON(): SerializedCollapsibleBlockNode {
        return {
            ...super.exportJSON(),
            icon: this.__icon,
            label: this.__label,
            metadata: this.__metadata,
            collapsed: this.__collapsed,
            type: 'collapsible-block',
            version: 1
        };
    }

    /**
     * Returns the text content of the block.
     * Joins all child paragraph nodes with newlines.
     */
    getTextContent(): string {
        const children = this.getChildren();
        return children.map((child) => child.getTextContent()).join('\n');
    }

    /**
     * Collapsible blocks are always block-level elements.
     */
    isInline(): boolean {
        return false;
    }
}

/**
 * Factory function to create a CollapsibleBlockNode.
 * 
 * @param icon - Lucide icon name in PascalCase (e.g., "Globe", "File", "Brain")
 * @param label - Block label (e.g., "crawl", "file", "reasoning")
 * @param metadata - Additional info (e.g., URL, file path, description)
 * @param collapsed - Whether the block starts collapsed (default: true)
 * @returns A new CollapsibleBlockNode instance
 * 
 * @example
 * const node = $createCollapsibleBlockNode("Globe", "crawl", "https://example.com");
 * const node = $createCollapsibleBlockNode("File", "app.tsx", "/src/app.tsx");
 */
export function $createCollapsibleBlockNode(
    icon: string,
    label: string,
    metadata: string,
    collapsed: boolean = true
): CollapsibleBlockNode {
    return new CollapsibleBlockNode(icon, label, metadata, collapsed);
}

/**
 * Type guard to check if a node is a CollapsibleBlockNode.
 * 
 * @param node - The node to check
 * @returns True if the node is a CollapsibleBlockNode
 * 
 * @example
 * if ($isCollapsibleBlockNode(node)) {
 *   console.log(node.getLabel());
 * }
 */
export function $isCollapsibleBlockNode(
    node: LexicalNode | null | undefined
): node is CollapsibleBlockNode {
    return node instanceof CollapsibleBlockNode;
}