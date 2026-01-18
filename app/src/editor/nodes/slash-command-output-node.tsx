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
import * as React from 'react';
import { createCollapsibleHeader, updateCollapsibleHeader } from '@/editor/utils/slash-node-output-node-ui';
import { getIconComponent } from '@/editor/utils/icon-mapper';

export type SerializedSlashCommandOutputNode = Spread<
    {
        outputType: string;
        metadata: string;
        extension: string;
        collapsed: boolean;
        icon?: string;  // ⭐ Champ ajouté pour persister l'icône en DB
    },
    SerializedElementNode
>;

export class SlashCommandOutputNode extends ElementNode {
    __outputType: string;
    __metadata: string;
    __extension: string;
    __collapsed: boolean;
    __icon?: string;  // ⭐ Propriété ajoutée pour stocker l'icône dynamique

    static getType(): string {
        return 'slash-command-output';
    }

    static clone(node: SlashCommandOutputNode): SlashCommandOutputNode {
        return new SlashCommandOutputNode(
            node.__outputType,
            node.__metadata,
            node.__extension,
            node.__collapsed,
            node.__icon,  // ⭐ Clone l'icône aussi
            node.__key
        );
    }

    constructor(
        outputType: string,
        metadata: string,
        extension?: string,
        collapsed: boolean = true,
        icon?: string,  // ⭐ 5ème paramètre ajouté
        key?: NodeKey
    ) {
        super(key);
        this.__outputType = outputType;
        this.__metadata = metadata;
        this.__extension = extension || '';
        this.__collapsed = collapsed;
        this.__icon = icon;  // ⭐ Stocke l'icône
    }

    /**
     * Returns the icon for this node.
     * Uses the icon provided during node creation (from command registry).
     * Fallback to File icon if no icon is specified.
     * 
     * ⭐ VERSION DYNAMIQUE : Supporte les custom commands avec n'importe quelle icône Lucide
     */
    getIcon(): React.ReactNode {
        return getIconComponent(this.__icon || 'File');
    }

    /**
     * Returns the label for this node based on its type.
     * 
     * Format examples:
     * - file: "MyComponent.tsx" (just filename)
     * - tree: "Tree: /path/to/project"
     * - custom commands: "crawl · https://example.com"
     * 
     * ⭐ FORMAT CUSTOM : Affiche "commandName · metadata" pour les custom commands
     */
    getLabel(): string {
        if (this.__outputType === 'file') {
            return this.__metadata.split('/').pop() || 'unknown';
        }
        
        // For tree, metadata is root path
        if (this.__outputType === 'tree') {
            return `Tree: ${this.__metadata}`;
        }
        
        // For custom commands, show command name + metadata
        return `${this.__outputType} · ${this.__metadata}`;
    }

    createDOM(config: EditorConfig, editor: LexicalEditor): HTMLElement {
        const { container } = createCollapsibleHeader({
            icon: this.getIcon(),
            label: this.getLabel(),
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

    updateDOM(prevNode: SlashCommandOutputNode, dom: HTMLElement, config: EditorConfig): boolean {
        if (prevNode.__collapsed !== this.__collapsed) {
            updateCollapsibleHeader(dom, this.__collapsed);
        }
        return false;
    }

    exportDOM(): DOMExportOutput {
        const element = document.createElement('div');
        element.setAttribute('data-slash-command-output', 'true');
        element.setAttribute('data-output-type', this.__outputType);
        element.setAttribute('data-metadata', this.__metadata);
        return { element };
    }

    static importJSON(serializedNode: SerializedSlashCommandOutputNode): SlashCommandOutputNode {
        return $createSlashCommandOutputNode(
            serializedNode.outputType,
            serializedNode.metadata,
            serializedNode.extension,
            serializedNode.collapsed,
            serializedNode.icon  // ⭐ Restaure l'icône depuis la DB
        );
    }

    exportJSON(): SerializedSlashCommandOutputNode {
        return {
            ...super.exportJSON(),
            outputType: this.__outputType,
            metadata: this.__metadata,
            extension: this.__extension,
            collapsed: this.__collapsed,
            icon: this.__icon,  // ⭐ Sauvegarde l'icône en DB
            type: 'slash-command-output',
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

export function $createSlashCommandOutputNode(
    outputType: string,
    metadata: string,
    extension?: string,
    collapsed: boolean = true,
    icon?: string  // ⭐ 5ème paramètre ajouté à la factory
): SlashCommandOutputNode {
    return new SlashCommandOutputNode(outputType, metadata, extension, collapsed, icon);
}

export function $isSlashCommandOutputNode(node: LexicalNode | null | undefined): node is SlashCommandOutputNode {
    return node instanceof SlashCommandOutputNode;
}