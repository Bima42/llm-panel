import type { useNavigate } from '@tanstack/react-router';
import { tabStore } from '@/stores/tab-store';
import { chatStore } from '@/stores/chat-store';

type NavigateFn = ReturnType<typeof useNavigate>;

/**
 * Open the given chat in a new in-app tab and make it the active tab.
 *
 * Mirrors the flow used by TabBar.navigateToTab: create tab (which also
 * activates it), load the chat, propagate worktree onto the new tab,
 * then navigate the router. Used by history surfaces (page, dropdown)
 * to intercept Cmd/Ctrl+click so the browser doesn't open an OS window.
 */
export async function openChatInNewTab(chatId: string, navigate: NavigateFn): Promise<void> {
    tabStore.getState().openTab(chatId);
    await chatStore.getState().loadChat(chatId);

    const loaded = chatStore.getState().currentChat;
    const newActiveTabId = tabStore.getState().activeTabId;
    if (loaded?.worktree && newActiveTabId) {
        tabStore.getState().updateTabWorktree(newActiveTabId, loaded.worktree);
    }

    navigate({ to: '/chat/$id', params: { id: chatId } });
}
