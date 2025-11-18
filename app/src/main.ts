import { app, BrowserWindow, ipcMain, dialog, nativeTheme } from 'electron';
import path from 'node:path';
import fs from 'node:fs';
import { database } from './db/database';
import { agent } from './agent/agent-ipc';

// Handle creating/removing shortcuts on Windows when installing/uninstalling.
if (require('electron-squirrel-startup')) {
  app.quit();
}

// Interface for the directory reading result
interface DirectoryResult {
  path: string;
  files: string[];
  error?: string;
}

// Handler to open a directory and read its content
async function handleOpenDirectory(): Promise<DirectoryResult> {
  const { canceled, filePaths } = await dialog.showOpenDialog({
    properties: ['openDirectory']
  });
  
  if (!canceled && filePaths.length > 0) {
    try {
      const files = await fs.promises.readdir(filePaths[0]);
      return { path: filePaths[0], files };
    } catch (error) {
      console.error('Error reading directory:', error);
      return { 
        path: '', 
        files: [], 
        error: error instanceof Error ? error.message : 'Unknown error' 
      };
    }
  }
  
  return { path: '', files: [] };
}

const createWindow = (): void => {
  const mainWindow = new BrowserWindow({
    width: 800,
    height: 600,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
    },
  });

  nativeTheme.on('updated', () => {
    mainWindow.webContents.send(
      'theme:system:updated', 
      nativeTheme.shouldUseDarkColors
    );
  });

  if (MAIN_WINDOW_VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(MAIN_WINDOW_VITE_DEV_SERVER_URL);
  } else {
    mainWindow.loadFile(path.join(__dirname, `../renderer/${MAIN_WINDOW_VITE_NAME}/index.html`));
  }

  mainWindow.webContents.openDevTools();
};

app.whenReady().then(async () => {
  await database.initialize();
  database.registerIPC();
  agent.registerIPC(database);
  
  ipcMain.handle('dialog:openDirectory', handleOpenDirectory);
  ipcMain.handle('theme:system:get', () => nativeTheme.shouldUseDarkColors);

  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

declare const MAIN_WINDOW_VITE_DEV_SERVER_URL: string;
declare const MAIN_WINDOW_VITE_NAME: string;