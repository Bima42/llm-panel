# LLM Panel Editor (Zed-like)

## 1. High-Level Vision & Goal
We are building a **custom AI Chat Interface** within a React/Electron application.
**Goal:** Replicate the "Text Thread Panel" experience found in the Zed IDE.

### Core Philosophy: "Text is Truth"
Unlike traditional rich-text editors that store complex JSON trees as the source of truth, this application treats **Plain Text** as the primary data source.
- The entire conversation (User prompts, AI responses, Context files) is stored as a single string (`text`).
- The UI (badges, collapsible file blocks) is a visual layer derived from metadata that maps to specific byte-offsets in that text string.

**Why?** This allows the chat to be portable, easily parsable by LLMs, and agnostic to the UI rendering it.

---

## 2. Data Architecture

The application state revolves around the `Chat` object. This is the contract between the Frontend and the Backend/LLM.

### The `Chat` Object
```typescript
interface Chat {
    id: string;
    text: string; // The Single Source of Truth
    worktree: string; // The active file system root
    messages: MessageMetadata[]; // Visual separators for User/AI turns
    slash_command_output_sections: SlashCommandOutputSection[]; // Visual wrappers for special content
}
```

### The Three Pillars of State
1.  **`text`**: A continuous string containing the conversation.
    *   *Example:* `"Hello\n```ts /path/to/file.ts\nconst a = 1;\n```\nCan you explain this?"`
2.  **`messages`**: An array defining where a "turn" starts.
    *   Used to inject `MessageBadgeNode` (User/Assistant labels) at specific offsets.
    *   *Key Prop:* `start` (byte offset).
3.  **`slash_command_output_sections`**: An array defining ranges of text that require special UI handling (e.g., a file block).
    *   Used to wrap a range of text in a `FileContentNode`.
    *   *Key Props:* `range.start`, `range.end`, `type` (e.g., 'file').

---

## 3. The Lexical Editor Implementation

We use **Lexical** to render this data. However, we do not use standard Lexical serialization. We use a custom hydration/sync cycle.

### A. Initialization (`initializeEditorState`)
When the editor loads, it does **not** load a Lexical JSON state. Instead:
1.  It reads `chat.text`.
2.  It reads `chat.messages` and `chat.slash_command_output_sections`.
3.  It **reconstructs** the Lexical Node Tree procedurally:
    *   It slices the text based on the metadata offsets.
    *   It inserts `MessageBadgeNode` where a message starts.
    *   It inserts `FileContentNode` (containing the file content as text) where a section is defined.
    *   It inserts standard `ParagraphNode` for everything else.

### B. Synchronization (`SyncSlashSectionsPlugin`)
This is the "Brain" of the editor. It runs on every keystroke/update.
1.  **Parses the DOM/Nodes:** It iterates through the current Lexical nodes.
2.  **Re-generates Text:** It concatenates the text content of all nodes to rebuild the master `text` string.
3.  **Re-generates Metadata:**
    *   It detects `FileContentNode`s, parses their header (e.g., ` ```ts /path/file.ts`), and calculates their new `start`/`end` offsets.
    *   It detects `MessageBadgeNode`s and calculates their new `start` offsets.
4.  **Updates State:** It fires `onChatUpdate`, `onSlashCommandSectionsChange`, and `onMessagesChange` to keep the `Chat` object in sync.

---

## 4. Custom Nodes & UI Components

### 1. `MessageBadgeNode` (`nodes/message-badge-node.tsx`)
*   **Type:** `DecoratorNode`.
*   **Purpose:** Visual separator only. It contains no text.
*   **Behavior:** Renders a "You" or "Agent" badge. Acts as a boundary between conversation turns.

### 2. `FileContentNode` (`nodes/file-node.tsx`)
*   **Type:** `ElementNode` (Container).
*   **Purpose:** Displays a file included in the context.
*   **Structure:**
    *   **Header:** Contains the file path and a collapse toggle.
    *   **Content:** The actual text of the file (editable).
*   **Behavior:**
    *   Can be collapsed (hides content, shows placeholder).
    *   In the raw text, this is represented as a Markdown code block: ` ```extension path ... content ... ``` `.

### 3. Slash Command System (`plugins/slash-command-plugin/`)
*   **Trigger:** Typing `/`.
*   **Menu:** Uses `LexicalTypeaheadMenuPlugin`.
*   **Flow (e.g., `/file`):**
    1.  User types `/file`.
    2.  **Electron Bridge:** Calls `window.electronAPI.system.readFileTree(worktree)`.
    3.  **Modal:** Displays `FilePickerModal` with a fuzzy search.
    4.  **Selection:** User selects a file.
    5.  **Insertion:** The editor inserts a `FileContentNode` populated with the file's content.
    6.  **Sync:** The `SyncSlashSectionsPlugin` detects this new node and updates the global `slash_command_output_sections` metadata.

---

## 5. Folder Structure & Responsibilities

```
src/components/editor/
├── index.tsx                # Entry point. Handles initialization logic.
├── nodes/                   # Custom Lexical Nodes
│   ├── file-node.tsx        # The collapsible file block
│   └── message-badge-node.tsx # The User/Agent separator
├── plugins/                 # Logic & Behavior
│   ├── slash-command/       # The "/" menu logic and UI
│   ├── sync-slash-sections-plugin/ # THE CORE: Syncs Nodes <-> Text/Metadata
│   └── tab-focus-plugin/    # Accessibility/Focus handling
├── providers/               # React Contexts
│   └── chat-editor-context.tsx # Exposes Chat state to deep plugins
└── themes/                  # CSS/Tailwind mappings for Lexical classes
```

## 6. Technical Constraints & Nuances

1.  **Electron Dependency:** The editor relies on `window.electronAPI` for file system access. It is not a pure web component.
2.  **Debouncing:** The `Chat` component debounces text updates (200ms) to prevent flooding the main process/store, but metadata updates are handled carefully to avoid infinite loops.
3.  **Markdown Parsing:** The system relies on specific markdown patterns (triple backticks with paths) to identify files. Breaking this pattern in the raw text breaks the UI representation.
4.  **Draft vs. Saved:** The system handles both existing chats (with IDs) and "Draft" chats (newly created, waiting for first message).

## 7. Future Extensibility
The architecture is designed for the `/` command to grow.
*   **Current:** `/file` (inserts text block).
*   **Future:** `/image`, `/vocal`, `/git-diff`.
*   **Implementation Strategy:** Create a new Node -> Add to `nodes/index.ts` -> Add option to `slash-command.tsx` -> Update `SyncSlashSectionsPlugin` to parse/serialize the new node type.
