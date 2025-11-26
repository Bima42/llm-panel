import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { useEffect, useRef } from 'react';
import { useChatEditor } from '@/components/editor/providers/chat-editor-context';
import { $getRoot, LexicalNode } from 'lexical';
import { $isFileContentNode } from '@/components/editor/nodes/file-node';
import { $isFolderContentNode } from '@/components/editor/nodes/folder-node';
import { $isMessageBadgeNode } from '@/components/editor/nodes/message-badge-node';
import { SlashCommandOutputSection } from '@/types/TSlashCommand';
import { MessageMetadata } from '@/types/TMessage';

// Helper to process a FileContentNode and return its text + section metadata
function processFileNode(
    node: LexicalNode,
    runningOffset: number
): { text: string; section: SlashCommandOutputSection; newOffset: number } | null {
    if (!$isFileContentNode(node)) return null;

    const nodeText = node.getTextContent();
    const start = runningOffset;
    const end = runningOffset + nodeText.length;

    // Parse metadata from text - first line: ```extension filePath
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
        return editor.registerUpdateListener(({ editorState }) => {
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
                        // Process FolderContentNode
                        const folderStart = runningOffset;
                        const folderChildren = node.getChildren();
                        let folderText = '';

                        // Process each file inside the folder
                        for (const childNode of folderChildren) {
                            if ($isFileContentNode(childNode)) {
                                const fileResult = processFileNode(childNode, runningOffset);
                                if (fileResult) {
                                    folderText += fileResult.text;
                                    newSections.push(fileResult.section);
                                    runningOffset = fileResult.newOffset;

                                    // Add newline between files in folder
                                    if (childNode !== folderChildren[folderChildren.length - 1]) {
                                        folderText += '\n';
                                        runningOffset += 1;
                                    }
                                }
                            }
                        }

                        const folderEnd = runningOffset;

                        // Add the folder section (wrapping all files)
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
                        // Standalone FileContentNode (not in folder)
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

                // Sort sections by start position for consistent ordering
                newSections.sort((a, b) => a.range.start - b.range.start);

                // 1. Update Text
                if (newText !== lastSyncedText.current) {
                    lastSyncedText.current = newText;
                    onChatUpdate(newText);
                }

                // 2. Update Sections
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
