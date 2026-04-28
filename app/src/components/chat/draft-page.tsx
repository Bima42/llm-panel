import { useEffect } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Navbar } from "./navbar";
import { Chat } from "./chat";
import { Footer } from "./footer";
import type { UpdateChatInput } from "@/types/TChat";
import { useChatStore, useTabStore } from "@/providers/store-provider";
import { tabStore } from "@/stores/tab-store";

export const DraftPage = () => {
  const navigate = useNavigate();
  const { currentDraft, initDraft, updateDraft, promoteDraft } = useChatStore((state) => state);
  const activeTabId = useTabStore((state) => state.activeTabId);

  useEffect(() => {
    initDraft();
  }, [initDraft]);

  const handlePromote = async () => {
    const newId = await promoteDraft();
    if (newId) {
      if (activeTabId) {
        tabStore.getState().updateTabChatId(activeTabId, newId);
      }
      navigate({ to: "/chat/$id", params: { id: newId }, replace: true });
    }
  };

  const handleChatUpdate = async (updates: UpdateChatInput) => {
    if (updates.text !== undefined && updates.text !== "") {
      updateDraft(updates);
      await handlePromote();
    } else {
      updateDraft(updates);
    }
  };

  const handleTitleChange = async (newName: string) => {
    updateDraft({ name: newName });
    if (newName !== "New Chat") {
      await handlePromote();
    }
  };

  return (
    <div className="h-full flex flex-col bg-background">
      <Navbar chat={currentDraft} onTitleChange={handleTitleChange} />
      <Chat chat={currentDraft} onChatUpdate={handleChatUpdate} />
      <Footer />
    </div>
  );
};
