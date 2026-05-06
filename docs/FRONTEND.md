# Frontend Module

**Path:** `app/src/components/`, `app/src/providers/`, `app/src/routes/`, `app/src/hooks/`, `app/src/lib/`, `app/src/types/`

React frontend for the Electron renderer process. Owns the component hierarchy, routing, application logic, and store consumption layer. Built on TanStack Router (file-based), Zustand (vanilla stores + React context), and Radix UI primitives. For the visual design system, see `docs/DESIGN.md`.

## Owns

- Application bootstrap and provider tree (`renderer.tsx`, `StoreProvider`, `ThemeProvider`)
- All page-level and feature-level React components (behavior, data flow)
- Routing structure (TanStack Router file-based routes)
- Store consumption hooks (`useChatStore`, `useAgentStore`, `useSettingsStore`)
- Shared type definitions consumed across modules (`app/src/types/`)
- Shared utility functions (`app/src/lib/`) and hooks (`app/src/hooks/`)

## Bootstrap Chain

```
app/index.html (#app)
  → app/src/renderer.tsx (imports styles.css, creates TanStack router)
    → StoreProvider (wraps vanilla store singletons in React context)
      → ThemeProvider (loads settings, applies dark class — renders null until ready)
        → RouterProvider (TanStack)
          → RootComponent (app/src/routes/__root.tsx)
              → calls chatStore.fetchModels() on mount
              → restores persisted tabs from DB on mount (draft tabs excluded)
              → renders:
                  WindowTitleBar
                  TabBar
                  Toaster
                  content area (flex-1, relative):
                      TabPanelStack (absolute inset-0) — always mounted; hidden when non-tab route
                      <Outlet />    (absolute inset-0, z-10) — only for non-tab routes (/chats, /settings)
```

**Order matters:** `StoreProvider` wraps `ThemeProvider` because `ThemeProvider` calls `settingsStore.loadSettings()`. `ThemeProvider` wraps `RouterProvider` because it returns `null` until settings resolve — blocking all route rendering until the theme class is applied.

**Tab initialisation:** On first launch `openTab()` + `navigate('/draft')` creates a fresh draft. On subsequent launches, persisted `chatId`-bearing tabs are restored via `window.electronAPI.database.loadTabs()` and the active tab's URL is restored.

## StoreProvider (`app/src/providers/store-provider.tsx`)

Bridges Zustand vanilla stores (module-level singletons, `createStore()` from `zustand/vanilla`) to React via context. Exposes `useChatStore`, `useAgentStore`, `useSettingsStore`, `useTabStore` — each accepts a selector. Only selected state changes trigger re-renders. Never subscribe to entire state.

`resetAllStores()`: calls each store's reset action. Not wired to any UI trigger.

## Routing

File-based via TanStack Router. Route tree auto-generated into `app/src/routeTree.gen.ts`.

| Route | File | Component |
|-------|------|-----------|
| `/` | `app/src/routes/index.tsx` | `TabPanelStack` → `DraftPage` |
| `/draft` | `app/src/routes/draft.tsx` | `TabPanelStack` → `DraftPage` |
| `/chat/$id` | `app/src/routes/chat.$id.tsx` | `TabPanelStack` → `ChatPage` |
| `/chats` | `app/src/routes/chats.tsx` | `ChatHistoryPage` |
| `/settings` | `app/src/routes/settings.tsx` | `SettingsPage` (via `<Outlet />`) |

**Route → null pattern.** Tab routes (`/`, `/draft`, `/chat/$id`) export `component: () => null`. They exist only to keep TanStack Router's type system aware of the URL shape. Actual rendering is owned by the always-mounted `TabPanelStack`.

Navigation: `<Link>` for declarative, `useNavigate()` only for programmatic redirects (draft promotion → `/chat/$id`, tab switching).

## Pages

### DraftPage (`app/src/components/chat/draft-page.tsx`)

Accepts `tabId: string` and `isActive: boolean` from `TabPanelStack`. Constructs a `DraftChat` locally on mount (reads global file exclusions from the DB; inherits worktree from the tab). Pushes the draft into the shared store slot only when `isActive`. Inactive tabs update local state and write directly to the DB without touching the store. **Auto-promotes on any non-empty text edit:** `handleChatUpdate()` checks `updates.text !== ''` → `chatStore.promoteDraft()` → `updateTabChatId` → `navigate('/chat/$id', { replace: true })`. Title change ≠ `'New Chat'` also triggers promotion. After promotion, `ChatPage` takes over.

### ChatPage (`app/src/components/chat/chat-page.tsx`)

Accepts `tabId: string`, `chatId: string`, and `isActive: boolean` from `TabPanelStack`. Loads chat data directly via `window.electronAPI.database.getChatById(chatId)` into component-local `localChat` state. Pushes `localChat` into the shared store slot via `setCurrentChat()` only when `isActive`. Inactive tabs persist edits directly to the DB, bypassing the store slot. Active-tab edits go through `useChatStore` → `updateCurrentChat`.

### ChatHistoryPage (`app/src/components/history/chat-history-page.tsx`)

Groups chats by Today / Yesterday / This Week / All via `app/src/lib/date.ts` helpers, sorted by `createdAt` descending. Client-side search on `chat.name`. Delete via `ConfirmationDialog` → `chatStore.deleteChat(id)`.

### SettingsPage (`app/src/components/settings/settings-page.tsx`)

Sidebar navigation layout driving a main scrollable content area. The sidebar state determines which group of manager components (General, Models, Commands) is mounted in the scroll area.

**Commands Section Sub-navigation:** The Commands section implements an internal local router (`selectedCommand: string | null`). `null` renders the home view (command grid + Default File Exclusions). A string value renders the specific command's detail view with a back button. The global Settings sidebar remains unchanged during this sub-navigation.

## Tabs

The app supports multiple simultaneous chat/draft sessions via in-app tabs. The tab architecture has three parts.

### tabStore (`app/src/stores/tab-store.ts`)
Vanilla Zustand store (bridged as `useTabStore`). Holds `tabs[]`, `activeTabId`, and `tabStreamIds` (map of tabId → active streamId). Each tab carries: `id`, `chatId | null`, `title`, `worktree`. Tabs are persisted to the DB; draft tabs (`chatId === null`) are excluded from restore on launch.

### TabBar (`app/src/components/layout/tab-bar.tsx`)
Renders the tab strip. Switch: calls `tabStore.switchTab()` + `navigate()`. Open: `tabStore.openTab()` + `navigate('/draft')`. Close: `tabStore.closeTab()`; if the closed tab was active, navigates to the new active tab's URL.

### TabPanelStack (`app/src/components/layout/tab-panel-stack.tsx`)
Renders **all open tabs simultaneously** as `absolute inset-0` divs. Inactive tabs are CSS-hidden (`hidden` class) but remain mounted. This keeps Lexical editor instances and streaming plugins alive across tab switches without serialisation cost. Each tab mounts either `ChatPage` (if `chatId` is set) or `DraftPage`.

### TabStreamProvider (`app/src/providers/tab-stream-provider.tsx`)
Wraps each tab instance. Provides `tabId`, `currentStreamId`, and `setCurrentStreamId` via `useTabStream()`. Isolates streaming state per tab so `Footer` and agent hooks do not need global tab awareness.

### Per-tab local state
`DraftPage` and `ChatPage` hold a `localChat`/`localDraft` in component state. Only the active tab writes to the shared store slot; inactive tabs read/write the DB directly. A store→local mirror (reference-equality guarded) keeps the active tab in sync with external mutations such as the worktree picker in `WindowTitleBar`.

### Opening chats in a new tab
`lib/tab-navigation.ts` exports `openChatInNewTab(chatId, navigate)`. Called on Cmd+click (macOS) / Ctrl+click in `ChatHistoryDropdown` and `ChatHistoryPage`.

### Draft streaming constraint
Only one draft tab can stream at a time. `Footer` detects this via `agentStore.isAnyDraftStreaming(tabs, tabStreamIds, tabId)` and disables Send for blocked draft tabs. See `.claude/issues/11-draft-concurrent-stream-guard.md`.

## Chat Component (`app/src/components/chat/chat.tsx`)

The batching bridge between `SyncCollapsibleBlocksPlugin` (editor) and `chatStore`. The mechanism is non-obvious because it emerges from the interaction of three systems.

**What it does:** the sync plugin fires four callbacks (text, blocks, messages, images) per update cycle. `Chat` accumulates all four into a single pending object, then flushes it as one `updateCurrentChat()` call — one store update, one DB write.

**Adaptive debounce:**
- **50ms for drafts** — fast enough that `DraftPage.handleChatUpdate()` receives `updates.text !== ''` and triggers promotion within the same user action
- **500ms for saved chats** — reduces DB writes during continuous typing

**Flush on unmount:** if a debounce timer is pending when the component unmounts, a synchronous flush fires immediately. Prevents data loss during navigation.

**Why callbacks live in refs:** the sync plugin's `useEffect` depends only on the stable `editor` reference. If the callbacks were in the dependency array, any parent re-render would re-register the update listener and lose in-flight debounce timers.

Full pipeline: `docs/OVERVIEW.md` → Editor ↔ DB Sync.

## ModelSelectorDropdown (`app/src/components/chat/model-selector-dropdown.tsx`)

Combobox pattern using `Popover` and `Command` (cmdk). Unifies custom models and OpenRouter models into a single searchable list.

- **Two Groups:** Renders a "Favorites" group (resolved from `settingsStore.favoriteModelIds`) and an "All Models" group.
- **Inline Actions:** Each row contains a star icon to toggle favorite status. The click handler stops event propagation, keeping the popover open while the list re-renders optimistically.

## Footer (`app/src/components/chat/footer.tsx`)

Send button guard sequence: `isStreaming` → return. `currentDraft` → `promoteDraft()`. `getModel()` must resolve. `hasContent()` must be true. Then `agentStore.sendMessages(messages, model)`. The `model` passed is the unified `Model` type, not the SDK type.

`TokenCounter` wraps `chatStore.getTokenCount()` and `chatStore.getMaxContext()` in `useMemo` to avoid re-renders on unrelated state changes.

Full send flow: `docs/OVERVIEW.md` → Send Message.

## Layout Structure

Root shell: `h-screen w-screen flex flex-col overflow-hidden bg-surface-warm`. Stack from top: `WindowTitleBar` (30px) → `TabBar` (32px) → content area (`flex-1 overflow-hidden relative`). Within the content area, `TabPanelStack` and non-tab `<Outlet />` are both `absolute inset-0`; the latter uses `z-10` to overlay.

`WindowTitleBar` uses `WebkitAppRegion: 'drag'` as inline style on the bar, `no-drag` on interactive children. `pl-20` offsets content past macOS traffic lights.

All scrollable content inside `ScrollArea` — never `overflow-y-auto` directly.

- **Chat/Draft tabs:** `h-full flex flex-col bg-background`. Navbar + Chat (ScrollArea) + Footer.
- **History / Settings (non-tab):** Header + flex layout with scrollable content areas. No footer.

## Conventions

- **`<Link>` for all in-app navigation.** `useNavigate()` only for redirects (draft promotion).
- **Confirmation before delete.** All destructive actions (delete chat, delete custom model) go through `ConfirmationDialog`.
- **Sonner for toasts.** Position: `top-center`. Custom Lucide icons per variant.
- **Loading via store `isLoading`.** Display `LoadingSpinner` or `Loader2`. No global error boundary — errors displayed inline from store `error` field.
- **Radix for all interactive primitives.** Dialogs, popovers, tooltips, tabs, scroll areas — never custom implementations. Radix manages accessibility and keyboard navigation.
- **`cn()`, semantic tokens, Lucide PascalCase.** See `docs/OVERVIEW.md` → Global Conventions.
- **`SimpleButton` vs `Button`.** `SimpleButton` is the standard for quick actions (toolbars, footers, nav). `Button` (CVA-styled) is the standard for form actions, dialogs, and list items.

## Current State & Gotchas

- **DraftPage promotes on first keystroke.** Any non-empty text edit triggers `promoteDraft()` → `createChat()` → navigation. Every started conversation immediately hits the DB.
- **cmdk duplicate value prefixing.** Because a favorite model appears in both the "Favorites" and "All Models" groups, its `CommandItem` value is prefixed (`fav-{id}` and `all-{id}`). Without this, cmdk's internal selection state gets confused by duplicate values and keyboard navigation breaks.
- **`ModelSelectorDropdown` renders all models without virtualization.** OpenRouter returns hundreds of models. The `CommandList` mitigates rendering cost via search filtering, but the initial render mounts all items.
- **`ChatHistoryDropdown` fetches only if `chats.length === 0`.** New chats created after initial load won't appear until page navigation triggers a re-fetch.
- **`FileIgnoreDialog` mounted twice independently.** Once in `Navbar` (per-chat exclusions), once in `FileExclusionsSet` (global settings). Separate instances, separate state.
- **Window drag region is Electron-specific.** `WebkitAppRegion: 'drag'` has no effect in a browser context.
- **`ThemeProvider` returns `null` until settings load.** If settings load fails and the fallback leaves `settings` as `null`, the app renders a blank screen. See `docs/DESIGN.md` → Current State & Gotchas.
