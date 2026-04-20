# Editor Module

**Path:** `app/src/editor/`

Lexical-based rich text editor for composing multi-turn LLM conversations. Owns the document model (custom nodes), all editing behavior (plugins), editor ↔ DB synchronization, and streaming integration.

## Boundaries

**Owns:**
- All custom Lexical nodes and their rendering
- All editor plugins (highlighting, shortcuts, streaming, sync, slash commands bridge, images)
- Editor state reconstruction from DB and extraction back to DB
- Nested Lexical editors inside collapsible content
- Editor-scoped React providers and themes
- Image blob URL lifecycle (via `use-image-cache.ts` hook)
- Shared node-paragraph invariant utility (`$wrapNodeParagraph`)

**Does NOT own:**
- Command execution logic (owned by `app/src/commands/`)
- Chat persistence / DB writes (owned by `chatStore` via `app/src/stores/chat-store.ts`)
- Agent/streaming state (owned by `useAgentStore`, consumed here read-only + `setStreamingMessageId`)
- Debounce/batching between editor callbacks and store updates (owned by `Chat` component in `app/src/components/chat/chat.tsx`)
- Image file I/O on disk (owned by `app/src/ipc/handlers/images.ts`)

## Architecture Overview

The editor-to-DB sync pipeline has two throttling layers. For the full send-message flow (user action → agent → streaming → editor), see `docs/OVERVIEW.md` → Send Message.

```mermaid
sequenceDiagram
    participant Ed as Editor (Lexical)
    participant Sync as SyncCollapsibleBlocksPlugin
    participant Chat as Chat component
    participant CS as chatStore
    participant IPC as IPC Layer
    participant DB as Database Handler

    Ed->>Sync: registerUpdateListener (every change)
    Sync->>Sync: 300ms debounce + requestIdleCallback
    Sync->>Sync: extractFromEditorState() + internal dedup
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
```

## Internal Structure

```
app/src/editor/
├── index.tsx                          → Editor component (entry point)
├── nodes/
│   ├── index.ts                       → Node registration array
│   ├── code-block-node.ts             → ElementNode for fenced code blocks
│   ├── code-highlight-node.ts         → TextNode for syntax-highlighted tokens
│   ├── image-node.tsx                 → DecoratorNode for inline images (paste/drop)
│   ├── collapsible/
│   │   ├── collapsible-node.tsx       → DecoratorNode class, factories, helpers, DOM conversion
│   │   ├── collapsible-node-component.tsx → React orchestration, recursive rendering, UI primitives
│   │   ├── collapsible-node-editor.tsx   → Nested LexicalComposer for single-file content
│   │   ├── collapsible-folder-editor.tsx → Nested LexicalComposer for folder content (editable)
│   │   ├── collapsible-folder-serialize.ts → Build/extract folder editor state ↔ Lexical tree
│   │   ├── collapsible-streaming-utils.ts → Pure data functions for offset manipulation (streaming)
│   │   └── collapsible-sync.ts        → useDeferredSync + useCleanupPendingSync hooks
│   └── message-badge-node.tsx         → DecoratorNode for user/assistant turn markers
├── plugins/
│   ├── plugins.tsx                    → Plugin composition (all plugins mounted here)
│   ├── image-plugin/
│   │   └── image-plugin.tsx           → Paste/drop image insertion, backspace handling, node transform
│   ├── markdown-highlight-plugin/
│   │   ├── markdown-highlight-plugin.tsx → Inline markdown syntax coloring
│   │   ├── code-block-fence-plugin.tsx   → Detects ``` fences, wraps in CodeBlockNode
│   │   └── code-highlight-plugin.tsx     → Prism.js highlighting inside CodeBlockNode
│   ├── message-badge-plugin/
│   │   └── message-badge-plugin.tsx   → Node transform + backspace for MessageBadgeNode
│   ├── shortcuts-plugin/
│   │   └── shortcuts-plugin.tsx       → Cmd+Enter (send), Shift+Enter (badge), Esc (cancel)
│   ├── streaming-plugin/
│   │   └── streaming-plugin.tsx       → Streams assistant response into editor
│   ├── slash-command-plugin/
│   │   ├── base.ts                    → ComponentPickerOption class
│   │   └── slash-command-plugin.tsx   → "/" typeahead menu, bridges to commands module
│   └── sync-collapsible-blocks-plugin/
│       └── sync-collapsible-blocks-plugin.tsx → Editor → Chat component sync (debounced + idle-scheduled)
├── providers/
│   ├── chat-editor-provider.tsx       → Editor-scoped context (chat, messages, callbacks, image cache)
│   ├── shared-history-content.tsx     → Shared undo/redo history state
│   └── use-image-cache.ts             → Image blob URL lifecycle hook (load, add, cleanup, orphan delete)
├── shortcuts/
│   └── shortcuts.ts                   → Keyboard shortcut detection helpers
├── themes/
│   └── editor.ts                      → Lexical theme classes + markdownColors export (CSS variable–backed)
└── utils/
    ├── sync-editor-state.ts           → DB → Editor reconstruction
    ├── wrap-node-paragraph.ts         → Shared $wrapNodeParagraph utility
    ├── image-utils.ts                 → MIME/extension mapping, dimension loading
    ├── icon-mapper.tsx                → Lucide icon name → React element
    ├── environment.ts                 → IS_APPLE detection
    └── can-use-dom.ts                 → SSR-safe DOM check
```

## Nodes

The document model is built on custom Lexical nodes. Because of their complexity (especially regarding offset management, nested editors, and streaming states), all node documentation has been extracted to a dedicated file.

**See [`docs/NODES.md`](./NODES.md) for the complete reference on:**
- `CodeBlockNode` (fenced code blocks)
- `CodeHighlightNode` (syntax highlighting tokens)
- `CollapsibleNode` (files, folders, trees, and command outputs) — split across seven files in `nodes/collapsible/`
- `MessageBadgeNode` (user/assistant turn markers)
- `ImageNode` (inline images from paste/drop)
- The offset convention (absolute vs. relative)
- Node persistence and lifecycle rules

## Plugins

All mounted in `app/src/editor/plugins/plugins.tsx`. Order matters for some transforms.

The `ContentEditable` component in `plugins.tsx` sets base text color: `text-zinc-700 dark:text-zinc-200`. This ensures readable text in both modes outside of syntax-highlighted regions.

### ImagePlugin (`image-plugin/image-plugin.tsx`)

Handles image insertion via paste and drag-and-drop, plus backspace deletion of `ImageNode`s.

**Registered transforms and commands:**

| Registration | Priority | Purpose |
|-------------|----------|---------|
| `registerNodeTransform(ImageNode, $wrapNodeParagraph)` | — | Ensures `ImageNode` is always followed by a `ParagraphNode` |
| `PASTE_COMMAND` | `COMMAND_PRIORITY_HIGH` | Intercepts image files from clipboard, prevents default |
| `DRAGOVER_COMMAND` | `COMMAND_PRIORITY_LOW` | Prevents default for file drags (shows drop cursor) |
| `DROP_COMMAND` | `COMMAND_PRIORITY_HIGH` | Intercepts dropped image files, prevents default |
| `KEY_BACKSPACE_COMMAND` | `COMMAND_PRIORITY_HIGH` | Deletes `ImageNode` when cursor is at start of following paragraph |

**Insertion flow:**

```
1. Intercept paste/drop event → filter for image MIME types
2. Determine extension via mimeToExtension()
3. Load dimensions via loadImageDimensions()
4. Generate UUID
5. Save to disk: window.electronAPI.images.save(uuid, extension, buffer)
6. Add to cache: addImageToCache(uuid, blob, extension) → creates blob URL
7. Insert: $createImageNode(uuid, extension, width, height) + $insertNodeToNearestRoot()
8. $wrapNodeParagraph ensures trailing ParagraphNode
```

Step 5 writes the raw `Uint8Array` to `database/images/{uuid}.{extension}` via IPC. Step 6 creates an in-memory `blob:` URL for immediate rendering.

**Backspace behavior:** Same pattern as `MessageBadgePlugin`. When cursor is at offset 0 of the paragraph following an `ImageNode`: empty paragraph → delete both; non-empty paragraph → delete only the image.

**Consumed from `ChatEditorProvider`:** `addImageToCache` function (passed through context).

### CodeBlockFencePlugin (`markdown-highlight-plugin/code-block-fence-plugin.tsx`)

Detects when a `ParagraphNode` contains exactly ` ``` ` (closing fence). Looks backward through siblings for a matching opening fence (```` ```language ````). Wraps the range in a `CodeBlockNode`.

Opening fence detection uses `/^```(\w*)(?:\s|$)/` — matches triple backticks followed by an optional language identifier, then either whitespace or end of line. This allows trailing spaces after the language name (e.g., ```` ```typescript   ````).

Also validates existing `CodeBlockNode`s — unwraps them if fence lines are broken.

**Transform target:** `ParagraphNode`, `CodeBlockNode`

### CodeHighlightPlugin (`markdown-highlight-plugin/code-highlight-plugin.tsx`)

Transforms `ParagraphNode`s inside `CodeBlockNode`s into `CodeHighlightNode` tokens using Prism.js. Skips first/last children (fence lines). Uses diffing (`getDiffRange`) to minimize DOM mutations.

**Supported languages:** typescript, javascript, markdown, json, css, python, bash. Extension mapping in `EXTENSION_TO_LANG`.

**Transform target:** `ParagraphNode` (only when parent is `CodeBlockNode`)

### MarkdownHighlightPlugin (`markdown-highlight-plugin/markdown-highlight-plugin.tsx`)

Live markdown syntax coloring for plain text (outside code blocks). Applies styles/formats via `TextNode` transforms.

Colors are sourced from `markdownColors` (exported by `app/src/editor/themes/editor.ts`), which maps to CSS custom properties defined in `app/src/styles/editor.css`. This ensures theme-aware colors without hardcoded values in plugin code.

| Pattern | CSS Variable | Style Applied |
|---------|-------------|---------------|
| `# Heading` | `--md-heading` | Color + bold (line-level) |
| `- list item` | `--md-list` | Color (line start only) |
| `` `inline code` `` | `--md-code` | Color |
| `**bold**` | — | Bold format (no color) |

**`markdownColors` export** (`app/src/editor/themes/editor.ts`):

```ts
export const markdownColors = {
    heading: 'var(--md-heading)',
    list: 'var(--md-list)',
    code: 'var(--md-code)',
    reset: ''
};
```

Plugin applies colors via `node.setStyle('color: var(--md-heading)')` and resets via `node.setStyle('')`.

**Transform target:** `TextNode`

### MessageBadgePlugin (`message-badge-plugin/message-badge-plugin.tsx`)

Ensures `MessageBadgeNode` is always followed by a `ParagraphNode` and handles backspace deletion.

**Registered transforms and commands:**

| Registration | Priority | Purpose |
|-------------|----------|---------|
| `registerNodeTransform(MessageBadgeNode, $wrapNodeParagraph)` | — | Ensures trailing `ParagraphNode` after every badge |
| `KEY_BACKSPACE_COMMAND` | `COMMAND_PRIORITY_HIGH` | Deletes badge when cursor is at start of following paragraph |

Uses the shared `$wrapNodeParagraph` utility from `app/src/editor/utils/wrap-node-paragraph.ts`.

**Backspace behavior:** When cursor is at offset 0 of the paragraph following a `MessageBadgeNode`: empty paragraph → delete both badge and paragraph, cursor to end of preceding node; non-empty paragraph → delete only the badge.

### ShortcutsPlugin (`shortcuts-plugin/shortcuts-plugin.tsx`)

Keyboard shortcut handler. Registers on `KEY_ENTER_COMMAND` and `KEY_ESCAPE_COMMAND`.

| Shortcut | Action | Guard |
|----------|--------|-------|
| `Cmd/Ctrl + Enter` | Send message (promote draft if needed, then `sendMessages()`) | Blocked during streaming |
| `Shift + Enter` | Insert MessageBadgeNode after current block | Blocked during streaming |
| `Esc` | Cancel active stream | Only during streaming |

Shortcut detection in `app/src/editor/shortcuts/shortcuts.ts`. Platform-aware via `IS_APPLE` (Cmd on Mac, Ctrl elsewhere).

**Send message flow (Cmd+Enter):**

```
1. Guard: isStreaming → return false
2. If currentDraft exists → promoteDraft()
3. getMessages() from chatStore → structured Message[]
4. getModel() from chatStore → OpenRouterModel
5. If model && hasContent() → sendMessages(messages, model)
```

**Message ID generation for Shift+Enter:** Scans all existing `MessageBadgeNode`s in root, takes max numeric value, increments by 1. Format: `"0-{n}"`.

### StreamingPlugin (`streaming-plugin/streaming-plugin.tsx`)

Manages the lifecycle of an assistant's streamed response in the editor.

**State tracking via refs (not React state):**
- `streamingNodeKey` — key of the current paragraph being appended to
- `lastProcessedLength` — cursor into `assistantResponse` to avoid re-processing
- `wasStreaming` — edge detection for start/end transitions

**Lifecycle:**

```
1. START (isStreaming transitions false→true)
   ├── Insert assistant MessageBadgeNode with next ID
   ├── Insert empty ParagraphNode (streaming target)
   └── Store paragraph key in streamingNodeKey ref

2. CONTENT (assistantResponse grows)
   ├── requestAnimationFrame batching
   ├── Slice new content since lastProcessedLength
   ├── Single line → append to last TextNode in current paragraph
   └── Multi-line → create new ParagraphNodes, update streamingNodeKey

3. END (isStreaming transitions true→false)
   ├── Flush remaining content
   ├── Insert user MessageBadgeNode with next ID (+2 from assistant)
   ├── Insert empty ParagraphNode for next user input
   └── Reset all refs
```

**Tag:** Updates use `{ tag: 'streaming' }` so the sync plugin can skip them for performance.

### SlashCommandPlugin (`slash-command-plugin/slash-command-plugin.tsx`)

Bridge between the editor and the commands module. Uses `LexicalTypeaheadMenuPlugin` with a custom `/` trigger. Operates in two phases — command selection (Phase 1) and command interaction (Phase 2). Full architecture documented in `docs/COMMANDS.md`.

**Files:**
- `slash-command-plugin.tsx` — main plugin, two-phase dispatcher
- `base.ts` — `ComponentPickerOption` class extending `MenuOption`

**`ComponentPickerOption`** (`base.ts`):

```ts
class ComponentPickerOption extends MenuOption {
    title: string;
    keywords: Array<string>;
    desc?: string;
    optionType: 'command' | 'dropdown';
    onSelect: (queryString: string) => void | Promise<void>;
}
```

`optionType: 'dropdown'` marks the single dummy option used in Phase 2. `optionType: 'command'` marks real command options in Phase 1.

**State and refs:**

| Ref | Type | Purpose |
|-----|------|---------|
| `anchorRef` | `HTMLElement \| null` | Current anchor element from typeahead |
| `selectAndCleanUpRef` | `(opt) => void` | Stored `selectOptionAndCleanUp` from `menuRenderFn` |
| `submitCallbackRef` | `() => void` | Insert function stored by `DropdownComponent` via `onSubmit` |

**Custom trigger (`useCommandTriggerMatch`):**

Dynamically builds regex from `dropdownCommandNames` (names of commands with `DropdownComponent`). Allows spaces after those commands — enabling `/file src/com` as a single trigger string. Other commands match only non-space sequences.

**Phase 1 — command list:**

- `options` = filtered `ComponentPickerOption[]` from registry (regex on title + keywords)
- `menuRenderFn` renders: `CommandMenu > CommandList > CommandItem[]` via portal to `anchorElementRef`
- `highlightMatch()` applied to option titles

**Phase 2 — command dropdown:**

- Triggered when `activeCommand` is detected from `queryString` prefix
- `options` = single dummy `ComponentPickerOption` with `optionType: 'dropdown'`
- `menuRenderFn` renders: `CommandMenu > <activeCommand.DropdownComponent query={subQuery} ... />` via portal
- `subQuery` = `queryString.slice(activeCommand.name.length + 1)`

**`onSelectOption` — three branches:**

```
1. optionType === 'dropdown'  → remove trigger text, execute submitCallbackRef, close menu
2. command.DropdownComponent  → node.setTextContent("/command ") + selectEnd() (Phase 1→2)
3. command.execute            → remove trigger text, close menu, call command.execute(context)
```

**`onSubmit` flow (Phase 2 submission):**

`DropdownComponent` calls `onSubmit(insertFn)` → plugin stores `insertFn` in `submitCallbackRef`, programmatically calls `selectAndCleanUp(dummyOption)` → `onSelectOption` branch 1 fires: trigger text removed, `insertFn` called, menu closed.

**Shared UI components** consumed by `menuRenderFn`: `CommandMenu`, `CommandList`, `CommandItem`, `highlightMatch` from `app/src/components/commands/`.

**Context flow:**

```
ChatEditorProvider (chat.worktree, chat.fileExclusions)
       │
       ▼
SlashCommandPlugin reads via useChatEditor()
       │
       ▼
commands.createContext(editor, worktree, fileExclusions, anchorRect)
       │  (only for commands with execute(), not DropdownComponent)
       ▼
CommandContext { editor, worktree, fileExclusions, anchorRect }
       │
       ▼
command.execute(context)
```

### SyncCollapsibleBlocksPlugin (`sync-collapsible-blocks-plugin/sync-collapsible-blocks-plugin.tsx`)

Synchronizes editor state to the `Chat` component (which batches and forwards to `chatStore` → DB). Fires on every Lexical update except those tagged `'streaming'`, but with debounce and idle scheduling to avoid blocking the UI thread.

**Constants:**
- `SYNC_DEBOUNCE_MS = 300` — minimum interval between extractions
- `IDLE_TIMEOUT_MS = 2000` — maximum wait for `requestIdleCallback` before forced execution
- `HAS_IDLE_CALLBACK` — feature detection for `requestIdleCallback`

**Extraction pipeline:**

```
Lexical update (non-streaming)
    │
    ├── Capture latestEditorState = editorState
    ├── Clear previous syncTimeout + cancelPendingIdle
    │
    └── syncTimeout (300ms debounce)
            │
            ├── Capture stateToRead = latestEditorState
            ├── latestEditorState = null
            │
            └── scheduleExtraction()
                    │
                    ├── requestIdleCallback(doExtraction, { timeout: 2000ms })
                    │   OR synchronous fallback if no rIC support
                    │
                    └── doExtraction()
                            │
                            └── stateToRead.read(() => extractFromEditorState(messagesRef.current))
                                    │
                                    ├── Compare newText vs lastSyncedText
                                    ├── Compare blocksJson vs lastSyncedBlocksJson
                                    ├── Compare messagesJson vs lastSyncedMessagesJson
                                    ├── Compare imagesJson vs lastSyncedImagesJson
                                    │
                                    └── Call only changed callbacks via refs
```

**`extractFromEditorState(currentMessages: MessageMetadata[])`** — Pure function. Traverses the Lexical tree inside a `state.read()` callback, builds flat text + absolute-offset sections + updated messages + images. Takes `currentMessages` as parameter for message offset reconstruction. Returns `{ newText, newSections, updatedMessages, newImages }`.

**Helper functions** (module-level, used by `extractFromEditorState`):
- `parseMessageId(msgId)` — splits `"replica_id-value"` string into `{ replica_id, value }`
- `extractCollapsibleNode(node, runningOffset)` — extracts text, offset, and sections from a `CollapsibleNode` (including recursive `ChildSection` traversal)
- `processNodeRecursive(node, runningOffset)` — dispatches to the correct handler per node type (`CollapsibleNode`, `ParagraphNode`, `TextNode`, `ImageNode`, fallback)

**Image extraction:** `ImageNode` instances are extracted with `{ id: node.__imageId, start: runningOffset, extension: node.__extension, width: node.__width, height: node.__height }`. Images are sorted by start position before being returned.

**Ref-based callback pattern:**

All callbacks and volatile values are stored in refs. The `useEffect` depends only on `[editor]` — a stable reference that never changes during the component's lifetime. This prevents re-registration of the update listener when downstream state changes, which previously caused debounce timers to be lost mid-cycle.

| Ref | Source | Purpose |
|-----|--------|---------|
| `onChatUpdateRef` | `onChatUpdate` from `useChatEditor()` | Text change callback |
| `onCollapsibleBlocksChangeRef` | `onCollapsibleBlocksChange` from `useChatEditor()` | Blocks change callback |
| `onMessagesChangeRef` | `onMessagesChange` from `useChatEditor()` | Messages change callback |
| `onImagesChangeRef` | `onImagesChange` from `useChatEditor()` | Images change callback |
| `messagesRef` | `messages` from `useChatEditor()` | Current messages for offset reconstruction |
| `lastSyncedText` | Internal | Last synced text string (dedup) |
| `lastSyncedBlocksJson` | Internal | Last synced blocks JSON (dedup) |
| `lastSyncedMessagesJson` | Internal | Last synced messages JSON (dedup) |
| `lastSyncedImagesJson` | Internal | Last synced images JSON (dedup) |

**Internal dedup:** The plugin compares extracted data against its own JSON-stringified refs before calling callbacks. This makes the plugin self-sufficient — it does not depend on downstream state (e.g., `chatStore.collapsible_blocks`) for equality checks. Only changed data triggers callbacks.

**Idle scheduling with cancellation:** `scheduleExtraction()` uses `requestIdleCallback` when available (with a 2s timeout fallback). If a new Lexical update arrives before the idle callback fires, `cancelPendingIdle()` cancels it. This prevents stale extractions from running when fresher state is available.

**Cleanup:** On unmount, the effect unregisters the Lexical listener, clears the debounce timeout, and cancels any pending idle callback.

**Consumed from `ChatEditorProvider`:** `onChatUpdate`, `onCollapsibleBlocksChange`, `onMessagesChange`, `onImagesChange`, `messages`. Does NOT consume `collapsibleBlocks` — dedup is internal.

## Providers

### ChatEditorProvider (`providers/chat-editor-provider.tsx`)

Editor-scoped React context. Wraps all plugins. Provides:
- `chat: BaseChat` — current chat object
- `messages: MessageMetadata[]` — from `chat.messages`
- `collapsibleBlocks: CollapsibleBlockSection[]` — from `chat.collapsible_blocks`
- `imageBlobUrls: Map<string, string>` — blob URLs for rendering images (from `use-image-cache`)
- `imageLoadErrors: Set<string>` — image IDs that failed to load (from `use-image-cache`)
- `addImageToCache: (uuid, blob, extension) => string` — adds new image to cache, returns blob URL
- `onChatUpdate`, `onCollapsibleBlocksChange`, `onMessagesChange`, `onImagesChange` — callbacks to parent
- `worktree?: string` — from chat

Consumed by: `SyncCollapsibleBlocksPlugin` (callbacks + messages only, not `collapsibleBlocks`), `StreamingPlugin`, `SlashCommandPlugin`, `ImagePlugin` (`addImageToCache` only), `ImageNodeComponent` (`imageBlobUrls` + `imageLoadErrors`).

### SharedHistoryContent (`providers/shared-history-content.tsx`)

Provides a shared `HistoryState` for `HistoryPlugin` (undo/redo). Created once per editor mount via `createEmptyHistoryState()`.

### use-image-cache (`providers/use-image-cache.ts`)

Manages the blob URL lifecycle for images in the current chat. Hook used by `ChatEditorProvider`.

**Signature:**

```ts
function useImageCache(
    chatId: string | null,
    chatImages: ChatImage[]
): {
    imageBlobUrls: Map<string, string>;
    imageLoadErrors: Set<string>;
    addImageToCache: (uuid: string, blob: Blob, extension: string) => string;
}
```

**Lifecycle:**

| Phase | Action |
|-------|--------|
| **Mount / chatId change** | Read all `chatImages` from disk via `window.electronAPI.images.read()`, create blob URLs, populate `imageBlobUrls` map. Track failed reads in `imageLoadErrors`. |
| **Insert** | `addImageToCache(uuid, blob, extension)` — create blob URL via `URL.createObjectURL()`, add to map, trigger React re-render. Returns the blob URL. |
| **Unmount** | Revoke ALL blob URLs via `URL.revokeObjectURL()`. Detect orphaned images (in `imageExtensionsRef` but not in current `chat.images`) and delete from disk via `window.electronAPI.images.delete()`. |

The hook takes `chatId` and `chatImages` as arguments. It re-runs the load phase when `chatId` changes (new chat loaded). Orphan detection compares `imageExtensionsRef` against `latestImagesRef` on cleanup.

**`addImageToCache`** is consumed by `ImagePlugin` for paste/drop insertion. The plugin saves the image to disk first, then calls `addImageToCache` with the original blob to get an immediate blob URL for rendering.

## Utils

### sync-editor-state.ts — DB → Editor Reconstruction

**Function:** `syncEditorFromDB(editor: LexicalEditor, chat: BaseChat)`

Called once during `LexicalComposer` initialization (via `editorState` config). Rebuilds the full Lexical tree from flat DB data.

**Pipeline:**

```
1. buildSectionHierarchy(sections)
   Flat CollapsibleBlockSection[] → SectionNode tree
   Sort: start asc, size desc (parents first)
   Stack-based nesting algorithm

2. buildContentZones(textLength, roots)
   Root-level sections → alternating TextZone / NodeZone array
   Only roots — nested children handled by CollapsibleNode internally

3. splitZonesAtPositions(zones, cutPositions)
   Cut TextZones at message.start AND image.start positions
   NodeZones are atomic (never split)

4. mergeIntoTimeline(zones, messages, images)
   Interleave zones + messages + images sorted by position
   Priority at same position: message (0) < image (1) < zone (2)

5. reconstructDocument(root, text, timeline)
   For each timeline item:
   ├── message → append MessageBadgeNode to root
   ├── image  → append ImageNode to root
   ├── node zone → build CollapsibleNode, append to current paragraph (inline)
   └── text zone → split by \n, create ParagraphNodes
   Always ensures trailing ParagraphNode for cursor placement
```

**CollapsibleNode construction from SectionNode:**
`buildCollapsibleNodeFromSectionNode()` extracts content substring and converts children's absolute offsets → relative offsets via `child.range.start - parentAbsStart`.

**ImageNode construction:**
`ImageNode`s are created with `$createImageNode(image.id, image.extension, image.width, image.height)` and appended directly to root (block-level). The blob URL is resolved at render time by `ImageNodeComponent` reading from `useChatEditor().imageBlobUrls`.

### wrap-node-paragraph.ts

```ts
export function $wrapNodeParagraph(node: LexicalNode): void {
    const next = node.getNextSibling();
    if (!$isParagraphNode(next)) {
        node.insertAfter($createParagraphNode());
    }
}
```

Shared utility used by both `MessageBadgePlugin` and `ImagePlugin` to enforce the invariant that block-level `DecoratorNode`s must always be followed by a `ParagraphNode`. Any new block-level `DecoratorNode` that needs this guarantee should use this utility instead of implementing its own check.

### image-utils.ts

MIME/extension mapping and dimension loading for images.

| Export | Purpose |
|--------|---------|
| `ImageExtension` | Type: `'png' \| 'jpg' \| 'webp' \| 'gif'` |
| `MIME_TO_EXT` | Map: `'image/png'` → `'png'`, etc. |
| `EXT_TO_MIME` | Map: `'png'` → `'image/png'`, etc. |
| `mimeToExtension(mime)` | Convert MIME type to `ImageExtension` or `null` |
| `extensionToMime(ext)` | Convert extension to MIME string, fallback `'application/octet-stream'` |
| `loadImageDimensions(blob)` | Returns `Promise<{ width, height }>` by loading into `Image` element |

### icon-mapper.tsx

`getIconComponent(iconName: string, size?: number): ReactNode`

Direct lookup into `lucide-react` by PascalCase name. Falls back to `File` icon if not found. No normalization — icon name MUST be exact PascalCase.

### environment.ts / can-use-dom.ts

`IS_APPLE: boolean` — detects macOS/iOS for keyboard shortcut mapping (Cmd vs Ctrl). SSR-safe via `CAN_USE_DOM` guard.

## Data Flow Diagrams

### Editor ↔ DB Sync (with Chat component intermediary)

The sync plugin's callbacks pass through the `Chat` component before reaching the store. The `Chat` component batches all four callback types into a single accumulated update with adaptive debounce.

```mermaid
sequenceDiagram
    participant Ed as Editor (Lexical)
    participant Sync as SyncCollapsibleBlocksPlugin
    participant Chat as Chat component
    participant CS as chatStore
    participant IPC as IPC Layer
    participant DB as Database Handler

    Ed->>Sync: registerUpdateListener (every change)
    Sync->>Sync: 300ms debounce + requestIdleCallback
    Sync->>Sync: extractFromEditorState() + internal dedup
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
```

**Pipeline details:**
- **Sync plugin** (300ms debounce + idle scheduling + internal JSON dedup): extracts text, blocks, messages, and images from Lexical tree. Only calls callbacks when data actually changed.
- **Chat component** (batching): accumulates all four callback results into `pendingUpdatesRef`. Single flush timer — 50ms for drafts (fast promotion), 500ms for saved chats (reduced DB writes). Flush on unmount prevents data loss.
- **Result:** 1 `updateCurrentChat()` call per debounce window instead of separate calls per data type.

### Streaming Flow

For the full end-to-end send-message flow (user action → agent → streaming → editor), see `docs/OVERVIEW.md` → Send Message.

The editor's role in streaming is managed by `StreamingPlugin`:

```mermaid
sequenceDiagram
    participant AS as agentStore
    participant SP as StreamingPlugin
    participant Ed as Editor DOM

    Note over AS: isStreaming = true
    AS->>SP: detects transition false→true
    SP->>Ed: Insert assistant MessageBadgeNode
    SP->>Ed: Insert empty ParagraphNode

    Note over AS: assistantResponse grows chunk by chunk
    loop Each chunk
        AS->>SP: useEffect on assistantResponse
        SP->>SP: requestAnimationFrame batch
        alt Single line
            SP->>Ed: Append to last TextNode
        else Multi-line
            SP->>Ed: Create new ParagraphNodes
        end
    end

    Note over AS: isStreaming = false
    AS->>SP: detects transition true→false
    SP->>Ed: Flush remaining content
    SP->>Ed: Insert user MessageBadgeNode
    SP->>Ed: Insert empty ParagraphNode + selectEnd()
```

### Nested Editor Sync (CollapsibleNode)

```mermaid
sequenceDiagram
    participant User as User
    participant Nested as Nested Editor
    participant Ref as contentRef
    participant Parent as Parent Editor
    participant Sync as SyncCollapsibleBlocksPlugin
    participant Chat as Chat component
    participant CS as chatStore

    User->>Nested: Types in nested editor
    Nested->>Ref: contentRef.current = new text (ref only)
    Note over Ref: No re-render, no cursor jump

    User->>Nested: Clicks away (blur)
    Nested->>Parent: syncToParent()
    Parent->>Parent: node.setContent(contentRef.current)
    Note over Parent: tag: 'nested-sync'

    Parent->>Sync: registerUpdateListener fires
    Sync->>Chat: onChatUpdate / onCollapsibleBlocksChange
    Chat->>CS: updateCurrentChat(updates)
```

### Image Lifecycle (Renderer Side)

For the full cross-cutting image lifecycle (including disk I/O and IPC), see `docs/OVERVIEW.md` → Image Lifecycle.

The editor manages the renderer-side lifecycle:

```mermaid
sequenceDiagram
    participant User as User
    participant Plugin as ImagePlugin
    participant Cache as use-image-cache
    participant Node as ImageNodeComponent

    Note over User: Paste or drop image
    User->>Plugin: Image file
    Plugin->>Plugin: mimeToExtension() + loadImageDimensions()
    Plugin->>Plugin: IPC: images.save() → disk write
    Plugin->>Cache: addImageToCache(uuid, blob, extension)
    Cache->>Cache: URL.createObjectURL() → blob URL
    Plugin->>Plugin: $createImageNode(uuid, ext, w, h)
    Node->>Cache: Read imageBlobUrls.get(imageId)
    Cache-->>Node: blob URL or undefined

    Note over Cache: On chat load
    Cache->>Cache: IPC: images.read() for each image → create blob URLs

    Note over Cache: On unmount / chat switch
    Cache->>Cache: URL.revokeObjectURL() for all blob URLs
    Cache->>Cache: IPC: images.delete(orphans)
```

**Key invariants:**
- Blob URLs are created in `use-image-cache.ts` and revoked on unmount — never manage them elsewhere
- `ImageNodeComponent` reads from `useChatEditor().imageBlobUrls` for rendering and `imageLoadErrors` for error state
- Image dimensions are loaded at insertion time via `loadImageDimensions()` and stored in the node; not re-computed on load

### Document Round-Trip (DB ↔ Editor)

```
DB (flat)                →         Editor (tree)
──────────────                      ────────────────
text: string            →   ParagraphNode(s) + TextNode(s)
                              (via syncEditorFromDB())

collapsible_blocks:     →   CollapsibleNode (inline)
[{range, icon,               • __content: (substring of text)
  label, metadata}]          • __childSections: (relative offsets)

messages:              →    MessageBadgeNode (block-level)
[{id, start,                • __role
  metadata}]                • __messageId

images:                →    ImageNode (block-level)
[{id, start,                • __imageId, __extension, __width, __height
  extension,                 (blob URL resolved at render time from cache)
  width, height}]

─────────────────────────    ←─────────────────────────────
                             SyncCollapsibleBlocksPlugin
                             (300ms debounce + idle + dedup)
                             → Chat component (batching)
                             → chatStore.updateCurrentChat()
```

## Conventions

- **Node transforms guard against infinite loops:** Always check parent type, node type, or content before modifying. `MarkdownHighlightPlugin` skips `code-highlight` type nodes. `CodeHighlightPlugin` skips fence lines (first/last child).
- **Streaming updates use `{ tag: 'streaming' }`:** The sync plugin checks `tags.has('streaming')` and skips extraction during streaming for performance. Sync happens after streaming ends.
- **Nested sync uses `{ tag: 'nested-sync' }`:** Distinguishes collapsible content updates from user edits.
- **Message IDs:** Format `"{replica_id}-{value}"`. Currently `replica_id` is always `0`. The `value` is an incrementing integer. Next ID computed by scanning existing badges and incrementing max.
- **CollapsibleNode is always inline:** `isInline(): true`. Lives inside ParagraphNodes. `CollapsibleWrapper` in `collapsible-node-component.tsx` switches between `inline-flex` (collapsed) and `block` (expanded) via Tailwind classes.
- **ImageNode is always block-level:** `isInline(): false`. Lives as direct child of root. Always followed by a `ParagraphNode` (enforced by `$wrapNodeParagraph` transform).
- **MessageBadgeNode is always block-level:** `isInline()` not overridden → defaults to `false`. Lives as direct child of root. Always followed by a `ParagraphNode` (enforced by `$wrapNodeParagraph` transform).
- **Content zones are never split at node boundaries:** In `splitZonesAtPositions()`, `NodeZone`s pass through unchanged. Only `TextZone`s get split at message and image positions. This ensures CollapsibleNodes are always atomic during reconstruction.
- **Sync plugin is debounced and idle-scheduled:** Extraction runs after 300ms of calm via `requestIdleCallback` (2s timeout fallback). Callbacks and volatile values are stored in refs so the `useEffect` depends only on `[editor]` — never re-registers. Internal JSON-stringified dedup prevents redundant callback invocations.
- **Sync plugin callbacks are batched by the Chat component:** The `Chat` component (`app/src/components/chat/chat.tsx`) accumulates all four sync callbacks (text, blocks, messages, images) into a single `pendingUpdatesRef` and flushes with one `updateCurrentChat()` call. Debounce: 50ms for drafts (fast promotion), 500ms for saved chats (reduced DB writes). Flush on unmount prevents data loss during navigation.
- **Transient states are never persisted:** `CollapsibleNode` forces `status: 'ready'` in `exportJSON()` and ignores stored status in `importJSON()`. Nodes must never be saved in `loading` or `streaming` states.
- **Editor colors use CSS custom properties:** All syntax highlighting and markdown coloring is driven by CSS variables defined in `app/src/styles/editor.css` (see `docs/DESIGN.md` → Editor Colors). The Lexical theme (`app/src/editor/themes/editor.ts`) references these variables via `text-[var(--code-xxx)]` classes and the `markdownColors` export. Plugins consume `markdownColors` — never hardcode color values.
- **No external CSS for nodes:** All node styling is Tailwind inline in the component/elements files. The only CSS rules are in `app/src/styles/editor.css` (code block layout) and `app/src/styles/styles.css` (collapsible node rule).
- **Image blob URLs are managed by `use-image-cache.ts`:** Never create or revoke blob URLs outside this hook. `addImageToCache` is the only way to add a new image to the runtime cache. Orphan cleanup happens automatically on unmount.
- **Image dimensions are loaded at insertion time:** `loadImageDimensions()` reads `naturalWidth` and `naturalHeight` from a temporary `Image` element. These dimensions are stored in `__width` and `__height` and persisted to the DB. They are NOT re-computed on load.
- **Image file I/O goes through IPC:** `window.electronAPI.images.save()`, `.read()`, `.delete()` — never direct filesystem access from the renderer. Files are stored as `database/images/{uuid}.{extension}`.
- **`$wrapNodeParagraph` is the shared invariant enforcer:** Both `MessageBadgePlugin` and `ImagePlugin` register `registerNodeTransform` with this utility from `app/src/editor/utils/wrap-node-paragraph.ts`. Any new block-level `DecoratorNode` that needs a guaranteed trailing `ParagraphNode` must use this utility.

## Current State & Gotchas

- **MessageBadgeNode ID generation is fragile.** `ShortcutsPlugin` scans root children for badges and `StreamingPlugin` uses `messages.reduce()` — two different ID generation paths. They could diverge if messages are manipulated outside these paths. The `"0-{n}"` format with `replica_id=0` suggests a CRDT-like ID scheme that isn't fully utilized yet.
- **Streaming plugin uses `requestAnimationFrame` batching.** Under heavy token throughput, the `useEffect` on `assistantResponse` fires per chunk but only the latest rAF callback executes. This is intentional for performance but means individual chunks may be merged.
- **`endStreaming` adds +2 to message ID** (assistant gets +1, next user gets +2). This logic is fragile if the message array hasn't been updated by the time `endStreaming` reads it.
- **MarkdownHighlightPlugin can fight with CodeHighlightPlugin** if a `TextNode` somehow ends up inside a `CodeBlockNode` without being converted to `CodeHighlightNode` first. The `code-highlight` type guard prevents this in practice. Both plugins now share the same CSS variable system for colors, so even if a conflict occurs, the visual result is consistent.
- **Collapsible folder content editing** (`applyContentChange` in `collapsible-node-component.tsx`) recalculates offsets by splicing the root content string and shifting sibling sections. This is correct but O(n) per edit on the section count. Deep folder hierarchies with many siblings could be slow (unlikely in practice).
- **Sync plugin internal dedup uses `JSON.stringify`.** For documents with many large collapsible nodes, stringifying the full sections array on every extraction could be noticeable. Mitigated by the 300ms debounce — extraction runs at most ~3 times per second during continuous typing.
- **`requestIdleCallback` fallback is synchronous.** On environments without `requestIdleCallback`, `scheduleExtraction()` calls the extraction function synchronously inside the debounce timeout. This means the extraction still blocks the main thread briefly, but the 300ms debounce limits frequency.
- **Image blob URL cleanup is aggressive on unmount.** `use-image-cache.ts` revokes ALL blob URLs and deletes orphaned images when the component unmounts or `chatId` changes. If a user navigates away and back quickly, images may briefly show the loading state while being re-fetched from disk.
- **`ImageNode` backspace behavior mirrors `MessageBadgeNode`.** Both use the same pattern: empty paragraph → delete both; non-empty paragraph → delete only the block node. This is enforced by separate `KEY_BACKSPACE_COMMAND` handlers in `ImagePlugin` and `MessageBadgePlugin`, both at `COMMAND_PRIORITY_HIGH`. If both a badge and an image are adjacent to the same empty paragraph, only one handler will fire (the first registered).
- **Image dimensions are stored but not re-validated on load.** If an image file is modified on disk between sessions, the stored `width`/`height` may not match the actual image. The `ImageNodeComponent` uses stored dimensions for layout (`aspect-ratio`, `max-width: 240px`) but the actual rendered image may differ.
- **`maxImageSizeMB` is read from settings on every save.** `window.electronAPI.images.save()` delegates to `app/src/ipc/handlers/images.ts` which reads `database.getSettings()` to get the limit. This is a filesystem read per image save — acceptable for the expected frequency.
