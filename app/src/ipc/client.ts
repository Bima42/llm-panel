import { contextBridge, ipcRenderer } from 'electron';
import { ElectronAPI } from './types';

export function exposeIPC(): void {
    const api: ElectronAPI = {
        system: {
            openDirectory: () => ipcRenderer.invoke('sys:openDirectory'),
            getInitialSystemTheme: () => ipcRenderer.invoke('sys:theme:get'),
            onSystemThemeChange: (callback) => {
                const handler = (_: any, isDark: boolean) => callback(isDark);
                ipcRenderer.on('sys:theme:updated', handler);
                return () => ipcRenderer.removeListener('sys:theme:updated', handler);
            },
            readFileContent: (filePath: string) => ipcRenderer.invoke('file:read', filePath),
            readFileTree: (folderPath: string, fileExclusions?: string[]) =>
                ipcRenderer.invoke('file:readFileTree', folderPath, fileExclusions),
            readTree: (folderPath: string, fileExclusions?: string[]) =>
                ipcRenderer.invoke('file:readTree', folderPath, fileExclusions)
        },

        database: {
            getSettings: () => ipcRenderer.invoke('db:getSettings'),
            updateSettings: (s) => ipcRenderer.invoke('db:updateSettings', s),
            getAllChats: () => ipcRenderer.invoke('db:getAllChats'),
            getChatById: (id) => ipcRenderer.invoke('db:getChatById', id),
            createChat: (input) => ipcRenderer.invoke('db:createChat', input),
            updateChat: (id, up) => ipcRenderer.invoke('db:updateChat', id, up),
            deleteChat: (id) => ipcRenderer.invoke('db:deleteChat', id),
            getAllPrompts: () => ipcRenderer.invoke('db:getAllPrompts'),
            getPromptById: (id) => ipcRenderer.invoke('db:getPromptById', id),
            createPrompt: (input) => ipcRenderer.invoke('db:createPrompt', input),
            updatePrompt: (id, up) => ipcRenderer.invoke('db:updatePrompt', id, up),
            deletePrompt: (id) => ipcRenderer.invoke('db:deletePrompt', id)
        },

        agent: {
            stream: (msgs, model) => ipcRenderer.invoke('agent:stream', msgs, model),
            cancel: () => ipcRenderer.invoke('agent:cancel'),
            validateApiKey: (key) => ipcRenderer.invoke('agent:validateApiKey', key),
            getModels: () => ipcRenderer.invoke('agent:getModels'),
            onStreamChunk: (callback) => {
                const handler = (_: any, chunk: string) => callback(chunk);
                ipcRenderer.on('agent:stream:chunk', handler);
                return () => ipcRenderer.removeListener('agent:stream:chunk', handler);
            },
            onStreamError: (callback) => {
                const handler = (_: any, error: string) => callback(error);
                ipcRenderer.on('agent:stream:error', handler);
                return () => ipcRenderer.removeListener('agent:stream:error', handler);
            },
            onStreamEnd: (callback) => {
                const handler = () => callback();
                ipcRenderer.on('agent:stream:end', handler);
                return () => ipcRenderer.removeListener('agent:stream:end', handler);
            }
        },

        commands: {
            getRegistry: () => ipcRenderer.invoke('commands:getRegistry'),
            execute: (executable, args, cwd) => ipcRenderer.invoke('commands:execute', executable, args, cwd),
            executeCustom: (commandName, executable, args) =>
                ipcRenderer.invoke('commands:executeCustom', commandName, executable, args)
        },

        images: {
            save: (uuid, extension, buffer) =>
                ipcRenderer.invoke('images:save', uuid, extension, buffer),
            read: (uuid, extension) =>
                ipcRenderer.invoke('images:read', uuid, extension),
            delete: (entries) =>
                ipcRenderer.invoke('images:delete', entries)
        }
    };

    contextBridge.exposeInMainWorld('electronAPI', api);
}