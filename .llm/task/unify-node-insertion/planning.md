
# Planning: Slash Command Architecture Refactor

## 1. Situation & Analysis
**Current State:**
- We have a `/file` command implemented via `FileContentNode`.
- `FileContentNode` and `FolderContentNode` duplicate ~80% of UI logic (collapsible headers, chevrons).
- Insertion logic manually constructs Markdown backticks in `file-command.tsx`.
- Adding a new command (e.g., `/tree`) requires creating a new Node class, updating the Sync plugin, and duplicating UI logic.

**The Goal:**
- Unify output nodes into a generic `SlashCommandOutputNode` (or base class) that handles UI and state.
- Standardize the output format: ` ```type metadata`.
- Refactor the plugin system to a registry-based approach.
- Implement `/tree` using this new architecture to prove extensibility.

## 2. Architecture Decisions

### 2.1 The Core Invariant
All slash command outputs (File, Tree, Diff, etc.) will follow this structure in the editor:
````markdown
[Collapsible Header: Icon + Label]
```type metadata
<content>
```
````

### 2.2 The New Node: `SlashCommandOutputNode`
Instead of distinct classes for every output type, we will use a single parameterized node for leaf outputs.
*Note: `FolderContentNode` remains separate as it is a **container** node, but will share UI styles.*

**Properties:**
- `__type`: string (e.g., 'file', 'tree')
- `__metadata`: string (the argument after the type, e.g., path)
- `__collapsed`: boolean

### 2.3 Registry Pattern
We will move away from hardcoded options in the plugin to a registry:
`plugins/slash-command/options/index.ts` exporting a list of `SlashCommandOption`.

## 3. Execution Roadmap

### Step 1: Create Shared UI Utilities
Extract the DOM creation logic for the collapsible header (currently duplicated in file/folder nodes) into a utility.
- **File:** `app/src/components/editor/utils/node-ui.ts` (New)
- **Function:** `createCollapsibleHeader({ icon, label, onToggle, collapsed })`

### Step 2: Implement `SlashCommandOutputNode`
Create the generic node that will replace `FileContentNode` and power `/tree`.
- **File:** `app/src/components/editor/nodes/slash-command-output-node.tsx`
- **Logic:**
    - Extends `ElementNode`.
    - Uses shared UI utility for `createDOM`.
    - `exportJSON`/`importJSON` handles generic `metadata`.

### Step 3: Migration
- Register `SlashCommandOutputNode` in `nodes/index.ts`.
- Update `FileContentNode` to be an alias or subclass of the new node (or migrate existing logic to use the new node type for files too).
- Ensure our new system work by testing our FileNode before continuing

### Step 4: Refactor Sync Plugin
Update `sync-slash-commands-plugin.tsx` to be generic.
- Remove `processFileNode`.
- Add `processOutputNode` that reads the first line regex: `/^```(\S+)\s+(.+)$/`.
- Map the captured group 1 to `type` and group 2 to `metadata`.

### Step 5: Implement `/tree` Command
- **Backend:** Add `runTreeCommand(path)` to Electron `system` API.
- **Frontend:** Create `tree-option.tsx`.
- **Insertion Logic:**
    - Do **not** manually build paragraphs.
    - Create a helper `insertSlashCommandOutput(editor, type, metadata, content)` that handles the backtick wrapping automatically.


## 4. Key Implementation Details

### 4.1 The Generic Node (`slash-command-output-node.tsx`)
```typescript
export class SlashCommandOutputNode extends ElementNode {
  __type: string;     // 'file', 'tree', 'diff'
  __label: string;    // Display name
  __metadata: string; // serialized in markdown header
  __collapsed: boolean;

  // ... constructor, clone ...

  createDOM(config: EditorConfig, editor: LexicalEditor): HTMLElement {
    // Use shared utility to create standard collapsible UI
    return createSlashCommandHeader({
       icon: getIconForType(this.__type),
       label: this.__label,
       collapsed: this.__collapsed,
       onToggle: () => editor.update(() => { this.getWritable().__collapsed = !this.__collapsed })
    });
  }
  
  // Crucial: Standardize serialization
  exportJSON() {
     return {
       type: 'slash-command-output',
       outputType: this.__type,
       metadata: this.__metadata,
       // ...
     }
  }
}
```

### 4.2 The Registry Interface (`options/index.ts`)
```typescript
export interface SlashCommandOption {
  key: string;
  title: string;
  keywords: string[];
  icon: LucideIcon;
  execute: (editor: LexicalEditor, context: SlashCommandContext) => Promise<void>;
}
```

### 4.3 The Sync Logic (`sync-slash-commands-plugin.tsx`)
```typescript
// Replaces processFileNode
function processOutputNode(node: LexicalNode): SectionData | null {
  // 1. Get text content
  // 2. Parse first line: ```{type} {metadata}
  // 3. Return generic section data
}
```

## 5. References & Files

**Files to Create:**
- `app/src/components/editor/nodes/slash-command-output-node.tsx`
- `app/src/components/editor/plugins/slash-command-plugin/options/tree-option.tsx`
- `app/src/components/editor/utils/node-ui.ts`

**Files to Modify:**
- `app/src/components/editor/nodes/index.ts` (Register new node)
- `app/src/components/editor/plugins/slash-command-plugin/slash-command-plugin.tsx` (Use registry)
- `app/src/components/editor/plugins/sync-slash-sections-plugin/sync-slash-commands-plugin.tsx` (Generic parsing)
- `app/src/components/editor/nodes/folder-node.tsx` (Update to use shared UI utils)

**Electron API:**
- Needs `system.runTreeCommand(path)` exposed in preload.