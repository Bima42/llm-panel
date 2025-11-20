import { exposeIPC } from './ipc/client';
import { ElectronAPI } from './ipc/types';

exposeIPC();

declare global {
  interface Window {
    electronAPI: ElectronAPI;
  }
}