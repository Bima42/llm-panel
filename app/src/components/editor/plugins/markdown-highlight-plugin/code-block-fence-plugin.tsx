import { useEffect } from 'react';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { ParagraphNode, $isParagraphNode } from 'lexical';
import { $createCodeBlockNode, CodeBlockNode, $isCodeBlockNode } from '@/components/editor/nodes/code-block-node';
import { $isFileContentNode } from '@/components/editor/nodes/file-node';

const FENCES_PATTERN = '```';

/**
 * This Plugin is use only for detecting code block fences (only those wrote by user)
 * It looks backward after detecting a strict fences pattern and will insert a code block.
 */
export function CodeBlockFencePlugin() {
    const [editor] = useLexicalComposerContext();

    useEffect(() => {
        if (!editor.hasNodes([CodeBlockNode])) {
            throw new Error('CodeFencePlugin: CodeBlockNode not registered on editor');
        }

        const removeDetection = editor.registerNodeTransform(ParagraphNode, (node) => {
            const parent = node.getParent();
            // Skip if already in a code block or file node
            // Prevent from modifying a FileNode
            if ($isCodeBlockNode(parent) || $isFileContentNode(parent)) return;

            const text = node.getTextContent();

            // Trigger only on strict closing fence
            if (text !== FENCES_PATTERN) return;

            // Look backwards for opening fence
            const siblings = parent ? parent.getChildren() : [];
            const currentIndex = siblings.findIndex((s) => s.getKey() === node.getKey());

            let openingIndex = -1;
            let language = '';

            // Walk backwards
            for (let i = currentIndex - 1; i >= 0; i--) {
                const sibling = siblings[i];
                if ($isParagraphNode(sibling)) {
                    const siblingText = sibling.getTextContent();
                    const regex = new RegExp(`^${FENCES_PATTERN}(\\w*)$`);
                    const match = siblingText.match(regex);
                    if (match) {
                        openingIndex = i;
                        language = match[1] || 'plaintext';
                        break;
                    }
                }
            }

            if (openingIndex !== -1) {
                // Found a pair - Wrap them.
                const nodesToWrap = siblings.slice(openingIndex, currentIndex + 1);
                const codeBlock = $createCodeBlockNode(language);

                // Insert block before the opening fence
                const firstNode = siblings[openingIndex];
                firstNode.insertBefore(codeBlock);

                // Move all identified nodes into the new code block
                codeBlock.append(...nodesToWrap);
            }
        });

        // Validation Logic (Unwrap if strictness broken)
        const removeValidation = editor.registerNodeTransform(CodeBlockNode, (node) => {
            const children = node.getChildren();

            // Must have at least opening and closing fences
            if (children.length < 2) {
                unwrapCodeBlock(node);
                return;
            }

            const firstChild = children[0];
            const lastChild = children[children.length - 1];

            const firstText = firstChild.getTextContent();
            const lastText = lastChild.getTextContent();

            // Strict check: First line starts with ```, Last line is exactly ```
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

    // Move children out before the block, then remove the block
    for (const child of children) {
        node.insertBefore(child);
    }
    node.remove();
}
