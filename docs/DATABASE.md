# Database Module

**Path:** `app/src/ipc/handlers/database.ts` (logic) + `database/` (storage on disk)

JSON file-based persistence layer. Each entity is a single JSON file on disk. No external database — the filesystem IS the database. Chats and prompts are individual files in dedicated folders. Settings is a single shared file. Images are stored as binary files in a dedicated folder.

## Owns

- All filesystem reads/writes for persisted data (chats, prompts, settings, images)
- Folder structure initialization at startup
- Mutex-based write locking for concurrent chat updates
- Default settings generation
- Image file I/O (save, read, delete) with size validation
- Data model shapes (what gets stored and how)

## Disk Structure

```
database/
├── settings.json               → Single file, app-wide settings
├── images/                     → Binary image files
│   ├── {uuid}.png
│   ├── {uuid}.jpg
│   └── ...
├── chats/
│   ├── {uuid}.json             → One file per saved chat
│   └── ...
└── prompts/
    ├── {uuid}.json             → One file per saved prompt
    └── ...
```

**Location:** `path.join(__dirname, '../../../database')` from `app/src/ipc/handlers/database.ts`. Resolves to `llm-panel/database/` at project root — parallel to `app/` and `commands/`.

**All four folders are created at startup** by `initialize()` via `fs.mkdir({ recursive: true })`. If `settings.json` doesn't exist, it's written with `DEFAULT_SETTINGS`.

## The Coupling Invariant

`chat.text` is the flat document string. `messages`, `collapsible_blocks`, and `images` all reference positions within `text` via absolute byte offsets — they do not store content, only positions. These four fields MUST stay in sync: if `text` changes, all offset arrays must be updated accordingly.

This invariant is maintained externally — the DB stores what it receives. The sync pipeline (editor → Chat component → chatStore → database) ensures they are always updated together as a single batch. An update that changes `text` without adjusting the offset arrays will corrupt the document.

Full offset mechanics: `docs/OVERVIEW.md` → Global Conventions and `docs/NODES.md` → Offset Convention.

## Operations

### Settings

| Function | Behavior |
|----------|----------|
| `getSettings()` | Read `settings.json`, parse, return. Falls back to `DEFAULT_SETTINGS` silently on any read error — no crash, no error propagation. |
| `updateSettings(settings)` | Overwrite entire `settings.json` with the provided object. Full replacement, not merge. |

`updateSettings` receives the FULL `Settings` object. The frontend `settingsStore.updateSettings()` merges partials before calling IPC.

### Chats

| Function | Behavior |
|----------|----------|
| `getAllChats()` | Read all `.json` files in `database/chats/`, parse each. Skips individual files that fail to parse — logs error, continues. |
| `getChatById(id)` | Read `database/chats/{id}.json`. Returns `null` on `ENOENT`, throws on other errors. |
| `createChat(input)` | Generate UUID, merge with defaults, write. Inherits `globalFileExclusions` from settings if `input.fileExclusions` is empty. |
| `updateChat(id, updates)` | **Mutex-locked.** Read existing → merge → write via temp file → atomic rename. Returns updated `SavedChat`. |
| `deleteChat(id)` | Delete `database/chats/{id}.json`. **Also deletes all associated image files** from `database/images/` — reads `images` array, deduplicates by `id`, calls `deleteImages()`. Errors during image deletion are logged but do not prevent chat deletion. Silent on `ENOENT` for the chat file. |

### Images

Handled by `app/src/ipc/handlers/images.ts`. Image binary data lives in `database/images/{uuid}.{extension}`, not in the chat JSON. The chat JSON stores only metadata (id, start offset, extension, dimensions).

| Function | Behavior |
|----------|----------|
| `saveImage(uuid, extension, buffer, maxSizeMB)` | Write `Buffer.from(buffer)` to disk. Rejects if `buffer.byteLength > maxSizeMB * 1024 * 1024`. `maxSizeMB` read from settings at call time. |
| `readImage(uuid, extension)` | Read from disk. Returns `Buffer`. Throws on `ENOENT`. |
| `deleteImages(entries)` | Delete each `{id}.{extension}` file. Silently skips `ENOENT` per file. |

### Prompts

| Function | Behavior |
|----------|----------|
| `getAllPrompts()` | Same skip-on-error pattern as chats. |
| `getPromptById(id)` | Returns `null` on `ENOENT`. |
| `createPrompt(input)` | Generate UUID, add timestamps, write. |
| `updatePrompt(id, updates)` | Read existing → merge → overwrite. No mutex (unlike chats). |
| `deletePrompt(id)` | Silent on `ENOENT`. |

## Mutex Pattern (Chat Updates)

Chat updates use a per-ID mutex from `async-mutex` to prevent concurrent writes. This matters because the editor's sync plugin fires updates frequently.

- Mutex is **per chat ID** — different chats can be updated concurrently
- Write uses **temp file + atomic rename** — prevents partial writes on crash
- Lock cleaned up from map when no longer held (`!lock.isLocked()` → `chatLocks.delete(id)`)
- Temp file cleaned up in `finally` block

**Prompts do NOT use mutexes.** Edited less frequently (single user action, no continuous sync).

## Conventions

- **One entity = one JSON file.** No multi-entity files. No array-of-chats files. Each chat and prompt is `{uuid}.json`.
- **Full replacement on settings update.** `updateSettings(settings)` receives the complete object. Frontend merges partials before calling.
- **Partial merge on chat/prompt update.** `updateChat` and `updatePrompt` spread `...existing, ...updates`. Only provided fields are overwritten.
- **`updatedAt` is set server-side** for chats (inside `updateChat`). Frontend also sets it optimistically for immediate UI feedback, but the server value is authoritative.
- **File exclusions inheritance.** `createChat` reads `globalFileExclusions` from settings and applies them to new chats when `input.fileExclusions` is empty.
- **`ENOENT` is not an error for reads.** `getChatById` and `getPromptById` return `null`. `deleteChat` and `deletePrompt` log a warning and return normally.
- **`getAllChats`/`getAllPrompts` are fault-tolerant.** Individual parse failures are logged and skipped — a single corrupt file does not break the entire list.

## Current State & Gotchas

- **No schema validation on read.** JSON files are cast directly to TypeScript types. Corrupted or manually edited files with wrong shapes produce runtime errors downstream, not at the database layer.
- **No migration system.** If `Settings`, `SavedChat`, or `Prompt` shapes change, existing files on disk are not migrated. Old files load with missing fields. The `DEFAULT_SETTINGS` fallback in `getSettings()` partially mitigates this for settings.
- **Settings read on every `createChat` and every `images.save`.** Both are filesystem reads per operation. Not a performance issue in practice.
- **Mutex map grows unbounded.** `chatLocks` entries are deleted when a lock is released, but entries persist for the duration of rapid successive updates. No periodic cleanup.
- **Temp file cleanup is best-effort.** The `finally` block in `updateChat` tries to delete the temp file but swallows errors. Orphaned `.tmp` files could accumulate on repeated crashes.
- **`updateChat` re-reads from disk inside the lock.** Ensures correctness if multiple sources update the same chat simultaneously, but doubles I/O per update.
- **No indexing.** `getAllChats()` reads and parses every file in `database/chats/`. Linear scan becomes slow for hundreds of chats.
- **`deleteChat` reads the chat before deleting it** to extract the `images` array. If the chat file is already gone, `getChatById` returns `null` and image cleanup is skipped — intentional, no images to clean up.