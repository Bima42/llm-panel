import { contextBridge, ipcRenderer } from 'electron';
import { databaseApiContract, DatabaseAPI } from './db/database-contract';

// ============================================================================
// TYPE DEFINITIONS
// ============================================================================

// Interface for the directory reading result
interface DirectoryResult {
  path: string;
  files: string[];
  error?: string;
}

// Interface for the full Electron API exposed to the renderer
interface ElectronAPI {
  openDirectory: () => Promise<DirectoryResult>;
  database: DatabaseAPI;
  getInitialSystemTheme: () => Promise<boolean>; // Returns true if dark mode is on
  onSystemThemeChange: (callback: (isDarkMode: boolean) => void) => () => void; // Returns a cleanup function
}

// ============================================================================
// API GENERATION & EXPOSURE
// ============================================================================

const createDatabasePreloadAPI = (): DatabaseAPI => {
  const api: Partial<DatabaseAPI> = {};
  
  for (const [key, channel] of Object.entries(databaseApiContract)) {
    const apiKey = key as keyof DatabaseAPI;
    (api[apiKey] as any) = (...args: any[]) => ipcRenderer.invoke(channel, ...args);
  }
  
  return api as DatabaseAPI;
};


contextBridge.exposeInMainWorld('electronAPI', {
  openDirectory: () => ipcRenderer.invoke('dialog:openDirectory'),
  database: createDatabasePreloadAPI(),
  getInitialSystemTheme: () => ipcRenderer.invoke('theme:system:get'),
  onSystemThemeChange: (callback: (isDarkMode: boolean) => void) => {
    const handler = (_event: unknown, isDarkMode: boolean) => callback(isDarkMode);
    ipcRenderer.on('theme:system:updated', handler);
    return () => ipcRenderer.removeListener('theme:system:updated', handler);
  }
});


// ============================================================================
// GLOBAL WINDOW TYPE AUGMENTATION
// ============================================================================

declare global {
  interface Window {
    electronAPI: ElectronAPI;
  }
}