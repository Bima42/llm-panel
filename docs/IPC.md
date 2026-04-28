# IPC Module

```
app/src/ipc/
├── client.ts                          → preload: builds ElectronAPI, exposes via contextBridge
├── server.ts                          → main process: registers all ipcMain.handle() routes
├── types.ts                           → type inference engine: ElectronAPI derived from handler signatures
├── handlers/
│   ├── agent.ts                       → LLM streaming: AbortController, model config dispatch, SDK→internal mapping
│   ├── database.ts                    → JSON file CRUD: settings, chats (see docs/DATABASE.md)
│   ├── images.ts                      → binary image file I/O: save, read, delete
│   ├── system.ts                      → window management, native dialogs, OS theme, filesystem reads
│   ├── commands-registry.ts           → custom command discovery (see docs/COMMANDS.md)
│   ├── command-executor.ts            → child process spawning (see docs/COMMANDS.md)
│   └── messages/
│       ├── message-resolver.ts        → converts image ContentParts to base64 data URLs before LLM streaming
│       └── message-serializer.ts      → converts editor state to Message[] (called by chatStore)

app/src/preload.ts                     → Electron preload entry: calls exposeIPC(), exposes window.electronAPI and window.env.isMac
```

Electron IPC bridge. Routes all frontend calls to backend handlers, exposes a type-safe API auto-inferred from handler signatures, and implements the streaming pattern for the agent.

## Owns

- Type inference engine (`ElectronAPI` derived from handler signatures — no manual duplication)
- IPC route registration (`ipcMain.handle` for every channel)
- Streaming pattern (AsyncGenerator → push events, listener lifecycle)
- Model config construction and source dispatch (`createModelConfig` — OpenRouter vs custom)
- SDK → internal model mapping (`getModels` — the boundary where `@openrouter/sdk` types disappear)
- Message serialization (editor state → `Message[]`) and resolution (image UUID → base64 data URLs)
- Image binary I/O with server-side size validation

## Type Inference Engine (`app/src/ipc/types.ts`)

The entire type of `window.electronAPI` is derived from backend handler signatures — no manual duplication. Two transformations: `AsyncGenerator` returns become `Promise<void>` on the frontend (data transits via push events); normal returns become `Promise<Awaited<R>>`.

This system absorbs backend signature changes automatically. When `agent.stream()` changed its `model` parameter from the SDK type to the internal `Model` union, no change was needed in `types.ts` — the frontend `ElectronAPI` type updated silently.

Two exports are deliberately excluded from `ElectronAPI` via the generic `KOmit` parameter:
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

## Agent Handler — Model Config Dispatch (`app/src/ipc/handlers/agent.ts`)

Resolves source-specific connection details before any model reaches the agent.

### `createModelConfig(model)`

Constructs a `ModelConfig` (`{ model_id, base_url, api_key? }`) by dispatching on `model.source`. Two non-obvious decisions:

**`model.id` vs `model.modelId` for custom models.** Custom models carry two identifiers: `model.id` (a UUID — internal to the app, used for chat storage and favorites) and `model.modelId` (the technical identifier sent to the endpoint, e.g. `"gemma4:31b"`). `ModelConfig.model_id` must use `model.modelId` — sending the UUID would cause the endpoint to reject the request. OpenRouter models have no such split: their `model.id` (`"anthropic/claude-sonnet-4"`) is both the internal identifier and the API identifier.

**`api_key: 'not-needed'` placeholder.** The `openai` npm package throws if `apiKey` is `undefined` or empty string, even for local endpoints that ignore authentication. This placeholder bypasses the SDK constraint. Removing it or replacing it with `undefined` breaks the send flow for all custom models.

Full send flow: `docs/OVERVIEW.md` → Send Message — step 6.

### `getModels()`

The boundary where the `@openrouter/sdk` dependency ends — the SDK type never reaches the renderer. The pricing field is absent from `OpenRouterModel` entirely (not optional, not zeroed — removed by design). `contextLength` falls back to `DEFAULT_CONTEXT_LENGTH` when absent from the SDK response.

## Message Processing (`app/src/ipc/handlers/messages/`)

These two files sit at the boundary between editor state and the LLM format.

### `message-resolver.ts`

Called in `server.ts` **before** passing messages to `agent.stream()`. Converts `ContentPart` with `type: 'image'` to `type: 'image_url'` with base64 data URLs, by reading files from `database/images/` via `readImage()`. The agent receives actual image data — never UUID references.

Depends on `app/src/editor/utils/image-utils.ts` for `extensionToMime()` — a cross-module import from the IPC layer into the editor module.

### `message-serializer.ts`

Called by `chatStore.getMessages()` (renderer side). Converts the flat editor state (`text: string`, `messages: MessageMetadata[]`, `images: ChatImage[]`) into `Message[]` with interleaved text and image `ContentPart[]`.

Also exports `messagesToText(messages)` — flattens a `Message[]` into plain text. Used by `chatStore.getTokenCount()`.

Same cross-module dependency on `app/src/editor/utils/image-utils.ts` for `ImageExtension` and `extensionToMime()`.

**Three invariants enforced by the serializer** — each exists because violating it produces a 400 error from the LLM provider:

1. **Image bound for the last turn.** For the final message turn, the image upper bound is `Infinity` — all remaining images are captured regardless of their offset in `text`. For intermediate turns the strict `< nextTurn.start` bound is preserved (an image at the exact position of the next turn's start belongs to that next turn). Without this: an image at the end of the text is filtered out, producing `content: []`, which providers reject.

2. **Whitespace-only text blocks are dropped.** Text parts are guarded with `.trim()` before inclusion. A `"\n"` is truthy in JavaScript but rejected by providers such as Anthropic (`"text content blocks must be non-empty"`). Only parts containing at least one non-whitespace character are emitted.

3. **Empty messages are never pushed.** A `parts.length > 0` guard wraps the final `result.push()`. Safety net against any scenario where both guards above produce zero parts — `content: []` is always invalid at the API level.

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
- **`api_key: 'not-needed'` is a SDK workaround, not a real key.** The `openai` npm package rejects `undefined` or empty string for `apiKey` even when the endpoint ignores authentication. If the SDK relaxes this constraint in a future version, the placeholder becomes dead code — but must not be removed until verified, since the current SDK version still requires it.
- **Mixed import style in `server.ts`.** The system handler is imported both as `import * as system` and as `import { readFileContent, readFileTree, readTree } from './handlers/system'`. Inconsistent.
- **`commands:executeCustom` is manually typed.** No single signature to infer — must be kept in sync manually with the implementation in `server.ts`.
- **`message-serializer.ts` and `message-resolver.ts` both import from `app/src/editor/utils/image-utils.ts`.** Creates a dependency from the IPC layer into the editor module for `ImageExtension` and `extensionToMime()` — two pure utilities with no runtime dependency on the editor. Candidates to move to `app/src/types/` or `app/src/lib/`.
- **`images:save` reads settings on every call** to get `maxImageSizeMB`. Filesystem read per saved image. Acceptable for expected frequency.
- **No IPC payload validation.** Renderer arguments are passed directly to handlers without validation. The trust boundary is the preload's `contextBridge`.