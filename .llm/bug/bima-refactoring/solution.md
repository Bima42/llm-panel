# Bug Resolution: Bima Refactoring (IPC Import Aliases)

## 1. Issue Description
Following a refactoring commit (`013bcce` and `673c01b`), the application failed to start. The refactoring involved cleaning up imports in the **Main Process** (specifically `app/src/ipc/handlers/database.ts`) to use the `@/` alias instead of relative paths (e.g., `../../types/...`).

### Symptoms
- `npm start` failed during the build phase.
- The Electron application window did not open.
- Error message in terminal:
  ```
  [vite]: Rollup failed to resolve import "@/types/TSettings" from ".../app/src/ipc/handlers/database.ts".
  ```
- Error message from Electron:
  ```
  Cannot find module '.../app/.vite/build/main.js'
  ```

## 2. Technical Analysis & Root Cause

### The Architecture
The application uses **Electron Forge with Vite**. This architecture splits the build process into three distinct configurations:
1.  **Renderer Process:** Handles the React UI (`vite.renderer.config.ts`).
2.  **Main Process:** Handles the Node.js backend/Electron main thread (`vite.main.config.ts`).
3.  **Preload Scripts:** Bridges the two (`vite.preload.config.ts`).

### The Root Cause
The error occurred because of a configuration mismatch between the **TypeScript compiler** and the **Vite Bundler for the Main Process**.

1.  **TypeScript (`tsconfig.json`):** Was correctly configured with `paths: { "@/*": ["./src/*"] }`. This is why the IDE (VS Code) did not show any syntax errors when the colleague changed the imports.
2.  **Renderer Config (`vite.renderer.config.ts`):** Was correctly configured with `resolve.alias`. The frontend could use `@/`.
3.  **Main Config (`vite.main.config.ts`):** **Was empty.** It did not have the `resolve.alias` configuration. Consequently, when Vite tried to bundle the Main process code, it encountered `@/types/...` and did not know how to resolve the `@` symbol to the `src` directory.

## 3. Solution Implemented

To resolve this permanently and allow the use of clean aliases (`@/`) throughout the entire project (Frontend and Backend), we updated the Vite configurations for the Main and Preload processes.

### Step 1: Update `vite.main.config.ts`
We injected the alias resolution logic into the main process configuration.

```typescript
import { defineConfig } from 'vite';
import path from 'path';

export default defineConfig({
    resolve: {
        alias: {
            '@': path.resolve(__dirname, '../src'),
        },
    },
});
```

### Step 2: Update `vite.preload.config.ts`
We applied the same configuration to the preload script to ensure consistency and prevent future issues if shared types are imported there.

```typescript
import { defineConfig } from 'vite';
import path from 'path';

export default defineConfig({
    resolve: {
        alias: {
            '@': path.resolve(__dirname, '../src'),
        },
    },
});
```

### Step 3: Code Verification
1.  **Reverted Workaround:** We initially reverted `database.ts` to relative paths to confirm the app could start.
2.  **Applied Config:** We applied the config changes above.
3.  **Restored Aliases:** The code in `database.ts` can now safely use:
    ```typescript
    import { Chat } from '@/types/TChat'; // Now works in Main Process
    ```

## 4. Conclusion
The build pipeline is now unified. The `@` alias is correctly resolved in all three environments:
- **IDE** (via `tsconfig.json`)
- **Renderer** (via `vite.renderer.config.ts`)
- **Main/Preload** (via `vite.main.config.ts` / `vite.preload.config.ts`)

The application builds and starts successfully.