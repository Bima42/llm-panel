'use client';

import { createContext, useContext, useRef, type ReactNode } from 'react';
import { useStore } from 'zustand';
import type { StoreApi } from 'zustand';
import { AgentStoreState, agentStore } from '@/stores/agent-store';
import { ChatStoreState, chatStore } from '@/stores/chat-store';

// Store Context Interface
interface StoreContextValue {
  agentStore: StoreApi<AgentStoreState>;
  chatStore: StoreApi<ChatStoreState>;
  resetAllStores: () => void;
}

// Create Context
const StoreContext = createContext<StoreContextValue | null>(null);

// Store Provider Component
export function StoreProvider({ children }: { children: ReactNode }) {
  const storeRef = useRef<StoreContextValue>({
    agentStore,
    chatStore,
    resetAllStores: () => {
      agentStore.getState().resetConversation();
      chatStore.getState().reset();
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