import { useCallback } from 'react';
import { Chat, CreateChatInput, UpdateChatInput } from '../types/TChat';
import { Prompt, CreatePromptInput, UpdatePromptInput } from '../types/TPrompt';
import { Settings } from '../types/TSettings';

/**
 * Hook pour interagir avec la base de données locale
 * Expose toutes les fonctions de la database via IPC
 */
export function useDatabase() {
  // ==========================================================================
  // SETTINGS
  // ==========================================================================

  const getSettings = useCallback(async (): Promise<Settings> => {
    return await window.electronAPI.database.getSettings();
  }, []);

  const updateSettings = useCallback(async (settings: Settings): Promise<void> => {
    return await window.electronAPI.database.updateSettings(settings);
  }, []);

  // ==========================================================================
  // CHATS
  // ==========================================================================

  const getAllChats = useCallback(async (): Promise<Chat[]> => {
    return await window.electronAPI.database.getAllChats();
  }, []);

  const getChatById = useCallback(async (id: string): Promise<Chat | null> => {
    return await window.electronAPI.database.getChatById(id);
  }, []);

  const createChat = useCallback(async (input: CreateChatInput): Promise<Chat> => {
    return await window.electronAPI.database.createChat(input);
  }, []);

  const updateChat = useCallback(async (id: string, updates: UpdateChatInput): Promise<void> => {
    return await window.electronAPI.database.updateChat(id, updates);
  }, []);

  const deleteChat = useCallback(async (id: string): Promise<void> => {
    return await window.electronAPI.database.deleteChat(id);
  }, []);

  // ==========================================================================
  // PROMPTS
  // ==========================================================================

  const getAllPrompts = useCallback(async (): Promise<Prompt[]> => {
    return await window.electronAPI.database.getAllPrompts();
  }, []);

  const getPromptById = useCallback(async (id: string): Promise<Prompt | null> => {
    return await window.electronAPI.database.getPromptById(id);
  }, []);

  const createPrompt = useCallback(async (input: CreatePromptInput): Promise<Prompt> => {
    return await window.electronAPI.database.createPrompt(input);
  }, []);

  const updatePrompt = useCallback(async (id: string, updates: UpdatePromptInput): Promise<void> => {
    return await window.electronAPI.database.updatePrompt(id, updates);
  }, []);

  const deletePrompt = useCallback(async (id: string): Promise<void> => {
    return await window.electronAPI.database.deletePrompt(id);
  }, []);

  // ==========================================================================
  // RETURN ALL METHODS
  // ==========================================================================

  return {
    // Settings
    getSettings,
    updateSettings,
    
    // Chats
    getAllChats,
    getChatById,
    createChat,
    updateChat,
    deleteChat,
    
    // Prompts
    getAllPrompts,
    getPromptById,
    createPrompt,
    updatePrompt,
    deletePrompt,
  };
}