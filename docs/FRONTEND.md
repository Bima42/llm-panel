# Frontend Module

**Path:** `app/src/components/`, `app/src/providers/`, `app/src/routes/`, `app/src/hooks/`, `app/src/lib/`, `app/src/types/`

React frontend for the Electron renderer process. Owns the component hierarchy, routing, application logic, and store consumption layer. Built on TanStack Router (file-based), Zustand (vanilla stores + React context), and Radix UI primitives. For the visual design system, see `docs/DESIGN.md`.

## Owns

- Application bootstrap and provider tree (`renderer.tsx`, `StoreProvider`, `ThemeProvider`)
- All page-level and feature-level React components (behavior, data flow)
- Routing structure (TanStack Router file-based routes)
- Store consumption hooks (`useChatStore`, `useAgentStore`, etc.)
- Shared type definitions consumed across modules (`app/src/types/`)
- Shared utility functions (`app/src/lib/`) and hooks (`app/src/hooks/`)

## Bootstrap Chain

```
app/index.html (#app)
  → app/src/renderer.tsx (imports styles.css, creates TanStack router from routeTree.gen.ts)
    → StoreProvider (wraps vanilla store singletons in React context)
      → ThemeProvider (loads settings, applies dark class — renders null until ready)
        → RouterProvider (TanStack)
          → RootComponent (app/src/routes/__root.tsx)
              → calls chatStore.fetchModels() on mount
              → renders WindowTitleBar + Toaster + <Outlet />
```

**Order matters:** `StoreProvider` wraps `ThemeProvider` because `ThemeProvider` calls `settingsStore.loadSettings()`. `ThemeProvider` wraps `RouterProvider` because it returns `null` until settings resolve — blocking all route rendering until the theme class is applied.

## StoreProvider (`app/src/providers/store-provider.tsx`)

Bridges Zustand vanilla stores (module-level singletons, `createStore()` from `zustand/vanilla`) to React via context. Exposes `useChatStore`, `useAgentStore`, `useSettingsStore`, `usePromptStore` — each accepts a selector. Only selected state changes trigger re-renders. Never subscribe to entire state.

`resetAllStores()`: calls each store's reset action. Not wired to any UI trigger.

## Routing

File-based via TanStack Router. Route tree auto-generated into `app/src/routeTree.gen.ts` by `@tanstack/router-plugin`.

| Route | File | Component |
|-------|------|-----------|
| `/` | `app/src/routes/index.tsx` | `DraftPage` |
| `/draft` | `app/src/routes/draft.tsx` | `DraftPage` |
| `/chat/$id` | `app/src/routes/chat.$id.tsx` | `ChatPage` |
| `/chats` | `app/src/routes/chats.tsx` | `ChatHistoryPage` |
| `/settings` | `app/src/routes/settings.tsx` | `SettingsPage` |
| `/prompts` | `app/src/routes/prompts.tsx` | `PromptsPage` |

`/` and `/draft` render the same `DraftPage`. Navigation: `<Link>` for declarative, `useNavigate()` only for programmatic redirects (draft promotion → `/chat/$id`).

## Pages

### DraftPage (`app/src/components/chat/draft-page.tsx`)

Calls `chatStore.initDraft()` on mount. **Auto-promotes on any non-empty text edit:** `handleChatUpdate()` checks `updates.text !== ''` → `chatStore.promoteDraft()` → navigates to `/chat/$id`. Title change ≠ `'New Chat'` also triggers promotion. After promotion, `ChatPage` takes over.

### ChatPage (`app/src/components/chat/chat-page.tsx`)

Calls `chatStore.loadChat(id)` on mount / ID change. All edits go through `chatStore.updateCurrentChat(updates)`.

### ChatHistoryPage (`app/src/components/history/chat-history-page.tsx`)

Groups chats by Today / Yesterday / This Week / All via `app/src/lib/date.ts` helpers, sorted by `createdAt` descending. Client-side search on `chat.name`. Delete via `ConfirmationDialog` → `chatStore.deleteChat(id)`.

### SettingsPage (`app/src/components/settings/settings-page.tsx`)

Three sections composed vertically: `AppearanceSwitcher` (Radix Tabs), `OpenRouterApiKeyManager`, `FileExclusionsSet` (opens `FileIgnoreDialog`).

### PromptsPage (`app/src/components/prompts/prompts-page.tsx`)

Sidebar + editor layout. `PromptEditor` auto-saves on 500ms debounce via `useEffect` with `setTimeout` ref cleanup. `PromptList` is searchable and sortable.

## Chat Component (`app/src/components/chat/chat.tsx`)

The batching bridge between `SyncCollapsibleBlocksPlugin` (editor) and `chatStore`. The mechanism is non-obvious because it emerges from the interaction of three systems.

**What it does:** the sync plugin fires four callbacks (text, blocks, messages, images) per update cycle. `Chat` accumulates all four into a single pending object, then flushes it as one `updateCurrentChat()` call — one store update, one DB write.

**Adaptive debounce:**
- **50ms for drafts** — fast enough that `DraftPage.handleChatUpdate()` receives `updates.text !== ''` and triggers promotion within the same user action
- **500ms for saved chats** — reduces DB writes during continuous typing

**Flush on unmount:** if a debounce timer is pending when the component unmounts, a synchronous flush fires immediately. Prevents data loss during navigation.

**Why callbacks live in refs:** the sync plugin's `useEffect` depends only on the stable `editor` reference. If the callbacks were in the dependency array, any parent re-render would re-register the update listener and lose in-flight debounce timers.

Full pipeline: `docs/OVERVIEW.md` → Editor ↔ DB Sync.

## Footer (`app/src/components/chat/footer.tsx`)

Send button guard sequence: `isStreaming` → return. `currentDraft` → `promoteDraft()`. `getModel()` must resolve. `hasContent()` must be true. Then `agentStore.sendMessages(messages, model)`.

`TokenCounter` wraps `chatStore.getTokenCount()` and `chatStore.getMaxContext()` in `useMemo` to avoid re-renders on unrelated state changes.

Full send flow: `docs/OVERVIEW.md` → Send Message.

## Layout Structure

Every page: `h-full flex flex-col bg-background`. `WindowTitleBar` (`app/src/components/layout/title-bar.tsx`) fixed at 30px. Content area: `flex-1 min-h-0 overflow-hidden`. All scrollable content inside `ScrollArea` — never `overflow-y-auto` directly.

`WindowTitleBar` uses `WebkitAppRegion: 'drag'` as inline style on the bar, `no-drag` on interactive children. `pl-20` offsets content past macOS traffic lights.

- **Chat/Draft pages:** Navbar + Chat (ScrollArea) + Footer
- **History / Settings:** Header + scrollable content. No footer.
- **Prompts:** Sidebar + main editor area. No top navbar, no footer.

## Conventions

- **`<Link>` for all in-app navigation.** `useNavigate()` only for redirects (draft promotion).
- **Confirmation before delete.** All destructive actions (delete chat, delete prompt) go through `ConfirmationDialog`.
- **Sonner for toasts.** Position: `top-center`. Custom Lucide icons per variant.
- **Loading via store `isLoading`.** Display `LoadingSpinner` or `Loader2`. No global error boundary — errors displayed inline from store `error` field.
- **Radix for all interactive primitives.** Dialogs, dropdowns, tooltips, tabs, scroll areas — never custom implementations. Radix manages accessibility and keyboard navigation.
- **`cn()`, semantic tokens, Lucide PascalCase.** See `docs/OVERVIEW.md` → Global Conventions.
- **`SimpleButton` is the standard interactive element.** `Button` (CVA-styled) is legacy — only in `ConfirmationDialog`. See `docs/DESIGN.md`.

## Current State & Gotchas

- **DraftPage promotes on first keystroke.** Any non-empty text edit triggers `promoteDraft()` → `createChat()` → navigation. Every started conversation immediately hits the DB.
- **`ModelSelectorDropdown` renders all models without virtualization.** OpenRouter returns hundreds of models. Search filter mitigates rendering cost but not initial render.
- **`ChatHistoryDropdown` fetches only if `chats.length === 0`.** New chats created after initial load won't appear until page navigation triggers a re-fetch.
- **`FileIgnoreDialog` mounted twice independently.** Once in `Navbar` (per-chat exclusions), once in `FileExclusionsSet` (global settings). Separate instances, separate state.
- **Window drag region is Electron-specific.** `WebkitAppRegion: 'drag'` has no effect in a browser context.
- **`ThemeProvider` returns `null` until settings load.** If settings load fails and the fallback leaves `settings` as `null`, the app renders a blank screen. See `docs/DESIGN.md` → Current State & Gotchas.