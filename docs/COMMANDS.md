# Commands Module

**Path:** `app/src/commands/` (frontend) + `app/src/ipc/handlers/commands-registry.ts` & `command-executor.ts` (backend)

Slash command system. Users type `/` in the editor to trigger a typeahead menu, select a command, and execute it. Commands insert content into the editor (files, folder trees, web crawl results, etc.).

Two kinds of commands: **Core** (built-in TypeScript, shipped with the app) and **Custom** (user scripts in `commands/` folder at project root, driven by `manifest.json`).

## Boundaries

**Owns:**
- Command registry (loading, caching, merging core + custom)
- Command execution lifecycle (context creation, execute, UI modals)
- Core command implementations (`/file`, `/tree`)
- Custom command factory and execution modal
- `CommandsProvider` (shared React state for modals)
- Backend: filesystem discovery of custom commands, child process execution

**Does NOT own:**
- The `/` typeahead UI trigger — owned by `app/src/editor/plugins/slash-command-plugin/slash-command-plugin.tsx` (editor module)
- Node insertion into the editor — commands call `$createCollapsibleNode()` from `app/src/editor/nodes/collapsible-node.tsx`
- Chat context (worktree, fileExclusions) — provided by `ChatEditorProvider` in the editor module

## Architecture Overview

```
  Editor (SlashCommandPlugin)
       │
       │ 1. User types "/"
       │ 2. Typeahead shows registry options
       │ 3. User selects command
       │
       ▼
  commands.createContext(editor, worktree, fileExclusions)
       │
       ▼
  command.execute(context)
       │
       ├─── Core Command ──────────────────────────────┐
       │    Direct logic: read files, build nodes,     │
       │    open file picker modal                     │
       │                                               │
       ├─── Custom Command ────────────────────────────┐
       │    Opens CommandExecutionModal                │
       │    User fills inputs → builds CLI args        │
       │    IPC: commands:executeCustom ───────────┐   │
       │                                           │   │
       │    Backend: spawn child process           │   │
       │    stdout → fenced markdown               │   │
       │    Insert CollapsibleNode                 │   │
       └───────────────────────────────────────────┘───┘
                                                        │
                                              ┌─────────┘
                                              ▼
                                   CollapsibleNode inserted
                                   into editor at selection
```

## Internal Structure

```
app/src/commands/
├── types.ts                → Command, CommandContext, CommandsHelpers
├── commands-provider.tsx   → React context: modal state, createContext factory
├── commands-registry.ts    → Registry loader (core + custom), caching
├── core-commands.ts        → Array of all core Command objects
├── core/
│   ├── file/
│   │   ├── index.tsx       → fileCommand definition + FileCommandUI
│   │   ├── handler.ts      → File/folder reading, CollapsibleNode building
│   │   └── file-picker-modal.tsx → Modal UI for file selection
│   └── tree/
│       ├── index.tsx       → treeCommand definition
│       └── handler.ts      → Tree execution via IPC
└── custom/
    ├── index.tsx           → createCustomCommand() factory
    └── command-execution-modal.tsx → Generic modal for custom command inputs

commands/                   → Project root, NOT in app/src/
└── crawl/                  → Example custom command
    ├── manifest.json       → Command definition
    ├── crawl.py            → Executable script
    └── requirements.txt    → Script dependencies

app/src/ipc/handlers/
├── commands-registry.ts    → Backend: filesystem discovery, manifest loading
└── command-executor.ts     → Backend: child_process spawning
```

## Types

Defined in `app/src/commands/types.ts`:

```ts
interface CommandContext {
    editor: LexicalEditor;
    commands: CommandsHelpers;    // modal openers/closers
    worktree: string | undefined;
    fileExclusions: string[];
}

interface Command {
    type: 'core' | 'custom';
    name: string;
    description: string;
    icon: string;                          // Lucide PascalCase
    execute: (context: CommandContext) => Promise<void> | void;
    UIComponent?: React.FC;               // Rendered by SlashCommandPlugin
}
```

Defined in `app/src/types/TCommand.ts`:

```ts
interface CommandManifest {
    name: string;           // Must match folder name
    description: string;
    icon: string;           // Lucide PascalCase
    executable: string;     // e.g., "python3 crawl.py"
    inputs: CommandInput[];
}

interface CommandInput {
    key: string;
    label: string;
    type: 'text' | 'select' | 'checkbox';
    required?: boolean;
    default?: string;
    options?: string[];     // For 'select' type only
}

interface RegisteredCommand {
    type: 'core' | 'custom';
    name: string;
    description: string;
    icon: string;
    manifest?: CommandManifest; // Only for custom commands
}
```

## Registry System

Two-tier registry: backend discovers custom commands from filesystem, frontend merges them with core commands.

### Backend Registry (`app/src/ipc/handlers/commands-registry.ts`)

- **Scans** `commands/` folder at project root (parallel to `database/`)
- **For each subfolder:** reads `manifest.json`, validates `name` + `executable` exist, validates folder name === `manifest.name`
- **Returns** `RegisteredCommand[]` (only custom commands, `type: 'custom'`)
- **Called once** at app startup via `loadCommandsRegistry()`
- **IPC channel:** `commands:getRegistry` → returns cached `RegisteredCommand[]`

### Frontend Registry (`app/src/commands/commands-registry.ts`)

- **`loadCommandsRegistry()`** — called once by `SlashCommandPlugin` on mount
- **Merges:** `CORE_COMMANDS` (from `core-commands.ts`) + custom commands from IPC
- **Custom conversion:** each `RegisteredCommand` with a manifest is passed through `createCustomCommand(manifest)` from `app/src/commands/custom/index.tsx`
- **Cached** in module-level `registryCache`. Call `clearRegistryCache()` to force reload.

```
Frontend loadCommandsRegistry()
    │
    ├── 1. Spread CORE_COMMANDS (hardcoded array)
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

## CommandsProvider (`app/src/commands/commands-provider.tsx`)

React context managing shared UI state for command modals. Mounted inside the editor plugin tree:

```
EditorPlugins → CommandsProvider → SlashCommandPlugin
```

**State managed:**

| State | Type | Purpose |
|-------|------|---------|
| `showFilePicker` | `boolean` | File picker modal visibility |
| `fileTree` | `FileTreeItem[]` | Tree data for file picker |
| `fileWorktree` | `string \| undefined` | Worktree path for file picker |
| `showCustomCommandModal` | `boolean` | Custom command modal visibility |
| `selectedManifest` | `CommandManifest \| null` | Manifest driving the custom modal |

**`createContext(editor, worktree, fileExclusions): CommandContext`** — Factory used by `SlashCommandPlugin` to build the context passed to `command.execute()`. Binds the provider's modal helpers into `context.commands`.

## Core Commands

### `/file` — Insert file or folder

**Files:** `app/src/commands/core/file/`

**Flow:**

```
1. execute(context)                          [index.tsx]
   ├── Validate worktree exists
   ├── IPC: window.electronAPI.system.readFileTree(worktree, fileExclusions)
   └── context.commands.openFilePicker({ tree, worktree })

2. FileCommandUI renders FilePickerModal     [index.tsx → file-picker-modal.tsx]
   ├── Flattens tree, filters by search query
   ├── Keyboard nav: ↑↓ Enter Esc
   └── On select → handleFileSelect()

3. handleFileSelect(editor, item, worktree, onClose)  [handler.ts]
   │
   ├── FILE:
   │   ├── IPC: readFileContent(item.path)
   │   ├── Build fenced markdown: ```ext path\ncontent\n```
   │   └── editor.update → selection.insertNodes([$createCollapsibleNode(...)])
   │       icon="File", label="file", childSections=[]
   │
   └── FOLDER:
       ├── collectFolderContents(item, worktree) — recursive async walk
       │   └── IPC: readFileContent() for each file
       ├── buildFolderResult(entries) — builds concatenated content + ChildSection[]
       │   └── Relative offsets, recursive for sub-folders
       └── editor.update → selection.insertNodes([$createCollapsibleNode(...)])
           icon="Folder", label="folder", childSections=[...hierarchy]
```

**Fenced format for files:**
```
```ext relative/path/to/file
file content here
```
```

**Folder content:** concatenation of all children's fenced blocks separated by `\n`. `ChildSection` offsets are relative to immediate parent.

### `/tree` — Insert project structure

**Files:** `app/src/commands/core/tree/`

**Flow:**

```
1. execute(context)                          [index.tsx]
   └── handleTreeCommand(editor, worktree, fileExclusions)

2. handleTreeCommand()                       [handler.ts]
   ├── Validate worktree
   ├── IPC: window.electronAPI.system.readTree(worktree, fileExclusions)
   │   └── Backend: executes `tree -I 'pattern'` via child_process
   ├── Wrap in fenced markdown: ```txt worktree\noutput\n```
   └── editor.update → selection.insertNodes([$createCollapsibleNode(...)])
       icon="GitGraph", label="tree", childSections=[]
```

No modal. Executes immediately and inserts.

## Custom Commands

Custom commands are user-defined scripts discovered from the `commands/` folder at project root. They share a single generic UI (the execution modal) and are driven entirely by their `manifest.json`.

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

All custom commands share:
- Same `execute()`: opens `CommandExecutionModal` via `context.commands.openCustomCommand(manifest)`
- Same `UIComponent`: `CommandExecutionModal` from `app/src/commands/custom/command-execution-modal.tsx`

### Execution Flow

```
1. User selects custom command from "/" menu
   └── command.execute(context) → openCustomCommand(manifest)

2. CommandExecutionModal renders               [command-execution-modal.tsx]
   ├── Generates form from manifest.inputs
   ├── Input types: text, select, checkbox
   ├── Validates required fields
   ├── Keyboard: Esc=cancel, Ctrl+Enter=execute
   └── On execute:

3. Build CLI args from form values
   ├── For each input with a non-empty value: ["--key", "value"]
   └── Example: ["--url", "https://example.com", "--depth", "1"]

4. IPC: window.electronAPI.commands.executeCustom(name, executable, args)
   │
   ▼ Backend (app/src/ipc/handlers/)
   │
   ├── commands-registry.ts → resolveCustomCommandCwd(name)
   │   └── Returns: commands/{name}/ (absolute path)
   │
   └── command-executor.ts → executeCommand(executable, args, cwd)
       ├── Parse executable: "python3 crawl.py" → command="python3", baseArgs=["crawl.py"]
       ├── spawn(command, [...baseArgs, ...args], { cwd, shell: true })
       ├── Collect stdout + stderr
       └── Resolve with stdout on exit code 0, reject with stderr otherwise

5. Back in frontend:
   ├── metadata = value of first input (e.g., the URL)
   ├── Wrap stdout: ```txt {metadata}\n{output}\n```
   └── editor.update → selection.insertNodes([$createCollapsibleNode(...)])
       icon=manifest.icon, label=manifest.name, childSections=[]
```

## IPC Boundary

Commands use three IPC channels:

| Channel | Handler | Purpose |
|---------|---------|---------|
| `commands:getRegistry` | `commands-registry.ts → getRegistry()` | Returns cached `RegisteredCommand[]` |
| `commands:execute` | `command-executor.ts → executeCommand()` | Raw execution (unused by custom commands directly) |
| `commands:executeCustom` | Resolves CWD via registry, then `executeCommand()` | Custom command execution with auto CWD |

Core commands use filesystem IPC channels from the system handler:

| Channel | Handler | Used by |
|---------|---------|---------|
| `file:read` | `system.ts → readFileContent()` | `/file` (single file) |
| `file:readFileTree` | `system.ts → readFileTree()` | `/file` (tree loading) |
| `file:readTree` | `system.ts → readTree()` | `/tree` (shell `tree` command) |

## Bridge: Editor ↔ Commands

The `SlashCommandPlugin` (`app/src/editor/plugins/slash-command-plugin/slash-command-plugin.tsx`) is the bridge. It lives in the editor module but consumes the commands module.

**What it does:**
1. Calls `loadCommandsRegistry()` on mount → gets `Command[]`
2. Converts to `ComponentPickerOption[]` for the typeahead
3. On selection: calls `commands.createContext(editor, worktree, fileExclusions)` from `CommandsProvider`
4. Passes context to `command.execute(context)`
5. Renders all commands' `UIComponent`s (file picker, custom modal)

**Context flow:**
```
ChatEditorProvider (chat.worktree, chat.fileExclusions)
       │
       ▼
SlashCommandPlugin reads via useChatEditor()
       │
       ▼
commands.createContext(editor, worktree, fileExclusions)
       │
       ▼
CommandContext { editor, commands: helpers, worktree, fileExclusions }
       │
       ▼
command.execute(context)
```

## Adding a New Command

### New Core Command

1. Create folder `app/src/commands/core/{name}/`
2. Create `index.tsx`:
```ts
import { Command, CommandContext } from '@/commands/types';

export const myCommand: Command = {
    type: 'core',
    name: 'mycommand',
    description: 'Does something useful',
    icon: 'Terminal',  // Lucide PascalCase
    execute: async (context: CommandContext) => {
        // Use context.editor for node insertion
        // Use context.worktree, context.fileExclusions
        // Use context.commands.openFilePicker() if needed
    },
    UIComponent: MyCommandUI  // Optional: React component for modals
};
```
3. If async work + node insertion needed, create `handler.ts` to separate logic
4. Register in `app/src/commands/core-commands.ts`:
```ts
import { myCommand } from './core/mycommand';
export const CORE_COMMANDS: Command[] = [fileCommand, treeCommand, myCommand];
```

### New Custom Command

1. Create folder `commands/{name}/` at project root
2. Create `manifest.json` following the schema above
3. Create the executable script
4. Folder name MUST match `manifest.name`
5. Script receives inputs as `--key value` CLI arguments
6. Script MUST write output to stdout. Errors to stderr.
7. Exit code 0 = success, non-zero = error

No frontend code changes needed. The registry auto-discovers custom commands on app startup.

## Conventions

- **All commands insert `CollapsibleNode`s.** Every command that produces content wraps it in a `$createCollapsibleNode()` with appropriate icon/label/metadata. No raw text insertion for command output.
- **Fenced markdown format:** Content is always wrapped as ````‎```ext metadata\ncontent\n```‎````. This is the universal wrapper for all command output.
- **Node insertion pattern:** Always inside `editor.update(() => { const selection = $getSelection(); if (!$isRangeSelection(selection)) return; selection.insertNodes([...]); })`.
- **Error display:** Core commands use `toast` from `sonner`. Custom command modal displays errors inline.
- **Custom command CWD:** Always resolved server-side via `resolveCustomCommandCwd()`. Frontend never builds filesystem paths.
- **Custom command output → metadata:** The first input's value is used as the `metadata` field of the CollapsibleNode header (e.g., the URL for crawl).
- **Icon names:** Always Lucide PascalCase. Resolved by `app/src/editor/utils/icon-mapper.tsx`. Invalid names fall back to `File`.

## Current State & Gotchas

- **Registry is cached once per session.** Adding a custom command to `commands/` requires app restart. `clearRegistryCache()` exists but is not wired to any UI.
- **`commands:executeCustom` uses `shell: true`** in `spawn()`. The `executable` field from `manifest.json` and user inputs are passed to a shell. No sanitization is performed — this is a local desktop app, but be aware that custom command inputs are user-controlled strings passed to a shell.
- **Custom command `depth` param in crawl example is declared but not implemented** in `crawl.py`. It's reserved for future use.
- **`SlashCommandPlugin` renders ALL `UIComponent`s** from all registered commands simultaneously. Each component gates itself on its own visibility state (e.g., `if (!showFilePicker) return null`). This means all custom commands share a single `CommandExecutionModal` instance — the `selectedManifest` determines which form is shown.
- **`FileTreeItem` type is imported from two different paths** in the codebase: `@/types/TFileTree` (commands module) and `@/editor/plugins/slash-command-plugin/options/file-option` (system handler). These should be unified but currently coexist.
- **File picker flattens the entire tree** on every keystroke (via `useMemo` on `fileSearchQuery`). No virtualization — very large worktrees could be slow.