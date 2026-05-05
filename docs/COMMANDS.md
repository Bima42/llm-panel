# Commands Module

```
app/src/commands/
├── types.ts                     → Command, CommandEntry, CommandDropdownProps, CommandContext
├── commands-provider.tsx        → React context: createContext factory
├── commands-registry.ts         → Registry loader (core + custom), caching
├── core-commands.ts             → Array of all core Command objects
├── components/                  → Shared UI: command-menu, command-list, command-item, highlight-match
├── lib/
│   ├── use-fzf-search.ts        → Fuzzy search wrapper (double memoization)
│   ├── file-search.ts           → Tree flattening, top-level extraction, extension blocklist predicate
│   ├── file-insert.ts           → Data prep: streamFolderContents, countFilesInSections
│   ├── insert-nodes.ts          → Lexical lifecycle: insertFileNode, insertFolderNode
│   ├── use-file-tree.ts         → Async file tree loading with cancellation
│   └── use-dropdown-nav.ts      → Keyboard navigation (KEY_DOWN_COMMAND)
├── core/
│   ├── configuration/
│   │   ├── index.ts                        → configurationCommand definition
│   │   ├── configuration-dropdown.tsx      → Inline dropdown: configurations list, model + skills activation
│   │   └── configuration-settings.tsx      → SettingsComponent: ConversationConfig CRUD
│   ├── file/
│   │   ├── index.tsx            → fileCommand definition
│   │   ├── file-dropdown.tsx    → Inline dropdown: fzf search, file/folder insertion
│   │   └── file-settings.tsx    → SettingsComponent: Extension blocklist tag editor
│   ├── skill/
│   │   ├── index.ts             → skillCommand definition
│   │   ├── skill-dropdown.tsx   → Inline dropdown: top-level folders only
│   │   └── skill-settings.tsx   → SettingsComponent: Skills folder PathPicker
│   └── tree/
│       ├── index.tsx            → treeCommand definition
│       └── tree-dropdown.tsx    → Inline dropdown: worktree display, Enter to insert
└── custom/
    ├── index.tsx                → createCustomCommand() factory (closure over manifest)
    └── custom-dropdown.tsx      → Inline dropdown: dynamic form from manifest.inputs

app/src/components/settings/commands/
├── commands-section.tsx         → Orchestrator: loads registry, manages sub-navigation state
├── commands-home.tsx            → Grid of command cards + Default File Exclusions
└── command-detail.tsx           → Router: renders SettingsComponent (core) or read-only manifest (custom)

app/src/components/dialog/
└── dialog-configuration.tsx     → ConfigurationDialog: create/edit ConversationConfig form

commands/                        → Project root, NOT in app/src/
└── {name}/                      → Each subfolder = one custom command
    ├── manifest.json            → REQUIRED: name, description, icon, executable, inputs
    └── {script}                 → Executable referenced by manifest
```

Slash command system. Users type `/` in the editor to trigger a two-phase typeahead menu. Phase 1: select a command. Phase 2: interact with the command's inline dropdown (search files, fill form, confirm action). Commands insert content into the editor as `CollapsibleNode`s.

## Owns

- Command registry (loading, caching, merging core + custom)
- Command type definitions (`app/src/commands/types.ts`)
- Core command implementations (`/configuration`, `/file`, `/skill`, `/tree`)
- Shared dropdown UI components and fuzzy search infrastructure
- Custom command factory and inline dropdown
- Settings UI architecture for commands (co-located configuration)
- Backend: filesystem discovery of custom commands, child process execution

## Architecture: Two-Phase Typeahead

The system operates in two phases within a single `LexicalTypeaheadMenuPlugin` instance. The plugin lives in the editor module (`app/src/editor/plugins/slash-command-plugin/`) and bridges to the commands module.

```
Phase 1: Command Selection
  User types "/" → typeahead shows command list
  Relevance sorting: exact prefix match > title match > keyword match
  User selects via Tab or Enter
  Command has DropdownComponent → insert space, transition to Phase 2
  Command has execute() only  → remove trigger text, call execute(), close menu

Phase 2: Command Interaction
  Trigger text becomes "/command query" (space required to trigger)
  Typeahead detects active command → renders DropdownComponent inline
  User interacts (fzf search, form, confirm)
  DropdownComponent calls onSubmit(insertFn)
  Plugin removes trigger text → executes insertFn → closes menu → CollapsibleNode appears
```

`DropdownComponent` calls `onSubmit(insertFn)` — the plugin handles trigger text removal and menu closure. Plugin internals: `docs/EDITOR.md → SlashCommandPlugin`.

**Context flow:** `ChatEditorProvider` → `CommandsProvider` → `SlashCommandPlugin`. Commands with `execute()` receive `CommandContext` via `commands.createContext()`. Commands with `DropdownComponent` receive props directly from the plugin.

## Settings Architecture

Commands manage their own configuration UI through a co-location pattern.

**Data Contract:** `CommandEntry` unifies core and custom commands for the Settings UI. It contains display metadata plus either a `SettingsComponent` (core) or a `manifest` (custom).

**Co-location:** Core commands declare an optional `SettingsComponent` in their definition (e.g., `FileSettings` in `app/src/commands/core/file/`). This component is rendered inside the Settings page when the user clicks the command card.

**UI Orchestration:** `app/src/components/settings/commands/commands-section.tsx` manages a local router (`selectedCommand` state).

- `null` → renders `CommandsHome` (Default File Exclusions + grid of command cards).
- `string` → renders `CommandDetail` with a back button. If core, renders the injected `SettingsComponent`. If custom, renders a read-only view of the manifest (executable and inputs table).

**Graceful Degradation:** If the IPC call to load custom commands fails, the Settings UI catches the error and still renders the core commands.

## Shared Dropdown Infrastructure

All filterable dropdowns (`/file`, `/skill`) compose the same set of building blocks rather than duplicating logic.

**`lib/use-file-tree.ts`** — async loading hook. Calls `window.electronAPI.system.readFileTree(path, exclusions)`, manages `tree` and `isLoading` state, cancelled flag on cleanup. Short-circuits on falsy or `'/no/worktree/selected'` paths.

**`lib/use-fzf-search.ts`** — fuzzy search wrapper around the `fzf` npm package. Double memoization contract: the `Fzf` instance (which builds the index) is only recreated when the `items` array changes. On every keystroke, only `.find(query)` executes. Returns non-contiguous match positions.

**`lib/file-search.ts`** — pure tree utilities. `flattenFileTree` flattens recursively with `displayPath` injection. `getTopLevelFiles` / `getTopLevelFolders` return the first level only. `isExtensionBlocked` evaluates filenames against the blocklist.

**`lib/file-insert.ts`** — data preparation. `prepareFileInsert` and `streamFolderContents` perform all IPC calls and data assembly with NO editor manipulation. `streamFolderContents` accepts a `blockedExtensions` array to silently skip binary files during recursive folder reads.

**`lib/insert-nodes.ts`** — Lexical node lifecycle. `insertFileNode` and `insertFolderNode` orchestrate the full lifecycle: create node → fetch/stream data → `editor.update()` to set content and status. On any failure: `node.remove()` then re-throw.

**`components/highlight-match.tsx`** — rendering utilities. `highlightMatch` for contiguous substring highlights (Phase 1 menu). `highlightPositions` for non-contiguous `fzf` results (Phase 2 dropdowns), grouping adjacent matches into single `<span>` elements for DOM performance.

## Core Commands

### `/configuration` — Activate a conversation configuration

**Files:** `app/src/commands/core/configuration/`

Activates a saved `ConversationConfig`: switches the active model via `chatStore.setLLMModel()` and inserts each configured skill folder as a `CollapsibleNode`. Configurations are stored in `settings.configurations` and managed via the co-located `ConfigurationSettings` component.

**Typeahead filtering:** Case-insensitive substring match on `name` and `description`. Matched configurations show name, description, and skill count in the dropdown.

**Skill insertion:** Skills are resolved from `topLevelFolders` (loaded via `useFileTree` against `settings.skillsPath`). Unresolvable skill names emit `toast.warning` and are skipped. Multiple skill insertions are separated by empty paragraphs via a `$createParagraphNode()` separator.

**Settings:** `ConfigurationSettings` provides full CRUD for `ConversationConfig` entries — list, add, edit, delete — co-located in `app/src/commands/core/configuration/`. The create/edit form (`app/src/components/dialog/dialog-configuration.tsx`) handles name, optional description, model selection via `ModelSelectorDropdown`, and skill selection via checkbox list from `useFileTree`.

### `/file` — Insert file or folder

**Files:** `app/src/commands/core/file/`

**Progressive loading UX:** Empty query → top-level tree items only (`getTopLevelFiles`). Typed query → full flattened tree searched via `useFzfSearch` on name and path. Avoids overwhelming the user with hundreds of files on open.

**Extension Blocklist:** Binary files are filtered out at two points:

1. Before `fzf` indexing: blocked extensions are removed from the flattened list so they never appear in search results.
2. During insertion: `insertFolderNode` passes the blocklist to `streamFolderContents`, which skips blocked files during recursive reads.

**Settings:** `FileSettings` provides an inline tag editor for the `fileCommandIgnoredExtensions` blocklist.

### `/skill` — Insert a skill folder

**Files:** `app/src/commands/core/skill/`

Inserts a folder from the configured skills directory. Reads `skillsPath` from `useSettingsStore` — not a prop. If `skillsPath` is not configured, renders an inline message directing the user to Settings.

**Top-level folders only.** `getTopLevelFolders` filters `type === 'folder'` on the first level. Search (`useFzfSearch` with `NAME_SELECTOR`) operates on that same top-level list — subfolders are never surfaced as selectable items. The inserted content is still fully recursive via `insertFolderNode`.

**Settings:** `SkillSettings` provides a `PathPicker` to select the skills directory.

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

**Factory** (`app/src/commands/custom/index.tsx`): `createCustomCommand(manifest)` creates a `Command` with a `DropdownComponent` that closes over the manifest. All logic lives in `CustomDropdown`.

## Conventions

- **Global Extension Blocklist.** The `/file` command blocklist is global, not per-chat. A binary file is unreadable regardless of the conversation context.
- **Path Exclusions are templates.** The "Default File Exclusions" in Settings act as an initialization template for new chats. They are not a global active filter. Each chat receives a copy that can be modified independently.
- **Fail-open filtering.** The blocklist approach ensures unknown or new file extensions are displayed by default.
- **Folders are never filtered.** The extension blocklist applies only to leaf files. Folders always pass through the filter.
- **All commands insert `CollapsibleNode`s.** Every command wraps output in `$createCollapsibleNode()`. No raw text insertion.
- **Fenced markdown for content.** Always via `wrapInFences()` from `app/src/editor/nodes/collapsible/collapsible-node.tsx`. Never inline template literals.
- **Separation of data and insertion.** `lib/file-insert.ts` returns plain data. `lib/insert-nodes.ts` handles all Lexical manipulation. IPC calls and `editor.update()` are never mixed.
- **`DropdownComponent`s own their state.** Loading, filtering, selection — managed locally via `lib/` hooks. State is local to the component even when extraction is delegated to hooks.
- **Keyboard handlers at `COMMAND_PRIORITY_HIGH`.** Via `use-dropdown-nav.ts`. Prevents the typeahead from consuming ArrowUp/Down/Enter/Tab.
- **No toasts on success in `lib/insert-nodes.ts`.** Insertion functions are silent on success. Callers (`handleSelect` in dropdowns) add `toast.error` on failure if needed.

## Current State & Gotchas

- **`FileDropdown` loads the entire file tree on mount.** For very large worktrees, the IPC call could be slow. The `fzf` cap at `maxResults` mitigates rendering cost but not the initial load.
- **Fzf re-indexing.** The `Fzf` instance is rebuilt every time the flattened file list changes (e.g., when the blocklist updates or the worktree changes).
- **Registry cached once per session.** Adding a custom command to `commands/` requires app restart. `clearRegistryCache()` exists but is not wired to any UI.
- **`commands:executeCustom` uses `shell: true`.** The `executable` field and input values from `manifest.json` are passed to a shell without sanitization. Local desktop app, but inputs are user-controlled strings.
- **`CustomDropdown` focus leaves the editor.** When the user clicks into form inputs, the editor loses focus but the typeahead stays open because the trigger text still exists. `Escape` in the form calls `editor.focus()` to return focus; a second `Escape` closes the typeahead natively.
