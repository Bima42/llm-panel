# Stores Module

**Path:**

- `app/src/stores/chat-store.ts` — chat lifecycle, drafts, models, message construction
- `app/src/stores/agent-store.ts` — streaming state, IPC listener orchestration
- `app/src/stores/tab-store.ts` — tab lifecycle, stream association, persistence
- `app/src/stores/settings-store.ts` — settings CRUD, API key validation, custom models, favorites, configurations
- `app/src/stores/store-utils.ts` — `asyncAction` helper (unused)
- `app/src/providers/store-provider.tsx` — React bridge (context + selector hooks)
- `app/src/providers/tab-stream-provider.tsx` — per-tab React bridge for stream ID (scoped, not in StoreProvider)

Business logic layer between UI components and the IPC backend. Each store owns its domain's actions — CRUD, optimistic updates, IPC calls — and exposes state consumed by React components via selector hooks.

## Architecture

### Vanilla Stores + React Bridge

Stores are created with `createStore()` from `zustand/vanilla` — **not** `create()` from `zustand`. They exist as module-level singletons, independent of React. This means store state and actions are accessible outside the React tree (e.g., in tests or from other stores).

React components access stores through `app/src/providers/store-provider.tsx`, which wraps all four store instances in a React context and exposes typed selector hooks.

**Consumption pattern:**

```tsx
const { currentChat, loadChat } = useChatStore((state) => state);
```

**`resetAllStores()`**: Available on context. Calls each store's `reset()`/`resetConversation()`. Not currently wired to any UI trigger.

### Cross-Store Access

Because stores are vanilla singletons, they can read each other's state synchronously without React context.
Example: `chatStore` calls `settingsStore.getState().settings?.customModels` to resolve a model ID. This is the standard pattern for cross-store dependencies — direct access via `.getState()`, never through hooks.

## Chat Store (`app/src/stores/chat-store.ts`)

The most complex store. Manages the full chat lifecycle: draft creation, promotion to saved chat, CRUD operations, model list, worktree selection, and message construction for LLM calls.

### Key Invariants

- **`currentChat` and `currentDraft` are mutually exclusive.** Setting one clears the other. The "active context" is always `currentDraft || currentChat` — this pattern appears in `getModel()`, `getMessages()`, `getTokenCount()`, `getMaxContext()`, `hasContent()`, `setLLMModel()`, `selectWorktree()`.
- **`messages` array is never empty.** `initDraft()` seeds with one `MessageMetadata` at offset 0. `updateCurrentChat()` pushes a default message if `updates.messages` is empty. This ensures the editor always has at least one message badge to render.
- **Models are fetched once.** `fetchModels()` guards with `models.length > 0 || isLoadingModels`. The store holds the unified `Model[]` type; SDK-to-internal mapping is delegated entirely to the backend.

### Model Resolution

`getModel()` and `getMaxContext()` resolve the active model ID against two distinct sources:

1. The volatile OpenRouter list (`chatStore.models`)
2. The persisted custom models list (`settingsStore.getState().settings.customModels`)

This cross-store fallback unifies cloud and local models under a single interface for the sender and the UI.

### Optimistic Update Pattern

`updateCurrentChat(updates)` applies changes locally before the IPC call:

1. Guard: messages never empty (push default if needed)
2. Optimistic: `set currentChat = { ...currentChat, ...updates, updatedAt: Date.now() }`
3. Background: `window.electronAPI.database.updateChat(id, updates)`
4. On error: sets `error` state but **does NOT rollback** local state

**No rollback on DB failure.** Local state diverges from DB until next `loadChat()`. The assumption is that DB writes rarely fail, and the next load will reconcile.

### Message Construction

The chat store is responsible for converting editor state into the `Message[]` format expected by the agent, but it delegates the actual construction:

- `getMessages()` → calls `exportChatContent(text, messages, images)` from `app/src/ipc/handlers/messages/message-serializer.ts`
- `getTokenCount()` → calls `messagesToText(messages)` (same file) then `countTokens()` from `app/src/lib/token-counter.ts`

The store does NOT construct messages itself — it receives `text`, `messages`, and `images` from the editor sync pipeline and passes them to the serializer.

### Cross-Store IPC Calls

`chatStore.fetchModels()` calls `window.electronAPI.agent.getModels()` — the agent IPC namespace. The data (model list) lives in the chat store, but comes from the agent namespace.

`settingsStore.validateApiKey()` also calls `window.electronAPI.agent.validateApiKey()`.

## Agent Store (`app/src/stores/agent-store.ts`)

Thin state holder — the actual streaming logic lives in the backend agent handler. This store orchestrates IPC listener registration and chunk accumulation.

### Streaming Lifecycle

Full flow: `docs/OVERVIEW.md` → Send Message.

The store's local participation:

1. `sendMessages(messages, model: Model)` — generates a `streamId`, registers IPC listeners (chunk/error/end) keyed to it, invokes `agent.stream(streamId, ...)`, and returns the `streamId`
2. `_processStreamChunk(streamId, chunk)` — parses JSON, appends `answer` events to `streams[streamId].assistantResponse`
3. `cancelStream(streamId)` — runs the stored cleanup fn (unregisters listeners), calls `agent.cancel(streamId)`, removes the entry from `streams`
4. `_endStream(streamId)` — called by the `onStreamEnd` listener; sets `isStreaming = false` on the stream entry

**IPC Listener Pattern:** Each listener returns an unsubscribe function. All three are registered BEFORE the `stream()` invoke and cleaned up in the `onStreamEnd` callback. This ensures no listener leaks. Unsubscribe functions live in `streamCleanups` (module-level, outside Zustand — not serializable).

**Cancel race condition:** No longer applies. `cancelStream` removes the stream entry immediately; `_endStream` guards with `streams.has(streamId)` and is a no-op if the entry is already gone.

## Tab Store (`app/src/stores/tab-store.ts`)

Manages the tab bar: open/close/switch tabs, bind chatIds and worktrees to tabs, and track each tab's active stream for cancellation on close.

### Tab Shape

`Tab` holds `{ id, chatId, title, worktree }`. `chatId` is `null` while the tab holds a draft; set to the new chat ID after `promoteDraft()` succeeds.

### Stream Association

`tabStreamIds: Map<string, string>` maps tabId → streamId. `TabStreamProvider` calls `setTabStreamId` to mirror per-tab stream state into the store. `closeTab` reads this map to cancel a running stream before removing the tab — direct cross-store access via `agentStore.getState().cancelStream(streamId)`.

### Persistence

Every mutating action calls `persistTabs()`, which fires `window.electronAPI.database.saveTabs({ tabs, activeTabId })`. On startup, `restoreTabs(tabs, activeTabId)` rehydrates from the persisted payload.

### TabStreamProvider (`app/src/providers/tab-stream-provider.tsx`)

A scoped React provider (not a vanilla store) that wraps each tab's subtree. It holds `currentStreamId` in React `useState` and mirrors it to `tabStore` via `setTabStreamId`. The `useTabStream()` hook exposes it to components inside the tab.

## Settings Store (`app/src/stores/settings-store.ts`)

Manages app settings with optimistic updates, API key validation, custom model preferences, and conversation configurations.

### Optimistic Update with Rollback

Unlike the chat store, the settings store **does rollback** on IPC failure:

1. Save `currentSettings` before the optimistic update
2. Merge: `newSettings = { ...currentSettings, ...partialSettings }`
3. Optimistic: `set({ settings: newSettings })`
4. IPC: `database.updateSettings(newSettings)` — sends the **full** merged object, not partial
5. On error: restore `currentSettings` + set error

**Full replacement:** The backend overwrites `settings.json` entirely. The store must send the complete merged `Settings` object.

### Custom Models & Favorites

Four actions (`toggleFavoriteModel`, `addCustomModel`, `updateCustomModel`, `deleteCustomModel`) manage the user's model preferences.

- **Delegated Persistence:** None of these actions call IPC directly. They construct the updated arrays and pass them to `updateSettings()`, inheriting its optimistic update and rollback mechanics.
- **Orphan Prevention:** `deleteCustomModel` silently filters the deleted model's ID out of `favoriteModelIds`. This prevents invisible, orphaned favorites from persisting in the database.

### Conversation Configurations

Three actions manage the `settings.configurations` array (`ConversationConfig[]`):

| Action                | Signature                                                        | Behavior                                                                |
| --------------------- | ---------------------------------------------------------------- | ----------------------------------------------------------------------- |
| `addConfiguration`    | `(config: Omit<ConversationConfig, "id">)`                       | Generates a UUID via `crypto.randomUUID()`, appends to `configurations` |
| `updateConfiguration` | `(id: string, updates: Partial<Omit<ConversationConfig, "id">>)` | Merges updates into the matching entry by `id`                          |
| `deleteConfiguration` | `(id: string)`                                                   | Filters the entry out of `configurations`                               |

All three delegate to `updateSettings()` — no direct IPC calls and no secondary cleanup needed (configurations have no `favoriteModelIds` equivalent).

**Schema tolerance:** Actions use `current.configurations ?? []` when reading the array since legacy `settings.json` files written before this field existed will have it `undefined` after the backend spread-merge against `DEFAULT_SETTINGS`.

### API Key Validation Chain

`setApiKey(apiKey)` composes two actions: `validateApiKey(apiKey)` first (tests against OpenRouter API), then `updateSettings({ openRouterApiKey: apiKey })` only on success.

## Conventions

- **Optimistic-first updates.** `updateCurrentChat` and `updateSettings` apply changes locally before the IPC call. Only `settingsStore` implements rollback on failure.
- **Schema Tolerance.** Store actions must use nullish coalescing (`?? []`) when reading settings arrays (like `customModels`, `favoriteModelIds`, or `configurations`). Legacy `settings.json` files lack these fields, and the backend merge leaves them `undefined`.
- **`isLoading` per-store.** Each store manages its own boolean. Actions set it `true` before IPC, `false` after resolution.
- **Errors are strings.** `error: string | null` across all stores. Extracted from `catch(e: any) → e.message`. No structured error types.
- **`reset()` on every store.** Returns state to initial values. Used by `resetAllStores()` in `StoreProvider`.

## Current State & Gotchas

- **No retry logic in any store.** Failed IPC calls set `error` and return. No automatic retry for network errors, rate limits, or transient failures.
- **`chatStore.updateCurrentChat` does not rollback on DB failure.** Local state stays optimistic. If the backend rejects the update, the UI shows stale data until the next `loadChat()`.
- **`agentStore._processStreamError` only logs.** No `error` state in agent store. No toast. Stream errors are silently consumed. The `ErrorEvent` from the agent (yielded as JSON chunk) is parsed in `_processStreamChunk` but not acted upon either.
- **`rawChunks` accumulated but never read.** `agentStore` pushes every JSON chunk to `rawChunks[]`. No UI displays them. Reset at the start of each `sendMessages` call. Intended for future usage/cost display.
- **Draft `worktree` defaults to `'/no/worktree/selected'`.** This string is displayed in `WindowTitleBar` if no directory is chosen. It's not a real path — just a placeholder.
- **`fetchModels` error is stored but not displayed prominently.** `modelsError` is set on failure. `ModelSelectorDropdown` shows it inline, but there's no toast or banner. If models fail to load at startup, the user sees "Select model" with an empty list.
- **`chatStore.getMessages()` calls `exportChatContent()` on every invocation.** Not memoized. Creates a new `Message[]` array each time. Called by `getTokenCount()` (renders in footer) and by `ShortcutsPlugin` (on Cmd+Enter). The `Footer` component mitigates this by using granular selectors and `useMemo`.
- **`hasContent()` checks `images.length > 0` as a content indicator.** An empty chat with only an image pasted is considered "has content" and can be sent. This is intentional — image-only messages are valid.
- **`getTokenCount()` and `getMaxContext()` are not memoized.** Each call recomputes. The `Footer` component wraps its own `useMemo` around these values to prevent unnecessary re-renders.
- **`store-utils.ts` exports `asyncAction` but it is unused.** No store uses it. Each store manages `isLoading` manually.
