# Stores Module

**Path:** `app/src/stores/` (store definitions) + `app/src/providers/store-provider.tsx` (React bridge)

Business logic layer between the UI components and the IPC backend. Four Zustand vanilla stores manage all frontend state: chat lifecycle, LLM streaming, settings, and prompts. Each store owns its domain's actions—CRUD, optimistic updates, IPC calls—and exposes state consumed by React components via selector hooks.

## Boundaries

**Owns:**
- All frontend application state (chats, drafts, streaming, settings, prompts, models)
- Business logic: draft lifecycle, promotion, optimistic updates, model resolution
- IPC orchestration: every `window.electronAPI.*` call originates from a store action
- React bridge: `StoreProvider` context + selector hooks (`useChatStore`, etc.)
- Message construction for LLM: `getMessages()` converts editor state to `Message[]`

**Does NOT own:**
- IPC implementation — owned by `app/src/ipc/` (see `docs/IPC.md`)
- UI rendering / component hierarchy — owned by `app/src/components/` (see `docs/FRONTEND.md`)
- Editor state (Lexical tree, nodes, plugins) — owned by `app/src/editor/` (see `docs/EDITOR.md`)
- Persistence logic (filesystem reads/writes) — owned by `app/src/ipc/handlers/database.ts` (see `docs/DATABASE.md`)
- Message serialization logic — owned by `app/src/ipc/handlers/messages/message-serializer.ts`

## Architecture

### Vanilla Stores + React Bridge

Stores are created with `createStore()` from `zustand/vanilla` — **not** `create()` from `zustand`. They exist as module-level singletons, independent of React. This means store state and actions are accessible outside the React tree (e.g., in tests or from other stores).

React components access stores through `app/src/providers/store-provider.tsx`, which wraps all four store instances in a React context and exposes typed selector hooks.

```
app/src/stores/
├── chat-store.ts       → ChatStoreState: chats, drafts, models, CRUD, message construction
├── agent-store.ts      → AgentStoreState: streaming, messages, chunks
├── settings-store.ts   → SettingsStoreState: settings, API key validation
├── prompt-store.ts      → PromptStoreState: prompts CRUD
└── store-utils.ts       → asyncAction helper (unused in current stores)

app/src/providers/
└── store-provider.tsx  → StoreProvider context + useXxxStore hooks
```

### React Bridge (`app/src/providers/store-provider.tsx`)

```tsx
// Singleton stores imported at module level
import { agentStore } from '@/stores/agent-store';
import { chatStore } from '@/stores/chat-store';
// ...

// Wrapped in a ref (created once, never changes)
const storeRef = useRef<StoreContextValue>({
    agentStore, chatStore, settingsStore, promptStore,
    resetAllStores: () => { /* calls each store's reset */ }
});

// Selector hooks use zustand's useStore
export function useChatStore<T>(selector: (state: ChatStoreState) => T): T {
    const store = useContext(StoreContext);
    return useStore(store.chatStore, selector);
}
```

**Key property:** `useStore(store, selector)` only triggers re-renders when the selected slice changes. Components MUST use selectors, never subscribe to the entire state.

**`resetAllStores()`:** Available on context. Calls `agentStore.resetConversation()`, `chatStore.reset()`, `settingsStore.reset()`, `promptStore.reset()`. Not wired to any UI trigger currently.

## Chat Store (`app/src/stores/chat-store.ts`)

The most complex store. Manages the full chat lifecycle: draft creation, promotion to saved chat, CRUD operations, model list, worktree selection, and message construction for LLM calls.

### State

| Field | Type | Purpose |
|-------|------|---------|
| `chats` | `SavedChat[]` | All saved chats (loaded from DB) |
| `currentChat` | `SavedChat \| null` | Active saved chat |
| `currentDraft` | `DraftChat \| null` | Active draft (in-memory only, no DB) |
| `isLoading` | `boolean` | Loading indicator |
| `error` | `string \| null` | Last error message |
| `models` | `OpenRouterModel[]` | Cached model list from OpenRouter |
| `isLoadingModels` | `boolean` | Models loading indicator |
| `modelsError` | `string \| null` | Models fetch error |

**Constants:**

| Constant | Value | Purpose |
|----------|-------|---------|
| `DEFAULT_MODEL_ID` | `'anthropic/claude-3.5-sonnet'` | Fallback model ID when no model is selected |
| `DEFAULT_MAX_CONTEXT` | `128000` | Fallback context window when model is unknown |

**Invariant:** `currentChat` and `currentDraft` are mutually exclusive. Setting one clears the other:
- `initDraft()` → sets `currentDraft`, clears `currentChat`
- `loadChat()` → sets `currentChat`, clears `currentDraft`
- `promoteDraft()` → moves draft to `currentChat`, clears `currentDraft`

### Draft Lifecycle

```mermaid
graph LR
    A["initDraft()"] -->|"In-memory DraftChat"| B["updateDraft()"]
    B -->|"text/title change"| C["promoteDraft()"]
    C -->|"database.createChat()"| D["SavedChat"]
    D -->|"currentChat = saved"| E["updateCurrentChat()"]
    E -->|"optimistic + DB write"| E
```

**`initDraft()`:**
1. Reads `globalFileExclusions` from settings via `window.electronAPI.database.getSettings()`
2. Creates `DraftChat`:
```ts
{
    name: 'New Chat',
    worktree: '/no/worktree/selected',
    model: 'anthropic/claude-3.5-sonnet',  // DEFAULT_MODEL_ID
    fileExclusions: defaultExclusions,
    text: '',
    messages: [generateFirstChatMessage()],  // Always starts with one user message
    collapsible_blocks: [],
    images: []
}
```
3. Sets `currentDraft`, clears `currentChat`

**`updateDraft(updates)`:** Pure local state merge. No DB. No IPC.

**`promoteDraft()`:**
1. Takes current draft
2. Calls `window.electronAPI.database.createChat(draft)` → backend generates UUID, timestamps
3. Sets returned `SavedChat` as `currentChat`, clears `currentDraft`
4. Prepends to `chats` array
5. Returns `newChat.id` (caller uses this to navigate to `/chat/$id`)

### Message Invariant

```ts
function generateFirstChatMessage(): MessageMetadata {
    return {
        id: { replica_id: 0, value: 0 },
        start: 0,
        metadata: { role: 'user', status: 'Done', timestamp: { replica_id: 0, value: 0 } }
    };
}
```

**Rule:** The `messages` array is NEVER empty. `initDraft()` seeds it with one user message at offset 0. `updateCurrentChat()` checks if `updates.messages` is empty and pushes `generateFirstChatMessage()` if so. This ensures the editor always has at least one message badge to render.

### Message Construction for LLM

The chat store is responsible for converting editor state into the `Message[]` format expected by the agent.

**`getMessages(): Message[]`**

```ts
getMessages: () => {
    const { currentDraft, currentChat } = get();
    const active = currentDraft || currentChat;
    if (!active) return [];
    return exportChatContent(active.text, active.messages, active.images);
}
```

Delegates to `exportChatContent()` from `app/src/ipc/handlers/messages/message-serializer.ts`. This function:
1. Sorts messages by `start` position
2. For each message turn, extracts the text slice
3. Finds images whose `start` falls within the turn's range
4. Interleaves text and image `ContentPart` entries
5. Returns `Message[]` with `role` and `content: ContentPart[]`

**`getTokenCount(): number`**

```ts
getTokenCount: () => {
    const messages = get().getMessages();
    return countTokens(messagesToText(messages));
}
```

Uses `messagesToText()` from `message-serializer.ts` to flatten `Message[]` into plain text, then applies the O(1) token approximation from `app/src/lib/token-counter.ts`.

**`getMaxContext(): number`**

```ts
getMaxContext: () => {
    const { currentDraft, currentChat, models } = get();
    const active = currentDraft || currentChat;
    if (!active) return DEFAULT_MAX_CONTEXT;  // 128000
    const model = models.find(m => m.id === active.model);
    return model?.contextLength ?? DEFAULT_MAX_CONTEXT;
}
```

**`hasContent(): boolean`**

```ts
hasContent: () => {
    const active = get().currentDraft || get().currentChat;
    if (!active) return false;
    if (active.images.length > 0) return true;
    return active.text.trim().length > 0;
}
```

Returns `true` if there is any text content or any images. Used by the Footer to enable/disable the send button.

### Optimistic Update Pattern

`updateCurrentChat(updates)` follows this sequence:

```
updateCurrentChat(updates)
    │
    ├── 1. Guard: messages never empty (push default if needed)
    │
    ├── 2. Optimistic local update:
    │       updatedLocal = { ...currentChat, ...updates, updatedAt: Date.now() }
    │       set currentChat = updatedLocal
    │       set chats = chats.map(c => c.id === id ? updatedLocal : c)
    │
    └── 3. Background DB write:
            window.electronAPI.database.updateChat(id, updates)
            └── On error: sets error state (does NOT rollback local state)
```

**No rollback on DB failure.** Local state diverges from DB until next `loadChat()`. The assumption is that DB writes rarely fail, and the next load will reconcile.

### Model Resolution

```
chatStore.getModel()
    │
    ├── activeContext = currentDraft || currentChat
    ├── modelId = activeContext.model   (e.g., 'anthropic/claude-3.5-sonnet')
    └── return models.find(m => m.id === modelId)
```

**`models` is populated once** by `fetchModels()`, called from `__root.tsx` on mount. Guard: skips if `models.length > 0 || isLoadingModels`. Uses `window.electronAPI.agent.getModels()` — cross-domain IPC (agent namespace, stored in chat store).

**`setLLMModel(modelId)`:** Updates `model` field on active draft or chat. For drafts: `updateDraft({ model })`. For saved chats: `updateCurrentChat({ model })` (triggers DB write).

### All Actions

| Action | IPC Call | Description |
|--------|----------|-------------|
| `fetchAllChats()` | `database.getAllChats()` | Loads all chats into `chats[]` |
| `initDraft()` | `database.getSettings()` | Creates in-memory draft with default exclusions |
| `updateDraft(updates)` | — | Local state merge only |
| `promoteDraft()` | `database.createChat(draft)` | Persists draft → sets as currentChat |
| `loadChat(id)` | `database.getChatById(id)` | Loads saved chat by ID |
| `createChat(input)` | `database.createChat(input)` | Creates + prepends to chats[] |
| `updateCurrentChat(updates)` | `database.updateChat(id, updates)` | Optimistic + background DB write |
| `deleteChat(id)` | `database.deleteChat(id)` | Removes from chats[], clears if current |
| `setLLMModel(modelId)` | Via `updateDraft` or `updateCurrentChat` | Updates model on active context |
| `getModel()` | — | Resolves model ID → `OpenRouterModel` from cache |
| `getMessages()` | — | Constructs `Message[]` from editor state via `exportChatContent()` |
| `getTokenCount()` | — | Token count approximation via `messagesToText()` + `countTokens()` |
| `getMaxContext()` | — | Resolves model's `contextLength` or defaults to 128000 |
| `hasContent()` | — | Returns true if text is non-empty or images exist |
| `fetchModels()` | `agent.getModels()` | Loads OpenRouter model list (once) |
| `selectWorktree()` | `system.openDirectory()` | Native directory picker → updates worktree |
| `setCurrentChat(chat)` | — | Direct setter |
| `reset()` | — | Clears all state to initial values |

## Agent Store (`app/src/stores/agent-store.ts`)

Manages LLM streaming lifecycle. Thin state holder—the actual streaming logic lives in the backend agent handler. This store orchestrates IPC listener registration and chunk accumulation.

### State

| Field | Type | Purpose |
|-------|------|---------|
| `messages` | `Message[]` | Current request messages (overwritten each call) |
| `rawChunks` | `string[]` | All raw JSON chunks received (debug/future use) |
| `assistantResponse` | `string` | Accumulated answer text (only `answer` events) |
| `isStreaming` | `boolean` | Active stream indicator |
| `streamingMessageId` | `string \| null` | Set by StreamingPlugin, tracks active badge |

### Streaming Lifecycle

**`sendMessages(messages, model)`:**

```
sendMessages(messages, model)
    │
    ├── Guard: if isStreaming → return
    ├── Guard: if !model → log error, return
    ├── Guard: if !messages || messages.length === 0 → log error, return
    │
    ├── Reset: { isStreaming: true, rawChunks: [], assistantResponse: '' }
    ├── Set messages = messages   ← full conversation, not just latest turn
    │
    ├── Register IPC listeners:
    │   ├── onStreamChunk → _processStreamChunk
    │   ├── onStreamError → _processStreamError
    │   └── onStreamEnd   → cleanup all 3 listeners + _endStream()
    │
    └── IPC: window.electronAPI.agent.stream(messages, model)
```

**Critical:** `messages` is the full conversation context constructed by `chatStore.getMessages()`. It includes all prior turns with role headers and image data. The agent store does NOT construct messages — it receives them ready to send.

**IPC Listener Pattern:**

```ts
// Each listener returns an unsubscribe function
const cleanupChunk = window.electronAPI.agent.onStreamChunk(get()._processStreamChunk);
const cleanupError = window.electronAPI.agent.onStreamError(get()._processStreamError);
const cleanupEnd = window.electronAPI.agent.onStreamEnd(() => {
    cleanupChunk();   // Remove all listeners
    cleanupError();
    cleanupEnd();
    get()._endStream();
});
```

Listeners are registered BEFORE the `stream()` invoke. Cleaned up in the `onStreamEnd` callback. This ensures no listener leaks.

**`_processStreamChunk(chunk)`:**
1. Appends raw JSON string to `rawChunks[]`
2. `JSON.parse(chunk)` → `AgentEvent`
3. If `event.type === 'answer'` and `event.content`: appends to `assistantResponse`
4. All other event types (`tool`, `usage`, `error`) stored in `rawChunks` but **not processed**

**`cancelStream()`:**
1. Calls `window.electronAPI.agent.cancel()` (backend aborts AbortController)
2. Immediately sets `isStreaming = false` (doesn't wait for backend end event)

**Cancel race condition:** `cancelStream()` sets `isStreaming = false` immediately. Backend `agent:stream:end` arrives later, triggering `_endStream()` which sets `isStreaming = false` again. Harmless. The listener cleanup in `onStreamEnd` prevents stale listeners from interfering with a subsequent stream.

### All Actions

| Action | IPC Call | Description |
|--------|----------|-------------|
| `sendMessages(messages, model)` | `agent.stream(messages, model)` | Starts stream, registers listeners |
| `cancelStream()` | `agent.cancel()` | Aborts stream, immediate isStreaming=false |
| `_processStreamChunk(chunk)` | — | Parses JSON, accumulates answer text |
| `_processStreamError(error)` | — | `console.error` only. No UI error state. |
| `_endStream()` | — | Sets `isStreaming = false` |
| `setStreamingMessageId(id)` | — | Used by StreamingPlugin to track active badge |
| `resetConversation()` | — | Clears all state |

## Settings Store (`app/src/stores/settings-store.ts`)

Manages app settings with optimistic updates and API key validation.

### State

| Field | Type | Purpose |
|-------|------|---------|
| `settings` | `Settings \| null` | Current settings (null until loaded) |
| `isLoading` | `boolean` | Loading indicator |
| `error` | `string \| null` | Last error |
| `isValidatingKey` | `boolean` | API key validation in progress |
| `validationError` | `string \| null` | Validation error message |

### Optimistic Update with Rollback

```ts
updateSettings(partialSettings):
    │
    ├── Merge: newSettings = { ...currentSettings, ...partialSettings }
    ├── Optimistic: set({ settings: newSettings })
    │
    └── IPC: database.updateSettings(newSettings)  ← FULL object, not partial
        └── On error: ROLLBACK to currentSettings + set error
```

**Unlike chat store:** settings store DOES rollback on IPC failure. It saves `currentSettings` before the optimistic update and restores it on error.

**Full replacement:** `updateSettings` sends the complete merged `Settings` object to the backend. The backend overwrites `settings.json` entirely. No partial merge on the backend side.

### API Key Validation Chain

```
validateApiKey(apiKey)
    │
    ├── set { isValidatingKey: true, validationError: null }
    ├── IPC: agent.validateApiKey(apiKey)
    │       └── Backend: OpenRouter SDK credits.getCredits()
    ├── Returns: { success: boolean, error?: string }
    └── set { isValidatingKey: false }

setApiKey(apiKey)
    │
    ├── validateApiKey(apiKey)
    └── If success → updateSettings({ openRouterApiKey: apiKey })
```

`setApiKey()` is the composed action: validate first, persist only on success. The `OpenRouterApiKeyManager` component (`app/src/components/settings/api-key.tsx`) calls `validateApiKey` directly and handles `updateSettings` itself on blur.

### All Actions

| Action | IPC Call | Description |
|--------|----------|-------------|
| `loadSettings()` | `database.getSettings()` | Loads settings into store |
| `updateSettings(partial)` | `database.updateSettings(full)` | Optimistic merge + full replacement to DB |
| `validateApiKey(key)` | `agent.validateApiKey(key)` | Tests key against OpenRouter API |
| `setApiKey(key)` | Via `validateApiKey` + `updateSettings` | Validate-then-persist chain |
| `reset()` | — | Clears all state to null/defaults |

## Prompt Store (`app/src/stores/prompt-store.ts`)

Simple CRUD store. No complex lifecycle logic.

### State

| Field | Type | Purpose |
|-------|------|---------|
| `prompts` | `Prompt[]` | All prompts |
| `isLoading` | `boolean` | Loading indicator |
| `error` | `string \| null` | Last error |

### All Actions

| Action | IPC Call | Description |
|--------|----------|-------------|
| `fetchAllPrompts()` | `database.getAllPrompts()` | Loads all prompts |
| `createPrompt(input)` | `database.createPrompt(input)` | Creates + prepends to array. Returns `Prompt`. |
| `updatePrompt(id, updates)` | `database.updatePrompt(id, updates)` | Optimistic local merge (no rollback) |
| `deletePrompt(id)` | `database.deletePrompt(id)` | Removes from array |
| `reset()` | — | Clears all state |

**Update pattern:** Optimistic local merge with `updatedAt: Date.now()` set client-side. No rollback on failure (same as chat store). The `PromptEditor` component auto-saves on 500ms debounce via its own `useEffect`.

## Cross-Store Dependencies

```mermaid
graph LR
    ChatStore -->|"agent.getModels()"| AgentIPC["Agent IPC namespace"]
    ChatStore -->|"database.getSettings()"| DatabaseIPC["Database IPC namespace"]
    ChatStore -->|"message-serializer.ts"| Serializer["exportChatContent()"]
    AgentStore -->|"agent.stream/cancel"| AgentIPC
    SettingsStore -->|"database.get/updateSettings"| DatabaseIPC
    SettingsStore -->|"agent.validateApiKey"| AgentIPC
    PromptStore -->|"database.*Prompt*"| DatabaseIPC
```

**No store imports another store.** Cross-domain calls happen at the IPC level:
- `chatStore.fetchModels()` calls `window.electronAPI.agent.getModels()` — agent IPC namespace, result stored in chat store
- `chatStore.initDraft()` calls `window.electronAPI.database.getSettings()` — reads global file exclusions for new drafts
- `settingsStore.validateApiKey()` calls `window.electronAPI.agent.validateApiKey()` — agent IPC namespace

**Cross-store reads in components:** `Footer` (`app/src/components/chat/footer.tsx`) reads both `chatStore` (model, hasContent, getMessages) and `agentStore` (sendMessages, isStreaming). The `ShortcutsPlugin` (`app/src/editor/plugins/shortcuts-plugin/`) reads `chatStore` (getMessages, getModel, promoteDraft, hasContent) and `agentStore` (sendMessages, cancelStream, isStreaming).

**Message construction dependency:** `chatStore.getMessages()` depends on `exportChatContent()` from `app/src/ipc/handlers/messages/message-serializer.ts`. This is a pure function dependency, not a store-to-store dependency. The function converts flat editor state (text + messages + images) into the `Message[]` format expected by the agent.

## Conventions

- **Selector hooks only.** Components access stores via `useChatStore(selector)`, never by importing store singletons directly. The selector pattern ensures granular re-renders.
- **Optimistic-first updates.** `updateCurrentChat` and `updateSettings` apply changes locally before the IPC call. This ensures immediate UI feedback. Only `settingsStore` implements rollback on failure.
- **`isLoading` per-store.** Each store manages its own `isLoading` boolean. No global loading state. Actions set it `true` before IPC, `false` in `try/finally` or after resolution.
- **Errors are strings.** `error: string | null` across all stores. Extracted from `catch(e: any) → e.message`. No structured error types.
- **`reset()` on every store.** Returns state to initial values. Used by `resetAllStores()` in `StoreProvider`.
- **Single active context.** `currentChat` and `currentDraft` are mutually exclusive. The "active context" is `currentDraft || currentChat` — this pattern appears in `getModel()`, `getMessages()`, `getTokenCount()`, `getMaxContext()`, `hasContent()`, `setLLMModel()`, `selectWorktree()`, and in components like `WindowTitleBar`.
- **Messages never empty.** `generateFirstChatMessage()` ensures at least one `MessageMetadata` entry. Enforced in `initDraft()` and `updateCurrentChat()`.
- **Models fetched once.** `fetchModels()` guards with `models.length > 0 || isLoadingModels`. No refetch UI. App restart required if model list changes.
- **`getMessages()` constructs structured `Message[]`.** Not a plain text string. The function calls `exportChatContent(text, messages, images)` which interleaves text and image parts per message turn. This is the format the agent expects.
- **`getTokenCount()` uses O(1) approximation.** `countTokens()` divides text length by 4. Acceptable for a visual indicator. Exact counting via `countTokensExact()` is available but not used in the UI.
- **`store-utils.ts` exports `asyncAction` but it is unused.** None of the four stores use it. Each store manages `isLoading` manually. Dead code.

## Current State & Gotchas

- **No retry logic in any store.** Failed IPC calls set `error` and return. No automatic retry for network errors, rate limits, or transient failures.
- **`chatStore.updateCurrentChat` does not rollback on DB failure.** Local state stays optimistic. If the backend rejects the update (e.g., file locked), the UI shows stale data until the next `loadChat()`.
- **`agentStore._processStreamError` only logs.** No `error` state in agent store. No toast. Stream errors are silently consumed. The `ErrorEvent` from the agent (yielded as JSON chunk) is parsed in `_processStreamChunk` but not acted upon either.
- **`sendMessages` overwrites `messages` array.** `set({ messages })` on every call. The full conversation context comes from `chatStore.getMessages()`, not accumulated in the agent store. The `messages` state is effectively unused after the IPC call — nothing reads it.
- **`rawChunks` accumulated but never read.** `agentStore` pushes every JSON chunk to `rawChunks[]`. No UI displays them. No cleanup between streams (reset happens at start of `sendMessages`). Intended for future usage/cost display.
- **Draft `worktree` defaults to `'/no/worktree/selected'`.** This string is displayed in `WindowTitleBar` if no directory is chosen. It's not a real path — just a placeholder string.
- **`fetchModels` error is stored but not displayed prominently.** `modelsError` is set on failure. `ModelSelectorDropdown` shows it inline, but there's no toast or banner. If models fail to load at startup, the user sees "Select model" with an empty list.
- **`chatStore.getMessages()` calls `exportChatContent()` on every invocation.** Not memoized. Creates a new `Message[]` array each time. Called by `getTokenCount()` (renders in footer) and by `ShortcutsPlugin` (on Cmd+Enter). For large chats with many images, this involves disk reads in the IPC layer (via `resolveMessages`). The `Footer` component mitigates this by using granular selectors and `useMemo`.
- **`promoteDraft()` reads from `get().currentDraft`.** If `currentDraft` is modified between the start of `promoteDraft` and the `createChat` IPC return, the promotion uses the draft state at call time, not the updated state. In practice this is harmless because promotion navigates away immediately.
- **`hasContent()` checks `images.length > 0` as a content indicator.** An empty chat with only an image pasted is considered "has content" and can be sent. This is intentional — image-only messages are valid.
- **`getTokenCount()` and `getMaxContext()` are not memoized.** Each call recomputes. The `Footer` component wraps its own `useMemo` around these values to prevent unnecessary re-renders.