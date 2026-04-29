import { createRootRoute, Outlet, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { useChatStore, useTabStore } from "@/providers/store-provider";
import type { Tab } from "@/stores/tab-store";
import { WindowTitleBar } from "@/components/layout/title-bar";
import { TabBar } from "@/components/layout/tab-bar";
import { Toaster } from "@/components/ui/sonner";
import { useMenuNavigation } from "@/hooks/use-menu-navigation";

function RootComponent() {
  const { fetchModels, currentChat, currentDraft, loadChat } = useChatStore((state) => state);
  const { activeTabId, openTab, updateTabTitle, updateTabWorktree, restoreTabs } = useTabStore((state) => state);
  const navigate = useNavigate();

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
        return;
      }

      const activeId = savedTabs.find((t) => t.id === persisted!.activeTabId)
        ? persisted!.activeTabId
        : savedTabs[0].id;

      restoreTabs(savedTabs, activeId);

      const activeTab = savedTabs.find((t) => t.id === activeId)!;
      await loadChat(activeTab.chatId!);
      navigate({ to: "/chat/$id", params: { id: activeTab.chatId! } });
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

  return (
    <main className="bg-surface-warm h-screen w-screen flex flex-col overflow-hidden">
      <WindowTitleBar />
      <TabBar />
      <Toaster />

      <div className="flex-1 overflow-hidden relative">
        <Outlet />
      </div>
    </main>
  );
}

export const Route = createRootRoute({
  component: RootComponent,
});
