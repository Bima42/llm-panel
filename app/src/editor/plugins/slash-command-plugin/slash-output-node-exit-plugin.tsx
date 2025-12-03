import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { useEffect } from 'react';
import {
    $getSelection,
    $isRangeSelection,
    $createParagraphNode,
    INSERT_PARAGRAPH_COMMAND,
    COMMAND_PRIORITY_HIGH
} from 'lexical';
import { $isSlashCommandOutputNode } from '@/editor/nodes/slash-command-output-node';

/**
 * Plugin to handle exiting a SlashCommandOutputNode when pressing Enter at the end of it.
 * Because these nodes contain ParagraphNodes, we need to handle this case specifically.
 * Without this plugin, pressing Enter at the end would just create a new ParagraphNode inside the block.
 */
export default function SlashOutputNodeExitPlugin() {
    const [editor] = useLexicalComposerContext();

    useEffect(() => {
        return editor.registerCommand(
            INSERT_PARAGRAPH_COMMAND,
            () => {
                const selection = $getSelection();
                if (!$isRangeSelection(selection)) return false;

                const anchorNode = selection.anchor.getNode();

                // Walk up to find if we're inside a container node (File or SlashCommandOutput)
                let current = anchorNode;
                let containerNode = null;

                while (current !== null) {
                    const parent = current.getParent();
                    if ($isSlashCommandOutputNode(parent)) {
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
                    // Exit the containerNode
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
