import { configurationCommand } from "./core/configuration";
import { fileCommand } from "./core/file";
import { skillCommand } from "./core/skill";
import { treeCommand } from "./core/tree";
import type { Command } from "./types";

/**
 * Centralized list of all Core Commands.
 *
 * To add a new core command:
 * 1. Create the folder /commands/core/my-command/
 * 2. Implement index.ts with the command definition
 * 3. Import it here
 * 4. Add it to the array below
 *
 * This file is the single source of truth for core commands.
 * The registry.ts loader will automatically pick them up.
 */
export const CORE_COMMANDS: Command[] = [
  configurationCommand,
  fileCommand,
  treeCommand,
  skillCommand,
];
