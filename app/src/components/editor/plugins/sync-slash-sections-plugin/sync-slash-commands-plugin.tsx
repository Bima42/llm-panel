import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { useEffect, useRef } from 'react';
import { useChatEditor } from '@/components/editor/providers/chat-editor-context';
import { $getRoot } from 'lexical';
import { $isFileContentNode } from '@/components/editor/nodes/file-node';
import { $isMessageBadgeNode } from '@/components/editor/nodes/message-badge-node';
import { SlashCommandOutputSection } from '@/types/TSlashCommand';
import { MessageMetadata } from '@/types/TMessage';

export default function SyncSlashSectionsPlugin() {
    const [editor] = useLexicalComposerContext();
    const { onSlashCommandSectionsChange, onChatUpdate, onMessagesChange, messages, slashCommandSections } =
        useChatEditor();

    // Keep track of the last state we synced to avoid loops and redundant updates
    const lastSyncedText = useRef<string | null>(null);

    useEffect(() => {
        return editor.registerUpdateListener(({ editorState }) => {
            editorState.read(() => {
                const root = $getRoot();
                const children = root.getChildren();

                let runningOffset = 0;
                let newText = '';
                const newSections: SlashCommandOutputSection[] = [];
                const updatedMessages: MessageMetadata[] = [];

                // Optimization: Create map only if we have messages to sync
                const messageMap =
                    messages.length > 0
                        ? new Map(messages.map((m) => [`${m.id.replica_id}-${m.id.value}`, m]))
                        : new Map();

                for (const node of children) {
                    if ($isFileContentNode(node)) {
                        const nodeText = node.getTextContent();
                        const start = runningOffset;
                        const end = runningOffset + nodeText.length;

                        newText += nodeText;
                        runningOffset = end;

                        // PARSE METADATA FROM TEXT
                        // First line should be: ```extension filePath
                        const firstLine = nodeText.split('\n')[0];
                        const match = firstLine.match(/^```(\S+)\s+(.+)$/);

                        const extension = match ? match[1] : 'txt';
                        const filePath = match ? match[2].trim() : 'unknown';
                        const fileName = filePath.split('/').pop() || 'unknown';

                        newSections.push({
                            range: { start, end },
                            icon: 'file',
                            label: fileName, // Use parsed filename
                            type: 'file',
                            metadata: {
                                filePath: filePath, // Use parsed path
                                extension: extension
                            }
                        });

                        if (node.getNextSibling()) {
                            newText += '\n';
                            runningOffset += 1;
                        }
                    } else if ($isMessageBadgeNode(node)) {
                        const msgId = node.__messageId;
                        const originalMsg = messageMap.get(msgId);

                        if (originalMsg) {
                            updatedMessages.push({
                                ...originalMsg,
                                start: runningOffset,
                                end: runningOffset
                            });
                        }
                    } else {
                        const textContent = node.getTextContent();
                        newText += textContent;
                        runningOffset += textContent.length;

                        if (node.getNextSibling()) {
                            newText += '\n';
                            runningOffset += 1;
                        }
                    }
                }

                // 1. Update Text
                if (newText !== lastSyncedText.current) {
                    lastSyncedText.current = newText;
                    onChatUpdate(newText);
                }

                // 2. Update Sections
                // Simple length check first for speed
                if (
                    newSections.length !== slashCommandSections.length ||
                    JSON.stringify(newSections) !== JSON.stringify(slashCommandSections)
                ) {
                    onSlashCommandSectionsChange(newSections);
                }

                // 3. Update Messages
                const messagesChanged =
                    updatedMessages.length !== messages.length ||
                    updatedMessages.some((m, i) => m.start !== messages[i].start);

                if (messagesChanged) {
                    onMessagesChange(updatedMessages);
                }
            });
        });
    }, [editor, onChatUpdate, onSlashCommandSectionsChange, onMessagesChange, messages, slashCommandSections]);

    return null;
}
