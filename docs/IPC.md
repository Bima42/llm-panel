# IPC Module

**Path:**
- `app/src/ipc/client.ts` — preload script: builds ElectronAPI object, exposes via contextBridge
- `app/src/ipc/server.ts` — main process: registers all ipcMain.handle() routes
- `app/src/ipc/types.ts` — type inference engine: ElectronAPI derived from handler signatures
- `app/src/ipc/handlers/database.ts` — JSON file CRUD: settings, chats, prompts (see `docs/DATABASE.md`)
- `app/src/ipc/handlers/system.ts` — window management, native dialogs, OS theme, filesystem reads
- `app/src/ipc/handlers/agent.ts` — LLM streaming: AbortController, model config, price conversion (see `docs/AGENT.md`)
- `app/src/ipc/handlers/images.ts` — binary image file I/O: save, read, delete
- `app/src/ipc/handlers/commands-registry.ts` — custom command discovery (see `docs/COMMANDS.md`)
- `app/src/ipc/handlers/command-executor.ts` — child process spawning (see `docs/COMMANDS.md`)
- `app/src/ipc/handlers/messages/message-resolver.ts` — converts image ContentParts to base64 data URLs before LLM streaming
- `app/src/ipc/handlers/messages/message-serializer.ts` — converts editor state to Message[] (called by chatStore)
- `app/src/preload.ts` — Electron preload: exposes `window.electronAPI` and `window.env.isMac`

Electron IPC bridge. Routes all frontend calls to backend handlers, exposes a type-safe API auto-inferred from handler signatures, and implements the streaming pattern for the agent.

## Type Inference Engine (`app/src/ipc/types.ts`)

The entire type of `window.electronAPI` is derived from backend handler signatures — no manual duplication. The key transformation: `AsyncGenerator` returns become `Promise<void>` on the frontend side (data transits via push events). Normal returns become `Promise<Awaited<R>>`.

Two exports are deliberately excluded from `ElectronAPI` via a generic `KOmit` parameter:
- `initialize` from `handlers/database.ts` — called by `main.ts` at startup, not via IPC
- `createMainWindow` from `handlers/system.ts` — called by `main.ts` at startup, not via IPC

These functions must never be callable from the renderer. The omission is the security boundary.

**Event interfaces** defined in handler files and merged into `ElectronAPI`:
- `AgentEvents` in `app/src/ipc/handlers/agent.ts` — `onStreamChunk`, `onStreamError`, `onStreamEnd`
- `SystemEvents` in `app/src/ipc/handlers/system.ts` — `onSystemThemeChange`

Each event listener returns `() => void` (an unsubscribe function). The consumer MUST call it — no automatic cleanup.

The `commands` section in `ElectronAPI` is **manually typed**, not inferred. `executeCustom` composes two functions (`resolveCustomCommandCwd` + `executeCommand`) inside `server.ts` — there is no single handler signature to infer from.

## Streaming Pattern

Full flow: `docs/OVERVIEW.md` → Send Message.

Critical non-obvious points:

- `agent:stream` is registered as `ipcMain.handle` but returns **void** — the `AsyncGenerator` → `void` mapping reflects this behavior
- The renderer **registers listeners BEFORE calling invoke** — chunks emitted before registration are permanently lost
- `agent:stream:end` is sent when the generator exhausts normally. If the generator **throws**, `server.ts` sends `agent:stream:error` but **NOT** `agent:stream:end` — the renderer's end listener never fires in this case
- `agent:stream:error` (push event) is sent only on unhandled exceptions in `server.ts`. `ErrorEvent`s emitted by the agent itself are yielded as normal chunks via `agent:stream:chunk` — two separate error paths

## Message Processing (`app/src/ipc/handlers/messages/`)

These two files sit at the boundary between editor state and the LLM format.

### message-resolver.ts

Called in `server.ts` **before** passing messages to `agent.stream()`. Converts `ContentPart` with `type: 'image'` to `type: 'image_url'` with base64 data URLs, by reading files from `database/images/` via `readImage()`. The agent receives actual image data — never UUID references.

Depends on `app/src/editor/utils/image-utils.ts` for `extensionToMime()` — a cross-module import from the IPC layer into the editor module.

### message-serializer.ts

Called by `chatStore.getMessages()` (renderer side). Converts the flat editor state (`text: string`, `messages: MessageMetadata[]`, `images: ChatImage[]`) into `Message[]` with interleaved text and image `ContentPart[]`.

Also exports `messagesToText(messages)` — flattens a `Message[]` into plain text. Used by `chatStore.getTokenCount()`.

Same cross-module dependency on `app/src/editor/utils/image-utils.ts` for `ImageExtension` and `extensionToMime()`.

## Image I/O Split (`app/src/ipc/handlers/images.ts`)

Three operations spread across two lifecycle contexts:

- **Save** (`images:save`) — called by `ImagePlugin` (`app/src/editor/plugins/image-plugin/image-plugin.tsx`) on paste/drop. Triggered by user action.
- **Read** (`images:read`) — called by `use-image-cache.ts` (`app/src/editor/providers/use-image-cache.ts`) on chat load. Triggered by component lifecycle.
- **Delete** (`images:delete`) — called by `use-image-cache.ts` on unmount for orphaned images.

`maxImageSizeMB` is read from `database.getSettings()` on every `saveImage()` call — not passed from the renderer.

## Registration Ordering (`app/src/main.ts`)

1. `database.initialize()` — creates the `database/` folder structure
2. `loadCommandsRegistry()` — scans `commands/` for manifests
3. `registerIPC()` — registers all `ipcMain.handle()` routes

Handlers in `registerIPC()` assume the database structure exists and the registry is loaded. Reversing the order causes runtime failures.

## Channel Naming Convention

- Invoke channels: `{domain}:{action}` — e.g. `db:getChatById`, `agent:stream`, `images:save`
- Push event channels: `{domain}:{action}:{event}` — e.g. `agent:stream:chunk`, `sys:theme:updated`
- Domains: `sys`, `file`, `db`, `agent`, `commands`, `images`

## Conventions

- **Handler functions are pure logic.** They receive arguments and return values — `server.ts` handles IPC plumbing.
- **Event listeners return an unsubscribe function.** Each `onXxx` returns `() => void`. The consumer MUST call it to avoid leaks.
- **Image I/O uses typed arrays.** `images:save` sends `Uint8Array`. `images:read` returns `Buffer` (serialized as `Uint8Array` by Electron IPC). `maxSizeMB` is read server-side.

## Current State & Gotchas

- **`agent:stream:end` is not sent on exception.** If the generator throws, `agent:stream:error` is sent but `agent:stream:end` never is. The renderer's end listener doesn't fire — the UI stays in streaming state until manual cancel.
- **Mixed import style in `server.ts`.** The system handler is imported both as `import * as system` and as `import { readFileContent, readFileTree, readTree } from './handlers/system'`. Inconsistent.
- **`commands:executeCustom` is manually typed.** No single signature to infer — must be kept in sync manually with the implementation in `server.ts`.
- **No IPC payload validation.** Renderer arguments are passed directly to handlers without validation. The trust boundary is the preload's `contextBridge`.
- **`message-serializer.ts` and `message-resolver.ts` both import from `app/src/editor/utils/image-utils.ts`.** Creates a dependency from the IPC layer to the editor module for `ImageExtension` and `extensionToMime()` — two pure utilities with no runtime dependency on the editor. Candidates to move to `app/src/types/` or `app/src/lib/`.
- **`images:save` reads settings on every call** to get `maxImageSizeMB`. Filesystem read per saved image. Acceptable for expected frequency.