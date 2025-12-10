import { exposeIPC } from './ipc/client';
import { ElectronAPI } from './ipc/types';
import { contextBridge } from 'electron';

contextBridge.exposeInMainWorld('env', {
    isMac: process.platform === 'darwin'
});

exposeIPC();

declare global {
    interface Window {
        electronAPI: ElectronAPI;
    }
}
