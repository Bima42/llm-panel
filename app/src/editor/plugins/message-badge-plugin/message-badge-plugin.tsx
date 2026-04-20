import { useEffect } from 'react';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import {
    $getSelection,
    $isRangeSelection,
    $isParagraphNode,
    COMMAND_PRIORITY_HIGH,
    KEY_BACKSPACE_COMMAND
} from 'lexical';
import { $isMessageBadgeNode, MessageBadgeNode } from '@/editor/nodes/message-badge-node';
import { $wrapNodeParagraph } from '@/editor/utils/wrap-node-paragraph';

export default function MessageBadgePlugin() {
    const [editor] = useLexicalComposerContext();

    useEffect(() => {
        const removeTransform = editor.registerNodeTransform(MessageBadgeNode, $wrapNodeParagraph);

        const removeBackspace = editor.registerCommand(
            KEY_BACKSPACE_COMMAND,
            () => {
                const selection = $getSelection();
                if (!$isRangeSelection(selection) || !selection.isCollapsed()) return false;
                if (selection.anchor.offset !== 0) return false;

                const anchorNode = selection.anchor.getNode();
                const paragraph = anchorNode.getTopLevelElement();
                if (!$isParagraphNode(paragraph)) return false;

                const badge = paragraph.getPreviousSibling();
                if (!$isMessageBadgeNode(badge)) return false;

                const isEmpty = paragraph.getTextContent() === '';

                if (isEmpty) {
                    const beforeBadge = badge.getPreviousSibling();
                    paragraph.remove();
                    badge.remove();
                    if (beforeBadge) {
                        beforeBadge.selectEnd();
                    }
                } else {
                    badge.remove();
                }

                return true;
            },
            COMMAND_PRIORITY_HIGH
        );

        return () => {
            removeTransform();
            removeBackspace();
        };
    }, [editor]);

    return null;
}