import { useLocation } from "@tanstack/react-router";
import { useShallow } from "zustand/react/shallow";
import { useChatStore, useTabStore } from "@/providers/store-provider";
import { Folder } from "lucide-react";

const shrinkPath = (path: string | undefined): string => {
  if (!path) return "No worktree selected";

  const normalizedPath = path.replace(/\\/g, "/");
  const parts = normalizedPath.split("/").filter(Boolean);

  if (parts.length === 0) return path;
  if (parts.length <= 2) return path;

  const lastPart = parts.pop()!;

  const shrunkParts = parts.map((part) => {
    return part.length > 3 ? part.substring(0, 3) : part;
  });

  const prefix = path.startsWith("/") ? "/" : "";

  return `${prefix}${shrunkParts.join("/")}/${lastPart}`;
};

export const WindowTitleBar = () => {
  const location = useLocation();
  const { tabs, activeTabId, updateTabWorktree } = useTabStore(
    useShallow((s) => ({ tabs: s.tabs, activeTabId: s.activeTabId, updateTabWorktree: s.updateTabWorktree })),
  );
  const { hasDraft, hasChat, updateDraft, updateCurrentChat } = useChatStore(
    useShallow((s) => ({ hasDraft: !!s.currentDraft, hasChat: !!s.currentChat, updateDraft: s.updateDraft, updateCurrentChat: s.updateCurrentChat })),
  );
  const activeTab = tabs.find((t) => t.id === activeTabId) ?? null;

  const pathname = location.pathname;
  const isChatRoute = pathname.startsWith("/chat/");
  const isDraftRoute = pathname === "/draft" || pathname === "/";

  const shouldShowWorktree = isChatRoute || isDraftRoute;
  const worktree = activeTab?.worktree;

  let displayPath = "No worktree selected";
  if (worktree) {
    displayPath = worktree.length > 60 ? shrinkPath(worktree) : worktree;
  }

  const handleSelectWorktree = async () => {
    try {
      const result = await window.electronAPI.system.openDirectory();
      if (!result.path) return;

      if (hasDraft) {
        updateDraft({ worktree: result.path });
      } else if (hasChat) {
        await updateCurrentChat({ worktree: result.path });
      }

      if (activeTabId) {
        updateTabWorktree(activeTabId, result.path);
      }
    } catch (error) {
      console.error("Error selecting directory:", error);
    }
  };

  return (
    <div
      className="h-[30px] w-full flex items-center justify-between bg-background border-b border-border select-none"
      style={
        {
          WebkitAppRegion: "drag",
        } as React.CSSProperties
      }
    >
      <div className="pl-20 flex items-center h-full">
        {shouldShowWorktree && activeTab && (
          <button
            onClick={handleSelectWorktree}
            className="flex items-center gap-1.5 px-2 py-0.5 rounded-md hover:bg-accent/50 transition-colors text-[10px] text-muted-foreground font-mono tracking-wide max-w-[600px]"
            style={{ WebkitAppRegion: "no-drag" } as React.CSSProperties}
            title={worktree}
          >
            <Folder size={10} className="shrink-0" />
            <span className="truncate">{displayPath}</span>
          </button>
        )}
      </div>

      <div className="pr-4 flex items-center h-full">
        <span className="text-[10px] text-muted-foreground font-mono tracking-wide opacity-50">
          {pathname}
        </span>
      </div>
    </div>
  );
};
