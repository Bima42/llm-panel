# Custom Lexical Nodes

**Path:** `app/src/editor/nodes/`

Five custom Lexical node types that form the document model. These nodes are the most structurally complex component of the codebase — understanding them is prerequisite to touching the editor, sync pipeline, or command system.

## Boundaries

**Owns:**
- All custom node class definitions, properties, and serialization contracts
- Rendering logic for `DecoratorNode` types (inline React components)
- Nested Lexical editors inside `CollapsibleNode` content (both file and folder modes)
- The offset convention governing how content positions are stored and translated
- Shared helpers for fenced content wrapping (`wrapInFences`)
- Clipboard DOM serialization/deserialization for `CollapsibleNode`
- Sync hooks and streaming utility functions for collapsible node rendering

**Does NOT own:**
- Node creation triggers (owned by plugins: `CodeBlockFencePlugin`, `StreamingPlugin`, `ShortcutsPlugin`, and commands: `FileDropdown`, `TreeDropdown`, `CustomDropdown`)
- Syntax highlighting logic (owned by `CodeHighlightPlugin`)
- DB ↔ Editor reconstruction (owned by `sync-editor-state.ts`)
- Editor → DB extraction (owned by `SyncCollapsibleBlocksPlugin`)

## Registration

`app/src/editor/nodes/index.ts` — single array passed to `LexicalComposer initialConfig.nodes`:

```ts
[HorizontalRuleNode, CodeBlockNode, CodeHighlightNode, CollapsibleNode, MessageBadgeNode]
```

All custom nodes must be registered here. Consuming a node type in a plugin without registration throws at runtime.

## Internal Structure

```
app/src/editor/nodes/
├── index.ts                                        → Node registration array
├── code-block-node.ts                              → ElementNode for fenced code blocks
├── code-highlight-node.ts                          → TextNode for syntax-highlighted tokens
├── collapsible/
│   ├── collapsible-node.tsx                        → DecoratorNode class, factories, helpers, DOM conversion
│   ├── collapsible-node-component.tsx              → React orchestration, recursive rendering, UI primitives
│   ├── collapsible-node-editor.tsx                 → Nested LexicalComposer for single-file content
│   ├── collapsible-folder-editor.tsx               → Nested LexicalComposer for folder content (editable)
│   ├── collapsible-folder-serialize.ts             → Build/extract folder editor state ↔ Lexical tree
│   ├── collapsible-streaming-utils.ts              → Pure data functions for offset manipulation (streaming)
│   └── collapsible-sync.ts                        → useDeferredSync + useCleanupPendingSync hooks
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

This invariant is enforced by `MessageBadgePlugin` (`app/src/editor/plugins/message-badge-plugin/message-badge-plugin.tsx`) via a `registerNodeTransform`. Every time a `MessageBadgeNode` mutates, the transform checks `getNextSibling()` — if it is not a `ParagraphNode`, one is inserted immediately after.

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

Note: `$createMessageBadgeNode` does NOT call `$applyNodeReplacement` — unlike the other three custom nodes.

---

## DB Round-Trip

### Document structure in the DB

```
chat.text: string                     → flat text, all badges contribute 0 chars
chat.collapsible_blocks: [{           → flat array, absolute offsets
    range: { start, end },
    icon, label, metadata
}]
chat.messages: [{                     → flat array
    id: { replica_id, value },
    start,                            → byte offset into chat.text
    metadata: { role, status, ... }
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

3. splitZonesAtMessages(zones, messages)
   Cut TextZones at message.start positions. NodeZones are atomic — never split.

4. mergeIntoTimeline(zones, messages)
   Interleave, sorted by position. Messages before content at same position.

5. reconstructDocument(root, text, timeline)
   message  → $createMessageBadgeNode() appended to root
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
  ParagraphNode     → processNodeRecursive():
      CollapsibleNode → extractCollapsibleNode():
          text = node.__content
          sections: push root section with absolute range {start: runningOffset, end: runningOffset + text.length}
          addChildSections(): recurse into __childSections,
                              absoluteStart = parentAbsStart + child.start
                              absoluteEnd   = parentAbsStart + child.end
      TextNode → text = node.getTextContent()
  Between top-level nodes: newline appended, runningOffset += 1
```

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

---

## Conventions

- **`$applyNodeReplacement` on all factories except `MessageBadgeNode`.** `$createCodeBlockNode`, `$createCodeHighlightNode`, and `$createCollapsibleNode` all call `$applyNodeReplacement`. `$createMessageBadgeNode` does not — this is intentional and must not be changed without verifying insertion correctness.
- **Type determination by data, never by status.** `CollapsibleNode` file vs folder mode is `__childSections.length === 0` vs `> 0`. No other property determines this. Adding a `type` field would be redundant and a consistency risk.
- **`getTextContent()` returns `""` for non-ready states.** `CollapsibleNode` with `status !== 'ready'` contributes no text to extraction. `MessageBadgeNode` always contributes `""`. The sync plugin accumulates `runningOffset` based on actual text contribution — badges and loading nodes occupy zero characters.
- **All `parentEditor.update()` calls from component code use `$getNodeByKey(nodeKey)`.** Never hold a direct node reference across async boundaries or React renders — always re-fetch via `nodeKey` inside an `editor.update()` closure.
- **Tag streaming updates.** All `editor.update()` calls during streaming use `{ tag: 'streaming' }`. `SyncCollapsibleBlocksPlugin` skips updates with this tag. Nested sync uses `{ tag: 'nested-sync' }` which is NOT skipped.
- **Transient states are write-once from the creation point.** The file/folder/tree command sets `status: 'loading'` or `status: 'streaming'` at node creation, then transitions to `'ready'` via `setStatus()`. No other code should set non-ready statuses.
- **ChildSection offsets into immediate parent only.** Never compute a grandchild's position by adding grandchild and child offsets to root content. Always re-slice into the child's substring first.
- **Icon names are Lucide PascalCase strings.** Resolved at render time by `app/src/editor/utils/icon-mapper.tsx`. Invalid names silently fall back to `File`. The string is stored verbatim in `__icon` / `ChildSection.icon`.
- **`wrapInFences()` is the single source for fenced content formatting.** All code that produces `` ```ext metadata\ncontent\n``` `` strings MUST call `wrapInFences()` from `collapsible-node.tsx`. No inline template literals for this pattern.
- **Collapsible node styling is Tailwind inline.** All visual styling lives in `collapsible-node-component.tsx` via `cn()`. No external CSS files. Nested editors use `editorTheme` from `app/src/editor/themes/editor.ts` merged with paragraph overrides (`m-0 p-0` for file editors, theme defaults for folder editors).
- **Blur sync is centralized via `useDeferredSync`.** All three sync sites (file editor, folder editor, child section editor) use the same hook from `collapsible-sync.ts`. The 50ms timeout and `relatedTarget` check are defined once.
- **Safety flush before collapse.** `handleToggle` always cancels pending blur sync and performs a synchronous content flush before toggling `collapsed`. This prevents scroll jumps from race conditions between blur and click events.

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