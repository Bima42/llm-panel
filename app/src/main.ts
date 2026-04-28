import { app, BrowserWindow } from "electron";
import started from "electron-squirrel-startup";
import { loadCommandsRegistry } from "./ipc/handlers/commands-registry";
import { initialize } from "./ipc/handlers/database";
import { setupApplicationMenu } from "./ipc/handlers/menu";
import { createMainWindow, setupNativeThemeListener } from "./ipc/handlers/system";
import { registerIPC } from "./ipc/server";

// Handle creating/removing shortcuts on Windows when installing/uninstalling.
if (started) {
  app.quit();
}

app.whenReady().then(async () => {
  await initialize();
  await loadCommandsRegistry();

  registerIPC();
  setupNativeThemeListener();
  setupApplicationMenu();

  await createMainWindow();

  app.on("activate", async () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      await createMainWindow();
    }
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});
