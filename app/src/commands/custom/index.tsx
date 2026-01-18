import { Command, CommandContext } from '@/commands/types';
import { CommandManifest } from '@/types/TCommand';
import { CommandExecutionModal } from './command-execution-modal';

/**
 * Factory function to create a Command object from a CommandManifest.
 * 
 * This factory is used by the registry loader to transform custom command
 * manifests (loaded from the backend) into Command objects that can be
 * executed by the slash command plugin.
 * 
 * All custom commands share:
 * - The same execute() logic (open the execution modal)
 * - The same UIComponent (CommandExecutionModal)
 * 
 * The modal adapts itself based on the manifest's inputs definition.
 * 
 * @param manifest - Command manifest loaded from commands/{name}/manifest.json
 * @returns Command object ready for the registry
 * 
 * @example
 * const manifest = {
 *   name: 'crawl',
 *   description: 'Download a webpage and convert it to Markdown',
 *   icon: 'Globe',
 *   executable: 'python3 crawl.py',
 *   inputs: [
 *     { key: 'url', label: 'URL', type: 'text', required: true }
 *   ]
 * };
 * 
 * const command = createCustomCommand(manifest);
 * // command.execute() will open the modal
 * // command.UIComponent will render CommandExecutionModal
 */
export function createCustomCommand(manifest: CommandManifest): Command {
    return {
        type: 'custom',
        name: manifest.name,
        description: manifest.description,
        icon: manifest.icon,
        
        /**
         * Opens the execution modal via the CommandsProvider.
         * The modal will display a form based on the manifest's inputs.
         */
        execute: async (context: CommandContext) => {
            context.commands.openCustomCommand(manifest);
        },
        
        /**
         * UI component for custom commands.
         * All custom commands share the same modal (CommandExecutionModal).
         * 
         * ✅ No wrapper component needed - points directly to the modal.
         */
        UIComponent: CommandExecutionModal
    };
}