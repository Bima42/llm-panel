import { useLexicalComposerContext } from "@lexical/react/LexicalComposerContext";
import {
  $createParagraphNode,
  $createTextNode,
  $getRoot,
  type ParagraphNode,
  TextNode,
} from "lexical";
import { useCallback, useEffect, useRef } from "react";
import { $createMessageBadgeNode } from "@/editor/nodes/message-badge-node";
import { useChatEditor } from "@/editor/providers/chat-editor-provider";
import { useAgentStore } from "@/providers/store-provider";

export default function StreamingPlugin() {
  const [editor] = useLexicalComposerContext();

  const { chat, messages } = useChatEditor();
  const { isStreaming, assistantResponse, setStreamingMessageId, streamingChatKey, setStreamingChatKey } = useAgentStore((state) => state);

  const myChatKey = "id" in chat ? (chat as { id: string }).id : "draft";

  // Track streaming state
  const streamingNodeKey = useRef<string | null>(null);
  const lastProcessedLength = useRef(0);
  const pendingUpdate = useRef<number | null>(null);
  const wasStreaming = useRef(false);

  const getNextMessageId = useCallback(() => {
    const maxValue = messages.reduce((max, m) => Math.max(max, m.id.value), -1);
    return `0-${maxValue + 1}`;
  }, [messages]);

  // Insert assistant badge and prepare streaming area
  const startStreaming = useCallback(() => {
    setStreamingChatKey(myChatKey);
    const assistantMsgId = getNextMessageId();
    setStreamingMessageId(assistantMsgId);

    editor.update(() => {
      const root = $getRoot();

      const assistantBadge = $createMessageBadgeNode("assistant", assistantMsgId);
      root.append(assistantBadge);

      // Create the paragraph for streaming content
      const streamingPara = $createParagraphNode();
      root.append(streamingPara);

      // Store reference
      streamingNodeKey.current = streamingPara.getKey();
      lastProcessedLength.current = 0;
    });
  }, [editor, getNextMessageId, myChatKey, setStreamingChatKey]);

  // End streaming: insert user badge
  const endStreaming = useCallback(() => {
    setStreamingMessageId(null);

    editor.update(() => {
      const root = $getRoot();

      // Get next ID (after the assistant message we just added)
      const maxValue = messages.reduce((max, m) => Math.max(max, m.id.value), -1);
      // +2 because: +1 was assistant, +2 is new user
      const userMsgId = `0-${maxValue + 2}`;

      const userBadge = $createMessageBadgeNode("user", userMsgId);
      root.append(userBadge);

      // Insert empty paragraph for next user input and move selection there
      const newPara = $createParagraphNode();
      root.append(newPara);
      newPara.selectEnd();

      // Reset stored references
      streamingNodeKey.current = null;
      lastProcessedLength.current = 0;
    });
  }, [editor, messages]);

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

          const lines = newContent.split("\n");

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
        { tag: "streaming" },
      );
    },
    [editor],
  );

  // Handle streaming start — only react if no other editor has claimed this stream
  useEffect(() => {
    if (isStreaming && !wasStreaming.current && (!streamingChatKey || streamingChatKey === myChatKey)) {
      wasStreaming.current = true;
      startStreaming();
    }
  }, [isStreaming, startStreaming, streamingChatKey, myChatKey]);

  // Handle streaming content (batched)
  useEffect(() => {
    if (!isStreaming || !streamingNodeKey.current || streamingChatKey !== myChatKey) return;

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
      pendingUpdate.current = null;
    });

    return () => {
      if (pendingUpdate.current) {
        cancelAnimationFrame(pendingUpdate.current);
        pendingUpdate.current = null;
      }
    };
  }, [assistantResponse, isStreaming, appendContent, streamingChatKey, myChatKey]);

  // Handle streaming end
  useEffect(() => {
    if (!isStreaming && wasStreaming.current) {
      wasStreaming.current = false;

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
      requestAnimationFrame(() => {
        endStreaming();
      });
    }
  }, [isStreaming, assistantResponse, appendContent, endStreaming]);

  return null;
}
