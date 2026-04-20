# Stores Module

**Path:**
- `app/src/stores/chat-store.ts` — chat lifecycle, drafts, models, message construction
- `app/src/stores/agent-store.ts` — streaming state, IPC listener orchestration
- `app/src/stores/settings-store.ts` — settings CRUD, API key validation
- `app/src/stores/prompt-store.ts` — prompt CRUD
- `app/src/stores/store-utils.ts` — `asyncAction` helper (unused)
- `app/src/providers/store-provider.tsx` — React bridge (context + selector hooks)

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

## Chat Store (`app/src/stores/chat-store.ts`)

The most complex store. Manages the full chat lifecycle: draft creation, promotion to saved chat, CRUD operations, model list, worktree selection, and message construction for LLM calls.

### Key Invariants

- **`currentChat` and `currentDraft` are mutually exclusive.** Setting one clears the other. The "active context" is always `currentDraft || currentChat` — this pattern appears in `getModel()`, `getMessages()`, `getTokenCount()`, `getMaxContext()`, `hasContent()`, `setLLMModel()`, `selectWorktree()`.
- **`messages` array is never empty.** `initDraft()` seeds with one `MessageMetadata` at offset 0. `updateCurrentChat()` pushes a default message if `updates.messages` is empty. This ensures the editor always has at least one message badge to render.
- **Models are fetched once.** `fetchModels()` guards with `models.length > 0 || isLoadingModels`. No refetch UI. App restart required if model list changes.

### Optimistic Update Pattern

`updateCurrentChat(updates)` applies changes locally before the IPC call:

1. Guard: messages never empty (push default if needed)
2. Optimistic: `set currentChat = { ...currentChat, ...updates, updatedAt: Date.now() }`
3. Background: `window.electronAPI.database.updateChat(id, updates)`
4. On error: sets `error` state but **does NOT rollback** local state

**No rollback on DB failure.** Local state diverges from DB until next `loadChat()`. The assumption is that DB writes rarely fail, and the next load will reconcile.

**Settings store differs** — it DOES rollback on failure. See Settings Store below.

### Message Construction

The chat store is responsible for converting editor state into the `Message[]` format expected by the agent, but it delegates the actual construction:

- `getMessages()` → calls `exportChatContent(text, messages, images)` from `app/src/ipc/handlers/messages/message-serializer.ts`
- `getTokenCount()` → calls `messagesToText(messages)` (same file) then `countTokens()` from `app/src/lib/token-counter.ts`
- `getMaxContext()` → resolves model's `contextLength` from cached `models[]`, defaults to 128000

The store does NOT construct messages itself — it receives `text`, `messages`, and `images` from the editor sync pipeline and passes them to the serializer.

### Cross-Store IPC Calls

`chatStore.fetchModels()` calls `window.electronAPI.agent.getModels()` — the agent IPC namespace. This is the most surprising case: the data (model list) lives in the chat store, but comes from the agent namespace. The resolved model is then passed to `agentStore.sendMessages()`.

`settingsStore.validateApiKey()` also calls `window.electronAPI.agent.validateApiKey()` — logical since it validates an OpenRouter key, but it's a second cross-domain call to note.

No other store makes cross-domain IPC calls.

## Agent Store (`app/src/stores/agent-store.ts`)

Thin state holder — the actual streaming logic lives in the backend agent handler. This store orchestrates IPC listener registration and chunk accumulation.

### Streaming Lifecycle

Full flow: `docs/OVERVIEW.md` → Send Message.

The store's local participation:
1. `sendMessages(messages, model)` — registers IPC listeners (chunk/error/end) before invoking `agent.stream()`
2. `_processStreamChunk(chunk)` — parses JSON, appends `answer` events to `assistantResponse`
3. `cancelStream()` — calls `agent.cancel()` + immediately sets `isStreaming = false`
4. `_endStream()` — called by the `onStreamEnd` listener; sets `isStreaming = false`

**IPC Listener Pattern:** Each listener returns an unsubscribe function. All three are registered BEFORE the `stream()` invoke and cleaned up in the `onStreamEnd` callback. This ensures no listener leaks.

**Cancel race condition:** `cancelStream()` sets `isStreaming = false` immediately. The backend `agent:stream:end` event arrives later, triggering `_endStream()` which sets `isStreaming = false` again. Harmless but redundant. The listener cleanup in `onStreamEnd` prevents stale listeners from interfering with a subsequent stream.

## Settings Store (`app/src/stores/settings-store.ts`)

Manages app settings with optimistic updates and API key validation.

### Optimistic Update with Rollback

Unlike the chat store, the settings store **does rollback** on IPC failure:

1. Save `currentSettings` before the optimistic update
2. Merge: `newSettings = { ...currentSettings, ...partialSettings }`
3. Optimistic: `set({ settings: newSettings })`
4. IPC: `database.updateSettings(newSettings)` — sends the **full** merged object, not partial
5. On error: restore `currentSettings` + set error

**Full replacement:** The backend overwrites `settings.json` entirely. The store must send the complete merged `Settings` object.

### API Key Validation Chain

`setApiKey(apiKey)` composes two actions: `validateApiKey(apiKey)` first (tests against OpenRouter API), then `updateSettings({ openRouterApiKey: apiKey })` only on success. The `OpenRouterApiKeyManager` component (`app/src/components/settings/api-key.tsx`) calls `validateApiKey` directly and handles `updateSettings` itself on blur.

## Prompt Store (`app/src/stores/prompt-store.ts`)

Simple CRUD store. No complex lifecycle logic.

Optimistic local merge with `updatedAt: Date.now()` set client-side. No rollback on failure (same pattern as chat store). The `PromptEditor` component auto-saves on 500ms debounce via its own `useEffect`.

## Conventions

- **Optimistic-first updates.** `updateCurrentChat` and `updateSettings` apply changes locally before the IPC call. Only `settingsStore` implements rollback on failure.
- **`isLoading` per-store.** Each store manages its own boolean. Actions set it `true` before IPC, `false` after resolution.
- **Errors are strings.** `error: string | null` across all stores. Extracted from `catch(e: any) → e.message`. No structured error types.
- **`reset()` on every store.** Returns state to initial values. Used by `resetAllStores()` in `StoreProvider`.

## Current State & Gotchas

- **No retry logic in any store.** Failed IPC calls set `error` and return. No automatic retry for network errors, rate limits, or transient failures.
- **`chatStore.updateCurrentChat` does not rollback on DB failure.** Local state stays optimistic. If the backend rejects the update, the UI shows stale data until the next `loadChat()`.
- **`agentStore._processStreamError` only logs.** No `error` state in agent store. No toast. Stream errors are silently consumed. The `ErrorEvent` from the agent (yielded as JSON chunk) is parsed in `_processStreamChunk` but not acted upon either.
- **`sendMessages` overwrites `messages` array.** `set({ messages })` on every call. The full conversation context comes from `chatStore.getMessages()`, not accumulated in the agent store. The `messages` state is effectively unused after the IPC call — nothing reads it.
- **`rawChunks` accumulated but never read.** `agentStore` pushes every JSON chunk to `rawChunks[]`. No UI displays them. No cleanup between streams (reset happens at start of `sendMessages`). Intended for future usage/cost display.
- **Draft `worktree` defaults to `'/no/worktree/selected'`.** This string is displayed in `WindowTitleBar` if no directory is chosen. It's not a real path — just a placeholder.
- **`fetchModels` error is stored but not displayed prominently.** `modelsError` is set on failure. `ModelSelectorDropdown` shows it inline, but there's no toast or banner. If models fail to load at startup, the user sees "Select model" with an empty list.
- **`chatStore.getMessages()` calls `exportChatContent()` on every invocation.** Not memoized. Creates a new `Message[]` array each time. Called by `getTokenCount()` (renders in footer) and by `ShortcutsPlugin` (on Cmd+Enter). The `Footer` component mitigates this by using granular selectors and `useMemo`.
- **`hasContent()` checks `images.length > 0` as a content indicator.** An empty chat with only an image pasted is considered "has content" and can be sent. This is intentional — image-only messages are valid.
- **`getTokenCount()` and `getMaxContext()` are not memoized.** Each call recomputes. The `Footer` component wraps its own `useMemo` around these values to prevent unnecessary re-renders.
- **`store-utils.ts` exports `asyncAction` but it is unused.** None of the four stores use it. Each store manages `isLoading` manually.