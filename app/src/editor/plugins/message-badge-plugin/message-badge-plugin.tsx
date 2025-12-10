import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import {
    $getRoot,
    $getSelection,
    $isNodeSelection,
    $isRangeSelection,
    COMMAND_PRIORITY_CRITICAL,
    KEY_BACKSPACE_COMMAND
} from 'lexical';
import { useEffect } from 'react';
import { $isMessageBadgeNode } from '@/editor/nodes/message-badge-node';

/**
 * Plugin to prevent deletion of the first Message Badge node if its role is 'user'.
 */
export default function MessageBadgePlugin() {
    const [editor] = useLexicalComposerContext();

    useEffect(() => {
        const isFirstNodeProtected = () => {
            const root = $getRoot();
            const first = root.getFirstChild();
            return $isMessageBadgeNode(first) && first.__role === 'user';
        };

        const onBackspace = (event: KeyboardEvent) => {
            if (!isFirstNodeProtected()) return false;

            const selection = $getSelection();
            if (!selection) return false;

            // Block if the Badge itself is selected (Node Selection)
            if ($isNodeSelection(selection)) {
                const nodes = selection.getNodes();
                const firstNode = $getRoot().getFirstChild();
                if (firstNode && nodes.some((n) => n.is(firstNode))) {
                    event.preventDefault();
                    return true;
                }
                return false;
            }

            if (!$isRangeSelection(selection)) return false;

            // Block if selection spans across the Badge (e.g. Select All)
            if (!selection.isCollapsed()) {
                const nodes = selection.getNodes();
                const firstNode = $getRoot().getFirstChild();
                if (firstNode && nodes.some((n) => n.is(firstNode))) {
                    event.preventDefault();
                    return true;
                }
                return false;
            }

            const { anchor } = selection;

            // Quick exit: if we aren't at the start of the current text node, we are safe.
            if (anchor.offset !== 0) return false;

            const anchorNode = anchor.getNode();

            // Edge Case: Anchor is Root (e.g. cursor placed explicitly before/after badge)
            if (anchorNode.getKey() === 'root') {
                return false;
            }

            // Standard Case: Traverse up to find the "Block" (direct child of Root)
            // We must ensure we are at the absolute start of every node up the chain.
            let curr = anchorNode;
            let isAtBlockStart = true;

            while (curr.getParent() !== null && curr.getParent()?.getKey() !== 'root') {
                // If any ancestor has a previous sibling, we are not at the start of the block
                if (curr.getPreviousSibling() !== null) {
                    isAtBlockStart = false;
                    break;
                }
                curr = curr.getParent()!;
            }

            if (!isAtBlockStart) return false;

            // 'curr' is now the Block (e.g. ParagraphNode). Check its previous sibling.
            const prevBlock = curr.getPreviousSibling();
            const firstNode = $getRoot().getFirstChild();

            if (prevBlock && firstNode && prevBlock.is(firstNode)) {
                event.preventDefault();
                return true;
            }

            return false;
        };
        const removeBackspace = editor.registerCommand(KEY_BACKSPACE_COMMAND, onBackspace, COMMAND_PRIORITY_CRITICAL);
        return () => {
            removeBackspace();
        };
    }, [editor]);

    return null;
}
