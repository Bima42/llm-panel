# Frontend Architecture & State Management

## 1. Overview

The frontend architecture relies on a strict separation of concerns between the **UI** (React Components) and the **Business Logic/State** (Zustand Stores).

We do not call `window.electronAPI` directly inside React components. Instead, we use **Stores** as the intermediary layer. This ensures that components remain pure visual representations of the state, while stores handle data fetching, synchronization, and IPC calls.

### The Data Flow
1.  **Component:** Triggers an action (e.g., `sendMessage`).
2.  **Store:** Executes the logic and calls the IPC layer (`window.electronAPI...`).
3.  **IPC:** Communicates with the Main Process (Node.js).
4.  **Store:** Updates its state with the result.
5.  **Component:** Re-renders automatically reflecting the new state.

---

## 2. The "Golden Rule" of Store Usage

⚠️ **CRITICAL RULE** ⚠️

To prevent reactivity issues, "zombie child" problems, and LLM hallucinations during code generation, we enforce a **single strict pattern** for consuming stores in components.

**❌ NEVER DO THIS:**
```tsx
// DON'T: Selecting individual properties or actions
const sendMessage = useAgentStore((s) => s.sendMessage);
const isStreaming = useAgentStore((s) => s.isStreaming);
```

**✅ ALWAYS DO THIS:**
```tsx
// DO: Select the entire state object and destructure it
const { 
  messages, 
  isStreaming, 
  sendMessage 
} = useAgentStore((state) => state);
```

This pattern ensures you always have access to the latest state snapshot and simplifies the mental model for developers and AI assistants.

---

## 3. Directory Structure

```text
src/
├── components/           # 🎨 UI Components (Pure presentation)
├── providers/            # 🔌 React Context Providers
│   └── store-provider.tsx # Main entry point for Store Injection
├── stores/               # 🧠 STATE MANAGEMENT (Zustand)
│   ├── agent-store.ts    # Streaming & LLM logic
│   ├── chat-store.ts     # Chat history & navigation
│   ├── prompt-store.ts   # Prompts CRUD
│   └── settings-store.ts # App configuration & API Keys
└── ...
```

---

## 4. Workflow: How to Add/Update Logic

When adding a feature that requires backend interaction, follow this flow:

### Step 1: Define or Update the Store (`src/stores/`)

A store is a vanilla Zustand store (not a hook). It defines the **State** and the **Actions**.

*   **File:** `src/stores/your-store.ts`

```typescript
import { createStore } from 'zustand/vanilla';

// 1. Define Interface
export interface MyStoreState {
  data: string[];
  isLoading: boolean;
  fetchData: () => Promise<void>;
}

// 2. Create Implementation
export const myStore = createStore<MyStoreState>()((set, get) => ({
  data: [],
  isLoading: false,

  fetchData: async () => {
    set({ isLoading: true });
    try {
      // 🟢 DIRECT CALL TO IPC LAYER
      const result = await window.electronAPI.database.getData();
      set({ data: result, isLoading: false });
    } catch (error) {
      console.error(error);
      set({ isLoading: false });
    }
  }
}));
```

### Step 2: Register in Provider (If it's a new store)

If you created a brand new store file, you must expose it via the Context Provider.

*   **File:** `src/providers/store-provider.tsx`

1.  Import the store and its type.
2.  Add it to `StoreContextValue`.
3.  Add it to the `storeRef` in `StoreProvider`.
4.  Create the custom hook for consumption.

```typescript
// ... inside store-provider.tsx

// 1. Add to Context Interface
interface StoreContextValue {
  // ... existing stores
  myStore: StoreApi<MyStoreState>; // <--- NEW
}

// 2. Add to Provider
const storeRef = useRef<StoreContextValue>({
  // ... existing stores
  myStore: myStore, // <--- NEW
  resetAllStores: () => {
    // ...
    myStore.getState().reset(); // Don't forget to implement reset()
  }
});

// 3. Export Hook
export function useMyStore<T>(selector: (state: MyStoreState) => T): T {
  const store = useContext(StoreContext);
  if (!store) throw new Error('Missing StoreProvider');
  return useStore(store.myStore, selector);
}
```

### Step 3: Consume in Component

Use the hook created in Step 2, adhering strictly to the **Golden Rule**.

*   **File:** `src/components/my-component.tsx`

```tsx
import { useMyStore } from '@/providers/store-provider';

export function MyComponent() {
  // ✅ Golden Rule: Select state, then destructure
  const { data, isLoading, fetchData } = useMyStore((state) => state);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  if (isLoading) return <div>Loading...</div>;

  return (
    <ul>
      {data.map(item => <li key={item}>{item}</li>)}
    </ul>
  );
}
```

---

## 5. Best Practices

### 1. No Logic in Components
Components should not contain `fetch` logic, data transformation, or direct IPC calls.
*   **Bad:** `useEffect(() => { window.electronAPI.save(...) }, [])`
*   **Good:** `useEffect(() => { saveSettings(...) }, [])` (where `saveSettings` is a store action).

### 2. Handling Loading & Errors
Every async action in a store should generally handle its own `isLoading` and `error` state.
```typescript
myAction: async () => {
  set({ isLoading: true, error: null });
  try {
    await doWork();
    set({ isLoading: false });
  } catch (e) {
    set({ isLoading: false, error: e.message });
  }
}
```

### 3. Resetting State
Every store should implement a `reset()` action. This is used by the `StoreProvider` to clear the entire application state (e.g., when switching profiles or logging out) via `resetAllStores()`.

### 4. Store Inter-dependency
If Store A needs data from Store B, avoid importing Store B directly into Store A if possible. Pass the necessary data as arguments to the action, or handle the coordination in the Component (or a specialized Controller).
*However, since we use vanilla stores, `otherStore.getState().data` is technically accessible if absolutely necessary, but use with caution.*