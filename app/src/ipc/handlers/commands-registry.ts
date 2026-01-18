import fs from 'node:fs/promises';
import path from 'node:path';
import { CommandManifest, RegisteredCommand } from '@/types/TCommand';

// Path to the commands folder (parallel to database/)
const APP_DATA_PATH = path.join(__dirname, '../../../');
const COMMANDS_FOLDER = path.join(APP_DATA_PATH, 'commands');

// Global registry cache
let registry: RegisteredCommand[] = [];

/**
 * Loads all Custom Commands from the filesystem into the registry.
 * 
 * This function is called once at application startup.
 * 
 * Architecture:
 * - Frontend: Core commands (hardcoded in /commands/core/)
 * - Backend: Custom commands (loaded from /commands/ folder)
 * 
 * The frontend registry loader will merge both sources.
 */
export async function loadCommandsRegistry(): Promise<RegisteredCommand[]> {
    registry = [];

    // Load Custom Commands from the commands/ folder
    try {
        // Ensure the folder exists
        await fs.mkdir(COMMANDS_FOLDER, { recursive: true });

        const folders = await fs.readdir(COMMANDS_FOLDER, { withFileTypes: true });
        const commandFolders = folders.filter((dirent) => dirent.isDirectory());

        for (const folder of commandFolders) {
            try {
                const manifestPath = path.join(COMMANDS_FOLDER, folder.name, 'manifest.json');
                const data = await fs.readFile(manifestPath, 'utf-8');
                const manifest: CommandManifest = JSON.parse(data);

                // Basic validation: name and executable are required
                if (!manifest.name || !manifest.executable) {
                    console.warn(`⚠️ Skipping invalid command in ${folder.name}: missing name or executable`);
                    continue;
                }

                // Critical validation: folder name must match manifest.name
                if (folder.name !== manifest.name) {
                    console.warn(`⚠️ Skipping ${folder.name}: folder name must match manifest.name ("${manifest.name}")`);
                    continue;
                }

                registry.push({
                    type: 'custom',
                    name: manifest.name,
                    description: manifest.description,
                    icon: manifest.icon,
                    manifest
                });

                console.log(`✅ Loaded custom command: /${manifest.name}`);
            } catch (error: any) {
                console.warn(`⚠️ Failed to load command from ${folder.name}:`, error.message);
                continue;
            }
        }
    } catch (error: any) {
        console.warn('⚠️ Commands folder not accessible:', error.message);
    }

    console.log(`✅ Backend registry initialized with ${registry.length} custom commands`);
    return registry;
}

/**
 * Returns the current registry.
 * Must be called after loadCommandsRegistry().
 */
export function getRegistry(): RegisteredCommand[] {
    return registry;
}

/**
 * Returns the path to the commands folder.
 * Used by the executor to determine the CWD for command execution.
 */
export function getCommandsFolder(): string {
    return COMMANDS_FOLDER;
}

/**
 * Resolves the working directory (CWD) for a Custom Command.
 * 
 * Custom Commands are always executed in their own folder:
 * {COMMANDS_FOLDER}/{commandName}/
 * 
 * Example:
 * - commandName: "crawl"
 * - returns: "/path/to/app-data/commands/crawl/"
 * 
 * This function is used by the executor to automatically determine
 * where to run the script without the frontend needing to know
 * the filesystem structure.
 * 
 * @param commandName - The name of the command (e.g., "crawl")
 * @returns Absolute path to the command's folder
 */
export function resolveCustomCommandCwd(commandName: string): string {
    return path.join(COMMANDS_FOLDER, commandName);
}