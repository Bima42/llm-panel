# Known Bugs

---

## BUG-01 — Editor focus stolen by streaming tab on switch

**Symptom:** Switch to a different tab while streaming is running in another tab. The new tab's editor immediately loses focus; re-focusing works for a split second before being stolen back. This repeats continuously until the stream ends.

**Root cause:** Two compounding issues.

1. Tab switch does not auto-focus the new tab's editor. The CSS `hidden` class hides the previous tab but does not blur it — so the active tab's editor starts with no focus.

2. Each streaming chunk triggers `editor.update()` on the hidden tab's editor (`streaming-plugin.tsx`, `appendContent`). Lexical's DOM reconciliation calls `window.getSelection().removeAllRanges()` then restores its own range to maintain the editor's cursor. Since `window.getSelection()` is a single global object shared across the entire window, this overwrites the new tab's selection on every animation frame for the duration of the stream.

**Affected files:**
- `app/src/editor/plugins/streaming-plugin/streaming-plugin.tsx` — `appendContent`, `endStreaming` (`newPara.selectEnd()` also steals focus at stream end)
- `app/src/components/layout/tab-panel-stack.tsx` — no focus management on tab switch
- `app/src/components/chat/chat-page.tsx`, `app/src/components/chat/draft-page.tsx` — no focus management on `isActive` change

**Fix direction:** When `isActive` flips to `true`, call `editor.focus()` on the tab's editor (via a small plugin that watches `isActive`). To stop the hidden tab from touching `window.getSelection()`, call `editor.setEditable(false)` when a tab becomes inactive and `editor.setEditable(true)` + `editor.focus()` when it becomes active. Lexical skips selection reconciliation for non-editable editors; programmatic `editor.update()` (streaming) still works.

---

## BUG-02 — Closing a draft tab crashes with max update depth + corrupts tabs.json

**Symptom:** Closing the currently active tab when it is a draft triggers:
- `Error: Maximum update depth exceeded` in the renderer
- `SyntaxError: Unexpected end of JSON input` in the main process on the *next* app launch (tabs fail to restore)

**Root cause:** Two compounding issues.

1. **Concurrent writes to `tabs.json`:** `persistTabs()` is called fire-and-forget (no mutex, no debounce). On tab close, it is called at least twice in rapid succession: once directly inside `closeTab` in `tab-store.ts`, and again when the title sync `useEffect` in `__root.tsx` fires `updateTabTitle` → `persistTabs()`. Both calls race on `fs.writeFile(TABS_FILE, ...)` in `database.ts:197`. One write truncates the file before the other finishes, producing a partial JSON. Compare with `updateChat` which uses a per-id `Mutex` and atomic write-then-rename via a `.tmp` file — `saveTabs` has neither.

2. **Spurious store updates from `persistTabs`:** `persistTabs` calls `tabStore.setState({ isLoading: true })` synchronously as its first line, then `tabStore.setState({ isLoading: false })` after the `await`. These fire Zustand notifications that trigger React re-renders at a moment when the tab close transition is already mid-flight (new DraftPage mounting, old DraftPage unmounting). The extra synchronous notification may push React over the nested-update limit.

**Affected files:**
- `app/src/ipc/handlers/database.ts:195-202` — `saveTabs` has no mutex and no atomic write
- `app/src/stores/tab-store.ts:47-57` — `persistTabs` fires multiple synchronous `setState` calls and is called without serialization
- `app/src/routes/__root.tsx:49-55` — title sync effect calls `updateTabTitle` → `persistTabs` immediately after tab close

**Fix direction:**
- Add a `Mutex` to `saveTabs` and use atomic write-then-rename (same pattern as `updateChat`)
- Remove the `isLoading` bookkeeping from `persistTabs` — no UI reads it, it only adds noise to the store and extra re-renders
- Debounce or serialize `persistTabs` calls (e.g., trailing debounce of ~100ms) so rapid mutations batch into one write

---

## BUG-03 — History dropdown flies to top-right on Cmd+click open-in-new-tab

**Symptom:** Open the history dropdown in the navbar, then Cmd+click a chat to open it in a new tab. Instead of closing, the dropdown jumps to the top-right corner of the window when the tab switches.

**Root cause:** `handleChatClick` in `chat-history-dropdown.tsx:41` calls `e.stopPropagation()`. This prevents the click from reaching Radix UI's `DropdownMenuItem` activation handler, which is what normally triggers the menu to close. The dropdown stays open. When `openChatInNewTab` then switches the active tab, the trigger element re-renders (the Navbar updates), and Radix's floating content loses its anchor reference — it snaps to its default viewport position (top-right).

**Affected file:** `app/src/components/history/chat-history-dropdown.tsx:41-44`

**Fix direction:** Remove `e.stopPropagation()` — `e.preventDefault()` alone is sufficient to block the `Link`'s navigation. Without `stopPropagation`, Radix receives the item activation event and closes the dropdown naturally before the tab switch happens. Alternatively, make `DropdownMenu` controlled (`open` + `onOpenChange` state) and explicitly close it in the Cmd+click handler.
