import {
    ElementNode,
    NodeKey,
    SerializedElementNode,
    Spread,
    EditorConfig,
    LexicalNode,
    $applyNodeReplacement
} from 'lexical';
import { addClassNamesToElement } from '@lexical/utils';

export type SerializedCodeBlockNode = Spread<
    {
        language: string;
    },
    SerializedElementNode
>;

/**
 * Node representing a code block with a specific programming language.
 * This node is inserted when users add code blocks to the editor.
 */
export class CodeBlockNode extends ElementNode {
    __language: string;

    static getType(): string {
        return 'code-block';
    }

    static clone(node: CodeBlockNode): CodeBlockNode {
        return new CodeBlockNode(node.__language, node.__key);
    }

    constructor(language: string, key?: NodeKey) {
        super(key);
        this.__language = language;
    }

    createDOM(config: EditorConfig): HTMLElement {
        const element = document.createElement('div');
        addClassNamesToElement(element, config.theme.codeBlock || 'code-block');
        element.setAttribute('data-language', this.__language);
        element.style.position = 'relative';
        element.style.borderRadius = '4px';
        element.style.padding = '2px 0';
        element.style.margin = '4px 0';
        return element;
    }

    updateDOM(prevNode: CodeBlockNode, dom: HTMLElement): boolean {
        if (prevNode.__language !== this.__language) {
            dom.setAttribute('data-language', this.__language);
        }
        return false;
    }

    static importJSON(serializedNode: SerializedCodeBlockNode): CodeBlockNode {
        return $createCodeBlockNode(serializedNode.language);
    }

    exportJSON(): SerializedCodeBlockNode {
        return {
            ...super.exportJSON(),
            language: this.__language,
            type: 'code-block',
            version: 1
        };
    }

    // Ensure text content joins children with newlines
    getTextContent(): string {
        const children = this.getChildren();
        return children.map((child) => child.getTextContent()).join('\n');
    }
}

export function $createCodeBlockNode(language: string): CodeBlockNode {
    return $applyNodeReplacement(new CodeBlockNode(language));
}

export function $isCodeBlockNode(node: LexicalNode | null | undefined): node is CodeBlockNode {
    return node instanceof CodeBlockNode;
}
