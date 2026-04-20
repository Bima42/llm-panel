# LLM Panel — Architecture Overview

Electron desktop app. Chat interface for LLM interactions built around a Lexical rich text editor. Users compose multi-turn conversations, attach file/folder content via slash commands, paste images, and stream assistant responses inline.

## Project Tree

```
llm-panel/
├── app/                 → Electron application source
│   └── src/
│       ├── agent/       → LLM streaming engine, tool framework
│       ├── editor/      → Lexical editor: nodes, plugins, sync
│       ├── commands/    → Slash command system: core + custom
│       ├── ipc/         → IPC bridge: client, server, type inference, message resolution
│       ├── stores/      → Zustand stores (agent, chat, settings, prompts)
│       ├── providers/   → React context providers (store, theme)
│       ├── components/  → UI components (pages, features, primitives)
│       ├── routes/      → TanStack Router file-based routes
│       ├── types/       → Shared TypeScript types
│       ├── lib/         → Utilities (cn, date, token counter)
│       ├── hooks/       → React hooks
│       └── styles/      → Global CSS + CSS variable theme
├── commands/            → Custom command scripts (user-defined)
├── database/            → JSON file storage (chats, prompts, settings)
│   └── images/          → Binary image files ({uuid}.{png|jpg|webp|gif})
└── docs/                → Architecture documentation
```

## Modules

Nine documented modules. Each has a dedicated doc in `docs/`.

| Module | Path | Doc | Purpose |
|--------|------|-----|---------|
| **Frontend** | `app/src/components/`, `app/src/providers/`, `app/src/routes/` | `docs/FRONTEND.md` | Bootstrap, routing, component hierarchy, data flows, store consumption |
| **Design** | `app/src/styles/`, `app/tailwind.config.ts`, `app/src/components/ui/` | `docs/DESIGN.md` | Visual design system: CSS variables, Tailwind config, theme engine, typography, color conventions, component styling patterns |
| **Stores** | `app/src/stores/`, `app/src/providers/store-provider.tsx` | `docs/STORES.md` | Business logic layer: draft lifecycle, optimistic updates, streaming state, model resolution, message construction, invariants |
| **Agent** | `app/src/agent/` | `docs/AGENT.md` | LLM streaming via OpenRouter, event protocol, tool framework, message resolution |
| **Editor** | `app/src/editor/` | `docs/EDITOR.md` | Lexical editor: plugins, DB sync, streaming integration, shortcuts, image cache |
| **Nodes** | `app/src/editor/nodes/` | `docs/NODES.md` | Custom Lexical nodes: CollapsibleNode, MessageBadgeNode, ImageNode, offset conventions, nested editors |
| **Commands** | `app/src/commands/` + `commands/` | `docs/COMMANDS.md` | Slash command system: two-phase inline dropdown, registry, core commands, custom scripts |
| **IPC** | `app/src/ipc/` | `docs/IPC.md` | Electron IPC bridge: routing, type inference, streaming relay, message serialization |
| **Database** | `app/src/ipc/handlers/database.ts` + `database/` | `docs/DATABASE.md` | JSON file persistence: chats, prompts, settings, images |

## Module Dependency Graph

```mermaid
graph TD
    Frontend -->|"renders"| Editor
    Frontend -->|"reads/writes via hooks"| Stores
    Frontend -->|"styling patterns"| Design

    Editor -->|"reads streaming state"| Stores
    Editor -->|"calls sendMessages, cancelStream"| Stores
    Editor -->|"loads registry, dispatches commands"| Commands
    Editor -->|"reads/writes chat data"| Stores

    Commands -->|"inserts CollapsibleNode"| Editor
    Commands -->|"reads files, executes scripts"| IPC

    Stores -->|"IPC calls"| IPC
    Stores -->|"message construction"| Serializer["message-serializer.ts"]

    IPC -->|"routes to"| Database
    IPC -->|"routes to"| AgentHandler["Agent Handler"]
    IPC -->|"routes to"| SystemHandler["System Handler"]
    IPC -->|"routes to"| CommandsHandler["Commands Handler"]
    IPC -->|"routes to"| ImagesHandler["Images Handler"]
    IPC -->|"resolves images"| Resolver["message-resolver.ts"]

    Database -->|"reads/writes"| Disk["database/"]
```

### Dependency Summary

- **Frontend** is the outermost shell. Owns the provider tree, routing, pages, and component behavior. Renders the `Editor` component. Consumes stores via selector hooks. Does not touch IPC directly — all backend communication flows through stores. Styling conventions come from the Design module.
- **Design** is the visual layer. Owns CSS variables, Tailwind config, theme engine, and component styling patterns. Consumed by Frontend (component styling) and Editor (theme classes). No runtime dependencies on other modules — purely declarative.
- **Stores** are the frontend ↔ backend seam. Each store calls `window.electronAPI.*` for its domain. No store calls another store's IPC methods (exception: `chatStore` calls `agent.getModels()`). `chatStore` also depends on `message-serializer.ts` for constructing `Message[]` arrays from editor state. Frontend and Editor consume stores through `app/src/providers/store-provider.tsx` hooks.
- **Editor** is the central domain module. Consumes stores (streaming state, chat data) and commands (slash menu). Exposes `CollapsibleNode` and `ImageNode` to commands. Mounted by Frontend's `Chat` component.
- **Commands** bridges editor and IPC. The `SlashCommandPlugin` (editor module) dispatches to commands via a two-phase typeahead: Phase 1 selects a command, Phase 2 renders the command's inline `DropdownComponent`. Core commands read files via IPC; custom commands spawn processes via IPC. All commands insert `CollapsibleNode`s into the editor.
- **IPC** is the transport layer. Routes all renderer calls to backend handlers. Owns message serialization and resolution (converting editor state to LLM format, resolving image references to base64). No domain logic.
- **Database** is a pure backend module. Only accessed via IPC, never imported by frontend code.

## Process Architecture

```mermaid
graph LR
    subgraph "Main Process (Node.js)"
        Main["main.ts"]
        Server["ipc/server.ts"]
        Handlers["handlers/*"]
        DB["database/"]
    end

    subgraph "Renderer Process (Chromium)"
        Bootstrap["renderer.tsx"]
        Providers["StoreProvider → ThemeProvider"]
        Router["TanStack Router"]
        Pages["Pages (components/)"]
        EditorMod["Editor (editor/)"]
        Stores["Zustand Stores"]
        Preload["preload.ts"]
    end

    Main --> Server --> Handlers --> DB
    Bootstrap --> Providers --> Router --> Pages --> EditorMod
    Pages --> Stores
    EditorMod --> Stores
    Stores --> Preload
    Preload -- "ipcRenderer ↔ ipcMain" --- Server
```

**Main process** (`app/src/main.ts`): Node.js runtime. Owns filesystem access, child process spawning, OpenRouter API calls, native OS dialogs.

**Renderer process** (`app/src/renderer.tsx`): Chromium runtime. React app with provider tree → router → pages → editor. No direct Node.js access — all backend calls go through `window.electronAPI` (exposed by preload).

**Preload** (`app/src/preload.ts`): Sandboxed bridge. Exposes `window.electronAPI` via `contextBridge`. Also exposes `window.env.isMac` for platform detection.

## Application Lifecycle

```mermaid
graph TD
    A["app.whenReady()"] --> B["database.initialize()"]
    B --> C["loadCommandsRegistry()"]
    C --> D["registerIPC()"]
    D --> E["createMainWindow()"]
    E --> F["Renderer loads"]
    F --> G["StoreProvider → ThemeProvider → RouterProvider"]
    G --> H["RootComponent"]
    H --> I["chatStore.fetchModels()"]
    I --> J["Router renders active route"]
```

**Startup order matters:**
1. `database.initialize()` — creates `database/` folders (including `images/`), writes default `settings.json` if absent
2. `loadCommandsRegistry()` — scans `commands/` for custom command manifests
3. `registerIPC()` — registers all `ipcMain.handle()` routes (handlers assume DB and registry are ready)
4. `createMainWindow()` — loads renderer
5. `StoreProvider` mounts — vanilla stores already exist as singletons, context wraps them
6. `ThemeProvider` mounts — loads settings, applies theme, renders `null` until ready
7. `RootComponent` renders — fetches models, renders layout shell + `<Outlet />`

## Global State

Four Zustand vanilla stores in `app/src/stores/`, exposed via `app/src/providers/store-provider.tsx`.

| Store | File | Hook | Domain |
|-------|------|------|--------|
| `agentStore` | `agent-store.ts` | `useAgentStore()` | Streaming state, `sendMessages()`, `cancelStream()` |
| `chatStore` | `chat-store.ts` | `useChatStore()` | Chat CRUD, draft lifecycle, model list/selection, message construction |
| `settingsStore` | `settings-store.ts` | `useSettingsStore()` | Settings CRUD, API key validation |
| `promptStore` | `prompt-store.ts` | `usePromptStore()` | Prompt CRUD |

**Store pattern:** `createStore()` from `zustand/vanilla` creates singleton store instances at module level. `StoreProvider` wraps them in React context. Components access via `useXxxStore(selector)` — selector-based subscription for granular re-renders. See `docs/STORES.md` for business logic, invariants, and cross-store dependencies. See `docs/FRONTEND.md` for consumption patterns.

**Cross-store dependency:** `chatStore.fetchModels()` calls `window.electronAPI.agent.getModels()`. Model list lives in chat store, resolved model is passed to agent store's `sendMessages()`. See `docs/STORES.md` → Cross-Store Dependencies.

## Key Data Flows

### Send Message (Cmd+Enter)

This is the canonical description of the send-message flow. Other docs reference this section rather than duplicating it.

```mermaid
sequenceDiagram
    participant E as Editor (ShortcutsPlugin)
    participant CS as chatStore
    participant AS as agentStore
    participant IPC as IPC Layer
    participant Resolver as message-resolver.ts
    participant Agent as Agent Handler
    participant SP as StreamingPlugin

    E->>CS: promoteDraft() (if draft)
    CS->>IPC: database.createChat(draft)
    IPC-->>CS: SavedChat

    E->>CS: getMessages() + getModel()
    Note over CS: getMessages() calls exportChatContent(text, messages, images)
    Note over CS: Returns Message[] with interleaved text/image ContentParts
    CS-->>E: Message[] + OpenRouterModel

    E->>AS: sendMessages(messages, model)
    AS->>IPC: agent.stream(messages, model)
    IPC->>Resolver: resolveMessages(messages)
    Note over Resolver: Converts image ContentParts to base64 data URLs
    IPC->>Agent: create Agent + stream(resolvedMessages)

    loop Chunks
        Agent-->>IPC: yield JSON string
        IPC-->>AS: agent:stream:chunk event
        AS->>AS: append to assistantResponse
        SP->>SP: reads assistantResponse, appends to editor
    end

    IPC-->>AS: agent:stream:end event
    AS->>AS: isStreaming = false
    SP->>SP: finalizes editor (insert user badge + empty paragraph)
```

**Step-by-step trace:**

1. **Trigger:** `ShortcutsPlugin` (`app/src/editor/plugins/shortcuts-plugin/shortcuts-plugin.tsx`) detects `Cmd+Enter`
2. **Draft promotion:** `chatStore.promoteDraft()` → `window.electronAPI.database.createChat(draft)` → navigates to `/chat/$id`
3. **Message construction:** `chatStore.getMessages()` calls `exportChatContent(text, messages, images)` from `app/src/ipc/handlers/messages/message-serializer.ts` → returns `Message[]` with `ContentPart[]` entries (text + image references)
4. **Model resolution:** `chatStore.getModel()` resolves model ID to `OpenRouterModel` from cached list
5. **Stream initiation:** `agentStore.sendMessages(messages, model)` → registers IPC listeners → `window.electronAPI.agent.stream(messages, model)`
6. **Image resolution (backend):** `server.ts` calls `resolveMessages(messages)` from `app/src/ipc/handlers/messages/message-resolver.ts` → reads image files from `database/images/` → converts to base64 data URLs
7. **Agent streaming:** `Agent.stream()` → `LLMModel.stream()` → OpenAI SDK streaming via OpenRouter
8. **Chunk relay:** Each chunk → `agent:stream:chunk` IPC event → `agentStore._processStreamChunk()` → appends to `assistantResponse`
9. **Editor update:** `StreamingPlugin` reads `assistantResponse` → appends to editor DOM with `{ tag: 'streaming' }`
10. **Stream end:** `agent:stream:end` event → `agentStore.isStreaming = false` → `StreamingPlugin` finalizes editor (inserts user badge + empty paragraph)

### Editor ↔ DB Sync

The sync pipeline has two throttling layers between the editor and the database:

```mermaid
sequenceDiagram
    participant Ed as Editor (Lexical)
    participant Sync as SyncCollapsibleBlocksPlugin
    participant Chat as Chat component
    participant CS as chatStore
    participant IPC as IPC Layer
    participant DB as Database Handler

    Ed->>Sync: registerUpdateListener (every change)
    Sync->>Sync: 300ms debounce + requestIdleCallback + internal dedup
    Sync->>Chat: onChatUpdate(text)
    Sync->>Chat: onCollapsibleBlocksChange(blocks)
    Sync->>Chat: onMessagesChange(messages)
    Sync->>Chat: onImagesChange(images)
    Note over Chat: Accumulate in pendingUpdatesRef
    Note over Chat: Single timer: 50ms (draft) / 500ms (saved)
    Chat->>CS: updateCurrentChat({text, collapsible_blocks, messages, images})
    CS->>CS: Optimistic local update
    CS->>IPC: database.updateChat(id, updates)
    IPC->>DB: Mutex-locked write
    DB->>DB: Read → merge → tmp file → atomic rename
```

**Layer 1 — Sync plugin** (`app/src/editor/plugins/sync-collapsible-blocks-plugin/`): 300ms debounce + `requestIdleCallback` scheduling (2s timeout fallback). Internal JSON-stringified dedup — only calls callbacks when data actually changed. Callbacks and volatile values stored in refs; `useEffect` depends only on `[editor]` — never re-registers. Extracts text, blocks, messages, AND images from the Lexical tree.

**Layer 2 — Chat component** (`app/src/components/chat/chat.tsx`): Batches all four callback types (text, blocks, messages, images) into `pendingUpdatesRef`. Single flush timer — 50ms for drafts (fast promotion), 500ms for saved chats (reduced DB writes). Flush on unmount prevents data loss during navigation.

**Result:** 1 `updateCurrentChat()` call per debounce window instead of separate calls per data type. Worst case ~800ms between a keystroke and the DB write (300ms sync + 500ms batch).

### Image Lifecycle

Images are the only binary data in the system. They flow through a distinct pipeline from insertion to persistence to rendering.

```mermaid
sequenceDiagram
    participant User as User
    participant Plugin as ImagePlugin
    participant Cache as use-image-cache
    participant Sync as SyncPlugin
    participant Chat as Chat component
    participant CS as chatStore
    participant IPC as IPC Layer
    participant ImgHandler as images.ts
    participant Disk as database/images/

    Note over User: Paste or drop image
    User->>Plugin: Image file
    Plugin->>Plugin: mimeToExtension() + loadImageDimensions()
    Plugin->>IPC: images.save(uuid, extension, buffer)
    IPC->>ImgHandler: saveImage(uuid, ext, buffer, maxMB)
    ImgHandler->>Disk: Write {uuid}.{extension}
    Plugin->>Cache: addImageToCache(uuid, blob, extension)
    Cache->>Cache: URL.createObjectURL() → blob URL
    Plugin->>Plugin: $createImageNode(uuid, ext, w, h)

    Note over Plugin: ImageNodeComponent renders via blob URL from cache

    Note over Sync: On every editor update (debounced)
    Sync->>Sync: Extract ImageNode → {id, start, extension, width, height}
    Sync->>Chat: onImagesChange(images)
    Chat->>CS: updateCurrentChat({images})
    CS->>IPC: database.updateChat(id, {images})
    IPC->>Disk: Write chat JSON with images array

    Note over Cache: On chat load
    Cache->>IPC: images.read(uuid, extension) for each image
    IPC->>ImgHandler: readImage(uuid, extension)
    ImgHandler->>Disk: Read {uuid}.{extension}
    Disk-->>ImgHandler: Buffer
    ImgHandler-->>IPC: Uint8Array
    IPC-->>Cache: Uint8Array
    Cache->>Cache: new Blob() → URL.createObjectURL()

    Note over Cache: On unmount / chat switch
    Cache->>Cache: URL.revokeObjectURL() for all blob URLs
    Cache->>IPC: images.delete(orphans)
    IPC->>ImgHandler: deleteImages(entries)
    ImgHandler->>Disk: Delete orphaned files
```

**Key invariants:**
- `ImageNode.getTextContent()` returns `""` — images contribute zero text to the flat document string, only position metadata
- `ChatImage.start` is a byte offset into `chat.text`, maintained by the sync plugin alongside messages and blocks
- Blob URLs are created on mount and revoked on unmount — never managed outside `use-image-cache.ts`
- Image dimensions are loaded at insertion time and stored permanently; they are not re-computed on load
- `resolveMessages()` converts `type: 'image'` ContentParts to base64 data URLs before sending to the LLM (see `docs/IPC.md` → message-resolver.ts)

## Routes

File-based routing via TanStack Router. Route files in `app/src/routes/`. See `docs/FRONTEND.md` → Routing for full details.

| Route | File | Component |
|-------|------|-----------|
| `/` | `index.tsx` | `DraftPage` |
| `/draft` | `draft.tsx` | `DraftPage` |
| `/chat/$id` | `chat.$id.tsx` | `ChatPage` |
| `/chats` | `chats.tsx` | `ChatHistoryPage` |
| `/settings` | `settings.tsx` | `SettingsPage` |
| `/prompts` | `prompts.tsx` | `PromptsPage` |

`/` and `/draft` render the same `DraftPage`. `__root.tsx` provides the layout shell (`WindowTitleBar`, `Toaster`) and triggers `chatStore.fetchModels()` on mount.

## Global Conventions

- **Full paths from project root.** Always `app/src/editor/nodes/collapsible-node.tsx`, never "the collapsible node file."
- **IPC is the only boundary.** All renderer ↔ main communication goes through `window.electronAPI`. No direct `fs`, `child_process`, or `ipcRenderer` access outside `app/src/ipc/client.ts`.
- **JSON file persistence.** One entity = one `.json` file on disk. No external DB. Images are binary files in `database/images/`. Structure in `docs/DATABASE.md`.
- **Zustand vanilla stores.** `createStore()` at module level in `app/src/stores/`, exposed via React context in `app/src/providers/store-provider.tsx`. Accessed via `useXxxStore(selector)`. Business logic and invariants in `docs/STORES.md`. Consumption patterns in `docs/FRONTEND.md`.
- **Editor sync pipeline: debounce → batch → write.** The `SyncCollapsibleBlocksPlugin` debounces extraction at 300ms with idle scheduling and internal dedup. The `Chat` component batches all four sync callbacks (text, blocks, messages, images) into a single `updateCurrentChat()` with adaptive debounce (50ms drafts / 500ms saved). Result: 1 DB write per debounce window, not per keystroke. See `docs/EDITOR.md` → SyncCollapsibleBlocksPlugin and `docs/FRONTEND.md` → Chat component.
- **Offsets convention.** Database stores flat text + absolute byte offsets. Editor uses relative offsets internally (CollapsibleNode childSections). Conversion happens at sync boundaries. See `docs/NODES.md` → Offset Convention.
- **Fenced markdown for content.** All command output and file content is wrapped as `` ```ext metadata\ncontent\n``` ``. Universal format across all content types. See `docs/NODES.md` → wrapInFences.
- **Lucide PascalCase for icons.** All icon names are exact PascalCase Lucide names. Resolved by `app/src/editor/utils/icon-mapper.tsx`. Falls back to `File`.
- **Streaming events as JSON strings.** Each chunk from the agent is `JSON.stringify(AgentEvent)`. Frontend parses each independently. No binary protocol.
- **Monospace typography.** Global `font-mono` on `body`. The entire UI is monospace. See `docs/DESIGN.md` → Typography.
- **`cn()` for class composition.** All Tailwind class merging goes through `cn()` (`app/src/lib/utils.ts`) — `clsx` + `tailwind-merge`. Never raw string concatenation. See `docs/DESIGN.md`.
- **Semantic color tokens only.** Components reference CSS variable–backed Tailwind tokens (`text-foreground`, `bg-background`, `border-border`). No raw Tailwind colors in components. See `docs/DESIGN.md` → Color Conventions.
- **Mermaid for architecture diagrams.** All documentation uses Mermaid. No ASCII art. Diagrams are structural only — no styling, no colors.
- **Image blob URLs managed by `use-image-cache.ts`.** Never create or revoke blob URLs outside this hook. Image files are stored as `database/images/{uuid}.{extension}`. See `docs/EDITOR.md` → use-image-cache and `docs/DATABASE.md` → Image File I/O.
- **Message construction via `message-serializer.ts`.** `chatStore.getMessages()` calls `exportChatContent()` to convert editor state to `Message[]`. `chatStore.getTokenCount()` calls `messagesToText()` for token counting. Both functions live in `app/src/ipc/handlers/messages/message-serializer.ts`. See `docs/STORES.md` → Message Construction and `docs/IPC.md` → message-serializer.ts.
- **Image resolution before LLM streaming.** `server.ts` calls `resolveMessages()` to convert image references to base64 data URLs before passing messages to the agent. The LLM never sees UUID references. See `docs/AGENT.md` → Message Resolution and `docs/IPC.md` → message-resolver.ts.

## Shared Types

Defined in `app/src/types/`, consumed across modules. Full field-level reference in `docs/FRONTEND.md` → Shared Types.

| Type | File | Consumers |
|------|------|-----------|
| `BaseChat`, `SavedChat`, `DraftChat`, `CreateChatInput`, `UpdateChatInput` | `TChat.ts` | Editor, chat components, chat store, database handler |
| `ChatImage` | `TChat.ts` | Editor sync, database, message serializer, image cache |
| `MessageMetadata`, `MessageRole` | `TMessage.ts` | Editor nodes/plugins, sync, database |
| `CollapsibleBlockSection` | `TCollapsibleBlock.ts` | Editor sync, database |
| `CommandManifest`, `RegisteredCommand`, `CommandInput` | `TCommand.ts` | Commands module, backend registry |
| `FileTreeItem` | `TFileTree.ts` | `/file` command, `FileDropdown` |
| `Settings` | `TSettings.ts` | Settings store, theme provider, database, image size validation |
| `Prompt`, `CreatePromptInput`, `UpdatePromptInput` | `TPrompt.ts` | Prompt store, prompt components, database |
|**`BaseChat`** is the shared shape consumed by components that work with both drafts and saved chats. Components receive `BaseChat | SavedChat | null` and check `'id' in chat` when they need to distinguish. For `ChatImage` type details, see `docs/DATABASE.md` → Data Models.

## Shared Utilities

| Utility | File | Purpose |
|---------|------|---------|
| `cn()` | `app/src/lib/utils.ts` | Tailwind class merging (`clsx` + `tailwind-merge`) |
| `countTokens()` | `app/src/lib/token-counter.ts` | O(1) approximation: `Math.ceil(text.length / 4)`. Returns 0 for empty strings. |
| `countTokensExact()` | `app/src/lib/token-counter.ts` | Exact count via `js-tiktoken` (`cl100k_base`, lazy-initialized). Falls back to `countTokens()` on error. |
| `formatTokenCount()` | `app/src/lib/token-counter.ts` | Formats: `375` → `"375"`, `4600` → `"4.6k"`, `1500000` → `"1.5M"` |
| `isToday()`, `isYesterday()`, `isThisWeek()`, `formatTime()`, `formatDateTime()` | `app/src/lib/date.ts` | Date formatting for chat history |
| `useTokenCount()` | `app/src/hooks/use-token-count.ts` | React hook wrapping `countTokens()` with `useMemo` |

**Message construction utilities** live in the IPC layer, not in `app/src/lib/`:

| Utility | File | Purpose |
|---------|------|---------|
| `exportChatContent(text, messages, images)` | `app/src/ipc/handlers/messages/message-serializer.ts` | Converts editor state to `Message[]` with interleaved text/image ContentParts. Consumed by `chatStore.getMessages()`. |
| `messagesToText(messages)` | `app/src/ipc/handlers/messages/message-serializer.ts` | Flattens `Message[]` into plain text. Consumed by `chatStore.getTokenCount()`. |
| `resolveMessages(messages)` | `app/src/ipc/handlers/messages/message-resolver.ts` | Converts image ContentParts to base64 data URLs for LLM consumption. Called by `server.ts` before agent streaming. |

**Image utilities** live in the editor module:

| Utility | File | Purpose |
|---------|------|---------|
| `ImageExtension` | `app/src/editor/utils/image-utils.ts` | Type: `'png' \| 'jpg' \| 'webp' \| 'gif'` |
| `mimeToExtension(mime)` | `app/src/editor/utils/image-utils.ts` | Convert MIME type to `ImageExtension` or `null` |
| `extensionToMime(ext)` | `app/src/editor/utils/image-utils.ts` | Convert extension to MIME string |
| `loadImageDimensions(blob)` | `app/src/editor/utils/image-utils.ts` | Returns `Promise<{ width, height }>` |