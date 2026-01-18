import { ipcMain } from 'electron';
import * as db from './handlers/database';
import * as agent from './handlers/agent';
import * as system from './handlers/system';
import * as commandsRegistry from './handlers/commands-registry';
import * as commandExecutor from './handlers/command-executor';
import { readFileContent, readFileTree, readTree } from './handlers/system';

// Event channel names used for streaming responses
const AGENT_CHANNELS = {
    CHUNK: 'agent:stream:chunk',
    ERROR: 'agent:stream:error',
    END: 'agent:stream:end'
};

/**
 * Registers all IPC handlers for the application.
 * This function acts as the router between Electron IPC and pure logic handlers.
 */
export function registerIPC(): void {
    // ==========================================================================
    // SYSTEM HANDLERS
    // ==========================================================================
    ipcMain.handle('sys:openDirectory', () => system.openDirectory());
    ipcMain.handle('sys:theme:get', () => system.getInitialSystemTheme());
    ipcMain.handle('file:read', (_, filePath) => readFileContent(filePath));
    ipcMain.handle('file:readFileTree', (_, folderPath, fileExclusions) => readFileTree(folderPath, fileExclusions));
    ipcMain.handle('file:readTree', (_, folderPath, fileExclusions) => readTree(folderPath, fileExclusions));
    
    // ==========================================================================
    // DATABASE HANDLERS
    // ==========================================================================

    // Settings
    ipcMain.handle('db:getSettings', () => db.getSettings());
    ipcMain.handle('db:updateSettings', (_, s) => db.updateSettings(s));

    // Chats
    ipcMain.handle('db:getAllChats', () => db.getAllChats());
    ipcMain.handle('db:getChatById', (_, id) => db.getChatById(id));
    ipcMain.handle('db:createChat', (_, input) => db.createChat(input));
    ipcMain.handle('db:updateChat', (_, id, up) => db.updateChat(id, up));
    ipcMain.handle('db:deleteChat', (_, id) => db.deleteChat(id));

    // Prompts
    ipcMain.handle('db:getAllPrompts', () => db.getAllPrompts());
    ipcMain.handle('db:getPromptById', (_, id) => db.getPromptById(id));
    ipcMain.handle('db:createPrompt', (_, input) => db.createPrompt(input));
    ipcMain.handle('db:updatePrompt', (_, id, up) => db.updatePrompt(id, up));
    ipcMain.handle('db:deletePrompt', (_, id) => db.deletePrompt(id));

    // ==========================================================================
    // AGENT HANDLERS
    // ==========================================================================

    // Special handling for Streaming:
    // The handler returns a Generator, we iterate it and send IPC events.
    ipcMain.handle('agent:stream', async (event, msgs, model) => {
        try {
            // 1. Execute pure logic (returns a generator)
            const generator = agent.stream(msgs, model);

            // 2. Loop through the stream and send chunks
            for await (const chunk of generator) {
                event.sender.send(AGENT_CHANNELS.CHUNK, chunk);
            }

            // 3. Signal stream end
            event.sender.send(AGENT_CHANNELS.END);
        } catch (error: any) {
            console.error('Agent stream error:', error);
            const errorMessage = error.message || 'An unknown error occurred in the agent.';
            event.sender.send(AGENT_CHANNELS.ERROR, errorMessage);
        }
    });
    ipcMain.handle('agent:cancel', () => agent.cancel());

    ipcMain.handle('agent:validateApiKey', (_, key) => agent.validateApiKey(key));
    ipcMain.handle('agent:getModels', () => agent.getModels());

    // ==========================================================================
    // COMMANDS REGISTRY HANDLERS
    // ==========================================================================
    ipcMain.handle('commands:getRegistry', () => commandsRegistry.getRegistry());
    
    ipcMain.handle('commands:execute', (_, executable, args, cwd) => 
        commandExecutor.executeCommand(executable, args, cwd)
    );

    ipcMain.handle('commands:executeCustom', (_, commandName: string, executable: string, args: string[]) => {
        const cwd = commandsRegistry.resolveCustomCommandCwd(commandName);
        return commandExecutor.executeCommand(executable, args, cwd);
    });

    console.log('✅ All IPC handlers registered successfully');
}