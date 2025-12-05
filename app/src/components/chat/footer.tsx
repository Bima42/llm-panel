import { SimpleButton } from '@/components/ui/simple-button';
import { ArrowUp, ChevronDown, Square } from 'lucide-react';
import { ModelSelectorDropdown } from './model-selector-dropdown';
import { useChatStore, useAgentStore } from '@/providers/store-provider';
import { useTokenCount } from '@/hooks/use-token-count';
import { formatTokenCount } from '@/lib/token-counter';

const TokenCounter = () => {
    const { getText, getModel } = useChatStore((state) => state);

    const fullText = getText();
    const tokenCount = useTokenCount(fullText);
    const model = getModel();

    const maxContext = model?.contextLength || 128000;

    const isNearLimit = tokenCount > maxContext * 0.9;

    return (
        <div className={`text-xs ${isNearLimit ? 'text-red-500 font-medium' : 'text-muted-foreground'}`}>
            {formatTokenCount(tokenCount)} / {formatTokenCount(maxContext)}
        </div>
    );
};

export const Footer = () => {
    const { currentChat, currentDraft, promoteDraft, getModel, getText } = useChatStore((state) => state);
    const { sendMessage, isStreaming } = useAgentStore((state) => state);

    const activeModel = getModel();
    const hasText = !!(currentDraft?.text || currentChat?.text);

    const handleSend = async () => {
        if (isStreaming) return;

        if (currentDraft) {
            await promoteDraft();
        }
        const model = getModel();
        const text = getText();

        if (model && text) {
            sendMessage(text, model);
        }
    };

    return (
        <div className="w-full bg-background border-t border-border px-4 py-1.5">
            <div className="flex items-center justify-end gap-3">
                <TokenCounter />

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
                    disabled={!hasText && !isStreaming}
                    onClick={handleSend}
                />
            </div>
        </div>
    );
};
