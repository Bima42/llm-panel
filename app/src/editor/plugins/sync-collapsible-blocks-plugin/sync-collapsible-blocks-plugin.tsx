import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { useEffect, useRef } from 'react';
import { useChatEditor } from '@/editor/providers/chat-editor-provider';
import { $getRoot, LexicalNode } from 'lexical';
import { $isFolderContentNode } from '@/editor/nodes/folder-node';
import { $isMessageBadgeNode } from '@/editor/nodes/message-badge-node';
import { $isCollapsibleBlockNode } from '@/editor/nodes/collapsible-block-node';
import { CollapsibleBlockSection } from '@/types/TCollapsibleBlock';
import { MessageMetadata } from '@/types/TMessage';

function parseMessageId(msgId: string): { replica_id: number; value: number } {
    const parts = msgId.split('-');
    return {
        replica_id: parseInt(parts[0], 10) || 0,
        value: parseInt(parts[1], 10) || 0
    };
}

/**
 * Processes a CollapsibleBlockNode and returns its text content along with a structured section.
 * 
 * This function is much simpler than the old processOutputNode because CollapsibleBlockNode
 * has no conditional logic - just direct property access.
 * 
 * @param node - The LexicalNode to process
 * @param runningOffset - The current offset in the document
 * @returns Object with text, section, and new offset, or null if not a CollapsibleBlockNode
 */
function processCollapsibleBlockNode(
    node: LexicalNode,
    runningOffset: number
): { text: string; section: CollapsibleBlockSection; newOffset: number } | null {
    if (!$isCollapsibleBlockNode(node)) return null;

    const nodeText = node.getTextContent();
    const start = runningOffset;
    const end = runningOffset + nodeText.length;

    // Simple extraction - no conditional logic needed
    const section: CollapsibleBlockSection = {
        range: { start, end },
        icon: node.__icon,
        label: node.__label,
        metadata: node.__metadata
    };

    return {
        text: nodeText,
        section,
        newOffset: end
    };
}

/**
 * Plugin that synchronizes the editor state with the database.
 * 
 * This plugin:
 * 1. Listens to editor updates
 * 2. Extracts CollapsibleBlockNodes and their positions
 * 3. Extracts MessageBadgeNodes and their positions
 * 4. Syncs the full text content
 * 5. Calls the appropriate callbacks when changes are detected
 * 
 * The plugin skips updates during streaming for performance.
 */
export default function SyncCollapsibleBlocksPlugin() {
    const [editor] = useLexicalComposerContext();
    const { 
        onCollapsibleBlocksChange, 
        onChatUpdate, 
        onMessagesChange, 
        messages, 
        collapsibleBlocks 
    } = useChatEditor();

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
                const newSections: CollapsibleBlockSection[] = [];
                const updatedMessages: MessageMetadata[] = [];

                const messageMap =
                    messages.length > 0
                        ? new Map(messages.map((m) => [`${m.id.replica_id}-${m.id.value}`, m]))
                        : new Map();

                for (const node of children) {
                    // Handle FolderContentNode (contains CollapsibleBlockNodes)
                    if ($isFolderContentNode(node)) {
                        const folderStart = runningOffset;
                        const folderChildren = node.getChildren();
                        let folderText = '';

                        // Process each CollapsibleBlockNode inside the folder
                        for (const childNode of folderChildren) {
                            const result = processCollapsibleBlockNode(childNode, runningOffset);
                            if (result) {
                                folderText += result.text;
                                newSections.push(result.section);
                                runningOffset = result.newOffset;

                                // Add newline between files in folder
                                if (childNode !== folderChildren[folderChildren.length - 1]) {
                                    folderText += '\n';
                                    runningOffset += 1;
                                }
                            }
                        }

                        const folderEnd = runningOffset;

                        // Add folder section (placed before its children in the array)
                        newSections.unshift({
                            range: { start: folderStart, end: folderEnd },
                            icon: 'Folder',
                            label: node.getFolderName(),
                            metadata: node.getFolderPath()
                        });

                        newText += folderText;

                        // Add newline after folder if there's a next sibling
                        if (node.getNextSibling()) {
                            newText += '\n';
                            runningOffset += 1;
                        }
                    } else {
                        // Try to process as CollapsibleBlockNode
                        const outputResult = processCollapsibleBlockNode(node, runningOffset);

                        if (outputResult) {
                            newText += outputResult.text;
                            newSections.push(outputResult.section);
                            runningOffset = outputResult.newOffset;

                            if (node.getNextSibling()) {
                                newText += '\n';
                                runningOffset += 1;
                            }
                        } else if ($isMessageBadgeNode(node)) {
                            // Handle MessageBadgeNode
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
                            // Regular text content (ParagraphNode, etc.)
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

                // Sort sections by start position
                newSections.sort((a, b) => a.range.start - b.range.start);
                updatedMessages.sort((a, b) => a.start - b.start);

                // Sync text if changed
                if (newText !== lastSyncedText.current) {
                    lastSyncedText.current = newText;
                    onChatUpdate(newText);
                }

                // Sync sections if changed
                if (
                    newSections.length !== collapsibleBlocks.length ||
                    JSON.stringify(newSections) !== JSON.stringify(collapsibleBlocks)
                ) {
                    onCollapsibleBlocksChange(newSections);
                }

                // Sync messages if changed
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
    }, [editor, onChatUpdate, onCollapsibleBlocksChange, onMessagesChange, messages, collapsibleBlocks]);

    return null;
}