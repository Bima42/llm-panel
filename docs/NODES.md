# Custom Lexical Nodes

**Path:** `app/src/editor/nodes/`

Five custom Lexical node types that form the document model. These nodes are the most structurally complex component of the codebase — understanding them is prerequisite to touching the editor, sync pipeline, or command system.

## Boundaries

**Owns:**
- All custom node class definitions, properties, and serialization contracts
- Rendering logic for `DecoratorNode` types (inline React components)
- Nested Lexical editors inside `CollapsibleNode` content
- The offset convention governing how content positions are stored and translated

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

`__highlightType` maps to CSS classes via `editorTheme.codeHighlight` in `app/src/editor/themes/editor.ts`. Theme class applied via `addClassNamesToElement` in `createDOM` and swapped in `updateDOM`.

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

**File:** `app/src/editor/nodes/collapsible-node.tsx`
**Component:** `app/src/editor/nodes/collapsible-node-component.tsx`
**Type:** `DecoratorNode` (inline) — the central content node for files, folders, trees, and all command output.

This is the most complex node. It stores content as a flat string with offset-indexed metadata, streams progressively, and renders through a full React component with nested Lexical editors.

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
| **File** | `__childSections.length === 0` | Single fenced block: `` ```ext path\ncontent\n``` `` | Nested `LexicalComposer` (editable) |
| **Folder** | `__childSections.length > 0` | Concatenation of all children's fenced blocks | Recursive `ChildSectionRenderer` |

Folder content format: children concatenated with `\n` separator between entries. Each child is itself a fenced block or another folder's content.

### Status Lifecycle

```
'loading'   → node inserted, data fetch in progress. Shows Loader2 spinner. getTextContent() returns "".
'streaming' → folder entries being progressively appended. Shows file count badge. node is auto-expanded.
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

### Rendering: CollapsibleNodeComponent

**File:** `app/src/editor/nodes/collapsible-node-component.tsx`

`decorate()` returns `<CollapsibleNodeComponent>` with all node properties passed as props. The component never mutates the node directly — all mutations go through `parentEditor.update(() => { const node = $getNodeByKey(nodeKey); if ($isCollapsibleNode(node)) { node.setX(...); } })`.

**Header rendering:**
- `isActive = status === 'loading' || status === 'streaming'` → shows `Loader2` spinner, disables toggle
- Chevron rotates 90° when expanded
- Streaming folder: shows file count badge `N file(s)` while entries arrive

**Nested editor sync strategy (file mode — blur-only):**

Keystrokes update `contentRef.current` (a React ref — no re-render, no cursor jump). On `blur` of the `ContentEditable`, `syncToParent()` writes `contentRef.current` to the parent `CollapsibleNode.__content`. Before collapsing an open file node, `syncToParent()` is force-called as a safety flush.

```
User types → contentRef.current updated (no re-render)
User clicks away → blur → syncToParent() → parentEditor.update({ tag: 'nested-sync' })
```

The `{ tag: 'nested-sync' }` tag distinguishes collapsible content edits from user typing. `SyncCollapsibleBlocksPlugin` does NOT skip this tag — it processes it normally and writes the updated content to DB.

**Folder child content edits (`handleChildContentChange`):**

When a nested file inside a folder is edited and blurred, `applyContentChange()` recalculates the full content string and section offsets:

```ts
function applyContentChange(
    rootContent: string,
    sections: ChildSection[],
    path: number[],      // e.g. [0, 2] = sections[0].children[2]
    newContent: string
): { content: string; childSections: ChildSection[] }
```

`path` indexes into the `ChildSection` tree. The function splices the root content string at the resolved absolute position and shifts all subsequent sibling offsets by the delta `newContent.length - oldLength`. This is O(n) on the number of sibling sections at each depth level.

`resolvePathInSections()` walks the path through nested `ChildSection[]` arrays to find the target section and its absolute start offset within the immediate parent's content.

### Factories

```ts
$createCollapsibleNode(
    icon: string,
    label: string,
    metadata: string,
    content: string,
    collapsed?: boolean,       // default: true
    childSections?: ChildSection[],  // default: []
    status?: CollapsibleNodeStatus   // default: 'ready'
): CollapsibleNode

$isCollapsibleNode(node): node is CollapsibleNode
```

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

---

## Current State & Gotchas

- **`$createMessageBadgeNode` missing `$applyNodeReplacement`.** All other custom node factories call it. This inconsistency exists as-is — adding it to `MessageBadgeNode` without testing insertion behavior could introduce subtle Lexical bugs.
- **Two independent message ID paths can diverge.** `ShortcutsPlugin` and `StreamingPlugin` both generate `"0-{n}"` IDs via different scan methods. If `messages` in `ChatEditorProvider` is stale when streaming ends, `endStreaming` in `streaming-plugin.tsx` may generate a user badge ID that conflicts with an existing badge.
- **`applyContentChange` is O(n) per sibling section count per depth level.** Editing deeply nested children in large folder nodes with many siblings at each level compounds. Unlikely to be noticeable in practice — folder structures are typically shallow.
- **`NestedFileEditor` in `CollapsibleNodeComponent` re-mounts on every parent state change** that triggers a new prop for `content`. The internal Lexical editor recreates its state. This is mitigated by the blur-only sync strategy — most edits stay local in `contentRef` and don't trigger parent re-renders.
- **`appendStreamedEntry` assumes append-only ordering.** It computes `start` from current `__content.length`. Calling it out of order or with retroactive insertions would corrupt offsets. Streaming is always sequential — this is safe as long as streaming is never parallelized.
- **Folder collapse does not flush child editor content.** `handleToggle` flushes `contentRef` before collapsing a *file* node. For *folder* nodes (which render `ChildSectionRenderer`, not a nested editor directly at root level), no flush occurs. Child file editors inside folders are responsible for flushing on their own blur.
- **`resolvePathInSections` returns `absoluteStart` relative to the node's `__content`, not absolute document position.** Callers (only `applyContentChange`) use it correctly as a content-relative offset. Do not confuse with DB-level absolute positions.