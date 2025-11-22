import { useEffect } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { Navbar } from './navbar';
import { Chat } from './chat';
import { Footer } from './footer';
import { UpdateChatInput } from '@/types/TChat';
import { useChatStore } from '@/providers/store-provider';

export const DraftPage = () => {
    const navigate = useNavigate();
    const { currentDraft, initDraft, updateDraft, promoteDraft } = useChatStore((state) => state);

    useEffect(() => {
        initDraft();
    }, [initDraft]);

    const handlePromote = async () => {
        const newId = await promoteDraft();
        if (newId) {
            navigate({ to: '/chat/$id', params: { id: newId }, replace: true });
        }
    };

    const handleChatUpdate = async (updates: UpdateChatInput) => {
        if (updates.text !== undefined && updates.text !== '') {
            updateDraft(updates);
            await handlePromote();
        } else {
            updateDraft(updates);
        }
    };

    const handleTitleChange = async (newName: string) => {
        updateDraft({ name: newName });
        if (newName !== 'New Chat') {
            await handlePromote();
        }
    };

    return (
        <div className="h-full flex flex-col bg-background">
            {/* WorktreeBar removed - moved to TitleBar */}
            <Navbar chat={currentDraft} onTitleChange={handleTitleChange} />
            <Chat chat={currentDraft} onChatUpdate={handleChatUpdate} />
            <Footer />
        </div>
    );
};