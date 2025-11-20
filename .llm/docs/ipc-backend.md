# IPC Architecture & Workflow Guide

## 1. Overview

The application uses a **Centralized, Explicit, and Type-Inferred IPC** architecture.
All communication between the **Main Process** (Node.js/Backend) and the **Renderer Process** (React/Frontend) is orchestrated within the `src/ipc/` directory.

### Core Philosophy
1.  **Pure Logic:** Handlers are standard Node.js functions (or Generators). They know nothing about Electron.
2.  **Inferred Types:** The `types.ts` file automatically transforms Backend signatures (Promises & Generators) into Frontend signatures. **No manual interface duplication required.**
3.  **Explicit Routing:** The `server.ts` file acts as a router, mapping IPC channels to logic functions.
4.  **Strict Client:** The `client.ts` file implements the inferred interface, ensuring the Frontend can only access what is explicitly exposed.

---

## 2. Directory Structure

All IPC logic is located in `app/src/ipc/`:

```text
src/ipc/
├── handlers/           # 🟢 LOGIC (Node.js context)
│   ├── database.ts     # File system & DB operations (Pure Functions)
│   ├── agent.ts        # LLM & AI streaming logic (Generators)
│   └── system.ts       # Window management (System Events)
│
├── types.ts            # 🟡 INFERENCE ENGINE (Auto-generates Frontend Types)
├── server.ts           # 🔵 ROUTER (ipcMain registration)
└── client.ts           # 🟠 BRIDGE (contextBridge exposure)
```

---

## 3. Workflow: How to Add a New Feature

The workflow has been simplified to **3 Steps**. You no longer need to manually declare types first.

### Step 1: Implement the Logic (`handlers/`)
Write the actual Node.js code. This function should be "pure".

*   **File:** `src/ipc/handlers/database.ts` (or any handler file)
*   **Action:** Export an async function.

```typescript
// src/ipc/handlers/database.ts
// ✅ Pure function: No 'ipcMain', no 'event' arguments.
export async function getUserProfile(userId: string): Promise<UserProfile> {
  const data = await fs.readFile(...);
  return JSON.parse(data);
}
```

### Step 2: Register on Server (`server.ts`)
Tell the Main Process to listen for a specific channel name and call your handler.

*   **File:** `src/ipc/server.ts`
*   **Action:** Add an `ipcMain.handle` line inside `registerIPC()`.

```typescript
// src/ipc/server.ts
import * as db from './handlers/database';

export function registerIPC() {
  // ...
  // Naming convention: module:action
  ipcMain.handle('db:getUserProfile', (_, userId) => db.getUserProfile(userId)); 
}
```

### Step 3: Expose on Client (`client.ts`)
Tell the Preload script to expose this channel to the browser window.
**Note:** TypeScript will error here until you implement it, guiding you to the correct signature.

*   **File:** `src/ipc/client.ts`
*   **Action:** Add the mapping in the `exposeIPC()` function.

```typescript
// src/ipc/client.ts
export function exposeIPC() {
  const api: ElectronAPI = {
    // ...
    database: {
      // ...
      // TypeScript knows this method exists and expects it here!
      getUserProfile: (id) => ipcRenderer.invoke('db:getUserProfile', id), 
    }
  };
  contextBridge.exposeInMainWorld('electronAPI', api);
}
```

---

## 4. Special Case: Streaming (AI Agent)

For streaming data (like LLM responses), we use **Async Generators** instead of manual event emitting. This keeps the logic pure and testable.

### 1. The Handler (Generator)
Define an `async function*` that `yields` chunks of data.

```typescript
// src/ipc/handlers/agent.ts
export async function* stream(messages: Message[]): AsyncGenerator<string, void, unknown> {
  // ... setup logic ...
  for await (const chunk of llmService.stream(messages)) {
    yield chunk; // ✅ Yield data chunk by chunk
  }
}
```

### 2. The Server (Iterator)
The server iterates over the generator and sends IPC events manually.

```typescript
// src/ipc/server.ts
ipcMain.handle('agent:stream', async (event, msgs) => {
  const generator = agent.stream(msgs);
  
  for await (const chunk of generator) {
    event.sender.send('agent:stream:chunk', chunk); // 📡 Send chunk
  }
  event.sender.send('agent:stream:end'); // 🏁 Send end signal
});
```

### 3. The Client (Listeners)
In `client.ts`, expose both the method (to start the stream) and the listeners (to receive data).

```typescript
// src/ipc/client.ts
agent: {
  stream: (msgs) => ipcRenderer.invoke('agent:stream', msgs),
  
  // Listeners return a cleanup function
  onStreamChunk: (callback) => {
    const handler = (_, chunk) => callback(chunk);
    ipcRenderer.on('agent:stream:chunk', handler);
    return () => ipcRenderer.removeListener('agent:stream:chunk', handler);
  }
}
```

---

## 5. Advanced Scenarios

### Scenario A: Creating a Brand New Module
If you want to add a feature that doesn't fit in Database, Agent, or System (e.g., `GitIntegration`):

1.  **Create Handler:** Create `src/ipc/handlers/git.ts` and export functions.
2.  **Update Inference Engine (`types.ts`):**
    *   Import the module: `import * as git from './handlers/git';`
    *   Add it to `ElectronAPI`: `git: ApiModule<typeof git>;`
3.  **Register:** Update `server.ts`.
4.  **Expose:** Update `client.ts`.

### Scenario B: Excluding Internal Functions
If a handler exports a function that should **NOT** be exposed to the Frontend (e.g., `initialize`):

1.  **Update `types.ts`:**
    Use the second generic argument of `ApiModule` to omit the key.
    ```typescript
    // Exclude 'initialize' from the public API
    database: ApiModule<typeof database, 'initialize'>;
    ```

---

## 6. Naming Conventions

*   **Channel Names (Strings):** Use `module:action`.
    *   ✅ `db:createChat`
    *   ✅ `agent:stream`
*   **Handler Functions:** Use camelCase verbs.
    *   `createChat`, `getSettings`, `stream`.
*   **API Structure:** Group by domain.
    *   `window.electronAPI.database.*`

## 7. Troubleshooting

*   **"Property 'xxx' is missing in type 'ElectronAPI'":**
    *   You added a function in `handlers/` but haven't implemented it in `client.ts`. The type inference is working and telling you to expose it!
*   **"window.electronAPI.xxx is not a function":**
    *   Did you restart the Electron app? (Preload changes require a restart).
*   **"White Screen on Startup":**
    *   Check `src/ipc/handlers/system.ts`. Ensure the `preload` path is correct.

## 8. Frontend Integration

Once your IPC handler is ready, do not call it directly from your React components.
Please refer to **[Frontend Architecture & State Management](./ipc-frontend.md)** to learn how to integrate your new API into the Store architecture.