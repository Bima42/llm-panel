import { Command } from './types';
import { CORE_COMMANDS } from './core-commands';

/**
 * Global registry cache.
 * Set once at application startup, then reused.
 */
let registryCache: Command[] | null = null;

/**
 * Loads all available commands (Core + Custom) into the registry.
 * 
 * This function:
 * 1. Spreads CORE_COMMANDS (defined in core-commands.ts)
 * 2. Fetches custom commands from backend via IPC
 * 3. Creates Command objects for each custom manifest
 * 4. Caches the result to avoid reloading
 * 
 * Called once at plugin initialization.
 * 
 * @returns Array of all available commands
 */
export async function loadCommandsRegistry(): Promise<Command[]> {
    // Return cached registry if available
    if (registryCache) {
        return registryCache;
    }
    
    // Start with core commands
    const registry: Command[] = [...CORE_COMMANDS];
    
    console.log(`✅ Loaded ${registry.length} core commands`);
    
    // Load custom commands from backend (will be implemented in Phase 3)
    try {
        const backendRegistry = await window.electronAPI.commands.getRegistry();
        const customManifests = backendRegistry.filter(cmd => cmd.type === 'custom');
        
        // Dynamic import to avoid circular dependency
        // createCustomCommand() will be created in Phase 3
        const { createCustomCommand } = await import('./custom');
        
        const customCommands = customManifests.map(cmd => {
            if (!cmd.manifest) {
                console.warn(`⚠️ Custom command ${cmd.name} has no manifest, skipping`);
                return null;
            }
            return createCustomCommand(cmd.manifest);
        }).filter((cmd): cmd is Command => cmd !== null);
        
        registry.push(...customCommands);
        
        console.log(`✅ Loaded ${customCommands.length} custom commands`);
    } catch (error) {
        console.error('❌ Failed to load custom commands:', error);
        // Graceful degradation: continue with core commands only
    }
    
    // Cache and return
    registryCache = registry;
    return registry;
}

/**
 * Clears the registry cache.
 * Useful for testing or when custom commands are added/removed at runtime.
 */
export function clearRegistryCache(): void {
    registryCache = null;
}