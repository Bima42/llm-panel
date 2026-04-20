# Commands Module

**Path:**
- `app/src/commands/` (frontend) — command definitions, registry, core implementations, custom command factory
- `app/src/ipc/handlers/commands-registry.ts` — backend: filesystem discovery of custom commands
- `app/src/ipc/handlers/command-executor.ts` — backend: child process execution

Slash command system. Users type `/` in the editor to trigger a two-phase typeahead menu. Phase 1: select a command. Phase 2: interact with the command's inline dropdown (search files, fill form, confirm action). Commands insert content into the editor as `CollapsibleNode`s.

## Owns

- Command registry (loading, caching, merging core + custom)
- Command type definitions (`app/src/commands/types.ts`)
- Core command implementations (`/file`, `/tree`) with their dropdown components and data handlers
- Custom command factory and inline dropdown
- `CommandsProvider` (React context providing `createContext` factory)
- Shared command UI components (`app/src/components/commands/`)
- Backend: filesystem discovery of custom commands, child process execution

## Architecture: Two-Phase Typeahead

The system operates in two phases within a single `LexicalTypeaheadMenuPlugin` instance. The plugin lives in the editor module (`app/src/editor/plugins/slash-command-plugin/`) and bridges to the commands module.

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

`DropdownComponent` calls `onSubmit(insertFn)` — the plugin handles trigger text removal and menu closure. Plugin internals: `docs/EDITOR.md → SlashCommandPlugin`.

**Context flow:** `ChatEditorProvider` → `CommandsProvider` → `SlashCommandPlugin`. Commands with `execute()` receive `CommandContext` via `commands.createContext()`. Commands with `DropdownComponent` receive props directly from the plugin.

## Internal Structure

```
app/src/commands/
├── types.ts                     → Command, CommandDropdownProps, CommandContext
├── commands-provider.tsx        → React context: createContext factory
├── commands-registry.ts         → Registry loader (core + custom), caching
├── core-commands.ts             → Array of all core Command objects
├── core/
│   ├── file/                    → /file: search, select, insert file or folder content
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

app/src/components/commands/     → Shared UI: CommandMenu, CommandList, CommandItem, highlightMatch

commands/                        → Project root, NOT in app/src/
└── {name}/                      → Each subfolder = one custom command
    ├── manifest.json            → REQUIRED: name, description, icon, executable, inputs
    └── {script}                 → Executable referenced by manifest
```

**Critical rule:** Custom command folder name MUST equal `manifest.name`. Backend validation rejects mismatches.

## Registry System

Two-tier registry: backend discovers custom commands from filesystem, frontend merges them with core commands.

**Backend** (`app/src/ipc/handlers/commands-registry.ts`): Scans `commands/` folder at project root. For each subfolder: reads `manifest.json`, validates `name` + `executable` exist, validates folder name === `manifest.name`. Returns `RegisteredCommand[]` (custom only). IPC channel: `commands:getRegistry`. Cached after first load.

**Frontend** (`app/src/commands/commands-registry.ts`): `loadCommandsRegistry()` — called once by `SlashCommandPlugin` on mount. Merges `CORE_COMMANDS` + custom commands from IPC. Each `RegisteredCommand` with a manifest passes through `createCustomCommand(manifest)`. Cached in module-level `registryCache`.

## Core Commands

### `/file` — Insert file or folder

**Files:** `app/src/commands/core/file/`

**Progressive loading UX:** Empty query → top-level tree items only. Typed query → full flattened tree searched. Avoids overwhelming the user with hundreds of files on open.

**Handler** (`handler.ts`): `prepareFileInsert(item, worktree)` performs all IPC calls and data assembly. Contains NO editor manipulation. Returns `PreparedInsert` with fenced markdown content via `wrapInFences()`.

**Search** (`search.ts`): `getTopLevelItems(tree)` for empty query, `filterFiles(files, query, maxResults=200)` for typed queries. Regex match on `item.name` and `item.displayPath`.

**Folder content:** Concatenation of all children's fenced blocks separated by `\n`. `ChildSection` offsets are relative to immediate parent.

### `/tree` — Insert project structure

**Files:** `app/src/commands/core/tree/`

Single-action dropdown: shows worktree path, waits for Enter. Handler calls `readTree(worktree, fileExclusions)` → backend executes `tree -I 'pattern'` via child_process. Error handling via `toast` for `ENOENT` (tree not installed), `EACCES`, and generic errors.

## Custom Commands

Custom commands let users define their own CLI tools as slash commands without writing frontend code. The user creates a folder in `commands/` at the project root with a `manifest.json` and an executable script. The app auto-discovers them on startup and wraps each as a slash command with an inline form.

**How it works end-to-end:**

1. User creates `commands/{name}/manifest.json` defining the command's identity and input fields
2. User creates an executable script (Python, Bash, etc.) that reads inputs as CLI args and writes output to stdout
3. On app startup, backend scans `commands/` and loads manifests into the registry
4. When the user selects the custom command, `CustomDropdown` renders an inline form from `manifest.inputs`
5. On submit: input values become CLI args (`--key value`) → IPC `commands.executeCustom` → script runs with CWD set to the command folder → stdout captured
6. Output wrapped in fenced markdown → inserted as `CollapsibleNode` via `onSubmit(insertFn)`

**Manifest structure** (`commands/{name}/manifest.json`):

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

- `executable` — the CLI command to run (e.g., `"python3 crawl.py"`). Receives inputs as `--key value` args
- `inputs` — array of form fields. Each has `key` (CLI arg name), `label` (display), `type` (`text` | `select` | `checkbox`), and optional `required`, `default`, `options` (for `select`)
- Script convention: exit 0 = success (stdout used), non-zero = error (stderr shown via toast)

**Factory** (`app/src/commands/custom/index.tsx`): `createCustomCommand(manifest)` creates a `Command` with a `DropdownComponent` that closes over the manifest. All logic lives in `CustomDropdown`.

**CustomDropdown** (`app/src/commands/custom/custom-dropdown.tsx`):
- Input rendering: `text` → Shadcn `<Input>` (autoFocus on first field), `select` → native `<select>`, `checkbox` → native checkbox
- Keyboard: `Escape` → `editor.focus()`, `Ctrl/Cmd+Enter` → `handleExecute()`
- Metadata: value of first input field used as `CollapsibleNode` header metadata

## Conventions

- **All commands insert `CollapsibleNode`s.** Every command wraps output in `$createCollapsibleNode()`. No raw text insertion.
- **Fenced markdown for content.** Always via `wrapInFences()` from `app/src/editor/nodes/collapsible/collapsible-node.tsx`. Never inline template literals.
- **Separation of data and insertion.** Handlers return plain data objects (`PreparedInsert`, `PreparedTreeInsert`). The `insertFn` passed to `onSubmit` does Lexical manipulation. IPC calls and `editor.update()` are never mixed.
- **`DropdownComponent`s own their state.** Loading, filtering, selection, error — all managed locally inside the component.
- **Keyboard handlers at `COMMAND_PRIORITY_HIGH`.** `DropdownComponent`s that intercept ArrowUp/Down/Enter register at high priority to prevent the typeahead from consuming these events.
- **`DropdownComponent`s render inside `CommandMenu`.** They do not provide their own border, shadow, or background.
- **Custom command CWD resolved server-side.** Via `resolveCustomCommandCwd()` in `commands-registry.ts`. Frontend never builds filesystem paths.
- **Custom command metadata from first input.** The first input's value is used as the `metadata` field of the CollapsibleNode header.
- **Error display:** Command execution errors use `toast` from `sonner`. `CustomDropdown` only displays synchronous validation errors (missing required fields) inline before submission.

## Current State & Gotchas

- **Registry cached once per session.** Adding a custom command to `commands/` requires app restart. `clearRegistryCache()` exists but is not wired to any UI.
- **`commands:executeCustom` uses `shell: true`.** The `executable` field and input values from `manifest.json` are passed to a shell without sanitization. Local desktop app, but inputs are user-controlled strings.
- **`crawl` depth param is declared but not implemented** in `crawl.py`. Reserved for future use.
- **`FileDropdown` loads the entire file tree on mount.** For very large worktrees, the IPC call could be slow. The `filterFiles` cap at 200 results mitigates rendering cost but not the initial load.
- **`CustomDropdown` focus leaves the editor.** When the user clicks into form inputs, the editor loses focus but the typeahead stays open because the trigger text still exists. `Escape` in the form calls `editor.focus()` to return focus; a second `Escape` closes the typeahead natively.
- **`FileTreeItem` imported from two paths.** `@/types/TFileTree` (commands module) and a path inside the slash command plugin options. Should be unified.