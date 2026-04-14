# Commands Module

**Path:** `app/src/commands/` (frontend) + `app/src/ipc/handlers/commands-registry.ts` & `command-executor.ts` (backend)

Slash command system. Users type `/` in the editor to trigger a two-phase typeahead menu. Phase 1: select a command. Phase 2: interact with the command's inline dropdown (search files, fill form, confirm action). Commands insert content into the editor as `CollapsibleNode`s.

Two kinds of commands: **Core** (built-in TypeScript) and **Custom** (user scripts in `commands/` folder at project root, driven by `manifest.json`). Both use the same `DropdownComponent` pattern for their inline UI.

## Boundaries

**Owns:**
- Command registry (loading, caching, merging core + custom)
- Command type definitions (`Command`, `CommandDropdownProps`, `CommandContext`)
- Core command implementations (`/file`, `/tree`) with their dropdown components and data handlers
- Custom command factory and inline dropdown
- `CommandsProvider` (React context providing `createContext` factory)
- Shared command UI components (`app/src/components/commands/`)
- Backend: filesystem discovery of custom commands, child process execution

**Does NOT own:**
- The `/` typeahead trigger and two-phase rendering — owned by `app/src/editor/plugins/slash-command-plugin/slash-command-plugin.tsx`
- Node insertion into the editor — commands call `$createCollapsibleNode()` from `app/src/editor/nodes/collapsible-node.tsx`
- Chat context (worktree, fileExclusions) — provided by `ChatEditorProvider` in the editor module

## Architecture Overview

The system operates in two phases within a single `LexicalTypeaheadMenuPlugin` instance:

```
Phase 1: Command Selection
  User types "/" → typeahead shows command list → user selects one
  Command has DropdownComponent → insert space, transition to Phase 2
  Command has execute() only  → remove trigger text, call execute(), close menu

Phase 2: Command Interaction
  Trigger text becomes "/command query" → typeahead detects active command
  → renders DropdownComponent inline → user interacts (search, form, confirm)
  → DropdownComponent calls onSubmit(insertFn) → plugin removes trigger text
  → executes insertFn → closes menu → CollapsibleNode appears
```

```
  Editor (SlashCommandPlugin)
       │
       │ Phase 1: User types "/" → selects command
       │
       ├─ Command has DropdownComponent?
       │    YES → node.setTextContent("/command ") → Phase 2
       │    NO  → command.execute(context) → done
       │
       │ Phase 2: Typeahead renders DropdownComponent
       ▼
  DropdownComponent receives { query, editor, worktree, fileExclusions, onSubmit }
       │
       │ User interacts (search, fill form, press Enter)
       ▼
  onSubmit(insertFn)
       │
       ▼
  Plugin: remove trigger text → execute insertFn → close menu
       │
       ▼
  CollapsibleNode inserted at selection
```

## Internal Structure

```
app/src/commands/
├── types.ts                     → Command, CommandDropdownProps, CommandContext
├── commands-provider.tsx        → React context: createContext factory
├── commands-registry.ts         → Registry loader (core + custom), caching
├── core-commands.ts             → Array of all core Command objects
├── core/
│   ├── file/
│   │   ├── index.tsx            → fileCommand definition (DropdownComponent: FileDropdown)
│   │   ├── file-dropdown.tsx    → Inline dropdown: file search, keyboard nav, selection
│   │   ├── handler.ts           → prepareFileInsert(), flattenFileTree(), folder assembly
│   │   └── search.ts            → filterFiles(), getTopLevelItems()
│   └── tree/
│       ├── index.tsx            → treeCommand definition (DropdownComponent: TreeDropdown)
│       ├── tree-dropdown.tsx    → Inline dropdown: worktree display, Enter to insert
│       └── handler.ts           → prepareTreeInsert()
└── custom/
    ├── index.tsx                → createCustomCommand() factory (closure over manifest)
    └── custom-dropdown.tsx      → Inline dropdown: dynamic form from manifest.inputs

app/src/components/commands/
├── command-item.tsx             → Reusable list item (icon, label, description, selection state)
├── command-list.tsx             → List wrapper (loading, empty, scrollable)
├── command-menu.tsx             → Outer container (border, shadow, bg-card)
└── highlight-match.tsx          → Bold-matching utility for search results

commands/                        → Project root, NOT in app/src/
└── crawl/                       → Example custom command
    ├── manifest.json
    ├── crawl.py
    └── requirements.txt

app/src/ipc/handlers/
├── commands-registry.ts         → Backend: filesystem discovery, manifest loading
└── command-executor.ts          → Backend: child_process spawning
```

## Types

Defined in `app/src/commands/types.ts`:

```ts
interface CommandDropdownProps {
    query: string;              // Text after "/command " — e.g. "src/com" for "/file src/com"
    editor: LexicalEditor;
    worktree?: string;
    fileExclusions: string[];
    onSubmit: (insertFn: () => void) => void;
    // insertFn: called AFTER trigger text removal
    // Must do: editor.update(() => { selection.insertNodes([...]) })
}

interface CommandContext {
    editor: LexicalEditor;
    worktree: string | undefined;
    fileExclusions: string[];
    anchorRect: DOMRect | null;
}

interface Command {
    type: 'core' | 'custom';
    name: string;
    description: string;
    icon: string;                                    // Lucide PascalCase
    DropdownComponent?: React.FC<CommandDropdownProps>;
    execute?: (context: CommandContext) => Promise<void> | void;
    // At least one of DropdownComponent or execute must be present
}
```

Defined in `app/src/types/TCommand.ts`:

```ts
interface CommandManifest {
    name: string;
    description: string;
    icon: string;
    executable: string;          // e.g., "python3 crawl.py"
    inputs: CommandInput[];
}

interface CommandInput {
    key: string;
    label: string;
    type: 'text' | 'select' | 'checkbox';
    required?: boolean;
    default?: string;
    options?: string[];          // For 'select' type only
}

interface RegisteredCommand {
    type: 'core' | 'custom';
    name: string;
    description: string;
    icon: string;
    manifest?: CommandManifest;  // Only for custom commands
}
```

## CommandsProvider (`app/src/commands/commands-provider.tsx`)

React context providing a single `createContext` factory. Mounted inside the editor plugin tree: `EditorPlugins → CommandsProvider → SlashCommandPlugin`.

```ts
interface CommandsContextType {
    createContext: (
        editor: LexicalEditor,
        worktree: string | undefined,
        fileExclusions: string[],
        anchorRect: DOMRect | null
    ) => CommandContext;
}
```

The factory builds a `CommandContext` from the current editor and chat data. Used by `SlashCommandPlugin` when a command with `execute()` is selected. Commands with `DropdownComponent` receive their props directly from the plugin and do not use this factory.

## Registry System

Two-tier registry: backend discovers custom commands from filesystem, frontend merges them with core commands.

### Backend Registry (`app/src/ipc/handlers/commands-registry.ts`)

- **Scans** `commands/` folder at project root
- **For each subfolder:** reads `manifest.json`, validates `name` + `executable` exist, validates folder name === `manifest.name`
- **Returns** `RegisteredCommand[]` (custom commands only, `type: 'custom'`)
- **IPC channel:** `commands:getRegistry` → returns cached `RegisteredCommand[]`

### Frontend Registry (`app/src/commands/commands-registry.ts`)

- **`loadCommandsRegistry()`** — called once by `SlashCommandPlugin` on mount
- **Merges:** `CORE_COMMANDS` (from `core-commands.ts`) + custom commands from IPC
- **Custom conversion:** each `RegisteredCommand` with a manifest is passed through `createCustomCommand(manifest)` from `app/src/commands/custom/index.tsx`
- **Cached** in module-level `registryCache`. Call `clearRegistryCache()` to force reload.

```
Frontend loadCommandsRegistry()
    │
    ├── 1. Spread CORE_COMMANDS
    │       └── app/src/commands/core-commands.ts
    │           ├── fileCommand  (from core/file/index.tsx)
    │           └── treeCommand  (from core/tree/index.tsx)
    │
    ├── 2. IPC: window.electronAPI.commands.getRegistry()
    │       └── Returns RegisteredCommand[] (custom only)
    │
    ├── 3. Filter type === 'custom', map through createCustomCommand(manifest)
    │       └── app/src/commands/custom/index.tsx
    │
    └── 4. Cache and return Command[]
```

## Core Commands

### `/file` — Insert file or folder

**Files:** `app/src/commands/core/file/`

**Flow:**

```
1. Phase 1: User selects "file" from command list
   └── SlashCommandPlugin: node.setTextContent("/file ") → Phase 2

2. Phase 2: FileDropdown renders inline
   ├── useEffect: IPC readFileTree(worktree, fileExclusions) → setTree()
   ├── useMemo: getTopLevelItems(tree) → topLevel (shown when query is empty)
   ├── useMemo: flattenFileTree(tree) → flatFiles (searched when query is present)
   ├── useMemo: filterFiles(flatFiles, query) → filtered list
   ├── Keyboard: ArrowUp/Down (navigate), Enter (select) via KEY_DOWN_COMMAND
   └── On select → handleSelect(item)

3. handleSelect(item)                                    [file-dropdown.tsx]
   ├── prepareFileInsert(item, worktree)                 [handler.ts]
   │   ├── FILE: IPC readFileContent → fenced markdown
   │   │   returns PreparedInsert { icon, label, metadata, content, childSections }
   │   └── FOLDER: collectFolderContents() → buildFolderResult()
   │       returns PreparedInsert { icon, label, metadata, content, childSections }
   │
   └── onSubmit(() => {
         editor.update(() => {
           selection.insertNodes([$createCollapsibleNode(
             prepared.icon, prepared.label, prepared.metadata,
             prepared.content, true, prepared.childSections
           )])
         })
       })
```

**Progressive loading UX:** When query is empty, only top-level tree items are shown. When the user types, the full flattened tree is searched. Avoids overwhelming the user with hundreds of files on open.

**Handler** (`app/src/commands/core/file/handler.ts`):

```ts
interface PreparedInsert {
    icon: string;           // 'File' or 'Folder'
    label: string;          // 'file' or 'folder'
    metadata: string;       // relative path, or "path (N files)" for folders
    content: string;        // fenced markdown content
    childSections: ChildSection[];
}

prepareFileInsert(item: FileTreeItem, worktree: string): Promise<PreparedInsert>
flattenFileTree(items: FileTreeItem[], basePath?: string): FileTreeItem[]
// collectFolderContents, buildFolderResult, countFiles — internal to handler
```

`prepareFileInsert` performs all IPC calls and data assembly. It contains NO editor manipulation. Fenced format: `` ```ext relative/path\ncontent\n``` ``.

**Search** (`app/src/commands/core/file/search.ts`):
- `getTopLevelItems(tree)` — maps tree root, sets `displayPath = item.name`
- `filterFiles(files, query, maxResults=200)` — regex match on `item.name` and `item.displayPath`

**Folder content:** concatenation of all children's fenced blocks separated by `\n`. `ChildSection` offsets are relative to immediate parent.

### `/tree` — Insert project structure

**Files:** `app/src/commands/core/tree/`

**Flow:**

```
1. Phase 1: User selects "tree" from command list
   └── SlashCommandPlugin: node.setTextContent("/tree ") → Phase 2

2. Phase 2: TreeDropdown renders inline
   ├── Shows worktree path + "Press Enter to insert"
   ├── Keyboard: Enter via KEY_DOWN_COMMAND → handleInsert()
   └── handleInsert()

3. handleInsert()                                        [tree-dropdown.tsx]
   ├── prepareTreeInsert(worktree, fileExclusions)       [handler.ts]
   │   ├── IPC: readTree(worktree, fileExclusions)
   │   │   └── Backend: executes `tree -I 'pattern'` via child_process
   │   └── returns PreparedTreeInsert { icon, metadata, content }
   │
   └── onSubmit(() => {
         editor.update(() => {
           selection.insertNodes([$createCollapsibleNode(
             prepared.icon, 'tree', prepared.metadata,
             prepared.content, true, []
           )])
         })
       })
```

Single-action dropdown: shows the worktree path and waits for Enter. Loading state shown during IPC call. Error handling via `toast` for `ENOENT` (tree command not installed), `EACCES` (permission denied), and generic errors.

**Handler** (`app/src/commands/core/tree/handler.ts`):

```ts
interface PreparedTreeInsert {
    icon: string;       // 'GitGraph'
    metadata: string;   // worktree absolute path
    content: string;    // ```txt {worktree}\noutput\n```
}

prepareTreeInsert(worktree: string | undefined, fileExclusions: string[]): Promise<PreparedTreeInsert>
```

## Custom Commands

Custom commands are user-defined scripts discovered from the `commands/` folder at project root. They use an inline dropdown form generated from their `manifest.json`.

### Filesystem Layout

```
commands/{name}/
├── manifest.json       → REQUIRED: command definition
├── {script}            → Executable referenced by manifest.executable
└── ...                 → Any other files the script needs
```

**Critical rule:** Folder name MUST equal `manifest.name`. Backend validation rejects mismatches.

### Manifest Schema

```json
{
    "name": "crawl",
    "description": "Download a webpage and convert it to Markdown",
    "icon": "Globe",
    "executable": "python3 crawl.py",
    "inputs": [
        { "key": "url", "label": "URL", "type": "text", "required": true },
        { "key": "depth", "label": "Crawl Depth", "type": "text", "default": "1" },
        { "key": "include-images", "label": "Include Images", "type": "checkbox", "default": "false" }
    ]
}
```

### Factory (`app/src/commands/custom/index.tsx`)

`createCustomCommand(manifest: CommandManifest): Command`

Creates a `Command` with a `DropdownComponent` that closes over the manifest:

```ts
DropdownComponent: (props: CommandDropdownProps) => (
    <CustomDropdown {...props} manifest={manifest} />
)
```

All logic lives in `CustomDropdown`. The closure captures the manifest, making each custom command self-contained.

### CustomDropdown (`app/src/commands/custom/custom-dropdown.tsx`)

Inline form generated from `manifest.inputs`. Receives `CommandDropdownProps` + `manifest` via closure.

**State:** `inputValues: Record<string, string>`, `isExecuting: boolean`, `error: string | null`

**Initialization:** defaults from `manifest.inputs.forEach(i => defaults[i.key] = i.default ?? ...)`

**Input rendering:**
- `type: 'text'` → Shadcn `<Input>` with autoFocus on first field
- `type: 'select'` → native `<select>` styled with `cn()`
- `type: 'checkbox'` → native `<input type="checkbox">`

**Keyboard** (React `onKeyDown` on container div — focus lives in HTML inputs, not the editor):
- `Escape` → `editor.focus()` (returns focus to editor; user can Escape again to close typeahead natively)
- `Ctrl+Enter` / `Cmd+Enter` → `handleExecute()`

**Execution flow:**

```
1. Validate required fields → setError if missing
2. Build CLI args: for each input with non-empty value → ["--key", "value"]
3. IPC: window.electronAPI.commands.executeCustom(name, executable, args)
4. metadata = value of first input (e.g., the URL)
5. content = ```txt {metadata}\n{output}\n```
6. onSubmit(() => { editor.update → insertNodes([$createCollapsibleNode(...)]) })
```

## Shared UI Components (`app/src/components/commands/`)

Used by `SlashCommandPlugin` (Phase 1 command list) and all `DropdownComponent`s (Phase 2).

### CommandMenu (`command-menu.tsx`)

Outer container for all typeahead rendering. All `DropdownComponent`s render inside this — they do NOT provide their own border, shadow, or background.

```
z-[100] w-[560px] overflow-hidden p-1
bg-card rounded-md font-mono text-foreground
border border-border shadow-lg
```

### CommandList (`command-list.tsx`)

Wrapper managing three states: `isLoading` (spinner + message), `isEmpty` (empty message), default (scrollable `div` with `maxHeight` and `overflow-y-auto`). Uses native scroll for reliable dynamic height calculation.

### CommandItem (`command-item.tsx`)

Reusable list item with `forwardRef`. Props: `icon`, `label`, `description`, `isSelected`, `onClick`, `onMouseEnter`. Selected state: `bg-blue-600/80 text-white`. Unselected: `hover:bg-accent`. Description right-aligned and truncated.

### highlightMatch (`highlight-match.tsx`)

`highlightMatch(text: string, query: string): React.ReactNode`

Splits text on regex-captured query match. Matched segments wrapped in `<span className="font-semibold">`. Falls back to plain text on regex error or empty query.

## Bridge: Editor ↔ Commands

The `SlashCommandPlugin` (`app/src/editor/plugins/slash-command-plugin/slash-command-plugin.tsx`) is the bridge. It lives in the editor module but consumes the commands module.

### Two-Phase Typeahead

**Phase 1 — Command list:**

```
1. useCommandTriggerMatch() detects "/" trigger via regex
2. options = registry.map(cmd → ComponentPickerOption)
3. Filtered by queryString (regex on title + keywords)
4. menuRenderFn renders: CommandMenu > CommandList > CommandItem[]
5. User selects → onSelectOption()
```

**Phase 2 — Command dropdown:**

```
1. onSelectOption() detects command.DropdownComponent
2. node.setTextContent("/command ") + selectEnd()
3. Typeahead re-triggers → useCommandTriggerMatch() matches "/command query"
4. activeCommand detected from queryString prefix
5. options = [single ComponentPickerOption with optionType: 'dropdown']
6. menuRenderFn renders: CommandMenu > <DropdownComponent query={subQuery} ... />
7. User interacts → DropdownComponent calls onSubmit(insertFn)
8. onSubmit stores insertFn in submitCallbackRef, calls selectOptionAndCleanUp(dummy option)
9. onSelectOption() handles dummy → nodeToRemove.remove(), insertFn(), closeMenu()
```

### Custom Trigger Matcher (`useCommandTriggerMatch`)

Builds a regex dynamically from `dropdownCommandNames` (names of commands with `DropdownComponent`). Allows spaces after those commands — enabling `/file src/com` as a single trigger string. Other commands match only non-space sequences.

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

## IPC Boundary

| Channel | Handler | Purpose |
|---------|---------|---------|
| `commands:getRegistry` | `commands-registry.ts` | Returns cached `RegisteredCommand[]` |
| `commands:execute` | `command-executor.ts` | Raw execution |
| `commands:executeCustom` | Resolves CWD via registry, then `executeCommand()` | Custom command execution with auto CWD |
| `file:read` | `system.ts → readFileContent()` | `/file` single file content |
| `file:readFileTree` | `system.ts → readFileTree()` | `/file` tree loading in `FileDropdown` |
| `file:readTree` | `system.ts → readTree()` | `/tree` shell output in `TreeDropdown` |

## Adding a New Command

### Core Command with Dropdown

1. Create `app/src/commands/core/{name}/`
2. Create `handler.ts` with a `prepare*Insert()` returning a data object — no editor manipulation
3. Create `{name}-dropdown.tsx` implementing `React.FC<CommandDropdownProps>`:
   - Manage own state (loading, data, selection, error)
   - Handle keyboard via `editor.registerCommand(KEY_DOWN_COMMAND, ..., COMMAND_PRIORITY_HIGH)`
   - On action: call `prepare*Insert()`, then `onSubmit(() => { editor.update → insertNodes })`
4. Create `index.tsx`:
```ts
export const myCommand: Command = {
    type: 'core',
    name: 'mycommand',
    description: 'Does something useful',
    icon: 'Terminal',          // Lucide PascalCase
    DropdownComponent: MyDropdown,
};
```
5. Register in `app/src/commands/core-commands.ts`

### Core Command with Immediate Execution

```ts
export const myCommand: Command = {
    type: 'core',
    name: 'mycommand',
    description: 'Does something useful',
    icon: 'Terminal',
    execute: async (context: CommandContext) => {
        // context.editor, context.worktree, context.fileExclusions, context.anchorRect
    },
};
```

Register in `app/src/commands/core-commands.ts`.

### New Custom Command

1. Create `commands/{name}/` at project root (folder name MUST equal `manifest.name`)
2. Create `manifest.json` following the schema above
3. Create the executable script — reads inputs as `--key value` CLI args, writes output to stdout, errors to stderr, exit 0 = success
4. No frontend changes needed — auto-discovered on app startup

## Conventions

- **All commands insert `CollapsibleNode`s.** Every command wraps output in `$createCollapsibleNode()` with appropriate icon/label/metadata. No raw text insertion. See `docs/NODES.md` for the internal mechanics of this node.
- **Fenced markdown for content.** Always `` ```ext metadata\ncontent\n``` ``. Universal wrapper for all command output.
- **Node insertion pattern:** Always `editor.update(() => { const sel = $getSelection(); if (!$isRangeSelection(sel)) return; sel.insertNodes([...]); })`.
- **Separation of data and insertion.** Handlers return plain data objects (`PreparedInsert`, `PreparedTreeInsert`). The `insertFn` passed to `onSubmit` does Lexical manipulation. IPC calls and `editor.update()` are never mixed.
- **`DropdownComponent`s own their state.** Loading, filtering, selection, error — all managed locally inside the component.
- **Keyboard handlers at `COMMAND_PRIORITY_HIGH`.** `DropdownComponent`s that intercept ArrowUp/Down/Enter register at high priority to prevent the typeahead from consuming these events.
- **`DropdownComponent`s render inside `CommandMenu`.** They do not provide their own border, shadow, or background.
- **Custom command CWD resolved server-side.** Via `resolveCustomCommandCwd()` in `commands-registry.ts`. Frontend never builds filesystem paths.
- **Custom command metadata from first input.** The first input's value is used as the `metadata` field of the CollapsibleNode header.
- **Icon names always Lucide PascalCase.** Resolved by `app/src/editor/utils/icon-mapper.tsx`. Invalid names fall back to `File`.
- **Error display:** All command execution errors use `toast` from `sonner`. `CustomDropdown` only displays synchronous validation errors (e.g., missing required fields) inline before submission.

## Current State & Gotchas

- **Registry cached once per session.** Adding a custom command to `commands/` requires app restart. `clearRegistryCache()` exists but is not wired to any UI.
- **`commands:executeCustom` uses `shell: true`.** The `executable` field and input values from `manifest.json` are passed to a shell without sanitization. This is a local desktop app but inputs are user-controlled strings.
- **`crawl` depth param is declared but not implemented** in `crawl.py`. Reserved for future use.
- **`FileDropdown` loads the entire file tree on mount.** For very large worktrees, the IPC call could be slow. The `filterFiles` cap at 200 results mitigates rendering cost but not the initial load.
- **Dummy option pattern is required by `LexicalTypeaheadMenuPlugin`.** `onSelectOption` only fires when an option is selected. `onSubmit` bridges `DropdownComponent` completion to the typeahead selection flow by programmatically triggering selection of this dummy option.
- **`CustomDropdown` focus leaves the editor.** When the user clicks into form inputs, the editor loses focus but the typeahead stays open because the trigger text still exists. `Escape` in the form calls `editor.focus()` to return focus; a second `Escape` closes the typeahead natively.
- **`FileTreeItem` imported from two paths.** `@/types/TFileTree` (commands module) and a path inside the slash command plugin options. Should be unified.