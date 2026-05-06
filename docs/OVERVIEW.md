# LLM Panel — Architecture Overview

Electron desktop app. Chat interface for LLM interactions built around a Lexical rich-text editor. Users compose multi-turn conversations, attach file/folder content via slash commands, paste images, and stream assistant responses inline.

## Project Tree

```
llm-panel/
├── app/src/
│   ├── agent/       → LLM streaming engine, tool framework
│   ├── editor/      → Lexical editor: nodes, plugins, sync
│   ├── commands/    → Slash command system: core + custom
│   ├── ipc/         → IPC bridge: routing, type inference, message handlers
│   ├── stores/      → Zustand stores (agent, chat, settings, tabs)
│   ├── providers/   → React context providers (store, theme, tab-stream)
│   ├── components/  → UI components (pages, features, primitives, layout shell)
│   ├── routes/      → TanStack Router file-based routes
│   ├── types/       → Shared TypeScript types
│   ├── lib/         → Utilities (cn, date, token counter, tab navigation)
│   ├── hooks/       → React hooks
│   └── styles/      → Global CSS + CSS variable theme
├── commands/        → Custom command scripts (user-defined)
├── database/        → JSON file storage (chats, settings)
│   └── images/      → Binary image files ({uuid}.{png|jpg|webp|gif})
└── docs/            → Architecture documentation
```

## Modules

| Module       | Path                                                                  | Doc           | Owns                                                                                        |
| ------------ | --------------------------------------------------------------------- | ------------- | ------------------------------------------------------------------------------------------- |
| **Frontend** | `app/src/components/`, `app/src/providers/`, `app/src/routes/`        | `FRONTEND.md` | Bootstrap, routing, component hierarchy, store consumption                                  |
| **Design**   | `app/src/styles/`, `app/tailwind.config.ts`, `app/src/components/ui/` | `DESIGN.md`   | CSS variables, Tailwind config, theme engine, styling patterns                              |
| **Stores**   | `app/src/stores/`, `app/src/providers/store-provider.tsx`             | `STORES.md`   | Business logic, draft lifecycle, optimistic updates, message construction, model resolution; tab lifecycle, stream-to-tab mapping, tab persistence |
| **Agent**    | `app/src/agent/`                                                      | `AGENT.md`    | LLM streaming, event protocol, tool framework                                               |
| **Editor**   | `app/src/editor/`                                                     | `EDITOR.md`   | Plugins, DB sync, streaming integration, image cache                                        |
| **Nodes**    | `app/src/editor/nodes/`                                               | `NODES.md`    | Custom Lexical nodes, offset conventions, nested editors                                    |
| **Commands** | `app/src/commands/` + `commands/`                                     | `COMMANDS.md` | Slash command system, two-phase typeahead, registry                                         |
| **IPC**      | `app/src/ipc/`                                                        | `IPC.md`      | Electron IPC bridge, type inference, message serialization, model config dispatch           |
| **Database** | `app/src/ipc/handlers/database.ts` + `database/`                      | `DATABASE.md` | JSON file persistence, CRUD, image file I/O, tab state persistence (`saveTabs`)             |

## Module Dependencies

```mermaid
graph TD
    Frontend -->|renders| Editor
    Frontend -->|state via hooks| Stores
    Frontend -->|styling conventions| Design
    Editor -->|streaming state + chat data| Stores
    Editor -->|slash commands bridge| Commands
    Editor -->|image I/O| IPC
    Commands -->|file reads, script execution| IPC
    Stores -->|all backend calls| IPC
    IPC -->|persistence| Database
    IPC -->|LLM streaming| Agent
```

## Process Architecture

**Main process** (`app/src/main.ts`): Node.js runtime. Owns filesystem access, child process spawning, OpenRouter API calls, native OS dialogs.

**Renderer process** (`app/src/renderer.tsx`): Chromium + React. No direct Node.js access — all backend calls via `window.electronAPI` exposed by `app/src/preload.ts` via `contextBridge`.

## Application Lifecycle

1. `app.whenReady()` → `database.initialize()` — creates `database/` folders, writes default `settings.json` if absent
2. `loadCommandsRegistry()` — scans `commands/` for custom command manifests
3. `registerIPC()` — registers all `ipcMain.handle()` routes (handlers assume DB and registry ready)
4. `setupNativeThemeListener()` — subscribes to OS `nativeTheme` changes for live dark/light mode updates
5. `setupApplicationMenu()` — builds the macOS application menu (Edit, View, etc.)
6. `createMainWindow()` — loads renderer
5. `StoreProvider` mounts — vanilla stores exist as singletons; context wraps them
6. `ThemeProvider` mounts — loads settings, applies theme, renders `null` until ready (prevents flash)
7. `RootComponent` renders — `chatStore.fetchModels()` → layout shell + `<Outlet />`

## Global State

Four Zustand vanilla stores created with `createStore()` from `zustand/vanilla` at module level. Exposed via `app/src/providers/store-provider.tsx`. Consumed via `useXxxStore(selector)`.

| Store           | File                               | Hook                 | Domain                                                                                                     |
| --------------- | ---------------------------------- | -------------------- | ---------------------------------------------------------------------------------------------------------- |
| `agentStore`    | `app/src/stores/agent-store.ts`    | `useAgentStore()`    | Streaming state, `sendMessages()`, `cancelStream(streamId)`                                                |
| `chatStore`     | `app/src/stores/chat-store.ts`     | `useChatStore()`     | Chat CRUD, draft lifecycle, model list/selection, message construction                                     |
| `settingsStore` | `app/src/stores/settings-store.ts` | `useSettingsStore()` | Settings CRUD, API key validation, custom models CRUD, favorite toggling, conversation configurations CRUD |
| `tabStore`      | `app/src/stores/tab-store.ts`      | `useTabStore()`      | Tab lifecycle (open/close/switch), tab ↔ stream ID mapping, tab persistence                               |

Cross-store dependencies:

- `chatStore.fetchModels()` calls `window.electronAPI.agent.getModels()`. Model list lives in chat store; resolved model passed to `agentStore.sendMessages()`.
- `chatStore.getModel()` and `getMaxContext()` resolve the active model ID against `chatStore.models` (OpenRouter) first, then fall back to `settingsStore.getState().settings.customModels`. Direct access to the vanilla store singleton — no React dependency required.

## Cross-Module Flows

### Send Message

Triggered by Cmd+Enter in `ShortcutsPlugin` (`app/src/editor/plugins/shortcuts-plugin/shortcuts-plugin.tsx`) or the Send button in `Footer` (`app/src/components/chat/footer.tsx`).

1. `chatStore.promoteDraft()` — if draft exists: `window.electronAPI.database.createChat(draft)` → navigate to `/chat/$id`
2. `chatStore.getMessages()` → `exportChatContent(text, messages, images)` (`app/src/ipc/handlers/messages/message-serializer.ts`) → `Message[]` with interleaved text and image `ContentPart[]`
3. `chatStore.getModel()` → resolves active `Model` (OpenRouter or custom — see Model Selection flow)
4. `agentStore.sendMessages(messages, model: Model)` → returns a `streamId` (UUID). Registers IPC listeners scoped to that `streamId` before invoke → `window.electronAPI.agent.stream(streamId, messages, model)`. The `streamId` is stored in `TabStreamProvider` context and mirrored into `tabStore.tabStreamIds[tabId]`.
5. `server.ts` (`app/src/ipc/server.ts`) intercepts: `resolveMessages(messages)` (`app/src/ipc/handlers/messages/message-resolver.ts`) → reads `database/images/` → converts `type: 'image'` ContentParts to `type: 'image_url'` with base64 data URLs
6. `createModelConfig(model)` in `app/src/ipc/handlers/agent.ts` — dispatches by `model.source`: custom models use their own connection params; OpenRouter models use global API key from settings + fixed base URL
7. `Agent.stream(modelConfig)` → `LLMModel.stream()` → OpenAI SDK streaming
8. Each chunk: `agent:stream:chunk` event scoped to `streamId` → `agentStore._processStreamChunk(streamId, chunk)` → `StreamingPlugin` (`app/src/editor/plugins/streaming-plugin/streaming-plugin.tsx`) subscribed via `useTabStream()` appends to editor with `{ tag: 'streaming' }`
9. `agent:stream:end` event → `agentStore._endStream(streamId)` sets `streams.get(streamId).isStreaming = false` → `StreamingPlugin` inserts user `MessageBadgeNode` + empty `ParagraphNode`; `tabStore.setTabStreamId(tabId, null)` clears the tab ↔ stream mapping

### Editor ↔ DB Sync

Two throttling layers between editor and database:

```mermaid
sequenceDiagram
    participant Ed as Editor
    participant Sync as SyncPlugin
    participant Chat as Chat component
    participant CS as chatStore
    participant DB as Database

    Ed->>Sync: update (every change)
    Sync->>Sync: 300ms debounce + idle scheduling
    Sync->>Chat: onChatUpdate / onCollapsibleBlocksChange / onMessagesChange / onImagesChange
    Chat->>Chat: accumulate + single flush timer
    Chat->>CS: updateCurrentChat(all updates)
    CS->>CS: optimistic update
    CS->>DB: mutex-locked write
```

**Layer 1 — `SyncCollapsibleBlocksPlugin`** (`app/src/editor/plugins/sync-collapsible-blocks-plugin/sync-collapsible-blocks-plugin.tsx`): 300ms debounce with idle scheduling. Extracts text, blocks, messages, and images from the Lexical tree. Callbacks fire only when data changed.

**Layer 2 — `Chat` component** (`app/src/components/chat/chat.tsx`): Accumulates all four callback types into a single `updateCurrentChat()` call — 50ms flush for drafts, 500ms for saved chats. Flush on unmount prevents data loss.

### Image Lifecycle

**Insertion:**

1. `ImagePlugin` (`app/src/editor/plugins/image-plugin/image-plugin.tsx`) intercepts paste/drop → `mimeToExtension()` + `loadImageDimensions()` → generate UUID
2. `window.electronAPI.images.save(uuid, ext, buffer)` → `database/images/{uuid}.{ext}`
3. `addImageToCache(uuid, blob, ext)` (`app/src/editor/providers/use-image-cache.ts`) → `URL.createObjectURL()` → blob URL
4. `$createImageNode(uuid, ext, width, height)` → inserted into editor

**Persistence:** `SyncCollapsibleBlocksPlugin` extracts `ImageNode` → `{id, start, ext, width, height}` → Chat component batches → `chatStore.updateCurrentChat({images})` → `database.updateChat()`

**Loading:** `use-image-cache.ts` calls `window.electronAPI.images.read()` per `ChatImage` → blob URLs in `imageBlobUrls` Map → `ImageNodeComponent` renders from Map

**Cleanup:** On unmount/chat switch: blob URLs revoked, orphaned files deleted via `window.electronAPI.images.delete()`

**LLM consumption:** `resolveMessages()` (`app/src/ipc/handlers/messages/message-resolver.ts`) converts `type: 'image'` ContentParts to base64 data URLs before passing to `agent.stream()`

### Model Selection

1. App mount → `chatStore.fetchModels()` → `window.electronAPI.agent.getModels()` → `app/src/ipc/handlers/agent.ts` maps OpenRouter SDK response to internal `OpenRouterModel[]` → cached in `chatStore.models`
2. User opens `ModelSelectorDropdown` (`app/src/components/chat/model-selector-dropdown.tsx`) — `Popover` containing `Command` (cmdk). Merges `settings.customModels` (custom, first) + `chatStore.models` (OpenRouter) into unified `Model[]`
3. Two groups inside `CommandList`:
   - **Favorites** — resolved from `settings.favoriteModelIds[]`, shown only when non-empty
   - **All Models** — complete unified list; each row shows name, `custom` badge if `source === 'custom'`, star toggle, checkmark if active
4. Model selection: `chatStore.setLLMModel(modelId)` → updates `model` field on active draft/chat. Favorite toggle: `settingsStore.toggleFavoriteModel(modelId)` — optimistic update, popover stays open
5. On send: `chatStore.getModel()` resolves stored ID from `chatStore.models` first, then `settingsStore.getState().settings.customModels` — returns `Model | undefined`

### Draft Promotion

1. `DraftPage` mounts → `chatStore.initDraft()` → in-memory `DraftChat` (no DB write, no UUID)
2. Promotion triggers (any of):
   - Non-empty text edit → `DraftPage.handleChatUpdate()` → `promoteDraft()`
   - Title change ≠ `'New Chat'` → `DraftPage.handleTitleChange()` → `promoteDraft()`
   - Cmd+Enter / Send button → `promoteDraft()` then `sendMessages()`
3. `chatStore.promoteDraft()` → `window.electronAPI.database.createChat(draft)` → backend generates UUID + timestamps
4. Returns `SavedChat` → set as `currentChat`, clear `currentDraft` → navigate to `/chat/$id`

## Routes

| Route       | File                          | Component         |
| ----------- | ----------------------------- | ----------------- |
| `/`         | `app/src/routes/index.tsx`    | `DraftPage`       |
| `/draft`    | `app/src/routes/draft.tsx`    | `DraftPage`       |
| `/chat/$id` | `app/src/routes/chat.$id.tsx` | `ChatPage`        |
| `/chats`    | `app/src/routes/chats.tsx`    | `ChatHistoryPage` |
| `/settings` | `app/src/routes/settings.tsx` | `SettingsPage`    |

`/` and `/draft` render the same `DraftPage`. `app/src/routes/__root.tsx` provides the layout shell (`WindowTitleBar`, `Toaster`) and triggers `chatStore.fetchModels()` on mount.

**Routing model with tabs:** The URL reflects the active tab for bookmarkability, but all open tabs are simultaneously mounted by `TabPanelStack` (`app/src/components/layout/tab-panel-stack.tsx`) as an absolute-positioned CSS stack. Tab switching updates the URL and toggles visibility via the `hidden` class — it does not unmount inactive tabs. This keeps each tab's Lexical editor and `StreamingPlugin` alive across tab switches.

## Global Conventions

- **Full paths from project root.** Always `app/src/editor/nodes/collapsible-node.tsx`, never "the collapsible node file."
- **IPC is the only renderer↔main boundary.** All communication via `window.electronAPI`. No direct `fs`, `child_process`, or `ipcRenderer` outside `app/src/ipc/client.ts`.
- **JSON file persistence.** One entity = one `.json` file. No external DB. Images are binary files in `database/images/`.
- **Zustand vanilla stores + selector hooks.** `createStore()` at module level. Consumed via `useXxxStore(selector)` — never subscribe to entire state.
- **`cn()` for all Tailwind class composition.** From `app/src/lib/utils.ts`. Never raw string concatenation for conditional classes.
- **Semantic color tokens only.** `text-foreground`, `bg-background`, `border-border`, etc. No raw Tailwind colors in components.
- **Lucide PascalCase for all icon names.** Resolved at render time by `app/src/components/ui/icon-mapper.tsx`. Falls back to `File`.
- **Monospace everywhere.** `font-mono` on `body`. No `font-sans` overrides.
- **Fenced markdown for all command/file content.** Format: ` ```ext metadata\ncontent\n``` ` via `wrapInFences()` (`app/src/editor/nodes/collapsible/collapsible-node.tsx`). All commands use this function — never inline template literals.
- **Offsets: absolute in DB, relative in nodes.** `CollapsibleBlockSection.range` stores absolute byte offsets into `chat.text`. `CollapsibleNode.__childSections` stores offsets relative to the immediate parent's content string. Conversion happens at exactly two points: `sync-editor-state.ts` (DB→Editor) and `SyncCollapsibleBlocksPlugin` (Editor→DB). Details: `docs/NODES.md`.

## Shared Types

| Type                                                   | File                                 | Represents                                                                                                                                                     |
| ------------------------------------------------------ | ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `BaseChat`, `SavedChat`, `DraftChat`                   | `app/src/types/TChat.ts`             | Chat data — draft is in-memory only, saved has UUID + timestamps                                                                                               |
| `ChatImage`                                            | `app/src/types/TChat.ts`             | Image metadata with byte offset into `chat.text`                                                                                                               |
| `CreateChatInput`, `UpdateChatInput`                   | `app/src/types/TChat.ts`             | Chat creation and update payloads                                                                                                                              |
| `MessageMetadata`, `MessageRole`                       | `app/src/types/TMessage.ts`          | Message turn markers with byte offsets                                                                                                                         |
| `CollapsibleBlockSection`                              | `app/src/types/TCollapsibleBlock.ts` | Collapsible node ranges with absolute byte offsets                                                                                                             |
| `Settings`                                             | `app/src/types/TSettings.ts`         | App settings (appearance, API key, file exclusions, extension blocklist, image size, skills path, model favorites, custom models, conversation configurations) |
| `ConversationConfig`                                   | `app/src/types/TSettings.ts`         | Named model + skills bundle stored in `settings.configurations`; activated via `/configuration` command                                                        |
| `Model`, `OpenRouterModel`, `CustomModel`              | `app/src/types/TModel.ts`            | Unified model hierarchy — `source` discriminant (`'openrouter'` \| `'custom'`) drives dispatch at send time                                                    |
| `ModelConfig`                                          | `app/src/types/TModel.ts`            | Agent-agnostic connection config constructed by IPC, consumed by `LLMModel`                                                                                    |
| `CostDetails`                                          | `app/src/types/TModel.ts`            | Token and cost breakdown — infrastructure retained for future display; costs currently zeroed                                                                  |
| `CommandManifest`, `RegisteredCommand`, `CommandInput` | `app/src/types/TCommand.ts`          | Custom command schema                                                                                                                                          |
| `FileTreeItem`                                         | `app/src/types/TFileTree.ts`         | Recursive file tree structure for file-based commands                                                                                                          |
| `FileContent`                                          | `app/src/types/TFileTree.ts`         | File read result (path, name, extension, content)                                                                                                              |

## Shared Utilities

| Utility                                                                          | File                                                    | Purpose                                                                |
| -------------------------------------------------------------------------------- | ------------------------------------------------------- | ---------------------------------------------------------------------- |
| `cn()`                                                                           | `app/src/lib/utils.ts`                                  | Tailwind class merging (`clsx` + `tailwind-merge`)                     |
| `countTokens()`, `countTokensExact()`, `formatTokenCount()`                      | `app/src/lib/token-counter.ts`                          | Token counting — O(1) approximation + exact via `js-tiktoken`          |
| `isToday()`, `isYesterday()`, `isThisWeek()`, `formatTime()`, `formatDateTime()` | `app/src/lib/date.ts`                                   | Date comparisons and formatting for chat history                       |
| `exportChatContent()`                                                            | `app/src/ipc/handlers/messages/message-serializer.ts`   | Editor state → `Message[]` with interleaved text/image `ContentPart[]` |
| `messagesToText()`                                                               | `app/src/ipc/handlers/messages/message-serializer.ts`   | `Message[]` → plain text (for token counting)                          |
| `resolveMessages()`                                                              | `app/src/ipc/handlers/messages/message-resolver.ts`     | Image `ContentPart[]` → base64 data URLs for LLM consumption           |
| `wrapInFences()`                                                                 | `app/src/editor/nodes/collapsible/collapsible-node.tsx` | Single source for fenced markdown formatting                           |
| `mimeToExtension()`, `extensionToMime()`, `loadImageDimensions()`                | `app/src/editor/utils/image-utils.ts`                   | Image MIME/extension mapping and dimension loading                     |
| `icon-mapper.tsx`                                                                | `app/src/components/ui/icon-mapper.tsx`                 | Lucide icon name → React element                                       |
