import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { useEffect } from 'react';
import {
    $getSelection,
    $isRangeSelection,
    $createParagraphNode,
    INSERT_PARAGRAPH_COMMAND,
    COMMAND_PRIORITY_HIGH,
    LexicalNode,
    ElementNode
} from 'lexical';
import { $isCollapsibleBlockNode } from '@/editor/nodes/collapsible-block-node';

/**
 * Plugin to handle exiting a CollapsibleBlockNode when pressing Enter at the end of it.
 * 
 * Because CollapsibleBlockNodes contain ParagraphNodes, we need to handle this case specifically.
 * Without this plugin, pressing Enter at the end would just create a new ParagraphNode inside the block.
 * 
 * This plugin detects when the cursor is at the very end of the block and creates a new paragraph
 * outside the block instead, allowing the user to continue typing normal content.
 */
export default function CollapsibleBlockExitPlugin() {
    const [editor] = useLexicalComposerContext();

    useEffect(() => {
        return editor.registerCommand(
            INSERT_PARAGRAPH_COMMAND,
            () => {
                const selection = $getSelection();
                if (!$isRangeSelection(selection)) return false;

                const anchorNode = selection.anchor.getNode();

                // Walk up to find if we're inside a CollapsibleBlockNode
                let current: LexicalNode | null = anchorNode;
                let containerNode = null;

                while (current !== null) {
                    const parent: ElementNode | null = current.getParent();
                    if ($isCollapsibleBlockNode(parent)) {
                        containerNode = parent;
                        break;
                    }
                    current = parent;
                }

                if (!containerNode) return false;

                // Check if we're at the END of the containerNode
                const lastDescendant = containerNode.getLastDescendant();
                const isAtEnd =
                    anchorNode === lastDescendant ||
                    (anchorNode.getParent() === containerNode && anchorNode === containerNode.getLastChild());

                // Also check if cursor is at end of the text within that node
                const isAtEndOffset = selection.anchor.offset === anchorNode.getTextContentSize();

                if (isAtEnd && isAtEndOffset) {
                    // Exit the containerNode by creating a new paragraph after it
                    const newParagraph = $createParagraphNode();
                    containerNode.insertAfter(newParagraph);
                    newParagraph.selectStart();
                    return true;
                }

                return false; // Allow normal paragraph insertion inside the content
            },
            COMMAND_PRIORITY_HIGH
        );
    }, [editor]);

    return null;
}