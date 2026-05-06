# Editor Module

**Path:** `app/src/editor/`

Lexical-based rich text editor for composing multi-turn LLM conversations. Owns the document model (custom nodes), all editing behavior (plugins), editor ↔ DB synchronization, and streaming integration.

## Owns

- All custom Lexical nodes and their rendering
- All editor plugins (highlighting, shortcuts, streaming, sync, slash commands bridge, images)
- Editor state reconstruction from DB and extraction back to DB
- Nested Lexical editors inside collapsible content
- Editor-scoped React providers and themes
- Image blob URL lifecycle (via `use-image-cache.ts`)
- Shared node-paragraph invariant utility (`$wrapNodeParagraph`)

## Internal Structure

```
app/src/editor/
├── index.tsx                           → Editor component (entry point)
├── nodes/                              → Custom Lexical nodes — see docs/NODES.md
├── plugins/
│   ├── plugins.tsx                     → Plugin composition (all plugins mounted here)
│   ├── image-plugin/                   → Paste/drop image insertion, backspace handling
│   ├── markdown-highlight-plugin/      → Inline markdown coloring, code block detection, syntax highlighting
│   ├── message-badge-plugin/           → Node transform + backspace for MessageBadgeNode
│   ├── shortcuts-plugin/               → Cmd+Enter (send), Shift+Enter (badge), Esc (cancel)
│   ├── streaming-plugin/               → Streams assistant response into editor
│   ├── slash-command-plugin/           → "/" typeahead, bridges to commands module
│   └── sync-collapsible-blocks-plugin/ → Editor → Chat component sync (debounced + idle-scheduled)
├── providers/
│   ├── chat-editor-provider.tsx        → Editor-scoped context (chat, messages, callbacks, image cache)
│   ├── shared-history-content.tsx      → Shared undo/redo history state
│   └── use-image-cache.ts              → Image blob URL lifecycle hook
├── themes/
│   └── editor.ts                       → Lexical theme classes + markdownColors export (CSS variable-backed)
└── utils/
    ├── sync-editor-state.ts            → DB → Editor reconstruction
    ├── wrap-node-paragraph.ts          → $wrapNodeParagraph utility
    ├── image-utils.ts                  → MIME/extension mapping, dimension loading
    └── environment.ts / can-use-dom.ts → IS_APPLE detection, SSR-safe DOM check
```

## Plugins

All mounted in `app/src/editor/plugins/plugins.tsx`. The `ContentEditable` in `plugins.tsx` sets base text color: `text-zinc-700 dark:text-zinc-200`.

### ImagePlugin (`image-plugin/image-plugin.tsx`)

**Insertion flow:** intercept paste/drop → determine extension and dimensions → write binary to disk via IPC → create blob URL in cache → insert `ImageNode` into editor.

**Backspace behavior:** when cursor is at offset 0 of the paragraph following an `ImageNode`: empty paragraph → delete both image and paragraph; non-empty paragraph → delete image only. Registered at `COMMAND_PRIORITY_HIGH`.

### CodeBlockFencePlugin (`markdown-highlight-plugin/code-block-fence-plugin.tsx`)

Detects when a `ParagraphNode` contains a closing fence (` ``` `). Looks backward through siblings for a matching opening fence (triple backticks optionally followed by a language identifier). Wraps the range in a `CodeBlockNode`. Also validates existing `CodeBlockNode`s — unwraps them if fence lines are broken or the block is malformed.

### CodeHighlightPlugin (`markdown-highlight-plugin/code-highlight-plugin.tsx`)

Transforms `ParagraphNode`s inside `CodeBlockNode`s into `CodeHighlightNode` tokens via Prism.js. Skips first and last children (fence lines). Uses diffing to minimize DOM mutations during re-tokenization. Supported languages: typescript, javascript, markdown, json, css, python, bash.

### MarkdownHighlightPlugin (`markdown-highlight-plugin/markdown-highlight-plugin.tsx`)

Live markdown syntax coloring for plain text outside code blocks. Colors sourced from `markdownColors` in `app/src/editor/themes/editor.ts`, which maps to CSS custom properties in `app/src/styles/editor.css`. Applied via `node.setStyle()` — never hardcoded values.

### MessageBadgePlugin (`message-badge-plugin/message-badge-plugin.tsx`)

Ensures every `MessageBadgeNode` is always followed by a `ParagraphNode` via `registerNodeTransform`. Same backspace pattern as `ImagePlugin`: empty paragraph → delete both; non-empty → delete badge only.

### ShortcutsPlugin (`shortcuts-plugin/shortcuts-plugin.tsx`)

| Shortcut | Action | Guard |
|----------|--------|-------|
| `Cmd/Ctrl + Enter` | Promote draft if needed → `sendMessages()` → `setCurrentStreamId(streamId)` | Blocked if this tab is streaming; also blocked if current tab is a draft and any other draft is already streaming (`isBlockedByDraftStream`) |
| `Shift + Enter` | Insert `MessageBadgeNode` with next ID | Blocked during streaming |
| `Esc` | Cancel active stream (`cancelStream(currentStreamId)`) | Only during streaming; registered at `COMMAND_PRIORITY_CRITICAL` |

Message ID for Shift+Enter: scans existing badges in root, takes max numeric value, increments. Format: `"0-{n}"`.

**Tab coupling.** `isStreaming` is scoped per-tab: the plugin reads `state.streams.get(currentStreamId)?.isStreaming` where `currentStreamId` comes from `useTabStream()`. `isBlockedByDraftStream` is computed from `useTabStore` (`tabs`, `tabStreamIds`) and guards against a second draft attempting to send while another draft stream is in flight. See `.claude/issues/11-draft-concurrent-stream-guard.md` for the deferred multi-draft design. After a successful send, `setCurrentStreamId(streamId)` wires the new stream ID to the current tab.

### StreamingPlugin (`streaming-plugin/streaming-plugin.tsx`)

Manages the lifecycle of a streamed assistant response. State tracked in refs — not React state — to avoid re-renders during streaming.

```
START (isStreaming false→true, scoped to currentStreamId)
  → setStreamingMessageId(streamId, assistantMsgId) on agent store
  → editor.update({ tag: 'streaming' })
      → insert assistant MessageBadgeNode + empty ParagraphNode
      → store paragraph key for later content appending

CONTENT (assistantResponse grows for this stream)
  → requestAnimationFrame batching (only latest rAF executes)
  → append new content since last processed position
  → single line: append to current paragraph
  → multi-line: create new ParagraphNodes via insertAfter, update current paragraph reference

END (isStreaming true→false)
  → flush remaining content
  → additional requestAnimationFrame delay (ensures final content renders first)
  → editor.update({ tag: 'streaming' })
      → insert user MessageBadgeNode + empty ParagraphNode
      → reset streamingNodeKey, lastProcessedLength
  → setStreamingMessageId(streamId, null) on agent store
  → reset wasStreaming, activeStreamId refs
```

All editor updates during streaming tagged `{ tag: 'streaming' }` so `SyncCollapsibleBlocksPlugin` skips them.

**Per-tab stream isolation.** Each plugin instance subscribes only to the stream whose ID matches the tab returned by `useTabStream()`. `isStreaming` and `assistantResponse` are read from `state.streams.get(currentStreamId)`, not a global flag. An `activeStreamId` ref captures the stream ID at start so it can be passed to `endStreaming` after `wasStreaming` is cleared.

### SlashCommandPlugin (`slash-command-plugin/slash-command-plugin.tsx`)

Bridge between editor and the commands module. Owns trigger detection (`/`), menu rendering, and Phase 1→2 transition. Command definitions and `DropdownComponent`s: `docs/COMMANDS.md`.

### SyncCollapsibleBlocksPlugin (`sync-collapsible-blocks-plugin/sync-collapsible-blocks-plugin.tsx`)

Synchronizes editor state to the `Chat` component on every Lexical update. Skips updates tagged `'streaming'`. Nested collapsible sync uses `{ tag: 'nested-sync' }` — NOT skipped.

```
Lexical update (non-streaming)
  → 300ms debounce
    → requestIdleCallback (2s timeout fallback)
      → extract text, blocks, messages, images from editor state
        → compare against last synced values
          → call only changed callbacks
```

**Why callbacks are stored in refs:** The `useEffect` depends only on the editor instance — a stable reference that never changes. If callbacks were in the dependency array, any downstream state change would re-register the update listener, losing in-flight debounce timers.

**Idle scheduling with cancellation:** If a new Lexical update arrives before idle extraction fires, the pending extraction is cancelled — a fresher update will schedule a new one. The 2s timeout ensures extraction eventually runs even under continuous activity.

Full cross-module flow: `docs/OVERVIEW.md` → Editor ↔ DB Sync.

## Providers

### ChatEditorProvider (`providers/chat-editor-provider.tsx`)

Editor-scoped context wrapping all plugins.

| Consumer | What it reads |
|----------|---------------|
| `SyncCollapsibleBlocksPlugin` | `onChatUpdate`, `onCollapsibleBlocksChange`, `onMessagesChange`, `onImagesChange`, `messages` |
| `StreamingPlugin` | `messages` (for badge ID generation); `useAgentStore` for per-stream `isStreaming` / `assistantResponse`; `useTabStream` for `currentStreamId` |
| `SlashCommandPlugin` | `worktree`, `fileExclusions` |
| `ImagePlugin` | `addImageToCache` |
| `ImageNodeComponent` | `imageBlobUrls`, `imageLoadErrors` |

### use-image-cache (`providers/use-image-cache.ts`)

Manages blob URL lifecycle for images in the current chat.

| Phase | Action |
|-------|--------|
| **Mount / chatId change** | Read each image from disk via IPC → create blob URLs → populate cache. Failed reads tracked separately for error rendering. |
| **Insert** | `addImageToCache(uuid, blob, extension)` → create blob URL → add to map. Returns blob URL immediately for rendering. |
| **Unmount** | Revoke all blob URLs. Detect images present in cache but absent from the current chat → delete orphaned files from disk via IPC. |

Full lifecycle: `docs/OVERVIEW.md` → Image Lifecycle.

## Utils

### sync-editor-state.ts — DB → Editor Reconstruction

`syncEditorFromDB(editor, chat)` — called once during `LexicalComposer` initialization. Rebuilds the full Lexical tree from flat DB data.

```
1. buildSectionHierarchy(collapsible_blocks)
   Flat CollapsibleBlockSection[] → nested SectionNode tree
   Sorted by start position, parents before children at equal positions
   A section is nested when its range falls entirely within the preceding section

2. buildContentZones(textLength, roots)
   Root-level sections → alternating TextZone / NodeZone array

3. splitZonesAtPositions(zones, cutPositions)
   Cut TextZones at message.start AND image.start positions
   NodeZones are atomic — never split

4. mergeIntoTimeline(zones, messages, images)
   Sorted by position. At equal position: message first, then image, then zone

5. reconstructDocument(root, text, timeline)
   message  → $createMessageBadgeNode() appended to root
   image    → $createImageNode() appended to root
   node zone → $createCollapsibleNode(), absolute offsets converted to relative
   text zone → split by \n, one ParagraphNode per line
   Always ensures trailing ParagraphNode at root end
```

### wrap-node-paragraph.ts

`$wrapNodeParagraph(node)` — inserts a `ParagraphNode` after `node` if the next sibling is not already one. Used by `MessageBadgePlugin` and `ImagePlugin` via `registerNodeTransform`. Any new block-level `DecoratorNode` needing a guaranteed trailing paragraph MUST use this utility.

## Conventions

- **Streaming updates use `{ tag: 'streaming' }`.** `SyncCollapsibleBlocksPlugin` skips extraction during streaming. Sync happens once after streaming ends.
- **Nested collapsible sync uses `{ tag: 'nested-sync' }`.** Distinguishes collapsible content updates from user edits. NOT skipped by the sync plugin.
- **Message IDs: `"{replica_id}-{value}"`.** `replica_id` is always `0` currently. `value` is an incrementing integer computed by scanning existing badges.
- **Editor colors use CSS custom properties.** All syntax highlighting and markdown coloring driven by CSS variables in `app/src/styles/editor.css`. Lexical theme uses `text-[var(--code-xxx)]` classes. Plugins consume `markdownColors` export — never hardcode color values.
- **No external CSS for nodes.** All node styling is Tailwind inline in component files. Exceptions: two rules in `styles.css` and `editor.css` for collapsible collapse behavior and code block paragraph spacing.
- **`$wrapNodeParagraph` is the shared invariant enforcer.** Never implement a custom trailing-paragraph check in a new block-level `DecoratorNode`.
- **Content zones are never split at node boundaries.** `NodeZone`s pass through reconstruction unchanged — only `TextZone`s are cut at message and image positions. Ensures `CollapsibleNode`s are always atomic.

## Current State & Gotchas

- **Two independent message ID generation paths.** `ShortcutsPlugin` scans root children for badges. `StreamingPlugin` uses `messages` from `useChatEditor()`. If `messages` is stale when streaming ends, IDs may conflict.
- **StreamingPlugin uses rAF batching.** Under heavy token throughput, only the latest rAF callback executes — individual chunks may be merged. Intentional for performance.
- **`endStreaming` adds +2 to message ID** (assistant +1, next user +2). Fragile if the messages array hasn't synced before `endStreaming` reads it.
- **MarkdownHighlightPlugin can conflict with CodeHighlightPlugin** if a `TextNode` ends up inside a `CodeBlockNode` without being converted to `CodeHighlightNode` first. The node type guard prevents this in practice.
- **Sync plugin dedup stringifies the full sections array.** For documents with many large collapsible nodes, this could be noticeable on every extraction cycle. Mitigated by the 300ms debounce.
- **No `requestIdleCallback` support falls back to synchronous extraction.** On unsupported environments, extraction runs synchronously inside the debounce timeout, briefly blocking the main thread.
- **Image blob URL cleanup is aggressive on unmount.** All blob URLs are revoked and orphaned images deleted when the component unmounts or `chatId` changes. Quick navigation away and back causes images to briefly show a loading state.
- **`ImageNode` and `MessageBadgeNode` backspace handlers both at `COMMAND_PRIORITY_HIGH`.** If both are adjacent to the same empty paragraph, only the first registered handler fires.
- **Image dimensions stored but not re-validated on load.** If an image file is modified on disk between sessions, the stored dimensions may not match the actual image. `ImageNodeComponent` uses stored dimensions for layout.