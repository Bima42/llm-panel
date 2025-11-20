import { createContext, useContext, useRef, type ReactNode } from 'react';
import { useStore } from 'zustand';
import type { StoreApi } from 'zustand';
import { AgentStoreState, agentStore } from '@/stores/agent-store';
import { ChatStoreState, chatStore } from '@/stores/chat-store';
import { SettingsStoreState, settingsStore } from '@/stores/settings-store';
import { PromptStoreState, promptStore } from '@/stores/prompt-store';

// Store Context Interface
interface StoreContextValue {
  agentStore: StoreApi<AgentStoreState>;
  chatStore: StoreApi<ChatStoreState>;
  settingsStore: StoreApi<SettingsStoreState>;
  promptStore: StoreApi<PromptStoreState>;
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
    promptStore,
    resetAllStores: () => {
      agentStore.getState().resetConversation();
      chatStore.getState().reset();
      settingsStore.getState().reset();
      promptStore.getState().reset();
    },
  });

  return (
    <StoreContext.Provider value={storeRef.current}>
      {children}
    </StoreContext.Provider>
  );
}

// Hook to use Agent Store
export function useAgentStore<T>(selector: (state: AgentStoreState) => T): T {
  const store = useContext(StoreContext);
  if (!store) {
    throw new Error('useAgentStore must be used within a StoreProvider');
  }
  return useStore(store.agentStore, selector);
}

// Hook to use Chat Store
export function useChatStore<T>(selector: (state: ChatStoreState) => T): T {
  const store = useContext(StoreContext);
  if (!store) {
    throw new Error('useChatStore must be used within a StoreProvider');
  }
  return useStore(store.chatStore, selector);
}

// Hook to use Settings Store
export function useSettingsStore<T>(selector: (state: SettingsStoreState) => T): T {
  const store = useContext(StoreContext);
  if (!store) {
    throw new Error('useSettingsStore must be used within a StoreProvider');
  }
  return useStore(store.settingsStore, selector);
}

// Hook to use Prompt Store
export function usePromptStore<T>(selector: (state: PromptStoreState) => T): T {
  const store = useContext(StoreContext);
  if (!store) {
    throw new Error('usePromptStore must be used within a StoreProvider');
  }
  return useStore(store.promptStore, selector);
}