# Database Module

**Path:** `app/src/ipc/handlers/database.ts` (logic) + `database/` (storage on disk)

JSON file-based persistence layer. Each entity is a single JSON file on disk. No external database — the filesystem IS the database. Chats and prompts are individual files in dedicated folders. Settings is a single shared file. Images are stored as binary files in a dedicated folder.

## Boundaries

**Owns:**
- All filesystem reads/writes for persisted data (chats, prompts, settings, images)
- Folder structure initialization at startup
- Mutex-based write locking for concurrent chat updates
- Default settings generation
- Image file I/O (save, read, delete) with size validation
- Data model shapes (what gets stored and how)

**Does NOT own:**
- Data model type definitions — owned by `app/src/types/` (`TChat.ts`, `TPrompt.ts`, `TSettings.ts`, `TMessage.ts`, `TCollapsibleBlock.ts`)
- IPC routing — owned by `app/src/ipc/server.ts`
- Frontend state derived from DB data — owned by stores (`chat-store.ts`, `settings-store.ts`, `prompt-store.ts`)
- Editor ↔ DB synchronization — owned by `app/src/editor/plugins/sync-collapsible-blocks-plugin/`
- Debounce/batching between editor callbacks and store updates — owned by `Chat` component (`app/src/components/chat/chat.tsx`)
- Image blob URL lifecycle — owned by `app/src/editor/providers/use-image-cache.ts`

## Disk Structure

```
database/
├── settings.json               → Single file, app-wide settings
├── images/                     → Binary image files
│   ├── {uuid}.png              → One file per image
│   ├── {uuid}.jpg              → Extension matches ChatImage.extension
│   └── ...
├── chats/
│   ├── {uuid}.json             → One file per saved chat
│   └── ...
└── prompts/
    ├── {uuid}.json             → One file per saved prompt
    └── ...
```

**Location resolution:** `path.join(__dirname, '../../../database')` from `app/src/ipc/handlers/database.ts`. This resolves to `llm-panel/database/` at project root — parallel to `app/` and `commands/`.

**All four folders are created at startup** by `initialize()` via `fs.mkdir({ recursive: true })`. If `settings.json` doesn't exist, it's written with `DEFAULT_SETTINGS`.

## Data Models

### Settings

Single file: `database/settings.json`

```ts
// app/src/types/TSettings.ts
interface Settings {
    appearance: 'system' | 'light' | 'dark';
    globalFileExclusions: string[];
    openRouterApiKey: string | null;
    maxImageSizeMB: number;
}
```

**Default values** (`DEFAULT_SETTINGS` in `app/src/types/TSettings.ts`):

```json
{
    "appearance": "system",
    "globalFileExclusions": [
        "node_modules/", ".git/", "dist/", "build/",
        "*.log", ".next/", ".cache/", "coverage/", "*.sql"
    ],
    "openRouterApiKey": null,
    "maxImageSizeMB": 10
}
```

**Read fallback:** If `settings.json` is unreadable, `getSettings()` returns `DEFAULT_SETTINGS` silently. No crash, no error propagation.

### Chat

One file per chat: `database/chats/{uuid}.json`

```ts
// app/src/types/TChat.ts
interface SavedChat {
    id: string;                              // crypto.randomUUID()
    name: string;
    text: string;                            // Full document text (flat)
    messages: MessageMetadata[];             // Turn markers with offsets into text
    collapsible_blocks: CollapsibleBlockSection[];  // Collapsible nodes with ranges into text
    images: ChatImage[];                     // Image references with offsets into text
    fileExclusions: string[];
    worktree?: string;
    model?: string;                          // OpenRouter model ID
    createdAt: number;                       // Date.now() epoch ms
    updatedAt: number;
}
```

**Supporting types:**

```ts
// app/src/types/TChat.ts
interface ChatImage {
    id: string;           // UUID matching filename in database/images/
    start: number;        // Byte offset into chat.text
    extension: ImageExtension;  // 'png' | 'jpg' | 'webp' | 'gif'
    width: number;        // Original pixel width
    height: number;       // Original pixel height
}

type ImageExtension = 'png' | 'jpg' | 'webp' | 'gif';
```

```ts
// app/src/types/TMessage.ts
interface MessageMetadata {
    id: { replica_id: number; value: number };   // CRDT-style ID, replica_id always 0 currently
    start: number;                                // Byte offset into chat.text
    metadata: {
        role: 'user' | 'assistant';
        status: 'Pending' | 'Done' | 'Error';
        timestamp: { replica_id: number; value: number };
    };
}

// app/src/types/TCollapsibleBlock.ts
interface CollapsibleBlockSection {
    range: { start: number; end: number };   // Absolute byte offsets into chat.text
    icon: string;                            // Lucide PascalCase
    label: string;                           // "file", "folder", "tree"
    metadata: string;                        // Path, description, etc.
}
```

**Key invariant:** `text`, `messages`, `collapsible_blocks`, and `images` are coupled. Messages, blocks, and images all reference positions within `text` via absolute byte offsets. They MUST stay in sync — the editor's `SyncCollapsibleBlocksPlugin` maintains this invariant on every update.

**Example on-disk shape** (abbreviated):

```json
{
    "id": "0b228471-7ad1-4d50-bd07-60bf6f40e4bf",
    "name": "New Chat",
    "worktree": "/Users/user/project",
    "model": "anthropic/claude-3.5-sonnet",
    "fileExclusions": ["node_modules/", ".git/", "*.log"],
    "text": "```md path/to/file.md\ncontent here\n```\n",
    "messages": [
        {
            "id": { "replica_id": 0, "value": 0 },
            "start": 0,
            "metadata": {
                "role": "user",
                "status": "Done",
                "timestamp": { "replica_id": 0, "value": 0 }
            }
        }
    ],
    "collapsible_blocks": [
        {
            "range": { "start": 0, "end": 42 },
            "icon": "File",
            "label": "file",
            "metadata": "path/to/file.md"
        }
    ],
    "images": [
        {
            "id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
            "start": 15,
            "extension": "png",
            "width": 800,
            "height": 600
        }
    ],
    "createdAt": 1775378705870,
    "updatedAt": 1775378777238
}
```

**Input types for creation/update:**

```ts
// app/src/types/TChat.ts
interface CreateChatInput {
    name: string;
    text?: string;
    messages?: MessageMetadata[];
    collapsible_blocks?: CollapsibleBlockSection[];
    images?: ChatImage[];
    fileExclusions: string[];
    worktree?: string;
    model?: string;
}

interface UpdateChatInput {
    name?: string;
    text?: string;
    messages?: MessageMetadata[];
    collapsible_blocks?: CollapsibleBlockSection[];
    images?: ChatImage[];
    fileExclusions?: string[];
    worktree?: string;
    model?: string;
}
```

### Prompt

One file per prompt: `database/prompts/{uuid}.json`

```ts
// app/src/types/TPrompt.ts
interface Prompt {
    id: string;                // crypto.randomUUID()
    name: string;
    content: string;
    createdAt: number;         // Date.now() epoch ms
    updatedAt: number;
}

type CreatePromptInput = Omit<Prompt, 'id' | 'createdAt' | 'updatedAt'>;
type UpdatePromptInput = Partial<Omit<Prompt, 'id' | 'createdAt'>>;
```

**Example on-disk shape:**

```json
{
    "id": "259abf9b-c83e-4c5f-8dec-d5111aceffe6",
    "name": "My Prompt",
    "content": "You are a helpful assistant that...",
    "createdAt": 1763545633384,
    "updatedAt": 1763545633384
}
```

## Operations

### Initialization

**Function:** `initialize()` — called once from `app/src/main.ts` at startup, BEFORE IPC registration.

```mermaid
graph TD
    A["initialize()"] --> B["fs.mkdir(database/chats/, recursive)"]
    A --> C["fs.mkdir(database/prompts/, recursive)"]
    A --> D["fs.mkdir(database/images/, recursive)"]
    A --> E{"settings.json exists?"}
    E -->|No| F["Write DEFAULT_SETTINGS"]
    E -->|Yes| G["Skip"]
```

### Settings CRUD

| Function | Behavior |
|----------|----------|
| `getSettings()` | Read `settings.json`, parse, return `Settings`. Falls back to `DEFAULT_SETTINGS` on any read error. |
| `updateSettings(settings)` | Overwrite entire `settings.json` with the provided `Settings` object. Full replacement, not merge. |

**Warning:** `updateSettings` receives the FULL `Settings` object, not a partial. The frontend `settingsStore.updateSettings()` handles merging before calling IPC.

### Chat CRUD

| Function | Behavior |
|----------|----------|
| `getAllChats()` | Read all `.json` files in `database/chats/`, parse each, return `SavedChat[]`. Skips individual files that fail to parse (logs error, continues). |
| `getChatById(id)` | Read `database/chats/{id}.json`. Returns `null` on `ENOENT`, throws on other errors. |
| `createChat(input)` | Generate UUID, merge with defaults, write to `database/chats/{id}.json`. Inherits `globalFileExclusions` from settings if `input.fileExclusions` is empty. |
| `updateChat(id, updates)` | **Mutex-locked.** Read existing → merge → write via temp file → atomic rename. Returns updated `SavedChat`. |
| `deleteChat(id)` | Delete `database/chats/{id}.json`. **Also deletes all associated image files** from `database/images/`. Silent on `ENOENT` for the chat file. |

**`deleteChat` image cleanup:** Before deleting the chat JSON, reads the chat to extract its `images` array. Deduplicates by `id` (in case the same image appears multiple times). Then calls `deleteImages()` from `app/src/ipc/handlers/images.ts` to remove all associated files from `database/images/`. Errors during image deletion are logged but do not prevent chat deletion.

### Image File I/O

Handled by `app/src/ipc/handlers/images.ts`, not by `database.ts`. Included here for data model context.

| Function | Behavior |
|----------|----------|
| `saveImage(uuid, extension, buffer, maxSizeMB)` | Write `Buffer.from(buffer)` to `database/images/{uuid}.{extension}`. Rejects if `buffer.byteLength > maxSizeMB * 1024 * 1024`. |
| `readImage(uuid, extension)` | Read `database/images/{uuid}.{extension}`. Returns `Buffer`. Throws on `ENOENT`. |
| `deleteImages(entries)` | Delete each `database/images/{id}.{extension}`. Silently skips `ENOENT` errors. |

**`maxImageSizeMB`** is read from settings at save time: `database.getSettings()` → `settings.maxImageSizeMB`. Default: `10`.

### Prompt CRUD

| Function | Behavior |
|----------|----------|
| `getAllPrompts()` | Read all `.json` files in `database/prompts/`, parse each, return `Prompt[]`. Same skip-on-error pattern as chats. |
| `getPromptById(id)` | Read `database/prompts/{id}.json`. Returns `null` on `ENOENT`. |
| `createPrompt(input)` | Generate UUID, add timestamps, write to `database/prompts/{id}.json`. |
| `updatePrompt(id, updates)` | Read existing → merge → overwrite. No mutex (unlike chats). |
| `deletePrompt(id)` | Delete `database/prompts/{id}.json`. Silent on `ENOENT`. |

## Mutex Pattern (Chat Updates)

Chat updates use a per-ID mutex from `async-mutex` to prevent concurrent writes from corrupting files. This matters because the editor's sync plugin fires updates frequently (batched by the Chat component, but still potentially rapid).

```mermaid
sequenceDiagram
    participant C1 as Update Call 1
    participant M as Mutex (per chat ID)
    participant FS as Filesystem

    C1->>M: lock.runExclusive()
    activate M
    C1->>FS: Read {id}.json
    FS-->>C1: current chat
    C1->>C1: Merge updates
    C1->>FS: Write {id}.json.{timestamp}.tmp
    C1->>FS: Rename .tmp → .json (atomic)
    C1->>M: Release lock
    deactivate M
```

**Implementation:**

```ts
// app/src/ipc/handlers/database.ts
const chatLocks = new Map<string, Mutex>();

function getLock(id: string): Mutex {
    if (!chatLocks.has(id)) chatLocks.set(id, new Mutex());
    return chatLocks.get(id)!;
}
```

- Mutex is **per chat ID** — different chats can be updated concurrently.
- Write uses **temp file + atomic rename** — prevents partial writes on crash.
- Lock is cleaned up from the map when no longer held (`!lock.isLocked()` → `chatLocks.delete(id)`).
- Temp file is cleaned up in `finally` block if rename succeeded and temp still exists.

**Prompts do NOT use mutexes.** They are edited less frequently (single user action, no continuous sync).

## Data Flow: Frontend ↔ Database

```mermaid
graph TD
    subgraph "Renderer (Frontend)"
        CS[chatStore]
        SS[settingsStore]
        PS[promptStore]
        Chat["Chat component<br>(batching + adaptive debounce)"]
    end

    subgraph "IPC"
        API["window.electronAPI.database.*"]
        IMG_API["window.electronAPI.images.*"]
    end

    subgraph "Main Process"
        DB["database.ts"]
        IMG["images.ts"]
    end

    subgraph "Disk"
        SF["database/settings.json"]
        CF["database/chats/*.json"]
        PF["database/prompts/*.json"]
        IF["database/images/*.{png,jpg,webp,gif}"]
    end

    CS -->|"getAllChats, getChatById,<br>createChat, updateChat, deleteChat"| API
    SS -->|"getSettings, updateSettings"| API
    PS -->|"getAllPrompts, getPromptById,<br>createPrompt, updatePrompt, deletePrompt"| API

    API --> DB
    DB --> SF
    DB --> CF
    DB --> PF

    CS -->|"images.save, images.read"| IMG_API
    IMG_API --> IMG
    IMG --> IF
```

**Note:** The `Chat` component (`app/src/components/chat/chat.tsx`) sits between the editor's sync plugin and `chatStore`. It batches all four sync callback types (text, blocks, messages, images) into a single `updateCurrentChat()` call per flush window. Adaptive debounce: 50ms for drafts (fast promotion), 500ms for saved chats (reduced DB writes). Flush on unmount prevents data loss.

### Chat Lifecycle (Draft → Saved)

Chats begin as in-memory drafts that never touch the database. They become saved chats through promotion, which can be triggered by multiple user actions.

```mermaid
graph TD
    A["chatStore.initDraft()"] -->|"In-memory DraftChat"| B["User edits in editor"]
    B --> C{"Text change?<br>(any non-empty edit)"}
    C -->|"Yes: DraftPage.handleChatUpdate()"| D["chatStore.promoteDraft()"]
    
    B --> E{"Cmd+Enter or Send button?<br>(ShortcutsPlugin / Footer)"}
    E -->|"Yes: promoteDraft() then sendMessage()"| D
    
    B --> F{"Title change?<br>(DraftPage.handleTitleChange)"}
    F -->|"Yes: if title !== 'New Chat'"| D

    D --> G["database.createChat(draft)"]
    G -->|"Returns SavedChat"| H["Navigate to /chat/$id"]
    H --> I["chatStore: currentChat = saved"]
    I --> J["Editor syncs via<br>Chat component → updateCurrentChat()"]
    J -->|"database.updateChat()"| K["Persisted to disk"]
```

**Draft (`DraftChat`):** No `id`, no `createdAt`/`updatedAt`. Lives only in `chatStore.currentDraft`. Never written to disk.

**Promotion triggers** (all lead to `chatStore.promoteDraft()`):
1. **Auto-promote on text change:** `DraftPage.handleChatUpdate()` checks if `updates.text !== undefined && updates.text !== ''` → calls `promoteDraft()` then navigates to `/chat/$id`
2. **Auto-promote on title change:** `DraftPage.handleTitleChange()` checks if `newName !== 'New Chat'` → calls `promoteDraft()` then navigates
3. **Cmd+Enter / Send button:** `ShortcutsPlugin` or `Footer.handleSend()` calls `promoteDraft()` (if draft exists) before `sendMessages()`

**After promotion:** Every editor change triggers `Chat` component → `chatStore.updateCurrentChat(updates)` which:
1. Optimistically updates local state (immediate UI)
2. Batches updates via `Chat` component (50ms for drafts, 500ms for saved chats)
3. Calls `database.updateChat(id, updates)` in background (mutex-protected disk write)

### Settings Load Flow

```mermaid
graph LR
    A["ThemeProvider mount"] -->|"settingsStore.loadSettings()"| B["database.getSettings()"]
    B --> C["settingsStore.settings = Settings"]
    C --> D["Theme applied (dark/light/system)"]
    C --> E["Settings page reads store"]
```

Settings are loaded once by `ThemeProvider` on mount. Other consumers (settings page, draft initialization) read from the store, not directly from IPC.

### Image File I/O

For the full cross-cutting image lifecycle (including renderer cache and blob URLs), see `docs/OVERVIEW.md` → Image Lifecycle.

The database layer handles binary image files:

```mermaid
sequenceDiagram
    participant IPC as IPC Layer
    participant ImgHandler as images.ts
    participant DB as database.ts
    participant Disk as database/images/

    Note over IPC: Save (from ImagePlugin)
    IPC->>ImgHandler: saveImage(uuid, ext, buffer, maxMB)
    ImgHandler->>DB: getSettings() → maxImageSizeMB
    DB-->>ImgHandler: Settings
    ImgHandler->>Disk: Write {uuid}.{extension}

    Note over IPC: Read (from use-image-cache)
    IPC->>ImgHandler: readImage(uuid, extension)
    ImgHandler->>Disk: Read {uuid}.{extension}
    Disk-->>ImgHandler: Buffer
    ImgHandler-->>IPC: Buffer as Uint8Array

    Note over IPC: Delete (chat deletion + orphan cleanup)
    IPC->>DB: deleteChat(id)
    DB->>DB: Read chat JSON → extract images array
    DB->>ImgHandler: deleteImages(deduplicated entries)
    ImgHandler->>Disk: Delete each {id}.{extension}
```

**Image orphan detection:** On cleanup, `use-image-cache.ts` (renderer side) compares `imageExtensionsRef` against `latestImagesRef`. Images present in the ref but not in the current chat are considered orphans and deleted from disk via `images.delete()`.

### Chat Update Frequency

The editor's `SyncCollapsibleBlocksPlugin` fires `onChatUpdate(text)`, `onCollapsibleBlocksChange(blocks)`, `onMessagesChange(messages)`, and `onImagesChange(images)` on every Lexical update (except streaming-tagged updates). These callbacks pass through two layers of throttling before reaching the database:

**Layer 1 — Sync plugin (300ms debounce + idle scheduling + internal dedup):**

The sync plugin debounces extraction at 300ms and schedules it via `requestIdleCallback` (2s timeout fallback). It compares extracted data against its own JSON-stringified refs and only calls callbacks when data actually changed. See `docs/EDITOR.md` → SyncCollapsibleBlocksPlugin.

**Layer 2 — Chat component (batching + adaptive debounce):**

The `Chat` component accumulates all four callback results into `pendingUpdatesRef` and flushes with a single `updateCurrentChat()` call per window:

| Context | Debounce | Rationale |
|---------|----------|-----------|
| Draft | 50ms | Fast promotion — `DraftPage.handleChatUpdate()` checks `updates.text !== ''` to trigger `promoteDraft()`. 50ms batches the 4 sync callbacks into a single flush. |
| Saved chat | 500ms | Reduces DB writes — the editor manages its own state independently; the store/DB catch up in background. |

**Result:** During continuous typing, the worst case is 1 `updateCurrentChat()` call per ~800ms (300ms sync debounce + 500ms batch debounce). During idle editing, updates are batched and flushed once after the last change.

**Flush on unmount:** If the user navigates away during a debounce window, the cleanup `useEffect` forces a synchronous flush. Prevents data loss.

## Conventions

- **One entity = one JSON file.** No multi-entity files. No array-of-chats files. Each chat and prompt is `{uuid}.json`. Images are binary files in `database/images/`.
- **Full replacement on settings update.** `updateSettings(settings)` receives the complete `Settings` object. Frontend merges partials before calling.
- **Partial merge on chat/prompt update.** `updateChat(id, updates)` and `updatePrompt(id, updates)` spread `...existing, ...updates`. Only provided fields are overwritten.
- **`updatedAt` is set server-side** for chats (inside `updateChat`). The frontend also sets it optimistically for immediate UI feedback, but the server value is authoritative.
- **UUIDs via `crypto.randomUUID()`.** Both chats and prompts. Generated server-side in `createChat`/`createPrompt`. Image IDs are also UUIDs, generated client-side in `ImagePlugin`.
- **File exclusions inheritance.** `createChat` reads `globalFileExclusions` from settings and applies them to the new chat if `input.fileExclusions` is empty.
- **`ENOENT` is not an error for reads.** `getChatById` and `getPromptById` return `null`. `deleteChat` and `deletePrompt` log a warning and return normally. No throwing on missing entities.
- **`getAllChats`/`getAllPrompts` are fault-tolerant.** Individual parse failures are logged and skipped. A single corrupt file does not break the entire list.
- **Messages array is never empty.** `chatStore.initDraft()` seeds with one `MessageMetadata` at offset 0. `chatStore.updateCurrentChat()` pushes a default message if `updates.messages` is empty. This ensures the editor always has at least one message badge to render.
- **Images array defaults to empty.** `initDraft()` creates drafts with `images: []`. `createChat` defaults `images` to `[]` if not provided. The sync plugin always includes `images` in updates.
- **Image files are separate from chat JSON.** Image binary data lives in `database/images/{uuid}.{extension}`, not in the chat JSON. The chat JSON only stores metadata (`id`, `start`, `extension`, `width`, `height`).
- **Image deletion is cascading on chat delete.** `deleteChat` reads the chat's `images` array, deduplicates by `id`, and calls `deleteImages()` to remove all associated files. Errors during image deletion are logged but do not prevent chat deletion.
- **Image size limit is enforced at save time.** `saveImage()` reads `maxImageSizeMB` from settings and rejects images exceeding the limit. Default: 10MB.

## Current State & Gotchas

- **No schema validation on read.** JSON files are parsed and cast directly to their TypeScript types (`as SavedChat`, `as Prompt`). Corrupted or manually edited files with wrong shapes will produce runtime errors downstream, not at the database layer.
- **No migration system.** If `Settings`, `SavedChat`, or `Prompt` shapes change, existing files on disk are not migrated. Old files will be loaded with missing fields. The `DEFAULT_SETTINGS` fallback in `getSettings()` partially mitigates this for settings, but chats and prompts have no fallback.
- **Settings read on every `createChat` and every `images.save`.** `createChat` calls `getSettings()` to read `globalFileExclusions`. `saveImage` calls `getSettings()` to read `maxImageSizeMB`. Both are filesystem reads per operation. Not a performance issue in practice (chat creation and image saves are infrequent).
- **Mutex map grows unbounded.** `chatLocks` entries are deleted when a lock is released (`!lock.isLocked()` check), but if a chat is updated in rapid succession, the entry persists for the duration. No periodic cleanup.
- **Temp file cleanup is best-effort.** The `finally` block in `updateChat` tries to delete the temp file, but swallows errors. Orphaned `.tmp` files could accumulate on repeated crash scenarios (unlikely in practice).
- **`updateChat` re-reads from disk inside the lock.** Even though the frontend has the current chat in memory, the mutex-protected update does a fresh `getChatById(id)` read. This ensures correctness if multiple sources update the same chat, but doubles the I/O per update.
- **No indexing.** `getAllChats()` reads and parses every file in `database/chats/`. For hundreds of chats, this linear scan becomes slow. Currently acceptable for the expected scale.
- **`collapsible_blocks` ordering convention.** The sync plugin sorts blocks `start asc, size desc` (parents before children at same start position). The database stores them in this order but does not enforce it — a manual edit could break the ordering assumption.
- **Draft auto-promotion is aggressive.** `DraftPage.handleChatUpdate()` promotes the draft to a saved chat on any non-empty text change. This means every keystroke in a new chat triggers `promoteDraft()` → `createChat()` → navigation to `/chat/$id`. The first character typed immediately creates a persisted chat. See `docs/STORES.md` → Draft Lifecycle for the full flow.
- **Image orphan detection runs on unmount.** `use-image-cache.ts` compares `imageExtensionsRef` against `latestImagesRef` on cleanup. If the component unmounts before the sync plugin has flushed the latest `images` array to the chat, images that are still referenced may be incorrectly identified as orphans and deleted. This is mitigated by the sync plugin's flush-on-unmount behavior, but a race condition exists if the sync plugin's debounce timer hasn't fired yet.
- **`deleteChat` reads the chat before deleting it** to extract the `images` array. If the chat file is already gone (e.g., manual deletion), `getChatById` returns `null` and the image cleanup is skipped. This is intentional — no images to clean up means no work to do.