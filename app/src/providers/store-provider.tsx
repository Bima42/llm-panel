import { createContext, type ReactNode, useContext, useRef } from "react";
import type { StoreApi } from "zustand";
import { useStore } from "zustand";
import { type AgentStoreState, agentStore } from "@/stores/agent-store";
import { type ChatStoreState, chatStore } from "@/stores/chat-store";
import { type SettingsStoreState, settingsStore } from "@/stores/settings-store";
import { type TabStoreState, tabStore } from "@/stores/tab-store";

// Store Context Interface
interface StoreContextValue {
  agentStore: StoreApi<AgentStoreState>;
  chatStore: StoreApi<ChatStoreState>;
  settingsStore: StoreApi<SettingsStoreState>;
  tabStore: StoreApi<TabStoreState>;
  resetAllStores: () => void;
}

// Create Context
const StoreContext = createContext<StoreContextValue | null>(null);

// Store Provider Component
export function StoreProvider({ children }: { children: ReactNode }) {
  const storeRef = useRef<StoreContextValue>({
    agentStore,
    chatStore,
    settingsStore,
    tabStore,
    resetAllStores: () => {
      agentStore.getState().resetConversation();
      chatStore.getState().reset();
      settingsStore.getState().reset();
      tabStore.getState().reset();
    },
  });

  return <StoreContext.Provider value={storeRef.current}>{children}</StoreContext.Provider>;
}

// Hook to use Agent Store
export function useAgentStore<T>(selector: (state: AgentStoreState) => T): T {
  const store = useContext(StoreContext);
  if (!store) {
    throw new Error("useAgentStore must be used within a StoreProvider");
  }
  return useStore(store.agentStore, selector);
}

// Hook to use Chat Store
export function useChatStore<T>(selector: (state: ChatStoreState) => T): T {
  const store = useContext(StoreContext);
  if (!store) {
    throw new Error("useChatStore must be used within a StoreProvider");
  }
  return useStore(store.chatStore, selector);
}

// Hook to use Settings Store
export function useSettingsStore<T>(selector: (state: SettingsStoreState) => T): T {
  const store = useContext(StoreContext);
  if (!store) {
    throw new Error("useSettingsStore must be used within a StoreProvider");
  }
  return useStore(store.settingsStore, selector);
}

// Hook to use Tab Store
export function useTabStore<T>(selector: (state: TabStoreState) => T): T {
  const store = useContext(StoreContext);
  if (!store) {
    throw new Error("useTabStore must be used within a StoreProvider");
  }
  return useStore(store.tabStore, selector);
}
