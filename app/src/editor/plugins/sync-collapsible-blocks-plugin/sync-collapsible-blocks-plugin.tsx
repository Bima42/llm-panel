import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { useEffect, useRef } from 'react';
import { useChatEditor } from '@/editor/providers/chat-editor-provider';
import { $getRoot, LexicalNode, $isTextNode, $isParagraphNode, EditorState } from 'lexical';
import { $isMessageBadgeNode } from '@/editor/nodes/message-badge-node';
import { $isImageNode } from '@/editor/nodes/image-node';
import { CollapsibleBlockSection } from '@/types/TCollapsibleBlock';
import { MessageMetadata } from '@/types/TMessage';
import { ChatImage } from '@/types/TChat';
import {
    $isCollapsibleNode,
    CollapsibleNode,
    ChildSection
} from '@/editor/nodes/collapsible/collapsible-node';

const SYNC_DEBOUNCE_MS = 300;
const IDLE_TIMEOUT_MS = 2000;
const HAS_IDLE_CALLBACK = typeof requestIdleCallback === 'function';

function parseMessageId(msgId: string): { replica_id: number; value: number } {
    const parts = msgId.split('-');
    return {
        replica_id: parseInt(parts[0], 10) || 0,
        value: parseInt(parts[1], 10) || 0
    };
}

function extractCollapsibleNode(
    node: CollapsibleNode,
    runningOffset: number
): { text: string; offset: number; sections: CollapsibleBlockSection[] } {
    if (node.__status !== 'ready') {
        return { text: '', offset: runningOffset, sections: [] };
    }

    const text = node.__content;
    const sectionStart = runningOffset;
    const sectionEnd = sectionStart + text.length;
    const sections: CollapsibleBlockSection[] = [];

    sections.push({
        range: { start: sectionStart, end: sectionEnd },
        icon: node.__icon,
        label: node.__label,
        metadata: node.__metadata
    });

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
        node.getChildren().forEach((child) => {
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

function extractFromEditorState(currentMessages: MessageMetadata[]): {
    newText: string;
    newSections: CollapsibleBlockSection[];
    updatedMessages: MessageMetadata[];
    newImages: ChatImage[];
} {
    let runningOffset = 0;
    let newText = '';
    const newSections: CollapsibleBlockSection[] = [];
    const updatedMessages: MessageMetadata[] = [];
    const newImages: ChatImage[] = [];

    const messageMap = new Map(
        currentMessages.map((m) => [`${m.id.replica_id}-${m.id.value}`, m])
    );

    const children = $getRoot().getChildren();

    for (const node of children) {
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

        if ($isImageNode(node)) {
            newImages.push({
                id: node.__imageId,
                start: runningOffset,
                extension: node.__extension,
                width: node.__width,
                height: node.__height
            });
            continue;
        }

        if ($isParagraphNode(node)) {
            const result = processNodeRecursive(node, runningOffset);
            newText += result.text;
            newSections.push(...result.sections);
            runningOffset = result.offset;

            if (node.getNextSibling()) {
                newText += '\n';
                runningOffset += 1;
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

    newSections.sort((a, b) => {
        if (a.range.start !== b.range.start) return a.range.start - b.range.start;
        const sizeA = a.range.end - a.range.start;
        const sizeB = b.range.end - b.range.start;
        return sizeB - sizeA;
    });

    updatedMessages.sort((a, b) => a.start - b.start);
    newImages.sort((a, b) => a.start - b.start);

    return { newText, newSections, updatedMessages, newImages };
}

export default function SyncCollapsibleBlocksPlugin() {
    const [editor] = useLexicalComposerContext();
    const {
        onCollapsibleBlocksChange,
        onChatUpdate,
        onMessagesChange,
        onImagesChange,
        messages
    } = useChatEditor();

    const onChatUpdateRef = useRef(onChatUpdate);
    const onCollapsibleBlocksChangeRef = useRef(onCollapsibleBlocksChange);
    const onMessagesChangeRef = useRef(onMessagesChange);
    const onImagesChangeRef = useRef(onImagesChange);
    const messagesRef = useRef(messages);

    useEffect(() => {
        onChatUpdateRef.current = onChatUpdate;
    }, [onChatUpdate]);
    useEffect(() => {
        onCollapsibleBlocksChangeRef.current = onCollapsibleBlocksChange;
    }, [onCollapsibleBlocksChange]);
    useEffect(() => {
        onMessagesChangeRef.current = onMessagesChange;
    }, [onMessagesChange]);
    useEffect(() => {
        onImagesChangeRef.current = onImagesChange;
    }, [onImagesChange]);
    useEffect(() => {
        messagesRef.current = messages;
    }, [messages]);

    const lastSyncedText = useRef<string | null>(null);
    const lastSyncedBlocksJson = useRef<string>('[]');
    const lastSyncedMessagesJson = useRef<string>('[]');
    const lastSyncedImagesJson = useRef<string>('[]');

    useEffect(() => {
        let syncTimeout: ReturnType<typeof setTimeout> | null = null;
        let idleHandle: number | null = null;
        let latestEditorState: EditorState | null = null;

        const cancelPendingIdle = () => {
            if (idleHandle !== null) {
                cancelIdleCallback(idleHandle);
                idleHandle = null;
            }
        };

        const scheduleExtraction = (doExtraction: () => void) => {
            if (HAS_IDLE_CALLBACK) {
                idleHandle = requestIdleCallback(doExtraction, { timeout: IDLE_TIMEOUT_MS });
            } else {
                doExtraction();
            }
        };

        const unregister = editor.registerUpdateListener(({ editorState, tags }) => {
            if (tags.has('streaming')) return;

            latestEditorState = editorState;

            if (syncTimeout) clearTimeout(syncTimeout);
            cancelPendingIdle();

            syncTimeout = setTimeout(() => {
                if (!latestEditorState) return;
                const stateToRead = latestEditorState;
                latestEditorState = null;

                scheduleExtraction(() => {
                    idleHandle = null;
                    stateToRead.read(() => {
                        const { newText, newSections, updatedMessages, newImages } =
                            extractFromEditorState(messagesRef.current);

                        if (newText !== lastSyncedText.current) {
                            lastSyncedText.current = newText;
                            onChatUpdateRef.current(newText);
                        }

                        const blocksJson = JSON.stringify(newSections);
                        if (blocksJson !== lastSyncedBlocksJson.current) {
                            lastSyncedBlocksJson.current = blocksJson;
                            onCollapsibleBlocksChangeRef.current(newSections);
                        }

                        const messagesJson = JSON.stringify(updatedMessages);
                        if (messagesJson !== lastSyncedMessagesJson.current) {
                            lastSyncedMessagesJson.current = messagesJson;
                            onMessagesChangeRef.current(updatedMessages);
                        }

                        const imagesJson = JSON.stringify(newImages);
                        if (imagesJson !== lastSyncedImagesJson.current) {
                            lastSyncedImagesJson.current = imagesJson;
                            onImagesChangeRef.current(newImages);
                        }
                    });
                });
            }, SYNC_DEBOUNCE_MS);
        });

        return () => {
            unregister();
            if (syncTimeout) clearTimeout(syncTimeout);
            cancelPendingIdle();
        };
    }, [editor]);

    return null;
}