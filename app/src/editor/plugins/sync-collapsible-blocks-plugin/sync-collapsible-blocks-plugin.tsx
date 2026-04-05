import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { useEffect, useRef } from 'react';
import { useChatEditor } from '@/editor/providers/chat-editor-provider';
import { $getRoot, LexicalNode, $isTextNode, $isParagraphNode } from 'lexical';
import { $isMessageBadgeNode } from '@/editor/nodes/message-badge-node';
import { CollapsibleBlockSection } from '@/types/TCollapsibleBlock';
import { MessageMetadata } from '@/types/TMessage';
import { $isCollapsibleNode, CollapsibleNode, ChildSection } from '@/editor/nodes/collapsible-node';

// ── Helpers ───────────────────────────────────────────────────────────────

function parseMessageId(msgId: string): { replica_id: number; value: number } {
    const parts = msgId.split('-');
    return {
        replica_id: parseInt(parts[0], 10) || 0,
        value: parseInt(parts[1], 10) || 0
    };
}

// ── Extraction du CollapsibleNode ─────────────────────────────────────────

/**
 * Extrait le texte et les sections d'un CollapsibleNode (DecoratorNode inline).
 * Convertit les offsets relatifs des childSections en offsets absolus pour la DB.
 */
function extractCollapsibleNode(
    node: CollapsibleNode,
    runningOffset: number
): { text: string; offset: number; sections: CollapsibleBlockSection[] } {
    const text = node.__content;
    const sectionStart = runningOffset;
    const sectionEnd = sectionStart + text.length;
    const sections: CollapsibleBlockSection[] = [];

    // This node's own section
    sections.push({
        range: { start: sectionStart, end: sectionEnd },
        icon: node.__icon,
        label: node.__label,
        metadata: node.__metadata
    });

    // Convert child sections from relative → absolute offsets
    function addChildSections(children: ChildSection[], parentAbsStart: number) {
        for (const child of children) {
            const absStart = parentAbsStart + child.start;
            const absEnd = parentAbsStart + child.end;
            sections.push({
                range: { start: absStart, end: absEnd },
                icon: child.icon,
                label: child.label,
                metadata: child.metadata
            });
            if (child.children.length > 0) {
                addChildSections(child.children, absStart);
            }
        }
    }

    addChildSections(node.__childSections, sectionStart);

    return { text, offset: sectionEnd, sections };
}

// ── Node Processing ───────────────────────────────────────────────────────

/**
 * Recursively processes a node and its children to extract text and sections.
 * Used for ParagraphNodes that may contain inline nodes.
 */
function processNodeRecursive(
    node: LexicalNode,
    runningOffset: number
): {
    text: string;
    offset: number;
    sections: CollapsibleBlockSection[];
} {
    if ($isCollapsibleNode(node)) {
        const result = extractCollapsibleNode(node, runningOffset);
        return { text: result.text, offset: result.offset, sections: result.sections };
    }

    if ($isParagraphNode(node)) {
        let text = '';
        let offset = runningOffset;
        const sections: CollapsibleBlockSection[] = [];
        node.getChildren().forEach(child => {
            const result = processNodeRecursive(child, offset);
            text += result.text;
            offset = result.offset;
            sections.push(...result.sections);
        });
        return { text, offset, sections };
    }

    if ($isTextNode(node)) {
        const text = node.getTextContent();
        return { text, offset: runningOffset + text.length, sections: [] };
    }

    const text = node.getTextContent();
    return { text, offset: runningOffset + text.length, sections: [] };
}

// ── Plugin ────────────────────────────────────────────────────────────────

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
            // Skip sync during streaming for performance
            if (tags.has('streaming')) return;

            editorState.read(() => {
                const root = $getRoot();
                const children = root.getChildren();

                let runningOffset = 0;
                let newText = '';
                const newSections: CollapsibleBlockSection[] = [];
                const updatedMessages: MessageMetadata[] = [];

                const messageMap = new Map(
                    messages.map((m) => [`${m.id.replica_id}-${m.id.value}`, m])
                );

                for (const node of children) {
                    // ── MessageBadgeNode: record position, no text contribution ──
                    if ($isMessageBadgeNode(node)) {
                        const msgId = node.__messageId;
                        const originalMsg = messageMap.get(msgId);

                        if (originalMsg) {
                            updatedMessages.push({
                                ...originalMsg,
                                start: runningOffset
                            });
                        } else {
                            const parsedId = parseMessageId(msgId);
                            updatedMessages.push({
                                id: parsedId,
                                start: runningOffset,
                                metadata: {
                                    role: node.__role,
                                    status: 'Done',
                                    timestamp: { replica_id: 0, value: Date.now() }
                                }
                            });
                        }
                        continue;
                    }

                    // ── ParagraphNode (free text or inline nodes) ───────
                    if ($isParagraphNode(node)) {
                        const result = processNodeRecursive(node, runningOffset);
                        newText += result.text;
                        newSections.push(...result.sections);
                        runningOffset = result.offset;

                        if (node.getNextSibling()) {
                            newText += '\n';
                            runningOffset += 1;
                        }
                    }
                    // ── Fallback: treat as plain text ─────────────────────────
                    else {
                        const textContent = node.getTextContent();
                        newText += textContent;
                        runningOffset += textContent.length;

                        if (node.getNextSibling()) {
                            newText += '\n';
                            runningOffset += 1;
                        }
                    }
                }

                // Sort sections:
                // - Primary: start asc (left to right in document)
                // - Secondary: size desc (folder before its first child when same start)
                newSections.sort((a, b) => {
                    if (a.range.start !== b.range.start) return a.range.start - b.range.start;
                    const sizeA = a.range.end - a.range.start;
                    const sizeB = b.range.end - b.range.start;
                    return sizeB - sizeA;
                });

                updatedMessages.sort((a, b) => a.start - b.start);

                if (newText !== lastSyncedText.current) {
                    lastSyncedText.current = newText;
                    onChatUpdate(newText);
                }

                if (
                    newSections.length !== collapsibleBlocks.length ||
                    JSON.stringify(newSections) !== JSON.stringify(collapsibleBlocks)
                ) {
                    onCollapsibleBlocksChange(newSections);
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
    }, [editor, onChatUpdate, onCollapsibleBlocksChange, onMessagesChange, messages, collapsibleBlocks]);

    return null;
}