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
import { File, Folder, GitGraph, Terminal } from 'lucide-react';
import * as React from 'react';
import { createCollapsibleHeader, updateCollapsibleHeader } from '@/editor/utils/slash-node-output-node-ui';

export type SerializedSlashCommandOutputNode = Spread<
    {
        outputType: string;
        metadata: string;
        extension: string;
        collapsed: boolean;
    },
    SerializedElementNode
>;

export class SlashCommandOutputNode extends ElementNode {
    __outputType: string;
    __metadata: string;
    __extension: string;
    __collapsed: boolean;

    static getType(): string {
        return 'slash-command-output';
    }

    static clone(node: SlashCommandOutputNode): SlashCommandOutputNode {
        return new SlashCommandOutputNode(
            node.__outputType,
            node.__metadata,
            node.__extension,
            node.__collapsed,
            node.__key
        );
    }

    constructor(outputType: string, metadata: string, extension?: string, collapsed: boolean = true, key?: NodeKey) {
        super(key);
        this.__outputType = outputType;
        this.__metadata = metadata;
        this.__extension = extension || '';
        this.__collapsed = collapsed;
    }

    // Helper to get icon based on type
    getIcon(): React.ReactNode {
        switch (this.__outputType) {
            case 'file':
                return <File size={14} />;
            case 'folder':
                return <Folder size={14} />;
            case 'tree':
                return <GitGraph size={14} />;
            case 'diff':
                return <Terminal size={14} />;
            default:
                return <File size={14} />;
        }
    }

    // Helper to get label based on type and metadata
    getLabel(): string {
        // For files, metadata is path, label is filename
        if (this.__outputType === 'file') {
            return this.__metadata.split('/').pop() || 'unknown';
        }
        // For tree, metadata is root path
        if (this.__outputType === 'tree') {
            return `Tree: ${this.__metadata}`;
        }
        return this.__metadata;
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
            serializedNode.collapsed
        );
    }

    exportJSON(): SerializedSlashCommandOutputNode {
        return {
            ...super.exportJSON(),
            outputType: this.__outputType,
            metadata: this.__metadata,
            extension: this.__extension,
            collapsed: this.__collapsed,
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
    collapsed: boolean = true
): SlashCommandOutputNode {
    return new SlashCommandOutputNode(outputType, metadata, extension, collapsed);
}

export function $isSlashCommandOutputNode(node: LexicalNode | null | undefined): node is SlashCommandOutputNode {
    return node instanceof SlashCommandOutputNode;
}
