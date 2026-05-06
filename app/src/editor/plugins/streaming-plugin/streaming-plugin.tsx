import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { useEffect, useRef, useCallback } from 'react';
import { $getRoot, $createParagraphNode, $createTextNode, ParagraphNode, TextNode } from 'lexical';
import { useAgentStore } from '@/providers/store-provider';
import { useTabStream } from '@/providers/tab-stream-provider';
import { $createMessageBadgeNode } from '@/editor/nodes/message-badge-node';
import { useChatEditor } from '@/editor/providers/chat-editor-provider';

export default function StreamingPlugin() {
    const [editor] = useLexicalComposerContext();

    const { messages } = useChatEditor();
    const { currentStreamId } = useTabStream();
    const { setStreamingMessageId } = useAgentStore((state) => state);

    // Subscribe to this tab's stream state
    const isStreaming = useAgentStore((state) =>
        currentStreamId ? state.streams.get(currentStreamId)?.isStreaming ?? false : false,
    );
    const assistantResponse = useAgentStore((state) =>
        currentStreamId ? state.streams.get(currentStreamId)?.assistantResponse ?? '' : '',
    );

    // Track streaming state
    const streamingNodeKey = useRef<string | null>(null);
    const lastProcessedLength = useRef(0);
    const pendingUpdate = useRef<number | null>(null);
    const wasStreaming = useRef(false);
    const activeStreamId = useRef<string | null>(null);

    const getNextMessageId = useCallback(() => {
        const maxValue = messages.reduce((max, m) => Math.max(max, m.id.value), -1);
        return `0-${maxValue + 1}`;
    }, [messages]);

    // Insert assistant badge and prepare streaming area
    const startStreaming = useCallback(
        (streamId: string) => {
            const assistantMsgId = getNextMessageId();
            setStreamingMessageId(streamId, assistantMsgId);

            editor.update(() => {
                const root = $getRoot();

                const assistantBadge = $createMessageBadgeNode('assistant', assistantMsgId);
                root.append(assistantBadge);

                // Create the paragraph for streaming content
                const streamingPara = $createParagraphNode();
                root.append(streamingPara);

                // Store reference
                streamingNodeKey.current = streamingPara.getKey();
                lastProcessedLength.current = 0;
            });
        },
        [editor, getNextMessageId, setStreamingMessageId],
    );

    // End streaming: insert user badge
    const endStreaming = useCallback(
        (streamId: string) => {
            setStreamingMessageId(streamId, null);

            editor.update(() => {
                const root = $getRoot();

                // Get next ID (after the assistant message we just added)
                const maxValue = messages.reduce((max, m) => Math.max(max, m.id.value), -1);
                // +2 because: +1 was assistant, +2 is new user
                const userMsgId = `0-${maxValue + 2}`;

                const userBadge = $createMessageBadgeNode('user', userMsgId);
                root.append(userBadge);

                // Insert empty paragraph for next user input and move selection there
                const newPara = $createParagraphNode();
                root.append(newPara);
                newPara.selectEnd();

                // Reset stored references
                streamingNodeKey.current = null;
                lastProcessedLength.current = 0;
            });
        },
        [editor, messages, setStreamingMessageId],
    );

    const appendContent = useCallback(
        (newContent: string) => {
            if (!streamingNodeKey.current || !newContent) return;

            editor.update(
                () => {
                    const streamingNode = editor.getEditorState().read(() => {
                        const root = $getRoot();
                        return root.getChildren().find((node) => node.getKey() === streamingNodeKey.current) as
                            | ParagraphNode
                            | undefined;
                    });

                    if (!streamingNode) return;

                    const lines = newContent.split('\n');

                    if (lines.length === 1) {
                        // Simple case: just append text
                        const lastChild = streamingNode.getLastChild();
                        if (lastChild instanceof TextNode) {
                            lastChild.setTextContent(lastChild.getTextContent() + lines[0]);
                        } else {
                            streamingNode.append($createTextNode(lines[0]));
                        }
                    } else {
                        // Multi-line: append first part, create new paragraphs for rest
                        let currentPara = streamingNode;

                        lines.forEach((line, index) => {
                            if (index === 0) {
                                // Append to current streaming paragraph
                                const lastChild = currentPara.getLastChild();
                                if (lastChild instanceof TextNode) {
                                    lastChild.setTextContent(lastChild.getTextContent() + line);
                                } else if (line) {
                                    currentPara.append($createTextNode(line));
                                }
                            } else {
                                // Create new paragraph
                                const newPara = $createParagraphNode();
                                if (line) {
                                    newPara.append($createTextNode(line));
                                }
                                // Insert after current streaming area but before any trailing nodes
                                currentPara.insertAfter(newPara);
                                currentPara = newPara;
                                // Update streaming node reference to the last paragraph
                                streamingNodeKey.current = newPara.getKey();
                            }
                        });
                    }
                },
                { tag: 'streaming' }
            );
        },
        [editor]
    );

    // Handle streaming start
    useEffect(() => {
        if (isStreaming && !wasStreaming.current && currentStreamId) {
            wasStreaming.current = true;
            activeStreamId.current = currentStreamId;
            startStreaming(currentStreamId);
        }
    }, [isStreaming, startStreaming, currentStreamId]);

    // Handle streaming content (batched)
    useEffect(() => {
        if (!isStreaming || !streamingNodeKey.current) return;

        // Cancel any pending update
        if (pendingUpdate.current) {
            cancelAnimationFrame(pendingUpdate.current);
        }

        pendingUpdate.current = requestAnimationFrame(() => {
            const newContent = assistantResponse.slice(lastProcessedLength.current);
            if (newContent) {
                lastProcessedLength.current = assistantResponse.length;
                appendContent(newContent);
            }
        });

        return () => {
            if (pendingUpdate.current) {
                cancelAnimationFrame(pendingUpdate.current);
                pendingUpdate.current = null;
            }
        };
    }, [assistantResponse, isStreaming, appendContent]);

    // Handle streaming end
    useEffect(() => {
        if (!isStreaming && wasStreaming.current) {
            wasStreaming.current = false;
            const endedStreamId = activeStreamId.current;
            activeStreamId.current = null;

            // Flush any remaining content
            if (pendingUpdate.current) {
                cancelAnimationFrame(pendingUpdate.current);
                pendingUpdate.current = null;
            }

            const remainingContent = assistantResponse.slice(lastProcessedLength.current);
            if (remainingContent) {
                appendContent(remainingContent);
            }

            // Small delay to ensure final content is rendered before adding user badge
            if (endedStreamId) {
                requestAnimationFrame(() => {
                    endStreaming(endedStreamId);
                });
            }
        }
    }, [isStreaming, assistantResponse, appendContent, endStreaming]);

    return null;
}
