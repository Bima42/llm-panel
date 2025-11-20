import { BrowserWindow, dialog, nativeTheme } from 'electron';
import path from 'node:path';
import fs from 'node:fs/promises';
import { DirectoryResult } from '../types';

// Declarations for Vite-injected variables
declare const MAIN_WINDOW_VITE_DEV_SERVER_URL: string;
declare const MAIN_WINDOW_VITE_NAME: string;

let mainWindow: BrowserWindow | null = null;

export interface SystemEvents {
  onSystemThemeChange: (callback: (isDark: boolean) => void) => () => void;
}

/**
 * Creates or restores the main application window.
 */
export async function createMainWindow(): Promise<BrowserWindow> {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.focus();
    return mainWindow;
  }

  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    titleBarStyle: 'hidden',
    titleBarOverlay: {
      color: '#00000000',
      symbolColor: '#ffffff',
      height: 30
    },
    // ---------------------------------
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
    },
  });

  // Theme handling
  nativeTheme.on('updated', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('sys:theme:updated', nativeTheme.shouldUseDarkColors);
    }
  });

  // Load content
  if (MAIN_WINDOW_VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(MAIN_WINDOW_VITE_DEV_SERVER_URL);
  } else {
    mainWindow.loadFile(path.join(__dirname, `../renderer/${MAIN_WINDOW_VITE_NAME}/index.html`));
  }

  // DevTools
  mainWindow.webContents.openDevTools();

  return mainWindow;
}

/**
 * Opens a directory selection dialog and returns the file list.
 */
export async function openDirectory(): Promise<DirectoryResult> {
  const { canceled, filePaths } = await dialog.showOpenDialog({
    properties: ['openDirectory']
  });
  
  if (!canceled && filePaths.length > 0) {
    try {
      const files = await fs.readdir(filePaths[0]);
      return { path: filePaths[0], files };
    } catch (error) {
      return { 
        path: '', 
        files: [], 
        error: error instanceof Error ? error.message : 'Unknown error' 
      };
    }
  }
  return { path: '', files: [] };
}

/**
 * Returns the current system theme state.
 */
export async function getInitialSystemTheme(): Promise<boolean> {
  return nativeTheme.shouldUseDarkColors;
}