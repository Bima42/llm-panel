import { contextBridge, ipcRenderer } from 'electron';

// Interface for the directory reading result
interface DirectoryResult {
  path: string;
  files: string[];
  error?: string;
}

// Interface for the Electron API exposed to the renderer
interface ElectronAPI {
  openDirectory: () => Promise<DirectoryResult>;
}

// Expose the API to communicate with the main process
contextBridge.exposeInMainWorld('electronAPI', {
  openDirectory: () => ipcRenderer.invoke('dialog:openDirectory')
} as ElectronAPI);

// Declare the global Window interface augmentation
declare global {
  interface Window {
    electronAPI: ElectronAPI;
  }
}