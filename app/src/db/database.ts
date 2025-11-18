import fs from 'node:fs/promises';
import path from 'node:path';
import { ipcMain, IpcMainInvokeEvent } from 'electron';
import { Chat, CreateChatInput, UpdateChatInput } from '../types/TChat';
import { Prompt, CreatePromptInput, UpdatePromptInput } from '../types/TPrompt';
import { Settings, DEFAULT_SETTINGS } from '../types/TSettings';
import { databaseApiContract, DatabaseAPI } from './database-contract';

// ============================================================================
// CONSTANTS - Path de base de données
// ============================================================================

const APP_DATA_PATH = path.join(__dirname, '../../../database');
const CHATS_FOLDER = path.join(APP_DATA_PATH, 'chats');
const PROMPTS_FOLDER = path.join(APP_DATA_PATH, 'prompts');
const SETTINGS_FILE = path.join(APP_DATA_PATH, 'settings.json');

// ============================================================================
// DATABASE CLASS
// ============================================================================

class Database {
    async initialize(): Promise<void> {
        try {
            await fs.mkdir(CHATS_FOLDER, { recursive: true });
            await fs.mkdir(PROMPTS_FOLDER, { recursive: true });

            try {
                await fs.access(SETTINGS_FILE);
            } catch {
                await fs.writeFile(SETTINGS_FILE, JSON.stringify(DEFAULT_SETTINGS, null, 2), 'utf-8');
                console.log('✅ Settings file created with default values');
            }

            console.log('✅ Database initialized successfully');
        } catch (error) {
            console.error('❌ Error initializing database:', error);
            throw error;
        }
    }

    // ==========================================================================
    // SETTINGS
    // ==========================================================================

    async getSettings(): Promise<Settings> {
        try {
            const data = await fs.readFile(SETTINGS_FILE, 'utf-8');
            return JSON.parse(data) as Settings;
        } catch (error) {
            console.error('❌ Error reading settings:', error);
            throw error;
        }
    }

    async updateSettings(settings: Settings): Promise<void> {
        try {
            await fs.writeFile(SETTINGS_FILE, JSON.stringify(settings, null, 2), 'utf-8');
            console.log('✅ Settings updated successfully');
        } catch (error) {
            console.error('❌ Error updating settings:', error);
            throw error;
        }
    }

    // ==========================================================================
    // CHATS
    // ==========================================================================

    async getAllChats(): Promise<Chat[]> {
        try {
            const files = await fs.readdir(CHATS_FOLDER);
            const jsonFiles = files.filter((file) => file.endsWith('.json'));

            const chats: Chat[] = [];
            for (const file of jsonFiles) {
                try {
                    const filePath = path.join(CHATS_FOLDER, file);
                    const data = await fs.readFile(filePath, 'utf-8');
                    const chat = JSON.parse(data) as Chat;
                    chats.push(chat);
                } catch (error) {
                    console.error(`❌ Error reading chat file ${file}:`, error);
                }
            }

            return chats;
        } catch (error) {
            console.error('❌ Error getting all chats:', error);
            throw error;
        }
    }

    async getChatById(id: string): Promise<Chat | null> {
        try {
            const filePath = path.join(CHATS_FOLDER, `${id}.json`);
            const data = await fs.readFile(filePath, 'utf-8');
            return JSON.parse(data) as Chat;
        } catch (error) {
            if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
                return null;
            }
            console.error(`❌ Error reading chat ${id}:`, error);
            throw error;
        }
    }

    async createChat(input: CreateChatInput): Promise<Chat> {
        try {
            const settings = await this.getSettings();
            const id = crypto.randomUUID();
            const now = Date.now();

            const chat: Chat = {
                id,
                ...input,
                text: input.text ?? '', // default empty
                messages: input.messages ?? [],
                slash_command_output_sections: input.slash_command_output_sections ?? [],
                fileExclusions:
                    input.fileExclusions.length > 0 ? input.fileExclusions : [...settings.globalFileExclusions],
                createdAt: now,
                updatedAt: now
            };

            const filePath = path.join(CHATS_FOLDER, `${id}.json`);
            await fs.writeFile(filePath, JSON.stringify(chat, null, 2), 'utf-8');

            console.log(`✅ Chat created: ${id}`);
            return chat;
        } catch (error) {
            console.error('❌ Error creating chat:', error);
            throw error;
        }
    }

    async updateChat(id: string, updates: UpdateChatInput): Promise<Chat> {
        try {
            const chat = await this.getChatById(id);
            if (!chat) {
                throw new Error(`Chat ${id} not found`);
            }

            const updatedChat: Chat = {
                ...chat,
                ...updates,
                updatedAt: Date.now()
            };

            const filePath = path.join(CHATS_FOLDER, `${id}.json`);
            await fs.writeFile(filePath, JSON.stringify(updatedChat, null, 2), 'utf-8');

            console.log(`✅ Chat updated: ${id}`);
            return updatedChat;
        } catch (error) {
            console.error(`❌ Error updating chat ${id}:`, error);
            throw error;
        }
    }

    async deleteChat(id: string): Promise<void> {
        try {
            const filePath = path.join(CHATS_FOLDER, `${id}.json`);
            await fs.unlink(filePath);
            console.log(`✅ Chat deleted: ${id}`);
        } catch (error) {
            if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
                console.warn(`⚠️ Chat ${id} already deleted or doesn't exist`);
                return;
            }
            console.error(`❌ Error deleting chat ${id}:`, error);
            throw error;
        }
    }

    // ==========================================================================
    // PROMPTS
    // ==========================================================================

    async getAllPrompts(): Promise<Prompt[]> {
        try {
            const files = await fs.readdir(PROMPTS_FOLDER);
            const jsonFiles = files.filter((file) => file.endsWith('.json'));

            const prompts: Prompt[] = [];
            for (const file of jsonFiles) {
                try {
                    const filePath = path.join(PROMPTS_FOLDER, file);
                    const data = await fs.readFile(filePath, 'utf-8');
                    const prompt = JSON.parse(data) as Prompt;
                    prompts.push(prompt);
                } catch (error) {
                    console.error(`❌ Error reading prompt file ${file}:`, error);
                }
            }

            return prompts;
        } catch (error) {
            console.error('❌ Error getting all prompts:', error);
            throw error;
        }
    }

    async getPromptById(id: string): Promise<Prompt | null> {
        try {
            const filePath = path.join(PROMPTS_FOLDER, `${id}.json`);
            const data = await fs.readFile(filePath, 'utf-8');
            return JSON.parse(data) as Prompt;
        } catch (error) {
            if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
                return null;
            }
            console.error(`❌ Error reading prompt ${id}:`, error);
            throw error;
        }
    }

    async createPrompt(input: CreatePromptInput): Promise<Prompt> {
        try {
            const id = crypto.randomUUID();
            const now = Date.now();

            const prompt: Prompt = {
                id,
                ...input,
                createdAt: now,
                updatedAt: now
            };

            const filePath = path.join(PROMPTS_FOLDER, `${id}.json`);
            await fs.writeFile(filePath, JSON.stringify(prompt, null, 2), 'utf-8');

            console.log(`✅ Prompt created: ${id}`);
            return prompt;
        } catch (error) {
            console.error('❌ Error creating prompt:', error);
            throw error;
        }
    }

    async updatePrompt(id: string, updates: UpdatePromptInput): Promise<void> {
        try {
            const prompt = await this.getPromptById(id);
            if (!prompt) {
                throw new Error(`Prompt ${id} not found`);
            }

            const updatedPrompt: Prompt = {
                ...prompt,
                ...updates,
                updatedAt: Date.now()
            };

            const filePath = path.join(PROMPTS_FOLDER, `${id}.json`);
            await fs.writeFile(filePath, JSON.stringify(updatedPrompt, null, 2), 'utf-8');

            console.log(`✅ Prompt updated: ${id}`);
        } catch (error) {
            console.error(`❌ Error updating prompt ${id}:`, error);
            throw error;
        }
    }

    async deletePrompt(id: string): Promise<void> {
        try {
            const filePath = path.join(PROMPTS_FOLDER, `${id}.json`);
            await fs.unlink(filePath);
            console.log(`✅ Prompt deleted: ${id}`);
        } catch (error) {
            if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
                console.warn(`⚠️ Prompt ${id} already deleted or doesn't exist`);
                return;
            }
            console.error(`❌ Error deleting prompt ${id}:`, error);
            throw error;
        }
    }

    // ==========================================================================
    // IPC REGISTRATION
    // ==========================================================================

    registerIPC(): void {
        const handlers: { [K in keyof DatabaseAPI]: (event: IpcMainInvokeEvent, ...args: any[]) => Promise<any> } = {
            getSettings: () => this.getSettings(),
            updateSettings: (_, settings) => this.updateSettings(settings),
            getAllChats: () => this.getAllChats(),
            getChatById: (_, id) => this.getChatById(id),
            createChat: (_, input) => this.createChat(input),
            updateChat: (_, id, updates) => this.updateChat(id, updates),
            deleteChat: (_, id) => this.deleteChat(id),
            getAllPrompts: () => this.getAllPrompts(),
            getPromptById: (_, id) => this.getPromptById(id),
            createPrompt: (_, input) => this.createPrompt(input),
            updatePrompt: (_, id, updates) => this.updatePrompt(id, updates),
            deletePrompt: (_, id) => this.deletePrompt(id)
        };

        for (const [apiKey, channel] of Object.entries(databaseApiContract)) {
            const key = apiKey as keyof DatabaseAPI;
            ipcMain.handle(channel, handlers[key]);
        }

        console.log('✅ Database IPC handlers registered dynamically');
    }
}

// ============================================================================
// EXPORT SINGLETON
// ============================================================================

export const database = new Database();
