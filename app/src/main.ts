import { app, BrowserWindow } from 'electron';
import { registerIPC } from './ipc/server';
import { initialize } from './ipc/handlers/database';
import { loadCommandsRegistry } from './ipc/handlers/commands-registry';
import { createMainWindow, setupNativeThemeListener } from './ipc/handlers/system';
import { setupApplicationMenu } from './ipc/handlers/menu';
import started from 'electron-squirrel-startup';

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

  createMainWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    }
  });
});

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
        app.quit();
    }
});
