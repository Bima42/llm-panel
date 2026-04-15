import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import {
    $createParagraphNode,
    $getRoot,
    $getSelection,
    $isRangeSelection,
    COMMAND_PRIORITY_CRITICAL,
    COMMAND_PRIORITY_HIGH,
    KEY_ENTER_COMMAND,
    KEY_ESCAPE_COMMAND
} from 'lexical';
import { useEffect } from 'react';
import { useChatStore, useAgentStore } from '@/providers/store-provider';
import { isSendMessage, isInsertMessageBadge } from '@/editor/shortcuts/shortcuts';
import { $createMessageBadgeNode, $isMessageBadgeNode } from '@/editor/nodes/message-badge-node';

export default function ShortcutsPlugin() {
    const [editor] = useLexicalComposerContext();

    const { promoteDraft, currentDraft, getModel, getText } = useChatStore((state) => state);
    const { sendMessage, isStreaming, cancelStream } = useAgentStore((state) => state);

    useEffect(() => {
        const removeEnter = editor.registerCommand(
            KEY_ENTER_COMMAND,
            (event: KeyboardEvent | null) => {
                if (!event) return false;

                if (isInsertMessageBadge(event)) {
                    event.preventDefault();

                    if (isStreaming) return true;

                    editor.update(() => {
                        const selection = $getSelection();
                        if (!$isRangeSelection(selection)) return;

                        const anchorNode = selection.anchor.getNode();
                        let currentBlock = anchorNode;
                        while (
                            currentBlock.getParent()?.getKey() !== 'root' &&
                            currentBlock.getParent() !== null
                        ) {
                            currentBlock = currentBlock.getParent()!;
                        }

                        const root = $getRoot();
                        let maxValue = -1;
                        for (const child of root.getChildren()) {
                            if ($isMessageBadgeNode(child)) {
                                const value = parseInt(child.__messageId.split('-')[1], 10) || 0;
                                maxValue = Math.max(maxValue, value);
                            }
                        }
                        const nextId = `0-${maxValue + 1}`;

                        const badge = $createMessageBadgeNode('user', nextId);
                        currentBlock.insertAfter(badge);

                        const newPara = $createParagraphNode();
                        badge.insertAfter(newPara);
                        newPara.selectEnd();
                    });

                    return true;
                }

                if (isSendMessage(event)) {
                    event.preventDefault();

                    if (isStreaming) {
                        return true;
                    }

                    (async () => {
                        if (currentDraft) {
                            await promoteDraft();
                        }
                        const model = getModel();
                        const text = getText();

                        if (model && text?.trim()) {
                            sendMessage(text, model);
                        }
                    })();

                    return true;
                }

                return false;
            },
            COMMAND_PRIORITY_HIGH
        );

        const removeEscape = editor.registerCommand(
            KEY_ESCAPE_COMMAND,
            () => {
                if (isStreaming) {
                    cancelStream();
                    return true;
                }
                return false;
            },
            COMMAND_PRIORITY_CRITICAL
        );

        return () => {
            removeEnter();
            removeEscape();
        };
    }, [editor, isStreaming, currentDraft, promoteDraft, getModel, getText, sendMessage, cancelStream]);

    return null;
}