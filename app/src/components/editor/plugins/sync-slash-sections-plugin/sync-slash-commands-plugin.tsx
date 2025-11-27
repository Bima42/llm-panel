import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { useEffect, useRef } from 'react';
import { useChatEditor } from '@/components/editor/providers/chat-editor-context';
import { $getRoot, LexicalNode } from 'lexical';
import { $isFileContentNode } from '@/components/editor/nodes/file-node';
import { $isFolderContentNode } from '@/components/editor/nodes/folder-node';
import { $isMessageBadgeNode } from '@/components/editor/nodes/message-badge-node';
import { SlashCommandOutputSection } from '@/types/TSlashCommand';
import { MessageMetadata } from '@/types/TMessage';

// Parse "0-1" -> { replica_id: 0, value: 1 }
function parseMessageId(msgId: string): { replica_id: number; value: number } {
    const parts = msgId.split('-');
    return {
        replica_id: parseInt(parts[0], 10) || 0,
        value: parseInt(parts[1], 10) || 0
    };
}

// Helper to process a FileContentNode and return its text + section metadata
function processFileNode(
    node: LexicalNode,
    runningOffset: number
): { text: string; section: SlashCommandOutputSection; newOffset: number } | null {
    if (!$isFileContentNode(node)) return null;

    const nodeText = node.getTextContent();
    const start = runningOffset;
    const end = runningOffset + nodeText.length;

    const firstLine = nodeText.split('\n')[0];
    const match = firstLine.match(/^```(\S+)\s+(.+)$/);

    const extension = match ? match[1] : 'txt';
    const filePath = match ? match[2].trim() : 'unknown';
    const fileName = filePath.split('/').pop() || 'unknown';

    return {
        text: nodeText,
        section: {
            range: { start, end },
            icon: 'file',
            label: fileName,
            type: 'file',
            metadata: {
                filePath: filePath,
                extension: extension
            }
        },
        newOffset: end
    };
}

export default function SyncSlashSectionsPlugin() {
    const [editor] = useLexicalComposerContext();
    const { onSlashCommandSectionsChange, onChatUpdate, onMessagesChange, messages, slashCommandSections } =
        useChatEditor();

    const lastSyncedText = useRef<string | null>(null);

    useEffect(() => {
        return editor.registerUpdateListener(({ editorState, tags }) => {
            // Skip sync during streaming for better performance
            // The final state will sync after streaming ends
            if (tags.has('streaming')) {
                return;
            }

            editorState.read(() => {
                const root = $getRoot();
                const children = root.getChildren();

                let runningOffset = 0;
                let newText = '';
                const newSections: SlashCommandOutputSection[] = [];
                const updatedMessages: MessageMetadata[] = [];

                const messageMap =
                    messages.length > 0
                        ? new Map(messages.map((m) => [`${m.id.replica_id}-${m.id.value}`, m]))
                        : new Map();

                for (const node of children) {
                    if ($isFolderContentNode(node)) {
                        const folderStart = runningOffset;
                        const folderChildren = node.getChildren();
                        let folderText = '';

                        for (const childNode of folderChildren) {
                            if ($isFileContentNode(childNode)) {
                                const fileResult = processFileNode(childNode, runningOffset);
                                if (fileResult) {
                                    folderText += fileResult.text;
                                    newSections.push(fileResult.section);
                                    runningOffset = fileResult.newOffset;

                                    if (childNode !== folderChildren[folderChildren.length - 1]) {
                                        folderText += '\n';
                                        runningOffset += 1;
                                    }
                                }
                            }
                        }

                        const folderEnd = runningOffset;

                        newSections.unshift({
                            range: { start: folderStart, end: folderEnd },
                            icon: 'folder',
                            label: node.getFolderName(),
                            type: 'folder',
                            metadata: {
                                folderPath: node.getFolderPath()
                            }
                        });

                        newText += folderText;

                        if (node.getNextSibling()) {
                            newText += '\n';
                            runningOffset += 1;
                        }
                    } else if ($isFileContentNode(node)) {
                        const fileResult = processFileNode(node, runningOffset);
                        if (fileResult) {
                            newText += fileResult.text;
                            newSections.push(fileResult.section);
                            runningOffset = fileResult.newOffset;

                            if (node.getNextSibling()) {
                                newText += '\n';
                                runningOffset += 1;
                            }
                        }
                    } else if ($isMessageBadgeNode(node)) {
                        const msgId = node.__messageId;
                        const originalMsg = messageMap.get(msgId);

                        if (originalMsg) {
                            // Existing message: update position
                            updatedMessages.push({
                                ...originalMsg,
                                start: runningOffset,
                                end: runningOffset
                            });
                        } else {
                            // NEW: Badge not in messages array - create metadata
                            const parsedId = parseMessageId(msgId);
                            updatedMessages.push({
                                id: parsedId,
                                start: runningOffset,
                                metadata: {
                                    role: node.__role,
                                    status: 'Done',
                                    timestamp: {
                                        replica_id: 0,
                                        value: Date.now()
                                    }
                                }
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

                newSections.sort((a, b) => a.range.start - b.range.start);

                // Sort messages by their position to maintain order
                updatedMessages.sort((a, b) => a.start - b.start);

                if (newText !== lastSyncedText.current) {
                    lastSyncedText.current = newText;
                    onChatUpdate(newText);
                }

                if (
                    newSections.length !== slashCommandSections.length ||
                    JSON.stringify(newSections) !== JSON.stringify(slashCommandSections)
                ) {
                    onSlashCommandSectionsChange(newSections);
                }

                const messagesChanged =
                    updatedMessages.length !== messages.length ||
                    updatedMessages.some((m, i) => {
                        const orig = messages[i];
                        return !orig || m.start !== orig.start || m.id.value !== orig.id.value;
                    });

                if (messagesChanged) {
                    onMessagesChange(updatedMessages);
                }
            });
        });
    }, [editor, onChatUpdate, onSlashCommandSectionsChange, onMessagesChange, messages, slashCommandSections]);

    return null;
}
