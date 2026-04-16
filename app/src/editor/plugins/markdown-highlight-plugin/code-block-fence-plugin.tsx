import { useEffect } from 'react';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { ParagraphNode, $isParagraphNode } from 'lexical';
import { $createCodeBlockNode, CodeBlockNode, $isCodeBlockNode } from '@/editor/nodes/code-block-node';

const FENCES_PATTERN = '```';

export function CodeBlockFencePlugin() {
    const [editor] = useLexicalComposerContext();

    useEffect(() => {
        if (!editor.hasNodes([CodeBlockNode])) {
            throw new Error('CodeFencePlugin: CodeBlockNode not registered on editor');
        }

        const removeDetection = editor.registerNodeTransform(ParagraphNode, (node) => {
            const parent = node.getParent();
            if ($isCodeBlockNode(parent)) return;

            const text = node.getTextContent();

            if (text !== FENCES_PATTERN) return;

            const siblings = parent ? parent.getChildren() : [];
            const currentIndex = siblings.findIndex((s) => s.getKey() === node.getKey());

            let openingIndex = -1;
            let language = '';

            for (let i = currentIndex - 1; i >= 0; i--) {
                const sibling = siblings[i];
                if ($isParagraphNode(sibling)) {
                    const siblingText = sibling.getTextContent();
                    const match = siblingText.match(/^```(\w*)(?:\s|$)/);
                    if (match) {
                        openingIndex = i;
                        language = match[1] || 'txt';
                        break;
                    }
                }
            }

            if (openingIndex !== -1) {
                const nodesToWrap = siblings.slice(openingIndex, currentIndex + 1);
                const codeBlock = $createCodeBlockNode(language);

                const firstNode = siblings[openingIndex];
                firstNode.insertBefore(codeBlock);

                codeBlock.append(...nodesToWrap);
            }
        });

        const removeValidation = editor.registerNodeTransform(CodeBlockNode, (node) => {
            const children = node.getChildren();

            if (children.length < 2) {
                unwrapCodeBlock(node);
                return;
            }

            const firstChild = children[0];
            const lastChild = children[children.length - 1];

            const firstText = firstChild.getTextContent();
            const lastText = lastChild.getTextContent();

            const isValid = firstText.startsWith(FENCES_PATTERN) && lastText === FENCES_PATTERN;
            if (!isValid) {
                unwrapCodeBlock(node);
            }
        });

        return () => {
            removeDetection();
            removeValidation();
        };
    }, [editor]);

    return null;
}

function unwrapCodeBlock(node: CodeBlockNode) {
    const children = node.getChildren();

    for (const child of children) {
        node.insertBefore(child);
    }
    node.remove();
}