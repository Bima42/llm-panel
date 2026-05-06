import { useLexicalComposerContext } from "@lexical/react/LexicalComposerContext";
import {
    $createParagraphNode,
    $getRoot,
    $getSelection,
    $isRangeSelection,
    COMMAND_PRIORITY_CRITICAL,
    COMMAND_PRIORITY_HIGH,
    KEY_ENTER_COMMAND,
    KEY_ESCAPE_COMMAND
} from 'lexical';
import { useEffect } from 'react';
import { useChatStore, useAgentStore, useTabStore } from '@/providers/store-provider';
import { useTabStream } from '@/providers/tab-stream-provider';
import { isSendMessage, isInsertMessageBadge } from '@/editor/shortcuts/shortcuts';
import { $createMessageBadgeNode, $isMessageBadgeNode } from '@/editor/nodes/message-badge-node';

export default function ShortcutsPlugin() {
  const [editor] = useLexicalComposerContext();

    const { promoteDraft, currentDraft, getModel, getMessages, hasContent } = useChatStore((state) => state);
    const { sendMessages, cancelStream, isAnyDraftStreaming } = useAgentStore((state) => state);
    const { tabId, currentStreamId, setCurrentStreamId } = useTabStream();

    const tabs = useTabStore((state) => state.tabs);
    const tabStreamIds = useTabStore((state) => state.tabStreamIds);

    // Subscribe to this tab's stream state only
    const isStreaming = useAgentStore((state) =>
        currentStreamId ? state.streams.get(currentStreamId)?.isStreaming ?? false : false,
    );

    const activeTab = tabs.find((t) => t.id === tabId);
    const isCurrentTabDraft = activeTab?.chatId === null;

    // TODO: Only one draft can stream at a time. Multi-draft concurrent streaming
    // requires rethinking draft identity (each draft needs a stable ID before promotion).
    // See .claude/issues/11-draft-concurrent-stream-guard.md for context.
    const isBlockedByDraftStream =
        !isStreaming && isCurrentTabDraft && isAnyDraftStreaming(tabs, tabStreamIds, tabId);

  useEffect(() => {
    const removeEnter = editor.registerCommand(
      KEY_ENTER_COMMAND,
      (event: KeyboardEvent | null) => {
        if (!event) return false;

        if (isInsertMessageBadge(event)) {
          event.preventDefault();

          if (isStreaming) return true;

          editor.update(() => {
            const selection = $getSelection();
            if (!$isRangeSelection(selection)) return;

            const anchorNode = selection.anchor.getNode();
            let currentBlock = anchorNode;
            while (
              currentBlock.getParent()?.getKey() !== "root" &&
              currentBlock.getParent() !== null
            ) {
              currentBlock = currentBlock.getParent()!;
            }

            const root = $getRoot();
            let maxValue = -1;
            for (const child of root.getChildren()) {
              if ($isMessageBadgeNode(child)) {
                const value = parseInt(child.__messageId.split("-")[1], 10) || 0;
                maxValue = Math.max(maxValue, value);
              }
            }
            const nextId = `0-${maxValue + 1}`;

            const badge = $createMessageBadgeNode("user", nextId);
            currentBlock.insertAfter(badge);

            const newPara = $createParagraphNode();
            badge.insertAfter(newPara);
            newPara.selectEnd();
          });

          return true;
        }

        if (isSendMessage(event)) {
          event.preventDefault();

          if (isStreaming) {
            return true;
          }

                    if (isBlockedByDraftStream) {
                        return true;
                    }

                    (async () => {
                        if (currentDraft) {
                            await promoteDraft();
                        }
                        const model = getModel();
                        if (model && hasContent()) {
                            const streamId = sendMessages(getMessages(), model);
                            if (streamId) setCurrentStreamId(streamId);
                        }
                    })();

          return true;
        }

        return false;
      },
      COMMAND_PRIORITY_HIGH,
    );

        const removeEscape = editor.registerCommand(
            KEY_ESCAPE_COMMAND,
            () => {
                if (isStreaming && currentStreamId) {
                    cancelStream(currentStreamId);
                    return true;
                }
                return false;
            },
            COMMAND_PRIORITY_CRITICAL
        );

        return () => {
            removeEnter();
            removeEscape();
        };
    }, [editor, isStreaming, isBlockedByDraftStream, currentDraft, promoteDraft, getModel, getMessages, hasContent, sendMessages, cancelStream, currentStreamId, setCurrentStreamId]);

    return null;
}
