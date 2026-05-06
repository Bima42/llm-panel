# Custom Lexical Nodes

**Path:** `app/src/editor/nodes/`

Six custom Lexical node types that form the document model. Understanding them is prerequisite to touching the editor, sync pipeline, or command system.

## Owns

- All custom node class definitions and serialization contracts
- Rendering logic for `DecoratorNode` types (inline React components)
- Nested Lexical editors inside `CollapsibleNode` content
- The offset convention governing how content positions are stored and translated
- Sync hooks and streaming utilities for collapsible node rendering

## Registration

`app/src/editor/nodes/index.ts` — single array passed to `LexicalComposer initialConfig.nodes`. All custom nodes must be here. Consuming a node type without registration throws at runtime.

## Internal Structure

```
app/src/editor/nodes/
├── index.ts
├── code-block-node.ts
├── code-highlight-node.ts
├── image-node.tsx
├── message-badge-node.tsx
└── collapsible/
    ├── collapsible-node.tsx              → Node class, factories, wrapInFences, DOM conversion
    ├── collapsible-node-component.tsx    → React rendering, UI primitives, toggle + sync orchestration
    ├── collapsible-node-editor.tsx       → Nested LexicalComposer for single-file content
    ├── collapsible-folder-editor.tsx     → Nested LexicalComposer for folder content (includes SlashCommandPlugin)
    ├── collapsible-folder-serialize.ts   → Build/extract folder editor state ↔ Lexical tree
    ├── collapsible-streaming-utils.ts    → Pure functions for offset manipulation during streaming
    └── collapsible-sync.ts              → useDeferredSync + useCleanupPendingSync hooks
```

The 7-file split reflects 7 distinct concerns: node class, React rendering, file editor, folder editor, folder serialization, streaming offset utilities, sync lifecycle.

---

## CodeBlockNode + CodeHighlightNode

`CodeBlockNode` (`code-block-node.ts`) is an `ElementNode` wrapping a fenced code block. Internal tree:

```
CodeBlockNode
├── ParagraphNode → "```typescript"     ← opening fence, not syntax-highlighted
├── ParagraphNode → CodeHighlightNode[] ← code lines
└── ParagraphNode → "```"              ← closing fence, not syntax-highlighted
```

`CodeHighlightPlugin` skips first and last children when tokenizing. Created by `CodeBlockFencePlugin` when a closing fence is detected after a matching opening fence. Invalidated (unwrapped back to `ParagraphNode`s) if fence lines break.

`CodeHighlightNode` (`code-highlight-node.ts`) is a `TextNode` carrying a Prism.js token type. Created exclusively by `CodeHighlightPlugin` — never by user or command code.

---

## CollapsibleNode

The most complex node. Stores content as a flat string with offset-indexed child metadata, streams progressively, and renders through nested Lexical editors.

### File Mode vs Folder Mode

Determined strictly by data — never by a type field or status:

| Mode | Condition | Content | Rendering |
|------|-----------|---------|-----------|
| **File** | `childSections.length === 0` | Single fenced block | `CollapsibleNodeEditor` (editable nested editor) |
| **Folder** | `childSections.length > 0` | Concatenation of all children's fenced blocks | Depends on status |

Folder rendering by status:

| Status | Rendering | Cursor between pills? |
|--------|-----------|----------------------|
| `streaming` | `CollapsibleChildSection` — static React, recursive for subfolders | No |
| `ready` | `CollapsibleFolderEditor` — nested LexicalComposer | Yes |

### Status Lifecycle

```
'loading'   → fetch in progress. Content never shown. Shows spinner.
'streaming' → entries progressively appended. Content always shown (auto-expanded).
'ready'     → normal interactive state. Content shown when not collapsed.
```

### Persistence Rules

Transient states are never saved:
- `exportJSON()` forces `status: 'ready'` regardless of current state
- `importJSON()` always sets `status: 'ready'`, ignores any stored value

A node in `loading` or `streaming` state must never reach the DB — it will reload as a broken spinner.

### Offset Convention — Critical

**ChildSection offsets are always relative to the immediate parent's content string.**

To extract a child's text: `parentContent.substring(child.start, child.end)`

To access a grandchild: slice the child's content first, then apply the grandchild's offsets to that substring — never to root content.

**The DB stores absolute offsets** in `CollapsibleBlockSection.range`. Conversion happens at exactly two points:

| Direction | File | Operation |
|-----------|------|-----------|
| DB → Editor | `app/src/editor/utils/sync-editor-state.ts` | `child.range.start - parentAbsStart` |
| Editor → DB | `app/src/editor/plugins/sync-collapsible-blocks-plugin/sync-collapsible-blocks-plugin.tsx` | `parentAbsStart + child.start` |

Never read `ChildSection.start`/`.end` as absolute positions outside these two files.

### Sync Strategies

**File mode — blur-only sync:**

Keystrokes update an in-memory content ref — no re-render, no cursor jump. On blur, a 50ms deferred callback (`useDeferredSync` from `collapsible-sync.ts`) writes the ref value to the parent `CollapsibleNode` via `parentEditor.update({ tag: 'nested-sync' })`.

**Folder mode — blur-only sync:**

Same pattern, but on blur `extractFolderEditorState()` reads the nested Lexical tree and reconstructs both `content` and `childSections` before writing to the parent node.

**Safety flush before collapse:**

Before collapsing an open node, `handleToggle` cancels any pending blur sync and performs a synchronous flush first. Without this, if the user clicks the chevron immediately after editing, the async blur fires after the collapse toggle, causing a momentary re-expansion scroll jump.

### appendStreamedEntry

Appends one entry during folder streaming. Start offset is calculated from the current content length before appending. A `\n` separator is prepended between entries (not before the first). **Append-only ordering is assumed** — calling out of sequence corrupts all subsequent offsets. Streaming is always sequential so this is safe as long as streaming is never parallelized.

---

## MessageBadgeNode

`DecoratorNode` for user/assistant turn delimiters. Block-level, lives as a direct root child, never inside a `ParagraphNode`. Contributes no text — only a byte position marking where this turn begins in `chat.text`.

**Structural invariant:** every `MessageBadgeNode` must always be followed by a `ParagraphNode`. Enforced by `MessageBadgePlugin` via `registerNodeTransform` + `$wrapNodeParagraph` (`app/src/editor/utils/wrap-node-paragraph.ts`).

**Backspace behavior** when cursor is at offset 0 of the following paragraph:
- Paragraph is empty → delete both badge and paragraph
- Paragraph has text → delete badge only, text stays

**Message ID format:** `"{replica_id}-{value}"` — `replica_id` is always `0`. Two independent generation paths exist (ShortcutsPlugin and StreamingPlugin), which can diverge if state is stale. See `docs/EDITOR.md` → Current State & Gotchas.

**Interactive role toggle:** clicking the badge cycles `role` between `"user"` and `"assistant"` via `setRole()`. Click is suppressed while the badge is in streaming state. The `setRole(role: MessageRole)` mutator follows the standard `getWritable()` pattern.

**Streaming indicator:** when `stream.isStreaming === true`, `role === "assistant"`, and `messageId === stream.streamingMessageId`, the badge renders an animated spinner and a "Press Esc to cancel" hint. This state is driven by `useTabStream()` (for `currentStreamId`) and `useAgentStore()` (for stream state). Both providers must be present in the component tree for the badge to render correctly.

---

## ImageNode

`DecoratorNode` for inline images. Block-level, lives as a direct root child. Contributes no text — only position and metadata (id, extension, dimensions) in the sync pipeline.

**Structural invariant + backspace behavior:** identical pattern to `MessageBadgeNode`. `ImagePlugin` registers `registerNodeTransform(ImageNode, $wrapNodeParagraph)` and handles backspace with the same empty/non-empty paragraph logic.

Blob URLs resolved at render time from `useChatEditor().imageBlobUrls`. Dimensions stored at insertion time and used for layout — not re-computed on load.

Full insertion and lifecycle: `docs/OVERVIEW.md` → Image Lifecycle.

---

## DB Round-Trip

Semantic mapping between the flat DB format and the Lexical tree:

| DB field | Node created |
|----------|-------------|
| `chat.text` slices between markers | `ParagraphNode`s split by `\n` |
| `chat.messages[n].start` | `MessageBadgeNode` inserted at that byte position |
| `chat.images[n].start` | `ImageNode` inserted at that byte position |
| `chat.collapsible_blocks[n].range` | `CollapsibleNode` — absolute range converted to relative `childSections` |

Reconstruction pipeline (DB → Editor): `docs/EDITOR.md` → sync-editor-state.ts.
Extraction pipeline (Editor → DB): `docs/EDITOR.md` → SyncCollapsibleBlocksPlugin.

---

## Node Creation Points

| Node | Created by | File | Trigger |
|------|-----------|------|---------|
| `CodeBlockNode` | `CodeBlockFencePlugin` | `markdown-highlight-plugin/code-block-fence-plugin.tsx` | Closing ` ``` ` after matching opening fence |
| `CodeHighlightNode` | `CodeHighlightPlugin` | `markdown-highlight-plugin/code-highlight-plugin.tsx` | `ParagraphNode` inside `CodeBlockNode` (except fence lines) |
| `CollapsibleNode` | `/file` command | `app/src/commands/core/file/file-dropdown.tsx` | File/folder selected |
| `CollapsibleNode` | `/skill` command | `app/src/commands/core/skill/skill-dropdown.tsx` | Skill folder selected |
| `CollapsibleNode` | `/tree` command | `app/src/commands/core/tree/tree-dropdown.tsx` | Enter pressed |
| `CollapsibleNode` | Custom command | `app/src/commands/custom/custom-dropdown.tsx` | Form submitted |
| `CollapsibleNode` | DB reconstruction | `app/src/editor/utils/sync-editor-state.ts` | `LexicalComposer` init |
| `CollapsibleNode` | Clipboard paste | `app/src/editor/nodes/collapsible/collapsible-node.tsx` | `importDOM()` detects `data-lexical-collapsible` |
| `MessageBadgeNode` | `ShortcutsPlugin` | `shortcuts-plugin/shortcuts-plugin.tsx` | Shift+Enter |
| `MessageBadgeNode` | `StreamingPlugin` | `streaming-plugin/streaming-plugin.tsx` | Stream start + end |
| `MessageBadgeNode` | DB reconstruction | `app/src/editor/utils/sync-editor-state.ts` | `LexicalComposer` init |
| `MessageBadgeNode` (role mutated) | Role toggle click | `app/src/editor/nodes/message-badge-node.tsx` | User clicks badge while not streaming |
| `ImageNode` | `ImagePlugin` | `image-plugin/image-plugin.tsx` | Paste or drop image |
| `ImageNode` | DB reconstruction | `app/src/editor/utils/sync-editor-state.ts` | `LexicalComposer` init |
| `ImageNode` | Clipboard paste | `app/src/editor/nodes/image-node.tsx` | `importDOM()` detects `data-lexical-image` |

---

## Conventions

- **`$applyNodeReplacement` on all factories except `MessageBadgeNode`.** The omission on `MessageBadgeNode` is intentional — do not add it without verifying insertion correctness.
- **`$wrapNodeParagraph` is the shared invariant enforcer.** Any new block-level `DecoratorNode` needing a guaranteed trailing `ParagraphNode` MUST use this utility from `app/src/editor/utils/wrap-node-paragraph.ts`. Never implement a custom check.
- **`DecoratorNode` components may carry provider dependencies.** `MessageBadgeNode` requires `TabStreamProvider` and `StoreProvider` in the component tree. Document required providers on any new `DecoratorNode` whose `decorate()` render calls React hooks.
- **Type determination by data, never by status.** `childSections.length === 0` = file mode. `> 0` = folder mode. No other property determines this.
- **`getTextContent()` returns `""` for non-content nodes.** `MessageBadgeNode`, `ImageNode`, and `CollapsibleNode` in non-ready status contribute zero characters to the flat text string. The sync plugin's running offset accumulation depends on this — any node that appears to have content but returns `""` will silently corrupt position tracking.
- **Transient states are write-once from the creation point.** Commands set `'loading'` or `'streaming'` at node creation, then transition to `'ready'` via `setStatus()`. No other code sets non-ready statuses.
- **`wrapInFences()` is the single source for fenced content formatting.** All commands use this function from `collapsible-node.tsx`. See `docs/OVERVIEW.md` → Global Conventions.

---

## Current State & Gotchas

- **`$createMessageBadgeNode` missing `$applyNodeReplacement`.** All other factories call it. This inconsistency is intentional — adding it without testing insertion behavior could introduce subtle Lexical bugs.
- **`applyContentChange` is O(n) per sibling section count per depth level.** Editing deeply nested children in large folder nodes compounds. Unlikely in practice — folder structures are typically shallow.
- **`CollapsibleNodeEditor` re-mounts when parent state changes cause a content update.** Mitigated by blur-only sync — most edits stay local in the content ref and don't trigger parent re-renders.
- **`appendStreamedEntry` assumes append-only ordering.** Start offset computed from current content length. Out-of-order calls corrupt all subsequent offsets. Safe as long as streaming is never parallelized.
- **Streaming folders render as static React, not nested editors.** No cursor access between pills during `status === 'streaming'`. Only `status === 'ready'` folders get `CollapsibleFolderEditor` with full cursor.
- **`/file` and `/tree` commands work inside folder editors.** `CollapsibleFolderEditor` includes `SlashCommandPlugin` wrapped in `CommandsProvider`. New nodes created inside are serialized into the folder's content on blur sync.
- **`importDOM` silently ignores malformed `data-child-sections`.** JSON parse failure falls back to `childSections: []`, producing file mode instead of folder mode. Intentional — degraded paste beats broken paste.
- **Image dimensions stored but not re-validated on load.** If an image file is modified on disk between sessions, the stored dimensions may not match the actual image. `ImageNodeComponent` uses stored dimensions for layout.