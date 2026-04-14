# Editor Module

**Path:** `app/src/editor/`

Lexical-based rich text editor for composing multi-turn LLM conversations. Owns the document model (custom nodes), all editing behavior (plugins), editor ↔ DB synchronization, and streaming integration.

## Boundaries

**Owns:**
- All custom Lexical nodes and their rendering
- All editor plugins (highlighting, shortcuts, streaming, sync, slash commands bridge)
- Editor state reconstruction from DB and extraction back to DB
- Nested Lexical editors inside collapsible content
- Editor-scoped React providers and themes

**Does NOT own:**
- Command execution logic (owned by `app/src/commands/`)
- Chat persistence / DB writes (owned by `chatStore` via `app/src/stores/chat-store.ts`)
- Agent/streaming state (owned by `useAgentStore`, consumed here read-only + `setStreamingMessageId`)
- Debounce/batching between editor callbacks and store updates (owned by `Chat` component in `app/src/components/chat/chat.tsx`)

## Architecture Overview

```mermaid
sequenceDiagram
    participant CS as chatStore
    participant AS as agentStore
    participant IPC as IPC Layer
    participant Agent as Agent Handler
    participant SP as StreamingPlugin

    CS->>CS: getModel() + getText()
    CS->>AS: sendMessage(prompt, model)
    AS->>IPC: agent.stream(messages, model)
    IPC->>Agent: create Agent + stream()

    loop Each chunk
        Agent-->>IPC: yield JSON string
        IPC-->>AS: agent:stream:chunk event
        AS->>AS: _processStreamChunk() → append to assistantResponse
        SP->>AS: reads assistantResponse
        SP->>SP: appends to editor DOM
    end

    IPC-->>AS: agent:stream:end event
    AS->>AS: isStreaming = false
    SP->>SP: detects transition → finalizes editor
```

## Internal Structure

```
app/src/editor/
├── index.tsx                          → Editor component (entry point)
├── commands/
│   └── shortcuts.ts                   → Keyboard shortcut detection helpers
├── nodes/
│   ├── index.ts                       → Node registration array
│   ├── code-block-node.ts             → ElementNode for fenced code blocks
│   ├── code-highlight-node.ts         → TextNode for syntax-highlighted tokens
│   ├── collapsible-node.tsx           → DecoratorNode for file/folder content
│   ├── collapsible-node-component.tsx → React rendering for CollapsibleNode
│   └── message-badge-node.tsx         → DecoratorNode for user/assistant turn markers
├── plugins/
│   ├── plugins.tsx                    → Plugin composition (all plugins mounted here)
│   ├── markdown-highlight-plugin/
│   │   ├── markdown-highlight-plugin.tsx → Inline markdown syntax coloring
│   │   ├── code-block-fence-plugin.tsx   → Detects ``` fences, wraps in CodeBlockNode
│   │   └── code-highlight-plugin.tsx     → Prism.js highlighting inside CodeBlockNode
│   ├── shortcuts-plugin/
│   │   └── shortcuts-plugin.tsx       → Cmd+Enter (send), Shift+Enter (badge), Esc (cancel)
│   ├── streaming-plugin/
│   │   └── streaming-plugin.tsx       → Streams assistant response into editor
│   ├── slash-command-plugin/
│   │   ├── base.ts                    → ComponentPickerOption class
│   │   └── slash-command-plugin.tsx    → "/" typeahead menu, bridges to commands module
│   └── sync-collapsible-blocks-plugin/
│       └── sync-collapsible-blocks-plugin.tsx → Editor → Chat component sync (debounced + idle-scheduled)
├── providers/
│   ├── chat-editor-provider.tsx       → Editor-scoped context (chat, messages, callbacks)
│   └── shared-history-content.tsx     → Shared undo/redo history state
├── themes/
│   ├── editor.ts                      → Lexical theme classes (paragraph, text, codeHighlight)
│   ├── inline-collapsible.css         → Collapsible node styling
│   ├── collapsible-node.css           → Child section styling
│   └── inline-nodes.css               → Generic inline node styling
└── utils/
    ├── sync-editor-state.ts           → DB → Editor reconstruction
    ├── icon-mapper.tsx                → Lucide icon name → React element
    ├── environment.ts                 → IS_APPLE detection
    └── can-use-dom.ts                 → SSR-safe DOM check
```

## Nodes

Four custom node types. All registered in `app/src/editor/nodes/index.ts`.

### CodeBlockNode (`code-block-node.ts`)

**Type:** `ElementNode` — block container for fenced code.

Created by `CodeBlockFencePlugin` when user types opening + closing ` ``` `. Children are `ParagraphNode`s containing `CodeHighlightNode`s. First and last children are the fence lines themselves.

```
CodeBlockNode (language: "typescript")
  ├── ParagraphNode → "```typescript"   ← fence line (not highlighted)
  ├── ParagraphNode → CodeHighlightNode tokens...
  ├── ParagraphNode → CodeHighlightNode tokens...
  └── ParagraphNode → "```"             ← fence line (not highlighted)
```

- `__language: string` — extracted from opening fence (e.g., `"typescript"`, `"python"`)
- `getTextContent()` joins children with `\n`

### CodeHighlightNode (`code-highlight-node.ts`)

**Type:** `TextNode` — individual syntax-highlighted token inside a CodeBlockNode.

Created by `CodeHighlightPlugin` via Prism.js tokenization. `__highlightType` maps to theme classes in `editor.ts → codeHighlight`.

### CollapsibleNode (`collapsible-node.tsx`)

**Type:** `DecoratorNode` (inline) — the central content node for files, folders, and trees.

This is the most complex node. It stores file/folder content as a flat string with relative-offset metadata, and delegates all rendering to `CollapsibleNodeComponent`.

**Properties:**
| Property | Type | Description |
|----------|------|-------------|
| `__icon` | `string` | Lucide icon name (PascalCase): `"File"`, `"Folder"`, `"GitGraph"` |
| `__label` | `string` | Node type label: `"file"`, `"folder"`, `"tree"` |
| `__metadata` | `string` | Display context: file path, folder path + count, etc. |
| `__content` | `string` | Full fenced markdown content |
| `__collapsed` | `boolean` | UI state |
| `__childSections` | `ChildSection[]` | Folder hierarchy with RELATIVE offsets |
| `__status` | `'loading' \| 'streaming' \| 'ready'` | Runtime state. `getTextContent()` returns `""` unless `ready`. |

**Two modes (determined strictly by data, not status):**
- **File node:** `__childSections.length === 0`, `__content` = single fenced block. Renders nested Lexical editor.
- **Folder node:** `__childSections.length > 0`, `__content` = concatenation of all children. Renders recursive `ChildSectionRenderer`.

**Persistence rule:** Transient states (`loading`, `streaming`) are NEVER saved. `exportJSON()` forces `status: 'ready'` and `importJSON()` ignores stored status values to prevent infinite spinners on reload.

**ChildSection interface:**
```ts
interface ChildSection {
    icon: string;
    label: string;
    metadata: string;
    start: number;   // RELATIVE to parent's __content
    end: number;     // RELATIVE to parent's __content
    collapsed: boolean;
    children: ChildSection[];
}
```

**Critical offset convention:** ChildSection offsets are always relative to the immediate parent's content substring. To get a child's text: `parentContent.substring(child.start, child.end)`. The DB stores ABSOLUTE offsets. Conversion happens at sync boundaries (`sync-editor-state.ts` and `sync-collapsible-blocks-plugin.tsx`).

**Rendering delegation:**
`decorate()` returns `<CollapsibleNodeComponent>` which handles:
- Toggle expand/collapse
- Nested Lexical editors for file content (blur-only sync)
- Recursive `ChildSectionRenderer` for folder children
- Content change propagation with offset recalculation (`applyContentChange()`)

**Nested editor sync strategy (blur-only):**
1. Keystrokes update a `contentRef` (no re-render, no cursor jumps)
2. On blur: `parentEditor.update()` writes `contentRef.current` to the node's `__content`
3. Before collapsing: force-flush current content (safety net)

### MessageBadgeNode (`message-badge-node.tsx`)

**Type:** `DecoratorNode` (block-level despite being a DecoratorNode) — turn delimiter between user and assistant messages.

**Properties:**
- `__role: MessageRole` — `"user"` or `"assistant"`
- `__messageId: string` — format `"{replica_id}-{value}"` (e.g., `"0-3"`)

`getTextContent()` returns `""` — badges contribute no text to the document. They only contribute positional metadata (the `start` offset at which they appear in the text stream).

Clicking toggles role between user/assistant. Shows spinner during streaming for the active assistant message.

## Plugins

All mounted in `app/src/editor/plugins/plugins.tsx`. Order matters for some transforms.

### CodeBlockFencePlugin (`markdown-highlight-plugin/code-block-fence-plugin.tsx`)

Detects when a `ParagraphNode` contains exactly ` ``` ` (closing fence). Looks backward through siblings for a matching opening fence (```` ```language ````). Wraps the range in a `CodeBlockNode`.

Also validates existing `CodeBlockNode`s — unwraps them if fence lines are broken.

**Transform target:** `ParagraphNode`, `CodeBlockNode`

### CodeHighlightPlugin (`markdown-highlight-plugin/code-highlight-plugin.tsx`)

Transforms `ParagraphNode`s inside `CodeBlockNode`s into `CodeHighlightNode` tokens using Prism.js. Skips first/last children (fence lines). Uses diffing (`getDiffRange`) to minimize DOM mutations.

**Supported languages:** typescript, javascript, markdown, json, css, python, bash. Extension mapping in `EXTENSION_TO_LANG`.

**Transform target:** `ParagraphNode` (only when parent is `CodeBlockNode`)

### MarkdownHighlightPlugin (`markdown-highlight-plugin/markdown-highlight-plugin.tsx`)

Live markdown syntax coloring for plain text (outside code blocks). Applies styles/formats via `TextNode` transforms.

**Patterns detected:**
- `# Heading` → fuchsia-300 + bold (line-level)
- `- list item` → orange-500 (line start only)
- `` `inline code` `` → green-500
- `**bold**` → bold format

**Transform target:** `TextNode`

### ShortcutsPlugin (`shortcuts-plugin/shortcuts-plugin.tsx`)

Keyboard shortcut handler. Registers on `KEY_ENTER_COMMAND` and `KEY_ESCAPE_COMMAND`.

| Shortcut | Action | Guard |
|----------|--------|-------|
| `Cmd/Ctrl + Enter` | Send message (promote draft if needed, then `sendMessage()`) | Blocked during streaming |
| `Shift + Enter` | Insert MessageBadgeNode after current block | Blocked during streaming |
| `Esc` | Cancel active stream | Only during streaming |

Shortcut detection in `app/src/editor/commands/shortcuts.ts`. Platform-aware via `IS_APPLE` (Cmd on Mac, Ctrl elsewhere).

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
                                    │
                                    └── Call only changed callbacks via refs
```

**`extractFromEditorState(currentMessages: MessageMetadata[])`** — Pure function. Traverses the Lexical tree inside a `state.read()` callback, builds flat text + absolute-offset sections + updated messages. Takes `currentMessages` as parameter for message offset reconstruction. Returns `{ newText, newSections, updatedMessages }`.

**Helper functions** (module-level, used by `extractFromEditorState`):
- `parseMessageId(msgId)` — splits `"replica_id-value"` string into `{ replica_id, value }`
- `extractCollapsibleNode(node, runningOffset)` — extracts text, offset, and sections from a `CollapsibleNode` (including recursive `ChildSection` traversal)
- `processNodeRecursive(node, runningOffset)` — dispatches to the correct handler per node type (`CollapsibleNode`, `ParagraphNode`, `TextNode`, fallback)

**Ref-based callback pattern:**

All callbacks and volatile values are stored in refs. The `useEffect` depends only on `[editor]` — a stable reference that never changes during the component's lifetime. This prevents re-registration of the update listener when downstream state changes, which previously caused debounce timers to be lost mid-cycle.

| Ref | Source | Purpose |
|-----|--------|---------|
| `onChatUpdateRef` | `onChatUpdate` from `useChatEditor()` | Text change callback |
| `onCollapsibleBlocksChangeRef` | `onCollapsibleBlocksChange` from `useChatEditor()` | Blocks change callback |
| `onMessagesChangeRef` | `onMessagesChange` from `useChatEditor()` | Messages change callback |
| `messagesRef` | `messages` from `useChatEditor()` | Current messages for offset reconstruction |
| `lastSyncedText` | Internal | Last synced text string (dedup) |
| `lastSyncedBlocksJson` | Internal | Last synced blocks JSON (dedup) |
| `lastSyncedMessagesJson` | Internal | Last synced messages JSON (dedup) |

**Internal dedup:** The plugin compares extracted data against its own JSON-stringified refs before calling callbacks. This makes the plugin self-sufficient — it does not depend on downstream state (e.g., `chatStore.collapsible_blocks`) for equality checks. Only changed data triggers callbacks.

**Idle scheduling with cancellation:** `scheduleExtraction()` uses `requestIdleCallback` when available (with a 2s timeout fallback). If a new Lexical update arrives before the idle callback fires, `cancelPendingIdle()` cancels it. This prevents stale extractions from running when fresher state is available.

**Cleanup:** On unmount, the effect unregisters the Lexical listener, clears the debounce timeout, and cancels any pending idle callback.

**Consumed from `ChatEditorProvider`:** `onChatUpdate`, `onCollapsibleBlocksChange`, `onMessagesChange`, `messages`. Does NOT consume `collapsibleBlocks` — dedup is internal.

## Providers

### ChatEditorProvider (`providers/chat-editor-provider.tsx`)

Editor-scoped React context. Wraps all plugins. Provides:
- `chat: BaseChat` — current chat object
- `messages: MessageMetadata[]` — from `chat.messages`
- `collapsibleBlocks: CollapsibleBlockSection[]` — from `chat.collapsible_blocks`
- `onChatUpdate`, `onCollapsibleBlocksChange`, `onMessagesChange` — callbacks to parent
- `worktree?: string` — from chat

Consumed by: `SyncCollapsibleBlocksPlugin` (callbacks + messages only, not `collapsibleBlocks`), `StreamingPlugin`, `SlashCommandPlugin`.

### SharedHistoryContent (`providers/shared-history-content.tsx`)

Provides a shared `HistoryState` for `HistoryPlugin` (undo/redo). Created once per editor mount via `createEmptyHistoryState()`.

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

3. splitZonesAtMessages(zones, messages)
   Split TextZones at message.start positions
   NodeZones are atomic (never split)

4. mergeIntoTimeline(zones, messages)
   Interleave zones + messages sorted by position
   Messages before content at same position (they're headers)

5. reconstructDocument(root, text, timeline)
   For each timeline item:
   ├── message → append MessageBadgeNode to root
   ├── node zone → build CollapsibleNode, append to current paragraph (inline)
   └── text zone → split by \n, create ParagraphNodes
   Always ensures trailing ParagraphNode for cursor placement
```

**CollapsibleNode construction from SectionNode:**
`buildCollapsibleNodeFromSectionNode()` extracts content substring and converts children's absolute offsets → relative offsets via `child.range.start - parentAbsStart`.

### icon-mapper.tsx

`getIconComponent(iconName: string, size?: number): ReactNode`

Direct lookup into `lucide-react` by PascalCase name. Falls back to `File` icon if not found. No normalization — icon name MUST be exact PascalCase.

### environment.ts / can-use-dom.ts

`IS_APPLE: boolean` — detects macOS/iOS for keyboard shortcut mapping (Cmd vs Ctrl). SSR-safe via `CAN_USE_DOM` guard.

## Data Flow Diagrams

### Editor ↔ DB Sync (with Chat component intermediary)

The sync plugin's callbacks pass through the `Chat` component before reaching the store. The `Chat` component batches all three callback types into a single accumulated update with adaptive debounce.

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
    Note over Chat: Accumulate in pendingUpdatesRef
    Note over Chat: Single timer: 50ms (draft) / 500ms (saved)
    Chat->>CS: updateCurrentChat({text, collapsible_blocks, messages})
    CS->>CS: Optimistic local update
    CS->>IPC: database.updateChat(id, updates)
    IPC->>DB: Mutex-locked write
```

**Pipeline details:**
- **Sync plugin** (300ms debounce + idle scheduling + internal JSON dedup): extracts text, blocks, messages from Lexical tree. Only calls callbacks when data actually changed.
- **Chat component** (batching): accumulates all three callback results into `pendingUpdatesRef`. Single flush timer — 50ms for drafts (fast promotion), 500ms for saved chats (reduced DB writes). Flush on unmount prevents data loss.
- **Result:** 1 `updateCurrentChat()` call per debounce window instead of 2-3 separate calls.

### Streaming Flow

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
- **CollapsibleNode is always inline:** `isInline(): true`. Lives inside ParagraphNodes. Switches from `inline-flex` to `block` display via CSS when expanded (`.is-expanded`).
- **Content zones are never split at node boundaries:** In `splitZonesAtMessages()`, `NodeZone`s pass through unchanged. Only `TextZone`s get split at message positions. This ensures CollapsibleNodes are always atomic during reconstruction.
- **Sync plugin is debounced and idle-scheduled:** Extraction runs after 300ms of calm via `requestIdleCallback` (2s timeout fallback). Callbacks and volatile values are stored in refs so the `useEffect` depends only on `[editor]` — never re-registers. Internal JSON-stringified dedup prevents redundant callback invocations.
- **Sync plugin callbacks are batched by the Chat component:** The `Chat` component (`app/src/components/chat/chat.tsx`) accumulates all three sync callbacks (text, blocks, messages) into a single `pendingUpdatesRef` and flushes with one `updateCurrentChat()` call. Debounce: 50ms for drafts (fast promotion), 500ms for saved chats (reduced DB writes). Flush on unmount prevents data loss during navigation.
- **Transient states are never persisted:** `CollapsibleNode` forces `status: 'ready'` in `exportJSON()` and ignores stored status in `importJSON()`. Nodes must never be saved in `loading` or `streaming` states.

## Current State & Gotchas

- **MessageBadgeNode ID generation is fragile.** `ShortcutsPlugin` scans root children for badges and `StreamingPlugin` uses `messages.reduce()` — two different ID generation paths. They could diverge if messages are manipulated outside these paths. The `"0-{n}"` format with `replica_id=0` suggests a CRDT-like ID scheme that isn't fully utilized yet.
- **Streaming plugin uses `requestAnimationFrame` batching.** Under heavy token throughput, the `useEffect` on `assistantResponse` fires per chunk but only the latest rAF callback executes. This is intentional for performance but means individual chunks may be merged.
- **`endStreaming` adds +2 to message ID** (assistant gets +1, next user gets +2). This logic is fragile if the message array hasn't been updated by the time `endStreaming` reads it.
- **MarkdownHighlightPlugin can fight with CodeHighlightPlugin** if a `TextNode` somehow ends up inside a `CodeBlockNode` without being converted to `CodeHighlightNode` first. The `code-highlight` type guard prevents this in practice.
- **Collapsible folder content editing** (`applyContentChange` in `collapsible-node-component.tsx`) recalculates offsets by splicing the root content string and shifting sibling sections. This is correct but O(n) per edit on the section count. Deep folder hierarchies with many siblings could be slow (unlikely in practice).
- **Sync plugin internal dedup uses `JSON.stringify`.** For documents with many large collapsible nodes, stringifying the full sections array on every extraction could be noticeable. Mitigated by the 300ms debounce — extraction runs at most ~3 times per second during continuous typing.
- **`requestIdleCallback` fallback is synchronous.** On environments without `requestIdleCallback`, `scheduleExtraction()` calls the extraction function synchronously inside the debounce timeout. This means the extraction still blocks the main thread briefly, but the 300ms debounce limits frequency.