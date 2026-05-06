import type { useNavigate } from '@tanstack/react-router';
import { tabStore } from '@/stores/tab-store';

type NavigateFn = ReturnType<typeof useNavigate>;

/**
 * Open the given chat in a new in-app tab and navigate the URL to it.
 * ChatPage mounts itself via TabPanelStack and loads its own data on mount.
 */
export function openChatInNewTab(chatId: string, navigate: NavigateFn): void {
    tabStore.getState().openTab(chatId);
    navigate({ to: '/chat/$id', params: { id: chatId } });
}
