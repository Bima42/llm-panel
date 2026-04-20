import fs from 'node:fs/promises';
import path from 'node:path';
import { SavedChat, CreateChatInput, UpdateChatInput } from '@/types/TChat';
import { Prompt, CreatePromptInput, UpdatePromptInput } from '@/types/TPrompt';
import { Settings, DEFAULT_SETTINGS } from '@/types/TSettings';
import { Mutex } from 'async-mutex';
import { IMAGES_FOLDER, deleteImages } from './images';

// ============================================================================
// CONSTANTS
// ============================================================================

const APP_DATA_PATH = path.join(__dirname, '../../../database');
const CHATS_FOLDER = path.join(APP_DATA_PATH, 'chats');
const PROMPTS_FOLDER = path.join(APP_DATA_PATH, 'prompts');
const SETTINGS_FILE = path.join(APP_DATA_PATH, 'settings.json');

// ============================================================================
// INITIALIZATION
// ============================================================================

const chatLocks = new Map<string, Mutex>();

function getLock(id: string): Mutex {
    if (!chatLocks.has(id)) {
        chatLocks.set(id, new Mutex());
    }
    return chatLocks.get(id)!;
}

export async function initialize(): Promise<void> {
    try {
        await fs.mkdir(CHATS_FOLDER, { recursive: true });
        await fs.mkdir(PROMPTS_FOLDER, { recursive: true });
        await fs.mkdir(IMAGES_FOLDER, { recursive: true });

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

// ============================================================================
// SETTINGS
// ============================================================================

export async function getSettings(): Promise<Settings> {
    try {
        const data = await fs.readFile(SETTINGS_FILE, 'utf-8');
        return JSON.parse(data) as Settings;
    } catch (error) {
        console.error('❌ Error reading settings:', error);
        // Return default settings if file read fails (fallback)
        return DEFAULT_SETTINGS;
    }
}

export async function updateSettings(settings: Settings): Promise<void> {
    try {
        await fs.writeFile(SETTINGS_FILE, JSON.stringify(settings, null, 2), 'utf-8');
        console.log('✅ Settings updated successfully');
    } catch (error) {
        console.error('❌ Error updating settings:', error);
        throw error;
    }
}

// ============================================================================
// CHATS
// ============================================================================

export async function getAllChats(): Promise<SavedChat[]> {
    try {
        const files = await fs.readdir(CHATS_FOLDER);
        const jsonFiles = files.filter((file) => file.endsWith('.json'));

        const chats: SavedChat[] = [];
        for (const file of jsonFiles) {
            try {
                const filePath = path.join(CHATS_FOLDER, file);
                const data = await fs.readFile(filePath, 'utf-8');
                const chat = JSON.parse(data) as SavedChat;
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

export async function getChatById(id: string): Promise<SavedChat | null> {
    const filePath = path.join(CHATS_FOLDER, `${id}.json`);
    try {
        const data = await fs.readFile(filePath, 'utf-8');
        return JSON.parse(data) as SavedChat;
    } catch (error: any) {
        if (error.code === 'ENOENT') {
            return null;
        }
        throw error;
    }
}

export async function updateChat(id: string, updates: UpdateChatInput): Promise<SavedChat> {
    const lock = getLock(id);

    return lock.runExclusive(async () => {
        const filePath = path.join(CHATS_FOLDER, `${id}.json`);
        const tempFilePath = `${filePath}.${Date.now()}.tmp`;

        try {
            const chat = await getChatById(id);
            if (!chat) {
                throw new Error(`Chat ${id} not found`);
            }

            const updatedChat: SavedChat = {
                ...chat,
                ...updates,
                updatedAt: Date.now()
            };

            await fs.writeFile(tempFilePath, JSON.stringify(updatedChat, null, 2), 'utf-8');
            await fs.rename(tempFilePath, filePath);

            console.log(`✅ Chat updated successfully: ${id}`);
            return updatedChat;
        } catch (error) {
            console.error(`❌ Error updating chat ${id}:`, error);
            throw error;
        } finally {
            if (!lock.isLocked()) {
                chatLocks.delete(id);
            }

            try {
                await fs.access(tempFilePath);
                await fs.unlink(tempFilePath);
            } catch {
                // Ignore errors here
            }
        }
    });
}

export async function createChat(input: CreateChatInput): Promise<SavedChat> {
    try {
        const settings = await getSettings();
        const id = crypto.randomUUID();
        const now = Date.now();

        const chat: SavedChat = {
            id,
            ...input,
            text: input.text ?? '',
            messages: input.messages ?? [],
            collapsible_blocks: input.collapsible_blocks ?? [],
            images: input.images ?? [],
            fileExclusions: input.fileExclusions.length > 0 ? input.fileExclusions : [...settings.globalFileExclusions],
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

export async function deleteChat(id: string): Promise<void> {
    const chat = await getChatById(id);
    const imagesToDelete = chat?.images?.length
        ? Array.from(new Map(chat.images.map((img) => [img.id, img])).values())
        : [];

    const filePath = path.join(CHATS_FOLDER, `${id}.json`);

    try {
        await fs.unlink(filePath);
        console.log(`✅ Chat deleted: ${id}`);
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
            console.warn(`⚠️ Chat ${id} already deleted or doesn't exist`);
            return;
        }
        throw error;
    }

    if (imagesToDelete.length > 0) {
        try {
            await deleteImages(imagesToDelete);
        } catch (error) {
            console.error(`⚠️ Failed to delete some images for chat ${id}:`, error);
        }
    }
}

// ============================================================================
// PROMPTS
// ============================================================================

export async function getAllPrompts(): Promise<Prompt[]> {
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

export async function getPromptById(id: string): Promise<Prompt | null> {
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

export async function createPrompt(input: CreatePromptInput): Promise<Prompt> {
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

export async function updatePrompt(id: string, updates: UpdatePromptInput): Promise<void> {
    try {
        const prompt = await getPromptById(id);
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

export async function deletePrompt(id: string): Promise<void> {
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