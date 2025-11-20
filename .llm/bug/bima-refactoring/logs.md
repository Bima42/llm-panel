Server Logs:
```
❯ npm start

> llm-panel@1.0.0 start
> electron-forge start

✔ Checking your system
✔ Locating application
✔ Loading configuration
✔ Preparing native dependencies [0.2s]
✔ Running generateAssets hook
✔ Running preStart hook
  ✔ [plugin-vite] Preparing Vite bundles
    ✔ Launched Vite dev servers for renderer process code [0.5s]
      ✔ Target main_window
        › ➜  Local:   http://localhost:5173/
          ➜  Network: use --host to expose
    ⚠ Built main process and preload bundles [0.0s]
      ✖ Building src/main.ts target
        › [vite]: Rollup failed to resolve import "@/types/TSettings" from
          "/Users/eddiebennacer/Documents/Programming/Work/llm-panel/app/src/ipc/handlers/database.ts".
          This is most likely unintended because it can break your application at runtime.
          If you do want to externalize this module explicitly add it to
          `build.rollupOptions.external`
      ✔ Building src/preload.ts target
✔ Launched Electron app. Type rs in terminal to restart main process.

1:15:04 PM [vite]: Rollup failed to resolve import "@/types/TSettings" from "/Users/eddiebennacer/Documents/Programming/Work/llm-panel/app/src/ipc/handlers/database.ts".
This is most likely unintended because it can break your application at runtime.
If you do want to externalize this module explicitly add it to
`build.rollupOptions.external`
1:15:04 PM [@electron-forge/plugin-vite] target built src/preload.ts
```

Electron Notification:
```
Unable to find Electron app at /Users/eddiebennacer/Documents/Programming/Work/llm-panel/app

Cannot find module '/Users/eddiebennacer/Documents/Programming/Work/llm-panel/app/.vite/build/main.js'. Please verify that the package.json has a valid "main" entry
```