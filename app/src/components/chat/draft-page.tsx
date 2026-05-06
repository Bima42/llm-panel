import { useEffect, useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useShallow } from 'zustand/react/shallow';
import { Navbar } from './navbar';
import { Chat } from './chat';
import { Footer } from './footer';
import { DraftChat, UpdateChatInput } from '@/types/TChat';
import { MessageMetadata } from '@/types/TMessage';
import { useChatStore, useTabStore } from '@/providers/store-provider';
import { tabStore } from '@/stores/tab-store';
import { TabStreamProvider } from '@/providers/tab-stream-provider';

const DEFAULT_MODEL_ID = 'anthropic/claude-3.5-sonnet';

function makeInitialMessage(): MessageMetadata {
    return { id: { replica_id: 0, value: 0 }, start: 0, metadata: { role: 'user', status: 'Done', timestamp: { replica_id: 0, value: 0 } } };
}

interface DraftPageProps {
    tabId: string;
    isActive: boolean;
}

export const DraftPage = ({ tabId, isActive }: DraftPageProps) => {
    const navigate = useNavigate();
    const [localDraft, setLocalDraft] = useState<DraftChat | null>(null);
    const { promoteDraft, setCurrentDraft, updateDraft } = useChatStore(
        useShallow((s) => ({
            promoteDraft: s.promoteDraft,
            setCurrentDraft: s.setCurrentDraft,
            updateDraft: s.updateDraft,
        })),
    );
    const { updateTabChatId } = useTabStore(
        useShallow((s) => ({ updateTabChatId: s.updateTabChatId })),
    );

    // Initialize the local draft on mount
    useEffect(() => {
        async function init() {
            let fileExclusions: string[] = [];
            try {
                const settings = await window.electronAPI.database.getSettings();
                if (settings?.globalFileExclusions) fileExclusions = settings.globalFileExclusions;
            } catch {
                // non-fatal
            }
            const tab = tabStore.getState().tabs.find((t) => t.id === tabId);
            const draft: DraftChat = {
                name: 'New Chat',
                worktree: tab?.worktree ?? '/no/worktree/selected',
                model: DEFAULT_MODEL_ID,
                fileExclusions,
                text: '',
                messages: [makeInitialMessage()],
                collapsible_blocks: [],
                images: [],
            };
            setLocalDraft(draft);
        }
        init();
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Push local draft into the store when this tab is active, so Footer token counts,
    // model selector, and send read the right draft. This must depend on `localDraft`
    // as well as `isActive` because the initial draft is set asynchronously after
    // mount; without that dep, the store is never populated for the first-loaded tab,
    // and actions like setLLMModel silently no-op. The store->local mirror below uses
    // reference equality (storeDraft !== localDraft) to prevent an echo loop: after
    // we push here, setCurrentDraft stores the same reference, so the mirror skips.
    useEffect(() => {
        if (isActive && localDraft) {
            setCurrentDraft(localDraft);
        }
    }, [isActive, localDraft, setCurrentDraft]);

    // While active, mirror store changes (e.g. worktree from titlebar) back to local
    // state. Guard with reference equality so echoes of our own writes do not re-trigger.
    const storeDraft = useChatStore((s) => s.currentDraft);
    useEffect(() => {
        if (isActive && storeDraft && storeDraft !== localDraft) {
            setLocalDraft(storeDraft);
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [storeDraft, isActive]);

    const handlePromote = async () => {
        const newId = await promoteDraft();
        if (newId) {
            updateTabChatId(tabId, newId);
            navigate({ to: '/chat/$id', params: { id: newId }, replace: true });
        }
    };

    const handleChatUpdate = async (updates: UpdateChatInput) => {
        if (!localDraft) return;
        if (isActive) {
            // Route through the store; storeDraft effect will mirror it back to localDraft
            updateDraft(updates as Partial<DraftChat>);
        } else {
            setLocalDraft((prev) => (prev ? { ...prev, ...updates } : null));
        }
        if (updates.text !== undefined && updates.text !== '') {
            await handlePromote();
        }
    };

    const handleTitleChange = async (newName: string) => {
        if (isActive) {
            updateDraft({ name: newName });
        } else {
            setLocalDraft((prev) => (prev ? { ...prev, name: newName } : null));
        }
        if (newName !== 'New Chat') {
            await handlePromote();
        }
    };

    return (
        <TabStreamProvider tabId={tabId}>
            <div className="h-full flex flex-col bg-background">
                <Navbar chat={localDraft} onTitleChange={handleTitleChange} />
                <Chat chat={localDraft} onChatUpdate={handleChatUpdate} />
                <Footer />
            </div>
        </TabStreamProvider>
    );
};
