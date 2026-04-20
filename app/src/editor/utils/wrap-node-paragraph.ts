import { LexicalNode, $isParagraphNode, $createParagraphNode } from 'lexical';

export function $wrapNodeParagraph(node: LexicalNode): void {
    const next = node.getNextSibling();
    if (!$isParagraphNode(next)) {
        node.insertAfter($createParagraphNode());
    }
}