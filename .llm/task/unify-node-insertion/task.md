# Task Definition: Slash Command Architecture Refactor

## Overview

This task focuses on refactoring the slash command feature in the LLM Panel Editor to establish a clean, extensible, and DRY (Don't Repeat Yourself) architecture. The goal is to create a foundation that enables rapid development of new slash command options while maintaining consistency in behavior and UI.

---

## 1. The Current State

### 1.1 Architecture Overview

The editor uses Lexical with a "text is truth" philosophy. The entire conversation is stored as a plain text string, with metadata (byte offsets) pointing to special regions. Slash commands insert content into the chat, and this content is **always wrapped in markdown code fences** (triple backticks).

**Key Files:**
- `llm-panel/app/src/components/editor/nodes/file-node.tsx` — The `FileContentNode`
- `llm-panel/app/src/components/editor/nodes/folder-node.tsx` — The `FolderContentNode`
- `llm-panel/app/src/components/editor/plugins/slash-command-plugin/slash-command-plugin.tsx` — Main plugin
- `llm-panel/app/src/components/editor/plugins/slash-command-plugin/options/file-command.tsx` — File picker implementation
- `llm-panel/app/src/components/editor/plugins/sync-slash-sections-plugin/sync-slash-commands-plugin.tsx` — Bidirectional sync

### 1.2 Current Slash Command: `/file`

The only implemented slash command is `/file`, which allows users to:
1. Type `/file` to trigger a file picker modal
2. Select a file or folder from the worktree
3. Insert the file content(s) wrapped in backticks with syntax highlighting metadata

**Example output in raw text:**
````
```ts /path/to/file.ts
const hello = "world";
```
````

### 1.3 Current Node Implementations

#### `FileContentNode` (`file-node.tsx`)

An `ElementNode` that:
- Stores `__filePath`, `__fileName`, `__extension`, `__collapsed`
- Renders a collapsible container with:
    - A chevron toggle button (positioned absolutely at `-left-5`)
    - A collapsed placeholder showing file icon + filename
    - Content area (children paragraphs containing the actual file text)
- Handles collapse/expand via `updateDOM()`
- The backticks wrapper is **inside the node as child paragraphs** (first child = ` ```ext path`, last child = ` ``` `)

#### `FolderContentNode` (`folder-node.tsx`)

An `ElementNode` that:
- Stores `__folderPath`, `__folderName`, `__collapsed`
- Renders a collapsible container with:
    - A chevron toggle button (identical implementation to FileContentNode)
    - A folder header with icon + name + file count
    - Contains `FileContentNode` children
- Has nearly identical collapse/expand logic

### 1.4 The Sync Plugin

`SyncSlashSectionsPlugin` runs on every editor update and:
1. Iterates through all root children
2. Detects `FileContentNode` and `FolderContentNode` instances
3. Extracts text content and calculates byte offsets
4. Parses the first line of file nodes to extract extension/path: `/^```(\S+)\s+(.+)$/`
5. Emits updated `SlashCommandOutputSection[]` metadata

**Key function: `processFileNode()`** — extracts text, creates section metadata.

### 1.5 Problems with Current Architecture

1. **Code Duplication**: `FileContentNode` and `FolderContentNode` share ~80% identical UI logic:
    - Toggle button creation
    - Chevron rendering and rotation
    - Collapse state management
    - Header/placeholder patterns

2. **Tight Coupling**: The insertion logic in `file-command.tsx` manually constructs the backticks wrapper:
   ```tsx
   const startNode = $createParagraphNode();
   startNode.append($createTextNode(`\`\`\`${extension} ${filePath}`));
   fileNode.append(startNode);
   // ... content ...
   const endNode = $createParagraphNode();
   endNode.append($createTextNode('```'));
   fileNode.append(endNode);
   ```
   This pattern would need to be replicated for every new slash command.

3. **No Base Abstraction**: There's no common "output block" concept. Each new slash command would require:
    - A new node class with duplicate UI code
    - Updates to the sync plugin to handle the new node type
    - Insertion logic that manually wraps content in backticks

4. **Inconsistent Structure**: The folder node doesn't directly contain backticks—only its file children do. This creates an asymmetry in the serialization logic.

---

## 2. The WHY

### 2.1 What We Want to Do

Create a clean, composable architecture for slash commands that:
1. Defines a **base output node** handling all common UI patterns (collapsible wrapper, chevron, header)
2. Establishes a **consistent content wrapper pattern** (backticks are always present)
3. Makes adding new slash command options **trivial** for developers
4. Implements `/tree` as the second slash command to validate the architecture

### 2.2 Why We Want to Do It

**Future Extensibility**: The roadmap includes many slash commands:
- `/file` — Insert file content ✅ (exists)
- `/tree` — Insert directory tree output (new)
- `/git-diff` — Insert git diff output (future)
- `/image` — Insert image reference (future)

**All of these share the same pattern**:
1. User triggers via `/command`
2. Some action occurs (file picker, shell command, fetch, etc.)
3. **Content is inserted wrapped in backticks**
4. The content block is collapsible with a header

Without a base architecture, each new command would duplicate 200+ lines of node code.

**Team Velocity**: A clean architecture allows team members to add new slash commands without understanding the intricacies of Lexical node rendering. They should only need to:
1. Define what the command does (action)
2. Define what content it produces (output)
3. Register it with the slash command system

### 2.3 The Core Invariant

Every slash command output MUST:
- Be wrapped in markdown code fences (` ``` ... ``` `)
- Be collapsible with a chevron
- Have a header/label when collapsed
- Serialize to clean text that can be parsed back

---

## 3. The Vision

### 3.1 Base Output Node Concept

We want a **single base node** (or composable pattern) that handles:

````
┌─────────────────────────────────────────┐
│ ▶ [icon] Label                          │  ← Collapsed view
└─────────────────────────────────────────┘

┌─────────────────────────────────────────┐
│ ▼ [icon] Label                          │  ← Expanded header
├─────────────────────────────────────────┤
│ ```type metadata                        │  ← First line (wrapper start)
│ ... actual content ...                  │  ← Content lines
│ ```                                     │  ← Last line (wrapper end)
└─────────────────────────────────────────┘
````

**Properties the base node should manage:**
- `__collapsed: boolean` — visibility state
- `__label: string` — display name
- `__icon: string` — icon identifier (for rendering)
- `__type: string` — the slash command type (e.g., 'file', 'tree', 'git-diff')

**The backticks pattern is standardized:**
````
```{type} {metadata}
{content}
```
````

Examples:
- File: ` ```ts /path/to/file.ts` → type='ts', metadata='/path/to/file.ts'
- Tree: ` ```tree /project/root` → type='tree', metadata='/project/root'
- Git diff: ` ```diff HEAD~1` → type='diff', metadata='HEAD~1'

### 3.2 Desired Folder Architecture

```
src/components/editor/
├── nodes/
│   ├── slash-command/
│   │   ├── base-output-node.tsx      # The base node with shared UI logic
│   │   ├── file-output-node.tsx      # File-specific (extends or uses base)
│   │   ├── folder-output-node.tsx    # Folder-specific (container for files)
│   │   └── tree-output-node.tsx      # Tree command output
│   ├── message-badge-node.tsx
│   └── index.ts
├── plugins/
│   ├── slash-command/
│   │   ├── slash-command-plugin.tsx  # Main plugin (cleaner)
│   │   ├── options/
│   │   │   ├── index.ts              # Registry of all options
│   │   │   ├── file-option.tsx       # /file logic
│   │   │   └── tree-option.tsx       # /tree logic
│   │   └── components/
│   │       └── file-picker-modal.tsx # Moved out of option file
│   └── sync-slash-sections-plugin/
│       └── sync-slash-commands-plugin.tsx  # Updated to handle base node
```

### 3.3 Slash Command Option Interface

Each slash command option should follow a standard interface:

```typescript
interface SlashCommandOption {
  // Identification
  key: string;           // 'file', 'tree', 'git-diff'
  title: string;         // Display name in menu
  description: string;   // Help text
  keywords: string[];    // Search terms
  icon: LucideIcon;      // Menu icon
  
  // Execution
  execute: (editor: LexicalEditor, context: SlashCommandContext) => Promise<void>;
  
  // Optional: Custom UI (like file picker)
  hasModal?: boolean;
  ModalComponent?: React.ComponentType<ModalProps>;
}

interface SlashCommandContext {
  worktree: string;
  chat: BaseChat;
  queryString: string;
}
```

### 3.4 The `/tree` Command

**Purpose**: Insert the output of the `tree` command for the current worktree.

**Flow**:
1. User types `/tree`
2. System calls `window.electronAPI.system.runTreeCommand(worktree)` (or similar)
3. Output is inserted as:
   ```
   ```tree /path/to/worktree
   .
   ├── src/
   │   ├── index.ts
   │   └── utils/
   │       └── helpers.ts
   ├── package.json
   └── README.md
   ```
   ```

**No modal needed** — direct insertion after command selection.

**Electron API addition needed**:
```typescript
// In preload/main process
system.runTreeCommand(path: string): Promise<string>
```

### 3.5 Sync Plugin Adaptation

The sync plugin should be updated to:
1. Recognize the base output node type (or all output node types)
2. Parse the first line generically: ` ```{type} {metadata}`
3. Generate `SlashCommandOutputSection` with:
    - `type`: extracted from first line (e.g., 'file', 'tree', 'diff')
    - `metadata`: parsed according to type

The section type should map to the slash command type for consistency.

### 3.6 Success Criteria

1. **Adding a new slash command requires minimal code**:
    - Define the option (title, keywords, execute function)
    - Register it in the options index
    - Content is automatically wrapped and handled by base node

2. **UI consistency**:
    - All output blocks look identical (same chevron, collapse behavior, styling)
    - Only the icon and label change per type

3. **Serialization consistency**:
    - All outputs follow the ` ```type metadata` pattern
    - Sync plugin parses all types generically

4. **`/tree` works**:
    - User can type `/tree`, select it, and see tree output inserted
    - Output is collapsible
    - Output persists correctly in chat state

---

## 4. Technical Considerations

### 4.1 Node Inheritance vs Composition

**Option A: Class Inheritance**
```typescript
class BaseOutputNode extends ElementNode { /* shared logic */ }
class FileOutputNode extends BaseOutputNode { /* file-specific */ }
class TreeOutputNode extends BaseOutputNode { /* tree-specific */ }
```

**Option B: Composition/Factory**
```typescript
// Single node type, parameterized
class SlashCommandOutputNode extends ElementNode {
  __commandType: string; // 'file', 'tree', etc.
  __metadata: Record<string, unknown>;
}
```

**Recommendation**: Option B (single parameterized node) is simpler for Lexical, as each node type requires registration. Having one `SlashCommandOutputNode` that handles all output types reduces boilerplate.

### 4.2 Folder Node Complexity

The folder node is a special case—it's a **container** for multiple file nodes. We will keep `FolderContentNode` separate but have it use the same base UI utilities

### 4.3 Electron API Requirements

For `/tree` command:
```typescript
// window.electronAPI.system
runTreeCommand(worktree: string, options?: TreeOptions): Promise<string>

interface TreeOptions {
  maxDepth?: number;
  excludePatterns?: string[];
}
```

---

## 5. Out of Scope

The following are explicitly NOT part of this task:
- Implementing all future slash commands (only `/tree` as validation)
- Changing the "text is truth" architecture
- Modifying the message badge system
- Streaming integration changes
- Persistent collapse state across sessions (nice-to-have, but not required)

---

## 6. Summary

| Aspect | Current | Target |
|--------|---------|--------|
| Output nodes | `FileContentNode`, `FolderContentNode` (duplicated) | Base `SlashCommandOutputNode` + specialized variants |
| Adding a command | ~200 lines of node code + sync plugin updates | ~30 lines option definition |
| UI consistency | Manual per-node | Automatic from base |
| Backtick wrapper | Manual in insertion logic | Automatic in base node |
| Current commands | `/file` | `/file`, `/tree` |
