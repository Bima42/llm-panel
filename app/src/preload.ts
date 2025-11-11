import { contextBridge, ipcRenderer } from 'electron';
import { Chat, CreateChatInput, UpdateChatInput } from './types/TChat';
import { Prompt, CreatePromptInput, UpdatePromptInput } from './types/TPrompt';
import { Settings } from './types/TSettings';

// Interface for the directory reading result
interface DirectoryResult {
  path: string;
  files: string[];
  error?: string;
}

// Interface for the Database API exposed to the renderer
interface DatabaseAPI {
  // Settings
  getSettings: () => Promise<Settings>;
  updateSettings: (settings: Settings) => Promise<void>;
  
  // Chats
  getAllChats: () => Promise<Chat[]>;
  getChatById: (id: string) => Promise<Chat | null>;
  createChat: (input: CreateChatInput) => Promise<Chat>;
  updateChat: (id: string, updates: UpdateChatInput) => Promise<void>;
  deleteChat: (id: string) => Promise<void>;
  
  // Prompts
  getAllPrompts: () => Promise<Prompt[]>;
  getPromptById: (id: string) => Promise<Prompt | null>;
  createPrompt: (input: CreatePromptInput) => Promise<Prompt>;
  updatePrompt: (id: string, updates: UpdatePromptInput) => Promise<void>;
  deletePrompt: (id: string) => Promise<void>;
}

// Interface for the Electron API exposed to the renderer
interface ElectronAPI {
  openDirectory: () => Promise<DirectoryResult>;
  database: DatabaseAPI;
}

// Expose the API to communicate with the main process
contextBridge.exposeInMainWorld('electronAPI', {
  openDirectory: () => ipcRenderer.invoke('dialog:openDirectory'),
  
  database: {
    // Settings
    getSettings: () => ipcRenderer.invoke('db:getSettings'),
    updateSettings: (settings: Settings) => ipcRenderer.invoke('db:updateSettings', settings),
    
    // Chats
    getAllChats: () => ipcRenderer.invoke('db:getAllChats'),
    getChatById: (id: string) => ipcRenderer.invoke('db:getChatById', id),
    createChat: (input: CreateChatInput) => ipcRenderer.invoke('db:createChat', input),
    updateChat: (id: string, updates: UpdateChatInput) => ipcRenderer.invoke('db:updateChat', id, updates),
    deleteChat: (id: string) => ipcRenderer.invoke('db:deleteChat', id),
    
    // Prompts
    getAllPrompts: () => ipcRenderer.invoke('db:getAllPrompts'),
    getPromptById: (id: string) => ipcRenderer.invoke('db:getPromptById', id),
    createPrompt: (input: CreatePromptInput) => ipcRenderer.invoke('db:createPrompt', input),
    updatePrompt: (id: string, updates: UpdatePromptInput) => ipcRenderer.invoke('db:updatePrompt', id, updates),
    deletePrompt: (id: string) => ipcRenderer.invoke('db:deletePrompt', id),
  }
} as ElectronAPI);

// Declare the global Window interface augmentation
declare global {
  interface Window {
    electronAPI: ElectronAPI;
  }
}