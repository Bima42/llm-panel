import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { useEffect } from 'react';
import { $getRoot, $createParagraphNode, $createTextNode } from 'lexical';
import { useMessages } from '@/components/editor/providers/message-context';
import { $createMessageBadgeNode } from '@/components/editor/nodes/message-badge-node';

export function MessageBadgePlugin() {
    const [editor] = useLexicalComposerContext();
    const { messages } = useMessages();

    useEffect(() => {
        if (!messages.length) return;

        editor.update(() => {
            const root = $getRoot();
            const textContent = root.getTextContent();

            // Clear and rebuild with badges
            root.clear();

            let lastIndex = 0;
            const sortedMessages = [...messages].sort((a, b) => a.start - b.start);

            sortedMessages.forEach((msg, idx) => {
                // Add badge
                const badgeNode = $createMessageBadgeNode(msg.metadata.role);
                root.append(badgeNode);

                // Add text content for this message
                const nextStart = sortedMessages[idx + 1]?.start ?? textContent.length;
                const messageText = textContent.slice(msg.start, nextStart);

                const paragraph = $createParagraphNode();
                if (messageText) {
                    paragraph.append($createTextNode(messageText));
                }
                root.append(paragraph); // Always append paragraph (empty or not)

                lastIndex = nextStart;
            });

            // Handle trailing content (if any)
            if (lastIndex < textContent.length) {
                const paragraph = $createParagraphNode();
                paragraph.append($createTextNode(textContent.slice(lastIndex)));
                root.append(paragraph);
            }
        });
    }, [editor, messages]);

    return null;
}
