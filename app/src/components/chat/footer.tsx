import { SimpleButton } from '@/components/ui/simple-button';
import { ArrowUp, ChevronDown, Square } from 'lucide-react';
import { ModelSelectorDropdown } from './model-selector-dropdown';
import { useChatStore, useAgentStore } from '@/providers/store-provider';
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
    const { currentDraft, promoteDraft, getModel, getMessages, hasContent, getTokenCount, getMaxContext } = useChatStore((state) => state);
    const { sendMessages, isStreaming } = useAgentStore((state) => state);

    const activeModel = getModel();
    const canSend = hasContent();

    const handleSend = async () => {
        if (isStreaming) return;

        if (currentDraft) {
            await promoteDraft();
        }
        const model = getModel();
        if (model && hasContent()) {
            sendMessages(getMessages(), model);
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
                    disabled={!canSend && !isStreaming}
                    onClick={handleSend}
                />
            </div>
        </div>
    );
};