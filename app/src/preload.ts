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
});


// ============================================================================
// GLOBAL WINDOW TYPE AUGMENTATION
// ============================================================================

declare global {
  interface Window {
    electronAPI: ElectronAPI;
  }
}