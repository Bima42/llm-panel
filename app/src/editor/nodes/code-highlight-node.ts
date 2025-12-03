import {
    TextNode,
    NodeKey,
    EditorConfig,
    EditorThemeClasses,
    SerializedTextNode,
    Spread,
    LexicalNode,
    $applyNodeReplacement
} from 'lexical';
import { addClassNamesToElement, removeClassNamesFromElement } from '@lexical/utils';

export type SerializedCodeHighlightNode = Spread<
    {
        highlightType: string | null | undefined;
    },
    SerializedTextNode
>;

export class CodeHighlightNode extends TextNode {
    __highlightType: string | null | undefined;

    static getType(): string {
        return 'code-highlight';
    }

    static clone(node: CodeHighlightNode): CodeHighlightNode {
        return new CodeHighlightNode(node.__text, node.__highlightType || undefined, node.__key);
    }

    constructor(text: string, highlightType?: string | null | undefined, key?: NodeKey) {
        super(text, key);
        this.__highlightType = highlightType;
    }

    createDOM(config: EditorConfig): HTMLElement {
        const element = super.createDOM(config);
        const className = getHighlightThemeClass(config.theme, this.__highlightType);
        addClassNamesToElement(element, className);
        return element;
    }

    updateDOM(prevNode: CodeHighlightNode, dom: HTMLElement, config: EditorConfig): boolean {
        const update = super.updateDOM(this, dom, config);
        const prevClassName = getHighlightThemeClass(config.theme, prevNode.__highlightType);
        const nextClassName = getHighlightThemeClass(config.theme, this.__highlightType);

        if (prevClassName !== nextClassName) {
            if (prevClassName) {
                removeClassNamesFromElement(dom, prevClassName);
            }
            if (nextClassName) {
                addClassNamesToElement(dom, nextClassName);
            }
        }
        return update;
    }

    static importJSON(serializedNode: SerializedCodeHighlightNode): CodeHighlightNode {
        const node = $createCodeHighlightNode(serializedNode.text, serializedNode.highlightType);
        node.setFormat(serializedNode.format);
        node.setDetail(serializedNode.detail);
        node.setMode(serializedNode.mode);
        node.setStyle(serializedNode.style);
        return node;
    }

    exportJSON(): SerializedCodeHighlightNode {
        return {
            ...super.exportJSON(),
            highlightType: this.__highlightType,
            type: 'code-highlight',
            version: 1
        };
    }

    canHaveFormat(): boolean {
        return true;
    }
}

function getHighlightThemeClass(
    theme: EditorThemeClasses,
    highlightType: string | null | undefined
): string | null | undefined {
    return highlightType && theme && theme.codeHighlight && theme.codeHighlight[highlightType];
}

export function $createCodeHighlightNode(text: string, highlightType?: string | null | undefined): CodeHighlightNode {
    return $applyNodeReplacement(new CodeHighlightNode(text, highlightType));
}

export function $isCodeHighlightNode(node: LexicalNode | null | undefined): node is CodeHighlightNode {
    return node instanceof CodeHighlightNode;
}
