import { createRootRoute, Outlet, useNavigate, useLocation } from '@tanstack/react-router';
import { useEffect } from 'react';
import { useChatStore, useTabStore } from '@/providers/store-provider';
import type { Tab } from '@/stores/tab-store';
import { WindowTitleBar } from '@/components/layout/title-bar';
import { TabBar } from '@/components/layout/tab-bar';
import { TabPanelStack } from '@/components/layout/tab-panel-stack';
import { Toaster } from '@/components/ui/sonner';
import { useMenuNavigation } from '@/hooks/use-menu-navigation';
import { cn } from '@/lib/utils';

function RootComponent() {
    const { fetchModels, currentChat, currentDraft } = useChatStore((state) => state);
    const { activeTabId, openTab, updateTabTitle, updateTabWorktree, restoreTabs } = useTabStore((state) => state);
    const navigate = useNavigate();
    const location = useLocation();

  useEffect(() => {
    fetchModels();
  }, [fetchModels]);

  // Restore persisted tabs on app start, or open a fresh draft if none
  useEffect(() => {
    async function init() {
      const persisted = await window.electronAPI.database.loadTabs();
      const savedTabs = (persisted?.tabs ?? []).filter((t) => t.chatId !== null) as Tab[];

            if (savedTabs.length === 0) {
                openTab();
                navigate({ to: '/draft' });
                return;
            }

      const activeId = savedTabs.find((t) => t.id === persisted!.activeTabId)
        ? persisted!.activeTabId
        : savedTabs[0].id;

      restoreTabs(savedTabs, activeId);

            const activeTab = savedTabs.find((t) => t.id === activeId)!;
            // ChatPage mounts itself and loads its own data; just update the URL
            navigate({ to: '/chat/$id', params: { id: activeTab.chatId! } });
        }
        init();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync active tab title when the active chat/draft name changes
  useEffect(() => {
    if (!activeTabId) return;
    const name = (currentDraft ?? currentChat)?.name;
    if (name) {
      updateTabTitle(activeTabId, name);
    }
  }, [currentChat?.name, currentDraft?.name, activeTabId, updateTabTitle]);

  // Sync active tab worktree when the active chat/draft worktree changes
  useEffect(() => {
    if (!activeTabId) return;
    const worktree = (currentDraft ?? currentChat)?.worktree;
    if (worktree) {
      updateTabWorktree(activeTabId, worktree);
    }
  }, [currentChat?.worktree, currentDraft?.worktree, activeTabId, updateTabWorktree]);

  useMenuNavigation();

    // Tab routes render via the always-mounted TabPanelStack; other routes use Outlet
    const isTabRoute =
        location.pathname === '/' ||
        location.pathname === '/draft' ||
        location.pathname.startsWith('/chat/');

    return (
        <main className="bg-surface-warm h-screen w-screen flex flex-col overflow-hidden">
            <WindowTitleBar />
            <TabBar />
            <Toaster />

            <div className="flex-1 overflow-hidden relative">
                {/* All tab pages stay mounted; only the active one is visible */}
                <div className={cn('absolute inset-0', !isTabRoute && 'hidden')}>
                    <TabPanelStack />
                </div>

                {/* Non-tab routes (settings, history) overlay on top */}
                {!isTabRoute && (
                    <div className="absolute inset-0 bg-background z-10">
                        <Outlet />
                    </div>
                )}
            </div>
        </main>
    );
}

export const Route = createRootRoute({
  component: RootComponent,
});
