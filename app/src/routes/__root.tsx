import { createRootRoute, Outlet } from "@tanstack/react-router";
import { useEffect } from "react";
import { useChatStore, useTabStore } from "@/providers/store-provider";
import { WindowTitleBar } from "@/components/layout/title-bar";
import { TabBar } from "@/components/layout/tab-bar";
import { Toaster } from "@/components/ui/sonner";
import { useMenuNavigation } from "@/hooks/use-menu-navigation";

function RootComponent() {
  const { fetchModels, currentChat, currentDraft } = useChatStore((state) => state);
  const { tabs, activeTabId, openTab, updateTabTitle, updateTabWorktree } = useTabStore((state) => state);

  useEffect(() => {
    fetchModels();
  }, [fetchModels]);

  // Initialize first tab on app start
  useEffect(() => {
    if (tabs.length === 0) {
      openTab();
    }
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
