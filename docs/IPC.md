# IPC Module

**Path:** `app/src/ipc/`

Electron IPC bridge between the renderer (frontend) and main (backend) processes. Routes all frontend calls to backend handlers, provides a type-safe API surface auto-inferred from handler signatures, and implements the streaming pattern for the agent module.

## Boundaries

**Owns:**
- IPC channel registration and routing (`app/src/ipc/server.ts`)
- Preload API exposure via `contextBridge` (`app/src/ipc/client.ts`)
- Type inference engine that derives `window.electronAPI` types from handler signatures (`app/src/ipc/types.ts`)
- Streaming relay pattern (AsyncGenerator → IPC events)
- Channel naming conventions

**Does NOT own:**
- Handler logic — each handler file (`database.ts`, `system.ts`, `agent.ts`, `images.ts`, `commands-registry.ts`, `command-executor.ts`, `messages/`) owns its own domain logic
- Frontend state management — stores in `app/src/stores/` consume the API but are not part of IPC
- Window lifecycle — `app/src/ipc/handlers/system.ts` owns `createMainWindow()`, IPC only routes to it

## Architecture

```mermaid
graph LR
    subgraph "Renderer Process"
        S[Stores / Components]
        S -->|"window.electronAPI.*"| P
        P[preload.ts<br>contextBridge]
    end

    subgraph "Main Process"
        SRV[server.ts<br>ipcMain.handle]
        SRV --> H_DB[handlers/database.ts]
        SRV --> H_SYS[handlers/system.ts]
        SRV --> H_AGT[handlers/agent.ts]
        SRV --> H_IMG[handlers/images.ts]
        SRV --> H_MSG[handlers/messages/<br>message-resolver.ts]
        SRV --> H_CMD_R[handlers/commands-registry.ts]
        SRV --> H_CMD_E[handlers/command-executor.ts]
    end

    P -- "ipcRenderer.invoke / .on" --- SRV

    subgraph "Type Layer"
        T[types.ts<br>ElectronAPI]
    end

    T -. "types client.ts" .-> P
    T -. "infers from" .-> H_DB
    T -. "infers from" .-> H_SYS
    T -. "infers from" .-> H_AGT
```

## Internal Structure

```
app/src/ipc/
├── client.ts                → Preload script: builds ElectronAPI object, exposes via contextBridge
├── server.ts                → Main process: registers all ipcMain.handle() routes
├── types.ts                  → Type inference engine: ElectronAPI derived from handler signatures
└── handlers/
    ├── database.ts           → JSON file CRUD: settings, chats, prompts
    ├── system.ts             → Window, dialogs, theme, filesystem reads
    ├── agent.ts              → LLM streaming, cancel, API key validation, model listing
    ├── images.ts             → Image file I/O: save, read, delete with size validation
    ├── commands-registry.ts  → Custom command discovery and registry
    ├── command-executor.ts   → Child process spawning for custom commands
    └── messages/
        ├── message-resolver.ts  → Resolves image references to base64 data URLs for LLM
        └── message-serializer.ts → Converts editor state to LLM Message[] format
```

## Type Inference Engine

`app/src/ipc/types.ts` derives the entire `window.electronAPI` type from backend handler signatures. No manual type duplication — the frontend API type is computed from the backend.

**Core type transforms:**

```ts
// Transform a backend function into its frontend equivalent
type ApiFunction<T> =
    T extends (...args: infer Args) => AsyncGenerator<any, any, any>
        ? (...args: Args) => Promise<void>        // Generators → void (data via events)
        : T extends (...args: infer Args) => infer R
            ? (...args: Args) => Promise<Awaited<R>>  // Regular → Promise-wrapped
            : never;

// Map an entire handler module, optionally omitting server-only exports
type ApiModule<T, KOmit extends keyof T = never> = {
    [K in keyof Omit<T, KOmit>]: ApiFunction<T[K]>
};

// Combine inferred methods with explicit event listener types
type ApiModuleWithEvents<T, E, KOmit extends keyof T = never> = ApiModule<T, KOmit> & E;
```

**How `ElectronAPI` is composed:**

| Domain | Source module | Omitted exports | Event interfaces |
|--------|-------------|-----------------|------------------|
| `database` | `handlers/database.ts` | `initialize` | — |
| `system` | `handlers/system.ts` | `createMainWindow` | `SystemEvents` |
| `agent` | `handlers/agent.ts` | — | `AgentEvents` |
| `commands` | Manual definition | — | — |
| `images` | `handlers/images.ts` | — | — |

Omitted exports are server-side lifecycle functions that must not be callable from the renderer.

**Event interfaces** are defined alongside their handlers:

```ts
// app/src/ipc/handlers/agent.ts
export interface AgentEvents {
    onStreamChunk: (callback: (chunk: string) => void) => () => void;
    onStreamError: (callback: (error: string) => void) => () => void;
    onStreamEnd:   (callback: () => void) => () => void;
}

// app/src/ipc/handlers/system.ts
export interface SystemEvents {
    onSystemThemeChange: (callback: (isDark: boolean) => void) => () => void;
}
```

Each event listener returns an unsubscribe function (`() => void`).

## Channel Map

### Invoke Channels (renderer → main → response)

Standard request/response via `ipcRenderer.invoke` → `ipcMain.handle`.

| Channel | Handler | Signature | Returns |
|---------|---------|-----------|---------|
| **System** | | | |
| `sys:openDirectory` | `system.openDirectory()` | `() → DirectoryResult` | `{ path, files, error? }` |
| `sys:theme:get` | `system.getInitialSystemTheme()` | `() → boolean` | `isDarkMode` |
| `file:read` | `system.readFileContent(path)` | `(string) → FileContent` | `{ path, name, extension, content }` |
| `file:readFileTree` | `system.readFileTree(path, excl?)` | `(string, string[]) → FileTreeItem[]` | Recursive tree |
| `file:readTree` | `system.readTree(path, excl?)` | `(string, string[]) → string` | Shell `tree` output |
| **Database** | | | |
| `db:getSettings` | `database.getSettings()` | `() → Settings` | |
| `db:updateSettings` | `database.updateSettings(s)` | `(Settings) → void` | |
| `db:getAllChats` | `database.getAllChats()` | `() → SavedChat[]` | |
| `db:getChatById` | `database.getChatById(id)` | `(string) → SavedChat \| null` | |
| `db:createChat` | `database.createChat(input)` | `(CreateChatInput) → SavedChat` | |
| `db:updateChat` | `database.updateChat(id, up)` | `(string, UpdateChatInput) → SavedChat` | |
| `db:deleteChat` | `database.deleteChat(id)` | `(string) → void` | |
| `db:getAllPrompts` | `database.getAllPrompts()` | `() → Prompt[]` | |
| `db:getPromptById` | `database.getPromptById(id)` | `(string) → Prompt \| null` | |
| `db:createPrompt` | `database.createPrompt(input)` | `(CreatePromptInput) → Prompt` | |
| `db:updatePrompt` | `database.updatePrompt(id, up)` | `(string, UpdatePromptInput) → void` | |
| `db:deletePrompt` | `database.deletePrompt(id)` | `(string) → void` | |
| **Agent** | | | |
| `agent:stream` | `agent.stream(msgs, model)` | `(Message[], OpenRouterModel) → void` | Data via events |
| `agent:cancel` | `agent.cancel()` | `() → void` | |
| `agent:validateApiKey` | `agent.validateApiKey(key)` | `(string) → { success, error? }` | |
| `agent:getModels` | `agent.getModels()` | `() → OpenRouterModel[]` | |
| **Commands** | | | |
| `commands:getRegistry` | `commandsRegistry.getRegistry()` | `() → RegisteredCommand[]` | |
| `commands:execute` | `commandExecutor.executeCommand(exe, args, cwd)` | `(string, string[], string) → string` | stdout |
| `commands:executeCustom` | Resolves CWD + `executeCommand` | `(string, string, string[]) → string` | stdout |
| **Images** | | | |
| `images:save` | `images.saveImage(uuid, ext, buf, maxMB)` | `(string, string, Uint8Array) → void` | |
| `images:read` | `images.readImage(uuid, ext)` | `(string, string) → Buffer` | |
| `images:delete` | `images.deleteImages(entries)` | `(Array<{id, extension}>) → void` | |

### Push Event Channels (main → renderer)

One-way events sent from main via `event.sender.send()` or `webContents.send()`.

| Channel | Source | Payload | Trigger |
|---------|--------|---------|---------|
| `agent:stream:chunk` | `server.ts` agent handler | `string` (JSON AgentEvent) | Each chunk from generator |
| `agent:stream:error` | `server.ts` agent handler | `string` (error message) | Unhandled exception in stream |
| `agent:stream:end` | `server.ts` agent handler | — | Generator exhausted |
| `sys:theme:updated` | `system.ts` nativeTheme listener | `boolean` (isDarkMode) | OS theme change |

## Communication Patterns

### Standard Invoke

Most channels follow the simple invoke pattern:

```mermaid
sequenceDiagram
    participant R as Renderer
    participant P as Preload (client.ts)
    participant M as Main (server.ts)
    participant H as Handler

    R->>P: window.electronAPI.database.getChatById(id)
    P->>M: ipcRenderer.invoke('db:getChatById', id)
    M->>H: database.getChatById(id)
    H-->>M: SavedChat | null
    M-->>P: return value
    P-->>R: Promise<SavedChat | null>
```

### Streaming (Agent)

The agent stream is a special case. `agent:stream` is registered as `ipcMain.handle` but returns `void` — data flows via push events.

```mermaid
sequenceDiagram
    participant R as Renderer (agentStore)
    participant P as Preload (client.ts)
    participant M as Main (server.ts)
    participant A as Agent Handler

    R->>R: Register listeners (chunk, error, end)
    R->>P: window.electronAPI.agent.stream(msgs, model)
    P->>M: ipcRenderer.invoke('agent:stream', msgs, model)
    M->>A: agent.stream(msgs, model) → AsyncGenerator

    loop For each chunk
        A-->>M: yield string
        M-->>R: event.sender.send('agent:stream:chunk', chunk)
        R->>R: _processStreamChunk(chunk)
    end

    M-->>R: event.sender.send('agent:stream:end')
    R->>R: cleanup listeners + _endStream()
```

**Key:** The renderer registers IPC listeners BEFORE calling `invoke`. The `invoke` returns `Promise<void>` (type inference maps `AsyncGenerator` → `void`). All data arrives via `agent:stream:chunk` events.

Server-side relay in `app/src/ipc/server.ts`:

```ts
ipcMain.handle('agent:stream', async (event, msgs, model) => {
    try {
        const resolvedMessages = await resolveMessages(msgs);
        const generator = agent.stream(resolvedMessages, model);
        for await (const chunk of generator) {
            event.sender.send(AGENT_CHANNELS.CHUNK, chunk);
        }
        event.sender.send(AGENT_CHANNELS.END);
    } catch (error: any) {
        console.error('Agent stream error:', error);
        const errorMessage = error.message || 'An unknown error occurred in the agent.';
        event.sender.send(AGENT_CHANNELS.ERROR, errorMessage);
    }
});
```

**`resolveMessages` intercept:** Before passing messages to the agent, `server.ts` calls `resolveMessages()` from `app/src/ipc/handlers/messages/message-resolver.ts`. This function converts `ContentPart` entries with `type: 'image'` into `type: 'image_url'` entries with base64 data URLs by reading image files from disk. This ensures the LLM receives actual image data, not just references.

### Push Events (Theme)

System theme changes are pushed from main whenever the OS theme toggles:

```ts
// app/src/ipc/handlers/system.ts — inside createMainWindow()
nativeTheme.on('updated', () => {
    mainWindow.webContents.send('sys:theme:updated', nativeTheme.shouldUseDarkColors);
});
```

Client-side subscription pattern (all push events follow this shape):

```ts
// app/src/ipc/client.ts
onSystemThemeChange: (callback) => {
    const handler = (_: any, isDark: boolean) => callback(isDark);
    ipcRenderer.on('sys:theme:updated', handler);
    return () => ipcRenderer.removeListener('sys:theme:updated', handler);
}
```

## Preload Bridge

`app/src/preload.ts` is the Electron preload script. Runs in a sandboxed context with access to both Node.js APIs and the renderer DOM.

```ts
// app/src/preload.ts
contextBridge.exposeInMainWorld('env', { isMac: process.platform === 'darwin' });
exposeIPC(); // from app/src/ipc/client.ts
```

`exposeIPC()` in `app/src/ipc/client.ts` builds the full `ElectronAPI` object and exposes it as `window.electronAPI`. Each method maps to an `ipcRenderer.invoke()` call or an `ipcRenderer.on()` listener.

**Global declaration** (in `app/src/preload.ts`):

```ts
declare global {
    interface Window {
        electronAPI: ElectronAPI;
    }
}
```

## Registration Lifecycle

```mermaid
graph TD
    A["app.whenReady()"] --> B["database.initialize()"]
    B --> C["loadCommandsRegistry()"]
    C --> D["registerIPC()"]
    D --> E["createMainWindow()"]
    E --> F["Renderer loads"]
    F --> G["preload.ts → exposeIPC()"]
    G --> H["window.electronAPI available"]
```

**`registerIPC()`** (`app/src/ipc/server.ts`) registers all `ipcMain.handle()` routes in a single function call. No lazy registration — all channels are available immediately after this call.

**Ordering matters:** `database.initialize()` and `loadCommandsRegistry()` run BEFORE `registerIPC()`. Handlers assume the database folder structure and command registry exist.

## Handler Domains

Each handler file is a pure module exporting functions. No classes, no singletons (except `currentAbortController` in agent). The IPC server imports and routes to them.

### Database (`app/src/ipc/handlers/database.ts`)

JSON file CRUD for chats, prompts, and settings. Detailed in `docs/DATABASE.md`.

**Exports used by IPC:** `getSettings`, `updateSettings`, `getAllChats`, `getChatById`, `createChat`, `updateChat`, `deleteChat`, `getAllPrompts`, `getPromptById`, `createPrompt`, `updatePrompt`, `deletePrompt`.

**Export NOT routed:** `initialize` — called directly by `app/src/main.ts` at startup, not via IPC.

### System (`app/src/ipc/handlers/system.ts`)

Window management, native dialogs, OS theme, filesystem reads.

**Exports used by IPC:** `openDirectory`, `getInitialSystemTheme`, `readFileContent`, `readFileTree`, `readTree`.

**Export NOT routed:** `createMainWindow` — called directly by `app/src/main.ts`, not via IPC.

**Note:** `readFileTree` and `readTree` are also re-imported at the top level of `server.ts` for direct use — this is a style inconsistency (`import * as system` plus `import { readFileContent, readFileTree, readTree } from './handlers/system'`).

### Agent (`app/src/ipc/handlers/agent.ts`)

LLM streaming, cancellation, API validation, model listing. Detailed in `docs/AGENT.md`.

**Exports used by IPC:** `stream` (AsyncGenerator), `cancel`, `validateApiKey`, `getModels`.

**Module-level state:** `currentAbortController: AbortController | null` — one active stream at a time. `stream()` aborts previous before starting new. `cancel()` aborts and nulls.

### Images (`app/src/ipc/handlers/images.ts`)

Binary image file I/O with size validation.

**Exports used by IPC:** `saveImage`, `readImage`, `deleteImages`.

**Constants:**

```ts
export const IMAGES_FOLDER = path.join(__dirname, '../../../database/images');
```

**Functions:**

| Function | Signature | Behavior |
|----------|-----------|----------|
| `saveImage(uuid, extension, buffer, maxSizeMB)` | `(string, string, Uint8Array, number) → Promise<void>` | Writes `Buffer.from(buffer)` to `database/images/{uuid}.{extension}`. Rejects if `buffer.byteLength > maxSizeMB * 1024 * 1024`. |
| `readImage(uuid, extension)` | `(string, string) → Promise<Buffer>` | Reads `database/images/{uuid}.{extension}`. Throws on `ENOENT`. |
| `deleteImages(entries)` | `(Array<{id, extension}>) → Promise<void>` | Deletes each `database/images/{id}.{extension}`. Silently skips `ENOENT` errors per file. |

**`maxSizeMB`** is passed by the caller (`server.ts` reads it from `database.getSettings()`). Default: 10.

### Messages (`app/src/ipc/handlers/messages/`)

Two utilities for converting between editor state and LLM message format.

#### message-resolver.ts

Resolves image references in messages to base64 data URLs for LLM consumption.

**Function:** `resolveMessages(messages: Message[]): Promise<Message[]>`

For each message, if `content` is a `ContentPart[]`, it processes each part:
- `type: 'text'` → pass through unchanged
- `type: 'image'` → read the image file from disk via `readImage()`, convert to base64 data URL (`data:{mime};base64,{data}`), return as `{ type: 'image_url', image_url: { url } }`

This is called in `server.ts` before passing messages to the agent, ensuring the LLM receives actual image data instead of UUID references.

**Dependency:** `readImage` from `app/src/ipc/handlers/images.ts` for disk reads. `extensionToMime` from `app/src/editor/utils/image-utils.ts` for MIME type resolution.

#### message-serializer.ts

Converts editor state (flat text + message metadata + images) into the `Message[]` format expected by the LLM.

**Function:** `exportChatContent(text: string, messages: MessageMetadata[], images: ChatImage[]): Message[]`

For each message turn (sorted by `start` position):
1. Extract the text slice for this turn: `text.slice(turnStart, turnEnd)`
2. Find images whose `start` falls within this turn's range
3. Interleave text and image parts:
   - Text before each image → `{ type: 'text', text }`
   - Each image → `{ type: 'image', imageId, extension }`
   - Remaining text after last image → `{ type: 'text', text }`
4. If no images in this turn, fall back to a single text part

**Function:** `messagesToText(messages: Message[]): string`

Utility that flattens a `Message[]` into plain text by joining all `type: 'text'` parts. Used by `chatStore.getTokenCount()` for token counting.

**Consumed by:** `chatStore.getMessages()` calls `exportChatContent()`. `chatStore.getTokenCount()` calls `messagesToText()`.

### Commands Registry (`app/src/ipc/handlers/commands-registry.ts`)

Custom command discovery from `commands/` folder. Detailed in `docs/COMMANDS.md`.

**Exports used by IPC:** `getRegistry`, `resolveCustomCommandCwd` (indirectly via `commands:executeCustom` route).

**Export NOT routed:** `loadCommandsRegistry` — called by `app/src/main.ts` at startup. `getCommandsFolder` — unused externally.

### Command Executor (`app/src/ipc/handlers/command-executor.ts`)

Child process spawning. Detailed in `docs/COMMANDS.md`.

**Exports used by IPC:** `executeCommand`.

## Frontend Consumption

Stores and components access IPC exclusively through `window.electronAPI`. No direct `ipcRenderer` usage outside `client.ts`.

| Consumer | API calls |
|----------|-----------|
| `app/src/stores/agent-store.ts` | `.agent.stream()`, `.agent.cancel()`, `.agent.onStreamChunk()`, `.agent.onStreamError()`, `.agent.onStreamEnd()` |
| `app/src/stores/chat-store.ts` | `.database.getAllChats()`, `.getChatById()`, `.createChat()`, `.updateChat()`, `.deleteChat()`, `.getSettings()`, `.agent.getModels()`, `.system.openDirectory()` |
| `app/src/stores/settings-store.ts` | `.database.getSettings()`, `.updateSettings()`, `.agent.validateApiKey()` |
| `app/src/stores/prompt-store.ts` | `.database.getAllPrompts()`, `.getPromptById()`, `.createPrompt()`, `.updatePrompt()`, `.deletePrompt()` |
| `app/src/providers/theme-provider.tsx` | `.system.getInitialSystemTheme()`, `.system.onSystemThemeChange()` |
| `app/src/editor/plugins/image-plugin/image-plugin.tsx` | `.images.save()` |
| `app/src/editor/providers/use-image-cache.ts` | `.images.read()`, `.images.delete()` |
| `app/src/commands/core/file/handler.ts` | `.system.readFileContent()`, `.system.readFileTree()` |
| `app/src/commands/core/tree/handler.ts` | `.system.readTree()` |
| `app/src/commands/custom/command-execution-modal.tsx` | `.commands.executeCustom()` |
| `app/src/commands/commands-registry.ts` | `.commands.getRegistry()` |

**Cross-domain call:** `chatStore.fetchModels()` calls `window.electronAPI.agent.getModels()` — model list is fetched from the agent IPC namespace but stored in the chat store.

**Image I/O split:** Image saving happens in the renderer via `ImagePlugin` (`.images.save()`). Image reading and deletion happen in `use-image-cache.ts` (`.images.read()` on mount, `.images.delete()` on unmount for orphans). This split is intentional — saving is triggered by user action (paste/drop), while reading is triggered by component lifecycle.

## Conventions

- **Channel naming:** `{domain}:{action}` for invocations. `{domain}:{action}:{event}` for push events. Domains: `sys`, `file`, `db`, `agent`, `commands`, `images`.
- **All renderer ↔ main communication goes through `window.electronAPI`.** No direct `ipcRenderer` calls outside `app/src/ipc/client.ts`. No `require('electron')` in renderer code.
- **Handler functions are pure logic.** They receive arguments, return values. They do not touch `ipcMain` or `event` — `server.ts` handles the IPC plumbing.
- **AsyncGenerator = streaming.** The type inference maps `AsyncGenerator` returns to `Promise<void>`. Data flows via push events. Only `agent:stream` uses this pattern currently.
- **Event listeners return unsubscribe functions.** Every `onXxx` method in the client returns `() => void`. The consumer MUST call it to prevent listener leaks.
- **Server-only exports are omitted from `ElectronAPI`.** `initialize` and `createMainWindow` are excluded via the `KOmit` generic parameter. They cannot be called from the renderer.
- **Image I/O uses typed arrays over IPC.** `images:save` sends `Uint8Array` from renderer to main. `images:read` returns `Buffer` (serialized as `Uint8Array` by Electron's IPC). The `maxSizeMB` parameter is read from settings on the main side, not passed from the renderer.
- **Message resolution happens before agent streaming.** `server.ts` calls `resolveMessages()` on the messages array before passing it to `agent.stream()`. This converts image references to base64 data URLs so the LLM can process them. The resolution is async (reads image files from disk).

## Current State & Gotchas

- **Mixed import style in `server.ts`.** System handler is imported both as `import * as system` and as `import { readFileContent, readFileTree, readTree } from './handlers/system'`. Both work but inconsistent.
- **`commands` section in `ElectronAPI` is manually typed**, not inferred. `executeCustom` has a hand-written signature rather than using `ApiFunction<>`. This is because it composes two handler functions (`resolveCustomCommandCwd` + `executeCommand`) in `server.ts`.
- **No validation on IPC payloads.** Arguments from the renderer are passed directly to handlers without schema validation. The trust boundary is the preload `contextBridge` — only the shapes defined in `client.ts` can be sent.
- **`agent:stream:error` is only sent on unhandled exceptions** in the `server.ts` try/catch. The agent's own `ErrorEvent` objects are yielded as regular chunks (JSON strings) and sent via `agent:stream:chunk`. These two error paths are separate.
- **Single streaming slot.** Only one `agent:stream` can be active. Starting a new one aborts the previous via `currentAbortController`. No queue, no multiplexing.
- **`agent:stream:end` is always sent** after the generator exhausts, even on error. The `catch` block sends `agent:stream:error` but NOT `agent:stream:end` — if the generator throws, the renderer's end listener may never fire. The frontend mitigates this by setting `isStreaming = false` immediately on cancel.
- **`resolveMessages` reads images from disk synchronously within the IPC handler.** For chats with many images, this could be slow. Currently acceptable because image counts per message are typically low.
- **`message-serializer.ts` imports from `app/src/editor/utils/image-utils.ts`.** This creates a dependency from the IPC layer to the editor module. The dependency is only for the `ImageExtension` type and `extensionToMime` function — both are pure utilities with no editor dependency. Consider moving these to a shared location if the dependency becomes problematic.
- **`images:save` reads settings on every call** to get `maxImageSizeMB`. This is a filesystem read per image save. Acceptable for the expected frequency, but could be cached if performance becomes a concern.