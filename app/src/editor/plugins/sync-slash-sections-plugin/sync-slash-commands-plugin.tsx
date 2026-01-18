import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { useEffect, useRef } from 'react';
import { useChatEditor } from '@/editor/providers/chat-editor-provider';
import { $getRoot, LexicalNode } from 'lexical';
import { $isFolderContentNode } from '@/editor/nodes/folder-node';
import { $isMessageBadgeNode } from '@/editor/nodes/message-badge-node';
import { $isSlashCommandOutputNode } from '@/editor/nodes/slash-command-output-node';
import { SlashCommandOutputSection } from '@/types/TSlashCommand';
import { MessageMetadata } from '@/types/TMessage';

function parseMessageId(msgId: string): { replica_id: number; value: number } {
    const parts = msgId.split('-');
    return {
        replica_id: parseInt(parts[0], 10) || 0,
        value: parseInt(parts[1], 10) || 0
    };
}

/**
 * Processes a SlashCommandOutputNode and returns its text content along with a structured section.
 * @param node - The LexicalNode to process.
 * @param runningOffset - The current offset in the document.
 */
function processOutputNode(
    node: LexicalNode,
    runningOffset: number
): { text: string; section: SlashCommandOutputSection; newOffset: number } | null {
    const isGeneric = $isSlashCommandOutputNode(node);

    if (!isGeneric) return null;

    const nodeText = node.getTextContent();
    const start = runningOffset;
    const end = runningOffset + nodeText.length;

    let section: SlashCommandOutputSection;

    // Generic SlashCommandOutputNode
    const type = node.__outputType;
    const metadata = node.__metadata;
    const label = node.getLabel();

    // Construct metadata object based on type
    let sectionMetadata: any = { value: metadata };

    if (type === 'file') {
        sectionMetadata = {
            filePath: metadata,
            extension: metadata.split('.').pop() || 'txt'
        };
    } else if (type === 'tree') {
        sectionMetadata = {
            rootPath: metadata
        };
    }

    section = {
        range: { start, end },
        icon: node.__icon || 'File',
        label: label,
        type: type,
        metadata: sectionMetadata
    };

    return {
        text: nodeText,
        section,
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
                            const result = processOutputNode(childNode, runningOffset);
                            if (result) {
                                folderText += result.text;
                                newSections.push(result.section);
                                runningOffset = result.newOffset;

                                if (childNode !== folderChildren[folderChildren.length - 1]) {
                                    folderText += '\n';
                                    runningOffset += 1;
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
                    } else {
                        const outputResult = processOutputNode(node, runningOffset);

                        if (outputResult) {
                            newText += outputResult.text;
                            newSections.push(outputResult.section);
                            runningOffset = outputResult.newOffset;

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
                            } else {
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
                }

                newSections.sort((a, b) => a.range.start - b.range.start);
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
