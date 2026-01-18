import { app } from 'electron';
import { registerIPC } from './ipc/server';
import { initialize } from './ipc/handlers/database';
import { loadCommandsRegistry } from './ipc/handlers/commands-registry';
import { createMainWindow } from './ipc/handlers/system';

// Handle creating/removing shortcuts on Windows when installing/uninstalling.
if (require('electron-squirrel-startup')) {
  app.quit();
}

app.whenReady().then(async () => {
  await initialize();
  await loadCommandsRegistry();

  registerIPC();

  await createMainWindow();

  app.on('activate', () => {
    // On OS X it's common to re-create a window in the app when the
    // dock icon is clicked and there are no other windows open.
    createMainWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});