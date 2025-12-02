import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { useEffect } from 'react';
import {
    $getSelection,
    $isRangeSelection,
    $createParagraphNode,
    INSERT_PARAGRAPH_COMMAND,
    COMMAND_PRIORITY_HIGH
} from 'lexical';
import { $isFileContentNode } from '@/components/editor/nodes/file-node';

/**
 * Plugin to handle exiting a FileContentNode when pressing Enter at the end of it.
 * Because each node in FileContentNode are ParagraphNodes, we need to handle this case specifically.
 * Without this plugin, pressing Enter at the end of a FileContentNode would just create a new ParagraphNode inside it.
 * This happens even if we press enter at the end of the fence, because Lexical considers inserting from a ParagraphNode and not from the FileContentNode itself.
 * **Because of this, overriding the insertNewAfter function in FileContentNode does not work.**
 */
export default function FileNodeExitPlugin() {
    const [editor] = useLexicalComposerContext();

    useEffect(() => {
        return editor.registerCommand(
            INSERT_PARAGRAPH_COMMAND,
            () => {
                const selection = $getSelection();
                if (!$isRangeSelection(selection)) return false;

                const anchorNode = selection.anchor.getNode();

                // Walk up to find if we're inside a FileContentNode
                let current = anchorNode;
                let fileContentNode = null;

                while (current !== null) {
                    const parent = current.getParent();
                    if ($isFileContentNode(parent)) {
                        fileContentNode = parent;
                        break;
                    }
                    current = parent;
                }

                if (!fileContentNode) return false;

                // Check if we're at the END of the FileContentNode
                const lastDescendant = fileContentNode.getLastDescendant();
                const isAtEnd =
                    anchorNode === lastDescendant ||
                    (anchorNode.getParent() === fileContentNode && anchorNode === fileContentNode.getLastChild());

                // Also check if cursor is at end of the text within that node
                const isAtEndOffset = selection.anchor.offset === anchorNode.getTextContentSize();

                if (isAtEnd && isAtEndOffset) {
                    // Exit the FileContentNode
                    const newParagraph = $createParagraphNode();
                    fileContentNode.insertAfter(newParagraph);
                    newParagraph.selectStart();
                    return true;
                }

                return false; // Allow normal paragraph insertion inside the file content
            },
            COMMAND_PRIORITY_HIGH
        );
    }, [editor]);

    return null;
}
