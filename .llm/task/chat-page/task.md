# Task: UX Streamlining - Draft State, Persistence, and UI Cleanup

## 1. Context
The current application (`llm-panel`) handles chat sessions with an explicit creation flow and exposes significant debugging information in the UI. The user experience currently suffers from "empty states" when no chat is selected, and the application loses context when navigating between the Chat view and other pages (like Settings or History).

We are shifting towards a "seamless" experience where a chat context is always available, persistence is lazy (triggered by user intent), and the interface is strictly focused on the conversation (Editor), removing all developer-centric debug panels.

## 2. Problem Statement
The current implementation presents three main friction points:
1.  **Disjointed Entry:** Users encounter an "Empty State" (folder icon) requiring explicit action to start.
2.  **Premature Persistence:** Creating a chat writes to the database immediately, even if the user just wanted to check a model or set a worktree, leading to "ghost" empty chats.
3.  **Visual Clutter & State Loss:** The UI displays raw JSON/debug info (`ChatInteraction`, `Message Structure`) that distracts from the core task. Furthermore, navigating away from the chat (e.g., to Settings) and returning resets the view, losing the user's current working context.

## 3. Goals
1.  **Always-On Chat:** The user should never see a "No chat selected" screen. A "Draft" chat should always be initialized if no specific chat is loaded.
2.  **Lazy Persistence:** A new chat session remains a transient "Draft" in the store. It is only persisted to the database (created) when the user performs a meaningful action: **editing the chat name** or **typing in the editor**.
    *   *Note:* Changing configuration (Model, Worktree, File Exclusions) should update the Draft state in memory *without* triggering a database creation.
3.  **Context Retention:** Navigating between routes (e.g., Chat -> Settings -> Chat) must preserve the active chat state (whether Draft or Persisted) without resetting to an empty state.
4.  **UI Purification:** Remove all debug panels (Raw Stream, Parsed Response, Message Structure, Chat Configuration). The `Editor` component must occupy the full available space.

## 4. High-Level Solution

### A. Store & State Management (The "Draft" Concept)
*   **Draft Initialization:** When the application loads (or the user clicks "New Chat"), instead of calling `createChat` (DB write), we will initialize `currentChat` in the `chatStore` with a default object (Draft).
*   **State Mutation:**
    *   Actions like `setWorktree`, `setModel`, or `updateFileExclusions` will modify the in-memory `currentChat` object directly.
    *   If the chat is a Draft (has no DB ID), these actions remain local.
    *   If the chat is Persisted, these actions trigger an `updateChat` DB call.
*   **Triggering Creation:** The `createChat` (DB write) action will be deferred until the user modifies the `text` (via Editor) or the `name` of the chat. Once created, the Draft becomes a Persisted Chat with a real ID.

### B. Navigation & Routing Logic
*   **Mounting Logic:** The `ChatPage` (or root chat route) needs to be smarter about initialization.
    *   *Current:* If no `chatId` param, set `currentChat = null`.
    *   *New:* If no `chatId` param, check if `chatStore.currentChat` exists.
        *   If yes, keep it (restoring context from Settings/History navigation).
        *   If no, initialize a new Draft.
*   **Route Synchronization:** If a Draft is converted to a Persisted Chat (assigned an ID), the URL should silently update (or the router should handle the transition) to reflect the new ID, ensuring deep linking works if the user refreshes.

### C. UI Refactoring
*   **Component Removal:**
    *   Remove `ChatInteraction` (the panel showing raw chunks/parsed response).
    *   Remove the "Chat Configuration" display block in `Chat.tsx`.
    *   Remove the "Message Structure" visualization in `Chat.tsx`.
*   **Layout Adjustment:**
    *   The `Editor` component should be lifted out of its container constraints and allowed to fill the flex container (`flex-1`, `h-full`).
    *   The "Live Interaction" inputs (prompt box) are likely redundant if the `Editor` handles the conversation flow (or they need to be integrated seamlessly if the Editor is read-only for the AI). *Based on context, the Editor seems to be the primary interaction point.*

### D. Worktree & Configuration
*   **Worktree Selection:** Selecting a directory via `WorktreeBar` updates the `currentChat.worktree` state. If it's a Draft, it just updates the store. It does *not* spawn a new chat entity in the database.