import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { COMMAND_PRIORITY_HIGH, KEY_ENTER_COMMAND } from 'lexical';
import { useEffect } from 'react';
import { useChatStore, useAgentStore } from '@/providers/store-provider';
import { controlOrMeta } from '@/components/editor/commands/shortcuts';

export default function SendCommandPlugin() {
    const [editor] = useLexicalComposerContext();

    const { promoteDraft, currentDraft, getModel, getText } = useChatStore((state) => state);
    const { sendMessage, isStreaming } = useAgentStore((state) => state);

    useEffect(() => {
        return editor.registerCommand(
            KEY_ENTER_COMMAND,
            (event: KeyboardEvent | null) => {
                if (!event) return false;

                const { metaKey, ctrlKey, shiftKey, altKey } = event;

                // Only handle Cmd/Ctrl+Enter (no shift, no alt)
                if (!controlOrMeta(metaKey, ctrlKey) || shiftKey || altKey) {
                    return false;
                }

                if (isStreaming) {
                    event.preventDefault();
                    return true;
                }

                event.preventDefault();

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
            },
            COMMAND_PRIORITY_HIGH
        );
    }, [editor, isStreaming, currentDraft, promoteDraft, getModel, getText, sendMessage]);

    return null;
}
