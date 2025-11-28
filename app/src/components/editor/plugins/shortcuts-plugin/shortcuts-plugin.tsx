import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { COMMAND_PRIORITY_CRITICAL, COMMAND_PRIORITY_HIGH, KEY_ENTER_COMMAND, KEY_ESCAPE_COMMAND } from 'lexical';
import { useEffect } from 'react';
import { useChatStore, useAgentStore } from '@/providers/store-provider';
import { isSendMessage } from '@/components/editor/commands/shortcuts';

export default function ShortcutsPlugin() {
    const [editor] = useLexicalComposerContext();

    const { promoteDraft, currentDraft, getModel, getText } = useChatStore((state) => state);
    const { sendMessage, isStreaming, cancelStream } = useAgentStore((state) => state);

    useEffect(() => {
        // Handle Send (Enter)
        const removeEnter = editor.registerCommand(
            KEY_ENTER_COMMAND,
            (event: KeyboardEvent | null) => {
                if (!event) return false;

                if (isSendMessage(event)) {
                    // Prevent default behavior (newline)
                    event.preventDefault();

                    // If streaming, just block the input
                    if (isStreaming) {
                        return true;
                    }

                    // Execute Send Logic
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

        // Handle Cancel (Escape)
        const removeEscape = editor.registerCommand(
            KEY_ESCAPE_COMMAND,
            () => {
                if (isStreaming) {
                    cancelStream();
                    return true; // Stop propagation
                }
                return false;
            },
            COMMAND_PRIORITY_CRITICAL
        );

        // Cleanup
        return () => {
            removeEnter();
            removeEscape();
        };
    }, [editor, isStreaming, currentDraft, promoteDraft, getModel, getText, sendMessage, cancelStream]);

    return null;
}
