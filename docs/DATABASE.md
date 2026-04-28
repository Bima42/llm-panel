# Database Module

**Path:** `app/src/ipc/handlers/database.ts` (logic) + `database/` (storage on disk)

JSON file-based persistence layer. Each entity is a single JSON file on disk. No external database — the filesystem IS the database. Chats are individual files in a dedicated folder. Settings is a single shared file. Images are stored as binary files in a dedicated folder.

## Owns

- All filesystem reads/writes for persisted data (chats, settings, images)
- Folder structure initialization at startup
- Mutex-based write locking for concurrent chat updates
- Backwards-compatibility merge for settings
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
└── chats/
    ├── {uuid}.json             → One file per saved chat
    └── ...
```

**Location:** `path.join(__dirname, '../../../database')` from `app/src/ipc/handlers/database.ts`. Resolves to `llm-panel/database/` at project root — parallel to `app/` and `commands/`.

**All three folders are created at startup** by `initialize()` via `fs.mkdir({ recursive: true })`. If `settings.json` doesn't exist, it's written with `DEFAULT_SETTINGS`.

## The Coupling Invariant

`chat.text` is the flat document string. `messages`, `collapsible_blocks`, and `images` all reference positions within `text` via absolute byte offsets — they do not store content, only positions. These four fields MUST stay in sync: if `text` changes, all offset arrays must be updated accordingly.

This invariant is maintained externally — the DB stores what it receives. The sync pipeline (editor → Chat component → chatStore → database) ensures they are always updated together as a single batch. An update that changes `text` without adjusting the offset arrays will corrupt the document.

Full offset mechanics: `docs/OVERVIEW.md` → Global Conventions and `docs/NODES.md` → Offset Convention.

## Operations

### Settings

| Function | Behavior |
|----------|----------|
| `getSettings()` | Read `settings.json`, parse, and merge: `{ ...DEFAULT_SETTINGS, ...parsed }`. This is the backwards-compatibility mechanism. Older files missing new fields (like custom models or favorites) silently receive the default empty arrays. Falls back entirely to `DEFAULT_SETTINGS` on read error. |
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

## Mutex Pattern (Chat Updates)

Chat updates use a per-ID mutex from `async-mutex` to prevent concurrent writes. This matters because the editor's sync plugin fires updates frequently.

- Mutex is **per chat ID** — different chats can be updated concurrently
- Write uses **temp file + atomic rename** — prevents partial writes on crash
- Lock cleaned up from map when no longer held (`!lock.isLocked()` → `chatLocks.delete(id)`)
- Temp file cleaned up in `finally` block

## Conventions

- **One entity = one JSON file.** No multi-entity files. No array-of-chats files. Each chat is `{uuid}.json`.
- **Full replacement on settings update.** `updateSettings(settings)` receives the complete object. Frontend merges partials before calling.
- **Partial merge on chat update.** `updateChat` spreads `...existing, ...updates`. Only provided fields are overwritten.
- **`updatedAt` is set server-side** for chats (inside `updateChat`). Frontend also sets it optimistically for immediate UI feedback, but the server value is authoritative.
- **File exclusions inheritance.** `createChat` reads `globalFileExclusions` from settings and applies them to new chats when `input.fileExclusions` is empty.
- **`ENOENT` is not an error for reads.** `getChatById` returns `null`. `deleteChat` logs a warning and returns normally.
- **`getAllChats` is fault-tolerant.** Individual parse failures are logged and skipped — a single corrupt file does not break the entire list.

## Current State & Gotchas

- **No schema migration for chats.** If `SavedChat` shapes change, existing files on disk are not migrated. Old files load with missing fields. (Settings, however, are protected by the spread-merge against `DEFAULT_SETTINGS` on every read).
- **No schema validation on read.** JSON files are cast directly to TypeScript types. Corrupted or manually edited files with wrong shapes produce runtime errors downstream, not at the database layer.
- **Settings read on every `createChat` and every `images.save`.** Both are filesystem reads per operation. Not a performance issue in practice.
- **Mutex map grows unbounded.** `chatLocks` entries are deleted when a lock is released, but entries persist for the duration of rapid successive updates. No periodic cleanup.
- **Temp file cleanup is best-effort.** The `finally` block in `updateChat` tries to delete the temp file but swallows errors. Orphaned `.tmp` files could accumulate on repeated crashes.
- **`updateChat` re-reads from disk inside the lock.** Ensures correctness if multiple sources update the same chat simultaneously, but doubles I/O per update.
- **No indexing.** `getAllChats()` reads and parses every file in `database/chats/`. Linear scan becomes slow for hundreds of chats.
- **`deleteChat` reads the chat before deleting it** to extract the `images` array. If the chat file is already gone, `getChatById` returns `null` and image cleanup is skipped — intentional, no images to clean up.
