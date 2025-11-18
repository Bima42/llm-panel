import { Chat, CreateChatInput, UpdateChatInput } from '../types/TChat';
import { Prompt, CreatePromptInput, UpdatePromptInput } from '../types/TPrompt';
import { Settings } from '../types/TSettings';

/**
 * Defines the contract for the database API.
 * Maps method names to IPC channel names.
 * This is the safe, shared part of the API definition.
 */
export const databaseApiContract = {
  // Settings
  getSettings: 'db:getSettings',
  updateSettings: 'db:updateSettings',
  
  // Chats
  getAllChats: 'db:getAllChats',
  getChatById: 'db:getChatById',
  createChat: 'db:createChat',
  updateChat: 'db:updateChat',
  deleteChat: 'db:deleteChat',
  
  // Prompts
  getAllPrompts: 'db:getAllPrompts',
  getPromptById: 'db:getPromptById',
  createPrompt: 'db:createPrompt',
  updatePrompt: 'db:updatePrompt',
  deletePrompt: 'db:deletePrompt',
} as const;


/**
 * Defines the TypeScript type for the database API that will be exposed
 * to the renderer process. This is the single source of truth for the API's shape.
 */
export type DatabaseAPI = {
  getSettings: () => Promise<Settings>;
  updateSettings: (settings: Settings) => Promise<void>;
  
  getAllChats: () => Promise<Chat[]>;
  getChatById: (id: string) => Promise<Chat | null>;
  createChat: (input: CreateChatInput) => Promise<Chat>;
  updateChat: (id: string, updates: UpdateChatInput) => Promise<Chat>;
  deleteChat: (id: string) => Promise<void>;
  
  getAllPrompts: () => Promise<Prompt[]>;
  getPromptById: (id: string) => Promise<Prompt | null>;
  createPrompt: (input: CreatePromptInput) => Promise<Prompt>;
  updatePrompt: (id: string, updates: UpdatePromptInput) => Promise<void>;
  deletePrompt: (id: string) => Promise<void>;
};