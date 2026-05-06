import { SimpleButton } from '@/components/ui/simple-button';
import { ArrowUp, ChevronDown, Square } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { ModelSelectorDropdown } from './model-selector-dropdown';
import { useChatStore, useAgentStore, useTabStore } from '@/providers/store-provider';
import { useTabStream } from '@/providers/tab-stream-provider';
import { formatTokenCount } from '@/lib/token-counter';

const TokenCounter = ({ tokenCount, maxContext }: { tokenCount: number; maxContext: number }) => {
    const isNearLimit = tokenCount > maxContext * 0.9;

    return (
        <div className={`text-xs ${isNearLimit ? 'text-red-500 font-medium' : 'text-muted-foreground'}`}>
            {formatTokenCount(tokenCount)} / {formatTokenCount(maxContext)}
        </div>
    );
};

export const Footer = () => {
    const { currentDraft, promoteDraft, getModel, getMessages, hasContent, getTokenCount, getMaxContext } = useChatStore(
        useShallow((s) => ({ currentDraft: s.currentDraft, promoteDraft: s.promoteDraft, getModel: s.getModel, getMessages: s.getMessages, hasContent: s.hasContent, getTokenCount: s.getTokenCount, getMaxContext: s.getMaxContext })),
    );
    const { sendMessages, isAnyDraftStreaming } = useAgentStore(
        useShallow((s) => ({ sendMessages: s.sendMessages, isAnyDraftStreaming: s.isAnyDraftStreaming })),
    );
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

    const activeModel = getModel();
    const canSend = hasContent();

    const handleSend = async () => {
        if (isStreaming) return;
        if (isBlockedByDraftStream) return;

        if (currentDraft) {
            await promoteDraft();
        }
        const model = getModel();
        if (model && hasContent()) {
            const streamId = sendMessages(getMessages(), model);
            if (streamId) setCurrentStreamId(streamId);
        }
    };

    return (
        <div className="w-full bg-background border-t border-border px-4 py-1.5">
            <div className="flex items-center justify-end gap-3">
                <TokenCounter tokenCount={getTokenCount()} maxContext={getMaxContext()} />

                <ModelSelectorDropdown>
                    <SimpleButton
                        icon={ChevronDown}
                        text={activeModel?.name || 'Select model'}
                        label="Select model"
                        size="sm"
                        textSize="xs"
                        rounded="md"
                        className="text-muted-foreground hover:bg-secondary-hover"
                        onClick={() => {}}
                        disabled={isStreaming}
                    />
                </ModelSelectorDropdown>

                <SimpleButton
                    icon={isStreaming ? Square : ArrowUp}
                    text={isStreaming ? 'Stop' : 'Send'}
                    label={isStreaming ? 'Stop generation' : 'Send message'}
                    size="sm"
                    textSize="xs"
                    rounded="md"
                    className={`${
                        isStreaming
                            ? 'text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20'
                            : 'text-secondary-foreground hover:bg-secondary-hover'
                    }`}
                    disabled={!isStreaming && (!canSend || isBlockedByDraftStream)}
                    onClick={handleSend}
                />
            </div>
        </div>
    );
};
