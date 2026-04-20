# Custom Lexical Nodes

**Path:** `app/src/editor/nodes/`

Six custom Lexical node types that form the document model. These nodes are the most structurally complex component of the codebase — understanding them is prerequisite to touching the editor, sync pipeline, or command system.

## Boundaries

**Owns:**
- All custom node class definitions, properties, and serialization contracts
- Rendering logic for `DecoratorNode` types (inline React components)
- Nested Lexical editors inside `CollapsibleNode` content (both file and folder modes)
- The offset convention governing how content positions are stored and translated
- Shared helpers for fenced content wrapping (`wrapInFences`) and node-paragraph invariants (`$wrapNodeParagraph`)
- Clipboard DOM serialization/deserialization for `CollapsibleNode` and `ImageNode`
- Sync hooks and streaming utility functions for collapsible node rendering

**Does NOT own:**
- Node creation triggers (owned by plugins: `CodeBlockFencePlugin`, `StreamingPlugin`, `ShortcutsPlugin`, `ImagePlugin`, and commands: `FileDropdown`, `TreeDropdown`, `CustomDropdown`)
- Syntax highlighting logic (owned by `CodeHighlightPlugin`)
- DB ↔ Editor reconstruction (owned by `sync-editor-state.ts`)
- Editor → DB extraction (owned by `SyncCollapsibleBlocksPlugin`)
- Image file I/O and blob URL lifecycle (owned by `use-image-cache.ts` and `app/src/ipc/handlers/images.ts`)

## Registration

`app/src/editor/nodes/index.ts` — single array passed to `LexicalComposer initialConfig.nodes`:

```ts
[HorizontalRuleNode, CodeBlockNode, CodeHighlightNode, CollapsibleNode, MessageBadgeNode, ImageNode]
```

All custom nodes must be registered here. Consuming a node type in a plugin without registration throws at runtime.

## Internal Structure

```
app/src/editor/nodes/
├── index.ts                                        → Node registration array
├── code-block-node.ts                              → ElementNode for fenced code blocks
├── code-highlight-node.ts                          → TextNode for syntax-highlighted tokens
├── image-node.tsx                                  → DecoratorNode for inline images (paste/drop)
├── collapsible/
│   ├── collapsible-node.tsx                        → DecoratorNode class, factories, helpers, DOM conversion
│   ├── collapsible-node-component.tsx              → React orchestration, recursive rendering, UI primitives
│   ├── collapsible-node-editor.tsx                  → Nested LexicalComposer for single-file content
│   ├── collapsible-folder-editor.tsx                → Nested LexicalComposer for folder content (editable)
│   ├── collapsible-folder-serialize.ts              → Build/extract folder editor state ↔ Lexical tree
│   ├── collapsible-streaming-utils.ts               → Pure data functions for offset manipulation (streaming)
│   └── collapsible-sync.ts                         → useDeferredSync + useCleanupPendingSync hooks
└── message-badge-node.tsx                          → DecoratorNode for user/assistant turn markers
```

The `collapsible/` subfolder separates seven concerns:

- **`collapsible-node.tsx`** — Lexical node class, serialization, mutator methods, factory functions, `wrapInFences` helper, DOM import/export.
- **`collapsible-node-component.tsx`** — React component (`CollapsibleNodeComponent`), recursive child section rendering (`CollapsibleChildSection`), UI primitives (`CollapsibleWrapper`, `CollapsibleHeader`, `CollapsibleContent`, `ChildSectionWrapper`), toggle and sync orchestration.
- **`collapsible-node-editor.tsx`** — Self-contained `LexicalComposer` for editing a single file's content. Registers `CodeBlockNode` and `CodeHighlightNode` so code blocks render with syntax highlighting. Includes `CodeBlockFencePlugin`, `MarkdownHighlightPlugin`, and `CodeHighlightPlugin`. Internal theme merges `editorTheme` with paragraph override (`m-0 p-0`). Sync to parent happens on blur via `useDeferredSync`.
- **`collapsible-folder-editor.tsx`** — Self-contained `LexicalComposer` for editing folder content. Registers `CollapsibleNode` so inline pills render inside the editor. Includes full plugin stack (History, TabIndentation, CodeBlockFence, MarkdownHighlight, CodeHighlight, SlashCommand).
- **`collapsible-folder-serialize.ts`** — Pure functions: `buildFolderEditorState()` reconstructs a Lexical tree from `content` + `childSections`; `extractFolderEditorState()` reads a Lexical tree and produces `content` + `childSections`.
- **`collapsible-streaming-utils.ts`** — Pure functions for offset manipulation during streaming: `resolvePathInSections`, `shiftSection`, `applyContentChange`, `toggleAtPath`.
- **`collapsible-sync.ts`** — Reusable hooks: `useDeferredSync` (blur → setTimeout(50ms) → sync callback) and `useCleanupPendingSync` (clear timeout on unmount).

---

## CodeBlockNode

**File:** `app/src/editor/nodes/code-block-node.ts`
**Type:** `ElementNode` — block container for fenced code.

### Properties

| Property | Type | Description |
|----------|------|-------------|
| `__language` | `string` | Extracted from opening fence: `"typescript"`, `"python"`, `"txt"`, etc. |

### Tree structure inside a CodeBlockNode

```
CodeBlockNode (__language: "typescript")
  ├── ParagraphNode  → "```typescript"      ← opening fence (not highlighted)
  ├── ParagraphNode  → CodeHighlightNode[]  ← code line
  ├── ParagraphNode  → CodeHighlightNode[]  ← code line
  └── ParagraphNode  → "```"               ← closing fence (not highlighted)
```

`CodeHighlightPlugin` skips the first and last children (fence lines) when tokenizing. `getTextContent()` joins children with `\n`.

### Lifecycle

Created by `CodeBlockFencePlugin` (`app/src/editor/plugins/markdown-highlight-plugin/code-block-fence-plugin.tsx`) when a `ParagraphNode` containing exactly ` ``` ` is detected and a matching opening fence exists in preceding siblings.

Invalidated (unwrapped back to `ParagraphNode`s) by the same plugin's `CodeBlockNode` transform if fence lines are broken or the block has fewer than 2 children.

### Factory

```ts
$createCodeBlockNode(language: string): CodeBlockNode
$isCodeBlockNode(node): node is CodeBlockNode
```

---

## CodeHighlightNode

**File:** `app/src/editor/nodes/code-highlight-node.ts`
**Type:** `TextNode` — individual syntax-highlighted token inside a `CodeBlockNode`.

### Properties

| Property | Type | Description |
|----------|------|-------------|
| `__highlightType` | `string \| null \| undefined` | Prism.js token type: `"keyword"`, `"string"`, `"comment"`, etc. |

`__highlightType` maps to CSS classes via `editorTheme.codeHighlight` in `app/src/editor/themes/editor.ts`. Theme classes use `text-[var(--code-xxx)]` Tailwind arbitrary values referencing CSS custom properties defined in `app/src/styles/editor.css`. Class applied via `addClassNamesToElement` in `createDOM` and swapped in `updateDOM`.

### Lifecycle

Exclusively created by `CodeHighlightPlugin` (`app/src/editor/plugins/markdown-highlight-plugin/code-highlight-plugin.tsx`) through Prism.js tokenization of `ParagraphNode` content inside `CodeBlockNode`s. Never created directly by user or command code.

`canHaveFormat()` returns `true` — tokens can carry bold/italic formatting.

### Factory

```ts
$createCodeHighlightNode(text: string, highlightType?: string | null): CodeHighlightNode
$isCodeHighlightNode(node): node is CodeHighlightNode
```

---

## CollapsibleNode

**File:** `app/src/editor/nodes/collapsible/collapsible-node.tsx`
**Component:** `app/src/editor/nodes/collapsible/collapsible-node-component.tsx`
**Editor (file):** `app/src/editor/nodes/collapsible/collapsible-node-editor.tsx`
**Editor (folder):** `app/src/editor/nodes/collapsible/collapsible-folder-editor.tsx`
**Serialization:** `app/src/editor/nodes/collapsible/collapsible-folder-serialize.ts`
**Streaming utils:** `app/src/editor/nodes/collapsible/collapsible-streaming-utils.ts`
**Sync hooks:** `app/src/editor/nodes/collapsible/collapsible-sync.ts`
**Type:** `DecoratorNode` (inline) — the central content node for files, folders, trees, and all command output.

The most complex node. It stores content as a flat string with offset-indexed metadata, streams progressively, and renders through a full React component with nested Lexical editors.

### Properties

| Property | Type | Description |
|----------|------|-------------|
| `__icon` | `string` | Lucide icon name, PascalCase: `"File"`, `"Folder"`, `"GitGraph"` |
| `__label` | `string` | Type label: `"file"`, `"folder"`, `"tree"` |
| `__metadata` | `string` | Display string: relative path, `"path (N files)"`, worktree path |
| `__content` | `string` | Full content — single fenced block (file) or concatenation of fenced blocks (folder) |
| `__collapsed` | `boolean` | UI expand/collapse toggle state |
| `__childSections` | `ChildSection[]` | Folder hierarchy with **relative** offsets into `__content` |
| `__status` | `CollapsibleNodeStatus` | Runtime lifecycle: `'loading'` \| `'streaming'` \| `'ready'` |

### ChildSection Interface

```ts
interface ChildSection {
    icon: string;
    label: string;
    metadata: string;
    start: number;      // RELATIVE to immediate parent's content
    end: number;        // RELATIVE to immediate parent's content
    collapsed: boolean;
    children: ChildSection[];
}
```

### Offset Convention — Critical

**ChildSection offsets are always relative to the immediate parent's content string.**

To extract a child's text: `parentContent.substring(child.start, child.end)`

To extract a nested grandchild's text, first extract the child's substring, then apply the grandchild's offsets to that substring — never to the root content.

**The DB stores absolute offsets** in `CollapsibleBlockSection.range`. Conversion happens at exactly two boundary points:

| Direction | File | Function | Operation |
|-----------|------|----------|-----------|
| DB → Editor | `app/src/editor/utils/sync-editor-state.ts` | `buildCollapsibleNodeFromSectionNode()` | Absolute → relative: `child.range.start - parentAbsStart` |
| Editor → DB | `app/src/editor/plugins/sync-collapsible-blocks-plugin/sync-collapsible-blocks-plugin.tsx` | `extractCollapsibleNode()` → `addChildSections()` | Relative → absolute: `parentAbsStart + child.start` |

Never read `ChildSection.start` / `.end` as absolute positions. Never write absolute positions into a `ChildSection`.

### File Mode vs Folder Mode

Determined strictly by data, never by `__status`:

| Mode | Condition | `__content` | Rendering |
|------|-----------|-------------|-----------|
| **File** | `__childSections.length === 0` | Single fenced block: `` ```ext path\ncontent\n``` `` | `CollapsibleNodeEditor` (nested LexicalComposer, editable) |
| **Folder** | `__childSections.length > 0` | Concatenation of all children's fenced blocks | Depends on status (see below) |

Folder rendering by status:

| Status | Rendering | Cursor? |
|--------|-----------|---------|
| `'streaming'` | `CollapsibleChildSection` — static React components, recursive for subfolders, `CollapsibleNodeEditor` for leaf files | Only in leaf file editors |
| `'ready'` | `CollapsibleFolderEditor` — nested LexicalComposer with `CollapsibleNode` registered as inline nodes | Full cursor access between pills, free text insertion |

### Status Lifecycle

```
'loading'   → node inserted, data fetch in progress. Shows Loader2 spinner. getTextContent() returns "".
'streaming' → folder entries being progressively appended. Shows file count badge. Node is auto-expanded.
'ready'     → normal interactive state. Expand/collapse works. getTextContent() returns __content.
```

`showContent` logic in `CollapsibleNodeComponent`:
- `ready` → show when `!collapsed`
- `streaming` → always show
- `loading` → never show

### Persistence Rules

**Transient states are never saved.**

- `exportJSON()` forces `status: 'ready'` regardless of current `__status`
- `importJSON()` always sets `status: 'ready'` and ignores stored status values

This prevents infinite spinners on reload. A node must never be written to DB in `loading` or `streaming` state.

### Clipboard Support (DOM Conversion)

`CollapsibleNode` supports copy-paste via `exportDOM()` and `importDOM()`:

**`exportDOM()`** serializes the full node state into HTML attributes on a `<span>`:
- `data-lexical-collapsible="true"` — marker for import detection
- `data-icon`, `data-label`, `data-metadata` — header fields
- `data-content` — full content string
- `data-collapsed` — collapsed state as string
- `data-child-sections` — JSON-serialized `ChildSection[]` (only if non-empty)
- `textContent` — `${label}: ${metadata}` for plain-text fallback

**`importDOM()`** registers a DOM conversion for `<span>` elements with `data-lexical-collapsible`. The `$convertCollapsibleElement` function parses the attributes and reconstructs a `CollapsibleNode` with `status: 'ready'`. Malformed `data-child-sections` JSON is silently ignored (falls back to empty array).

### Fenced Content Helper

`wrapInFences(extension, metadata, content)` — exported from `collapsible-node.tsx`. Single source of truth for the fenced markdown format used by all commands:

```ts
export function wrapInFences(extension: string, metadata: string, content: string): string {
    return `\`\`\`${extension} ${metadata}\n${content.trimEnd()}\n\`\`\``;
}
```

All command handlers (`file/handler.ts`, `tree/handler.ts`, `custom-dropdown.tsx`) MUST use this function instead of inline template literals.

### Mutator Methods

All mutators call `this.getWritable()` before modifying state — required by Lexical for immutability.

| Method | Signature | Usage |
|--------|-----------|-------|
| `setCollapsed` | `(collapsed: boolean): void` | Toggle expand/collapse |
| `setContent` | `(content: string): void` | Replace full content string |
| `setChildSections` | `(sections: ChildSection[]): void` | Replace full sections array |
| `setStatus` | `(status: CollapsibleNodeStatus): void` | Update lifecycle state |
| `setMetadata` | `(metadata: string): void` | Update header display string |
| `appendStreamedEntry` | `(icon, label, metadata, content, children?): void` | Append one entry during streaming |

**`appendStreamedEntry` internals:**

```ts
const separator = writable.__content.length > 0 ? '\n' : '';
const start = writable.__content.length + separator.length;
writable.__content = writable.__content + separator + entryContent;
writable.__childSections.push({
    icon, label, metadata,
    start,
    end: writable.__content.length,
    collapsed: true,
    children: entryChildren
});
```

First entry: no separator, `start = 0`. Subsequent: `\n` separator, `start` is after the newline.

### Rendering Architecture

Rendering is split across multiple files with clear separation of concerns:

**`collapsible-node-component.tsx`** — UI primitives and orchestration:

| Component | Role |
|-----------|------|
| `CollapsibleWrapper` | Outer container. `inline-flex` when collapsed, `block` when expanded. `contentEditable={false}` on the wrapper span. |
| `CollapsibleHeader` | Clickable header row with chevron, icon, label, metadata, streaming counter. Chevron color changes: `text-zinc-400` when collapsed, `text-zinc-800 dark:text-zinc-200` when expanded. Handles `stopPropagation` on click/keyboard. |
| `CollapsibleContent` | Content area below header. `block mt-0.5`. Stops click propagation. |
| `ChildSectionWrapper` | Wrapper for nested child sections during streaming. `block` with no indentation (flat design). |
| `CollapsibleNodeComponent` | Top-level renderer. Receives all node props from `decorate()`. Manages `contentRef`, `folderEditorRef`, blur sync, toggle, child content changes. |
| `CollapsibleChildSection` | Recursive renderer for folder children during streaming. Same pattern: `contentRef`, blur sync, toggle. |

**`collapsible-node-editor.tsx`** — `CollapsibleNodeEditor`:

Self-contained `LexicalComposer` for editing a single file's content. Registers `CodeBlockNode` and `CodeHighlightNode` so fenced code blocks render with syntax highlighting inside file content. Includes `CodeBlockFencePlugin`, `MarkdownHighlightPlugin`, and `CodeHighlightPlugin` for full markdown/code support. Internal theme merges `editorTheme` from `app/src/editor/themes/editor.ts` with a paragraph override (`m-0 p-0`) to remove default spacing. Includes `HistoryPlugin` and `OnChangePlugin`. The `onChange` callback updates a `contentRef` (no re-render). Sync to parent happens on blur via `useDeferredSync`.

**`collapsible-folder-editor.tsx`** — `CollapsibleFolderEditor`:

Self-contained `LexicalComposer` for editing folder content. Registers `CollapsibleNode`, `CodeBlockNode`, and `CodeHighlightNode` so inline collapsible pills render inside the editor. Includes full plugin stack: `HistoryPlugin`, `TabIndentationPlugin`, `CodeBlockFencePlugin`, `MarkdownHighlightPlugin`, `CodeHighlightPlugin`, `SlashCommandPlugin` (wrapped in `CommandsProvider`). Initial state built by `buildFolderEditorState()`. Sync to parent on blur via `useDeferredSync`.

**`collapsible-folder-serialize.ts`** — Serialization functions:

| Function | Purpose |
|----------|---------|
| `buildFolderEditorState(content, childSections)` | Reconstructs a Lexical tree from `content` string + `childSections`. Text between sections → `ParagraphNode` + `TextNode`. Each `ChildSection` → `CollapsibleNode` inline. Called as `editorState` callback in `LexicalComposer` config. |
| `extractFolderEditorState(folderEditor)` | Reads the Lexical tree of a folder editor and produces `{ content, childSections }`. `ParagraphNode` children → text. `CollapsibleNode` → reads `__content`, calculates `start`/`end` offsets, creates `ChildSection`. Called on blur sync and safety flush. |

**`collapsible-streaming-utils.ts`** — Pure data functions:

| Function | Purpose |
|----------|---------|
| `resolvePathInSections(sections, path)` | Walks `ChildSection[]` tree by index path, returns target section + absolute start offset within parent content |
| `shiftSection(section, delta)` | Returns new section with `start` and `end` shifted by `delta` |
| `applyContentChange(rootContent, sections, path, newContent)` | Splices root content string at resolved position, shifts subsequent sibling offsets by delta |
| `toggleAtPath(sections, path)` | Returns new sections array with collapsed state toggled at the given path |

**`collapsible-sync.ts`** — Reusable hooks:

| Hook | Purpose |
|------|---------|
| `useDeferredSync(contentEditableRef, pendingSyncRef, onSync)` | Attaches `blur` listener to `contentEditableRef`. On blur, checks `relatedTarget` to skip internal focus changes, then calls `onSync()` after 50ms timeout. Used by file editors, folder editors, and child section editors. |
| `useCleanupPendingSync(pendingSyncRef)` | Clears pending sync timeout on component unmount. |

### Sync Strategies

**File mode — blur-only sync:**

Keystrokes update `contentRef.current` (a React ref — no re-render, no cursor jump). On `blur` of the `ContentEditable`, `useDeferredSync` fires `syncToParent()` which writes `contentRef.current` to the parent `CollapsibleNode.__content` via `parentEditor.update({ tag: 'nested-sync' })`.

```
User types → contentRef.current updated (no re-render)
User clicks away → blur → useDeferredSync → setTimeout(50ms) → syncToParent()
```

**Folder mode — blur-only sync:**

Same pattern, but `syncToParent()` calls `extractFolderEditorState()` to read the nested Lexical tree and reconstruct `content` + `childSections`, then writes both to the parent node.

```
User edits in folder → Lexical state changes internally
User clicks away → blur → useDeferredSync → setTimeout(50ms) → syncToParent()
    → extractFolderEditorState(folderEditorRef.current)
    → parentEditor.update() → node.setContent() + node.setChildSections()
```

**Toggle collapse — safety flush:**

Before collapsing an open node, `handleToggle` cancels any pending blur sync and performs a synchronous flush:

```ts
// Cancel pending blur sync
clearTimeout(pendingSyncRef.current);

parentEditor.update(() => {
    const node = $getNodeByKey(nodeKey);
    if (!isCurrentlyCollapsed) {
        if (isFolder && folderEditorRef.current) {
            // Synchronous extract from folder editor
            const extracted = extractFolderEditorState(folderEditorRef.current);
            node.setContent(extracted.content);
            node.setChildSections(extracted.childSections);
        } else if (!isFolder) {
            node.setContent(contentRef.current);
        }
    }
    node.setCollapsed(!isCurrentlyCollapsed);
});
```

This prevents the scroll jump caused by a race condition between blur sync (async) and toggle (sync).

**Folder child content edits during streaming (`handleChildContentChange`):**

When a nested file inside a streaming folder is edited and blurred, `applyContentChange()` recalculates the full content string and section offsets. `path` indexes into the `ChildSection` tree. The function splices the root content string at the resolved absolute position and shifts all subsequent sibling offsets by the delta `newContent.length - oldLength`. This is O(n) on the number of sibling sections at each depth level.

### Factories

```ts
// Core factory — always available, used for loading/streaming states
$createCollapsibleNode(
    icon: string,
    label: string,
    metadata: string,
    content: string,
    collapsed?: boolean,           // default: true
    childSections?: ChildSection[], // default: []
    status?: CollapsibleNodeStatus  // default: 'ready'
): CollapsibleNode

// Convenience: wraps rawContent in fences automatically
// Use for /file, /tree, custom commands when content is known at creation
$createFencedCollapsibleNode(
    icon: string,
    label: string,
    metadata: string,
    extension: string,
    rawContent: string,
    collapsed?: boolean,
    childSections?: ChildSection[],
    status?: CollapsibleNodeStatus
): CollapsibleNode

// Convenience: no fencing, for plain text content
$createPlainCollapsibleNode(
    icon: string,
    label: string,
    metadata: string,
    content: string,
    collapsed?: boolean,
    childSections?: ChildSection[],
    status?: CollapsibleNodeStatus
): CollapsibleNode

$isCollapsibleNode(node): node is CollapsibleNode
```

`$createFencedCollapsibleNode` calls `wrapInFences(extension, metadata, rawContent)` internally. `$createPlainCollapsibleNode` passes `content` through without modification. Both delegate to `$createCollapsibleNode`.

---

## MessageBadgeNode

**File:** `app/src/editor/nodes/message-badge-node.tsx`
**Type:** `DecoratorNode` — turn delimiter between user and assistant messages.

`isInline()` is NOT overridden → defaults to `false` — block-level despite being a `DecoratorNode`. Lives directly as a child of the root node, never inside a `ParagraphNode`.

### Properties

| Property | Type | Description |
|----------|------|-------------|
| `__role` | `MessageRole` | `'user'` \| `'assistant'` |
| `__messageId` | `string` | Format: `"{replica_id}-{value}"` e.g. `"0-3"`. Currently `replica_id` is always `0`. |

`getTextContent()` returns `""` — badges contribute zero text to the document string. They contribute only position: the character offset in the text string at which this turn begins (tracked in `MessageMetadata.start` by the sync pipeline).

### Structural Invariant

**A `MessageBadgeNode` must always be followed by a `ParagraphNode`.**

This invariant is enforced by `MessageBadgePlugin` (`app/src/editor/plugins/message-badge-plugin/message-badge-plugin.tsx`) via a `registerNodeTransform` that calls the shared `$wrapNodeParagraph` utility from `app/src/editor/utils/wrap-node-paragraph.ts`. Every time a `MessageBadgeNode` mutates, the transform checks `getNextSibling()` — if it is not a `ParagraphNode`, one is inserted immediately after.

This guarantees the cursor is always accessible below a badge, regardless of how the badge was created (Shift+Enter, streaming, DB reconstruction, or paste).

### Backspace Behavior

The badge and its following `ParagraphNode` form an atomic block from the user's perspective. `MessageBadgePlugin` intercepts `KEY_BACKSPACE_COMMAND` at `COMMAND_PRIORITY_HIGH` when the cursor is at offset 0 of the paragraph immediately following a badge:

| Paragraph state | Backspace action |
|-----------------|-----------------|
| **Empty** | Delete the paragraph AND the badge. Cursor moves to end of the node preceding the badge. |
| **Has text** | Delete only the badge. Text stays in place, cursor remains at offset 0. |

Text is never deleted automatically. Backspace is never blocked.

### Rendering: MessageBadgeComponent

Clicking toggles `__role` between `user` and `assistant` via `editor.update()`.

**Streaming indicator:** When `isStreaming && role === 'assistant' && messageId === streamingMessageId` (from `useAgentStore`), the badge shows a `Loader2` spinner and "Press Esc to cancel". Click is disabled during streaming.

**Visual:**
- `user` → `text-neutral-500`, label `"You"`
- `assistant` → `text-blue-600 dark:text-blue-400`, label `"Agent"`

### Message ID Generation

Two independent generation paths produce IDs in the same format:

| Path | Location | Method |
|------|----------|--------|
| Shift+Enter badge insertion | `app/src/editor/plugins/shortcuts-plugin/shortcuts-plugin.tsx` | Scans all `MessageBadgeNode`s in root, takes max `value`, increments: `"0-{max+1}"` |
| Streaming start/end | `app/src/editor/plugins/streaming-plugin/streaming-plugin.tsx` | Reads `messages` from `useChatEditor()`, takes max `id.value`, increments for assistant, +2 for user |

### Mutator Methods

| Method | Signature |
|--------|-----------|
| `setRole` | `(role: MessageRole): void` |

### Factory

```ts
$createMessageBadgeNode(role: MessageRole, messageId: string): MessageBadgeNode
$isMessageBadgeNode(node): node is MessageBadgeNode
```

Note: `$createMessageBadgeNode` does NOT call `$applyNodeReplacement` — unlike the other custom nodes. This is intentional and must not be changed without verifying insertion correctness.

---

## ImageNode

**File:** `app/src/editor/nodes/image-node.tsx`
**Plugin:** `app/src/editor/plugins/image-plugin/image-plugin.tsx`
**Cache:** `app/src/editor/providers/use-image-cache.ts`
**Utils:** `app/src/editor/utils/image-utils.ts`
**Type:** `DecoratorNode` — inline image rendered from a blob URL backed by a disk file.

`isInline()` returns `false` — block-level. Lives as a direct child of the root node, never inside a `ParagraphNode`.

### Properties

| Property | Type | Description |
|----------|------|-------------|
| `__imageId` | `string` | UUID identifying the image file on disk |
| `__extension` | `ImageExtension` | File extension: `'png'` \| `'jpg'` \| `'webp'` \| `'gif'` |
| `__width` | `number` | Original pixel width |
| `__height` | `number` | Original pixel height |

`getTextContent()` returns `""` — images contribute zero text to the document string. They contribute position (the `start` offset tracked in `ChatImage` by the sync pipeline) and metadata (id, extension, dimensions) but no text content.

### ImageExtension Type

```ts
type ImageExtension = 'png' | 'jpg' | 'webp' | 'gif';
```

Defined in `app/src/editor/utils/image-utils.ts` alongside MIME mapping helpers:

| Helper | Purpose |
|--------|---------|
| `mimeToExtension(mime)` | `'image/png'` → `'png'`, etc. Returns `null` for unsupported types. |
| `extensionToMime(ext)` | `'png'` → `'image/png'`, etc. Falls back to `'application/octet-stream'`. |
| `loadImageDimensions(blob)` | Returns `Promise<{ width, height }>` by loading into an `Image` element. |

### Structural Invariant

**An `ImageNode` must always be followed by a `ParagraphNode`.**

Enforced by `ImagePlugin` via `registerNodeTransform(ImageNode, $wrapNodeParagraph)`. Same shared utility as `MessageBadgePlugin` — `app/src/editor/utils/wrap-node-paragraph.ts`.

### Backspace Behavior

`ImagePlugin` intercepts `KEY_BACKSPACE_COMMAND` at `COMMAND_PRIORITY_HIGH` when the cursor is at offset 0 of the paragraph immediately following an `ImageNode`:

| Paragraph state | Backspace action |
|-----------------|-----------------|
| **Empty** | Delete the paragraph AND the image. Cursor moves to end of the node preceding the image. |
| **Has text** | Delete only the image. Text stays in place. |

Same pattern as `MessageBadgeNode`. Text is never deleted automatically.

### Image Insertion Flow

Triggered by paste or drop. Handled entirely by `ImagePlugin` (`app/src/editor/plugins/image-plugin/image-plugin.tsx`):

```
1. User pastes or drops an image file
2. ImagePlugin intercepts PASTE_COMMAND or DROP_COMMAND
3. Determine extension from MIME type via mimeToExtension()
4. Load dimensions via loadImageDimensions()
5. Generate UUID
6. Save to disk: window.electronAPI.images.save(uuid, extension, buffer)
7. Add to cache: addImageToCache(uuid, blob, extension) → creates blob URL
8. Insert ImageNode: $createImageNode(uuid, extension, width, height)
9. $insertNodeToNearestRoot(imageNode) — places at root level
10. $wrapNodeParagraph ensures following ParagraphNode
```

Step 6 writes the raw `Uint8Array` to `database/images/{uuid}.{extension}` via IPC. Step 7 creates an in-memory `blob:` URL for immediate rendering. The `ImageNodeComponent` reads from `useChatEditor().imageBlobUrls` to render.

### Rendering: ImageNodeComponent

Three visual states, determined by `useChatEditor()` context:

| State | Condition | Visual |
|-------|-----------|--------|
| **Loading** | No blob URL, no error | Pulsing placeholder with `Loader2` spinner, aspect ratio preserved |
| **Loaded** | Blob URL available | `<img>` with blob URL, `max-width: 240px`, rounded corners |
| **Error** | `imageLoadErrors.has(imageId)` | Dashed border box with `ImageOff` icon and "Image not available" text |

`useChatEditor()` provides `imageBlobUrls: Map<string, string>` and `imageLoadErrors: Set<string>`. Both are populated by `use-image-cache.ts` (see `docs/EDITOR.md` → use-image-cache for the full lifecycle).

### Clipboard Support (DOM Conversion)

**`exportDOM()`** serializes to a `<span>` with attributes:
- `data-lexical-image="true"` — marker for import detection
- `data-image-id`, `data-extension`, `data-width`, `data-height`
- `textContent` — `"[image]"` for plain-text fallback

**`importDOM()`** registers a DOM conversion for `<span>` elements with `data-lexical-image`. The `$convertImageElement` function parses the attributes and reconstructs an `ImageNode`. Returns `null` if required attributes are missing.

### Factory

```ts
$createImageNode(imageId: string, extension: ImageExtension, width: number, height: number): ImageNode
$isImageNode(node): node is ImageNode
```

Uses `$applyNodeReplacement` — consistent with `CodeBlockNode`, `CodeHighlightNode`, and `CollapsibleNode`, but unlike `MessageBadgeNode`.

---

## DB Round-Trip

### Document structure in the DB

```
chat.text: string                     → flat text, badges and images contribute 0 chars
chat.collapsible_blocks: [{           → flat array, absolute offsets
    range: { start, end },
    icon, label, metadata
}]
chat.messages: [{                     → flat array
    id: { replica_id, value },
    start,                            → byte offset into chat.text
    metadata: { role, status, ... }
}]
chat.images: [{                       → flat array, absolute offsets
    id,                               → UUID matching disk file name
    start,                            → byte offset into chat.text
    extension,                        → 'png' | 'jpg' | 'webp' | 'gif'
    width, height                     → original pixel dimensions
}]
```

### DB → Editor (`app/src/editor/utils/sync-editor-state.ts`)

Called once during `LexicalComposer` init via `editorState` config callback.

```
1. buildSectionHierarchy(collapsible_blocks)
   Flat CollapsibleBlockSection[] → SectionNode tree (sorted: start asc, size desc)
   Stack-based nesting: parent contains child iff parent.range.end >= child.range.end

2. buildContentZones(text.length, roots)
   Alternating TextZone / NodeZone gaps between root sections

3. splitZonesAtPositions(zones, cutPositions)
   Cut TextZones at message.start AND image.start positions.
   NodeZones are atomic — never split.

4. mergeIntoTimeline(zones, messages, images)
   Interleave, sorted by position.
   Priority at same position: message (0) < image (1) < zone (2).

5. reconstructDocument(root, text, timeline)
   message  → $createMessageBadgeNode() appended to root
   image    → $createImageNode() appended to root
   node zone → $createCollapsibleNode() via buildCollapsibleNodeFromSectionNode()
               absolute offsets → relative via (child.range.start - parentAbsStart)
               appended inline to current ParagraphNode
   text zone → split by \n, one ParagraphNode per line
   Always ensures trailing ParagraphNode at root end.
```

### Editor → DB (`app/src/editor/plugins/sync-collapsible-blocks-plugin/sync-collapsible-blocks-plugin.tsx`)

Runs on every non-streaming Lexical update, debounced 300ms + idle-scheduled.

```
extractFromEditorState() walks root children:
  MessageBadgeNode  → updatedMessages entry with start = runningOffset
  ImageNode          → newImages entry: { id, start: runningOffset, extension, width, height }
  ParagraphNode      → processNodeRecursive():
      CollapsibleNode → extractCollapsibleNode():
          text = node.__content
          sections: push root section with absolute range
          addChildSections(): recurse into __childSections,
                              absoluteStart = parentAbsStart + child.start
      TextNode → text = node.getTextContent()
  Between top-level nodes: newline appended, runningOffset += 1
```

Images are extracted with their `__imageId`, `__extension`, `__width`, `__height` properties and a `start` offset into the flat text. They are sorted by start position before being returned.

---

## Node Creation Points

| Node | Created by | File | Trigger |
|------|-----------|------|---------|
| `CodeBlockNode` | `CodeBlockFencePlugin` transform | `app/src/editor/plugins/markdown-highlight-plugin/code-block-fence-plugin.tsx` | `ParagraphNode` with text ` ``` ` after matching opening fence |
| `CodeHighlightNode` | `CodeHighlightPlugin` transform | `app/src/editor/plugins/markdown-highlight-plugin/code-highlight-plugin.tsx` | Any `ParagraphNode` inside a `CodeBlockNode` (except fence lines) |
| `CollapsibleNode` | `/file` command | `app/src/commands/core/file/file-dropdown.tsx` | User selects file/folder |
| `CollapsibleNode` | `/tree` command | `app/src/commands/core/tree/tree-dropdown.tsx` | User presses Enter in tree dropdown |
| `CollapsibleNode` | Custom command | `app/src/commands/custom/custom-dropdown.tsx` | User submits custom form |
| `CollapsibleNode` | DB reconstruction | `app/src/editor/utils/sync-editor-state.ts` | `buildCollapsibleNodeFromSectionNode()` |
| `CollapsibleNode` | Clipboard paste | `app/src/editor/nodes/collapsible/collapsible-node.tsx` | `importDOM()` detects `data-lexical-collapsible` attribute |
| `MessageBadgeNode` | `ShortcutsPlugin` | `app/src/editor/plugins/shortcuts-plugin/shortcuts-plugin.tsx` | Shift+Enter |
| `MessageBadgeNode` | `StreamingPlugin` | `app/src/editor/plugins/streaming-plugin/streaming-plugin.tsx` | Stream start (assistant) and stream end (user) |
| `MessageBadgeNode` | DB reconstruction | `app/src/editor/utils/sync-editor-state.ts` | `reconstructDocument()` |
| `ImageNode` | `ImagePlugin` | `app/src/editor/plugins/image-plugin/image-plugin.tsx` | Paste image file or drop image file |
| `ImageNode` | DB reconstruction | `app/src/editor/utils/sync-editor-state.ts` | `reconstructDocument()` |
| `ImageNode` | Clipboard paste | `app/src/editor/nodes/image-node.tsx` | `importDOM()` detects `data-lexical-image` attribute |

---

## Conventions

- **`$applyNodeReplacement` on all factories except `MessageBadgeNode`.** `$createCodeBlockNode`, `$createCodeHighlightNode`, `$createCollapsibleNode`, and `$createImageNode` all call `$applyNodeReplacement`. `$createMessageBadgeNode` does not — this is intentional and must not be changed without verifying insertion correctness.
- **`$wrapNodeParagraph` is the shared invariant enforcer.** Both `MessageBadgePlugin` and `ImagePlugin` register `registerNodeTransform` with `$wrapNodeParagraph` from `app/src/editor/utils/wrap-node-paragraph.ts`. Any new block-level `DecoratorNode` that needs a guaranteed trailing `ParagraphNode` must use this utility, not implement its own check.
- **Type determination by data, never by status.** `CollapsibleNode` file vs folder mode is `__childSections.length === 0` vs `> 0`. No other property determines this. Adding a `type` field would be redundant and a consistency risk.
- **`getTextContent()` returns `""` for non-content nodes.** `CollapsibleNode` with `status !== 'ready'` contributes no text to extraction. `MessageBadgeNode` and `ImageNode` always contribute `""`. The sync plugin accumulates `runningOffset` based on actual text contribution — badges, images, and loading nodes occupy zero characters.
- **All `parentEditor.update()` calls from component code use `$getNodeByKey(nodeKey)`.** Never hold a direct node reference across async boundaries or React renders — always re-fetch via `nodeKey` inside an `editor.update()` closure.
- **Tag streaming updates.** All `editor.update()` calls during streaming use `{ tag: 'streaming' }`. `SyncCollapsibleBlocksPlugin` skips updates with this tag. Nested sync uses `{ tag: 'nested-sync' }` which is NOT skipped.
- **Transient states are write-once from the creation point.** The file/folder/tree command sets `status: 'loading'` or `status: 'streaming'` at node creation, then transitions to `'ready'` via `setStatus()`. No other code should set non-ready statuses.
- **ChildSection offsets into immediate parent only.** Never compute a grandchild's position by adding grandchild and child offsets to root content. Always re-slice into the child's substring first.
- **Icon names are Lucide PascalCase strings.** Resolved at render time by `app/src/editor/utils/icon-mapper.tsx`. Invalid names silently fall back to `File`. The string is stored verbatim in `__icon` / `ChildSection.icon`.
- **`wrapInFences()` is the single source for fenced content formatting.** All code that produces `` ```ext metadata\ncontent\n``` `` strings MUST call `wrapInFences()` from `collapsible-node.tsx`. No inline template literals for this pattern.
- **Collapsible node styling is Tailwind inline.** All visual styling lives in `collapsible-node-component.tsx` via `cn()`. No external CSS files. Nested editors use `editorTheme` from `app/src/editor/themes/editor.ts` merged with paragraph overrides (`m-0 p-0` for file editors, theme defaults for folder editors).
- **Blur sync is centralized via `useDeferredSync`.** All three sync sites (file editor, folder editor, child section editor) use the same hook from `collapsible-sync.ts`. The 50ms timeout and `relatedTarget` check are defined once.
- **Safety flush before collapse.** `handleToggle` always cancels pending blur sync and performs a synchronous content flush before toggling `collapsed`. This prevents scroll jumps from race conditions between blur and click events.
- **Image blob URLs are managed by `use-image-cache.ts`.** Never create or revoke blob URLs outside this hook. `addImageToCache` is the only way to add a new image to the runtime cache. Orphan cleanup happens automatically on unmount.
- **Image dimensions are loaded at insertion time.** `loadImageDimensions()` reads the `naturalWidth` and `naturalHeight` from a temporary `Image` element. These dimensions are stored in `__width` and `__height` and persisted to the DB. They are NOT re-computed on load.
- **Image file I/O goes through IPC.** `window.electronAPI.images.save()`, `.read()`, `.delete()` — never direct filesystem access from the renderer. Files are stored as `database/images/{uuid}.{extension}`.

---

## Current State & Gotchas

- **`$createMessageBadgeNode` missing `$applyNodeReplacement`.** All other custom node factories call it. This inconsistency exists as-is — adding it to `MessageBadgeNode` without testing insertion behavior could introduce subtle Lexical bugs.
- **Two independent message ID paths can diverge.** `ShortcutsPlugin` and `StreamingPlugin` both generate `"0-{n}"` IDs via different scan methods. If `messages` in `ChatEditorProvider` is stale when streaming ends, `endStreaming` in `streaming-plugin.tsx` may generate a user badge ID that conflicts with an existing badge.
- **`applyContentChange` is O(n) per sibling section count per depth level.** Editing deeply nested children in large folder nodes with many siblings at each level compounds. Unlikely to be noticeable in practice — folder structures are typically shallow.
- **`CollapsibleNodeEditor` re-mounts on every parent state change** that triggers a new prop for `content`. The internal Lexical editor recreates its state. This is mitigated by the blur-only sync strategy — most edits stay local in `contentRef` and don't trigger parent re-renders.
- **`appendStreamedEntry` assumes append-only ordering.** It computes `start` from current `__content.length`. Calling it out of order or with retroactive insertions would corrupt offsets. Streaming is always sequential — this is safe as long as streaming is never parallelized.
- **`resolvePathInSections` returns `absoluteStart` relative to the node's `__content`, not absolute document position.** Callers (only `applyContentChange`) use it correctly as a content-relative offset. Do not confuse with DB-level absolute positions.
- **Streaming folders use static React rendering, not nested editors.** During `status === 'streaming'`, `CollapsibleChildSection` renders children as React components. Only `status === 'ready'` folders get the `CollapsibleFolderEditor` with full cursor access. This means you cannot place a cursor between streaming pills — only between ready pills.
- **`/file` and `/tree` commands work inside folder editors.** The `CollapsibleFolderEditor` includes `SlashCommandPlugin` wrapped in `CommandsProvider`. New collapsible nodes created inside a folder editor are serialized into the folder's `__content` and `__childSections` on blur sync.
- **`importDOM` silently ignores malformed `data-child-sections`.** If the JSON parse fails, `childSections` falls back to `[]`, producing a file-mode node instead of a folder. This is intentional — a degraded paste is better than a broken one.
- **Image blob URL cleanup is aggressive on unmount.** `use-image-cache.ts` revokes ALL blob URLs and deletes orphaned images when the component unmounts or `chatId` changes. If a user navigates away and back quickly, images may briefly show the loading state while being re-fetched from disk.
- **`ImageNode` backspace behavior mirrors `MessageBadgeNode`.** Both use the same pattern: empty paragraph → delete both; non-empty paragraph → delete only the block node. This is enforced by separate `KEY_BACKSPACE_COMMAND` handlers in `ImagePlugin` and `MessageBadgePlugin`, both at `COMMAND_PRIORITY_HIGH`. If both a badge and an image are adjacent to the same empty paragraph, only one handler will fire (the first registered).
- **Image dimensions are stored but not re-validated on load.** If an image file is modified on disk between sessions, the stored `width`/`height` may not match the actual image. The `ImageNodeComponent` uses stored dimensions for layout (`aspect-ratio`, `max-width: 240px`) but the actual rendered image may differ.
- **`maxImageSizeMB` is read from settings on every save.** `window.electronAPI.images.save()` delegates to `app/src/ipc/handlers/images.ts` which reads `database.getSettings()` to get the limit. This is a filesystem read per image save — acceptable for the expected frequency.