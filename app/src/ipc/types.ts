import * as database from './handlers/database';
import * as agent from './handlers/agent';
import * as system from './handlers/system';
import * as commandsRegistry from './handlers/commands-registry';
import * as commandExecutor from './handlers/command-executor';
import { AgentEvents } from './handlers/agent';
import { SystemEvents } from './handlers/system';

// ============================================================================
// SHARED TYPES
// ============================================================================

export interface DirectoryResult {
  path: string;
  files: string[];
  error?: string;
}

// ============================================================================
// TYPE INFERENCE ENGINE
// ============================================================================

/**
 * Transforms a Backend function signature into a Frontend API signature.
 * 
 * CASE 1: The function returns an AsyncGenerator (e.g., streaming).
 * -> Frontend receives Promise<void> because data is delivered via events.
 * 
 * CASE 2: The function returns a Promise or direct value.
 * -> Frontend receives Promise<Awaited<R>>.
 */
type ApiFunction<T> = T extends (...args: infer Args) => AsyncGenerator<any, any, any>
  ? (...args: Args) => Promise<void>
  : T extends (...args: infer Args) => infer R
  ? (...args: Args) => Promise<Awaited<R>>
  : never;

/**
 * Maps functions in a module to their Frontend API equivalent.
 * Allows omitting internal server-side functions via the second generic argument.
 */
type ApiModule<T, KOmit extends keyof T = never> = { 
  [K in keyof Omit<T, KOmit>]: ApiFunction<T[K]> 
};

/**
 * Combines inferred methods with explicit event listener definitions.
 */
type ApiModuleWithEvents<T, E, KOmit extends keyof T = never> = ApiModule<T, KOmit> & E;

// ============================================================================
// GLOBAL API EXPORT
// ============================================================================

export interface ElectronAPI {
  // Database: Omit 'initialize' (Server-side lifecycle only)
  database: ApiModule<typeof database, 'initialize'>;
  
  // System: Omit 'createMainWindow' (Server-side lifecycle only)
  system: ApiModuleWithEvents<typeof system, SystemEvents, 'createMainWindow'>;
  
  // Agent: With streaming events
  agent: ApiModuleWithEvents<typeof agent, AgentEvents>;

  // Commands: Registry and execution
  commands: {
    getRegistry: ApiFunction<typeof commandsRegistry.getRegistry>;
    execute: ApiFunction<typeof commandExecutor.executeCommand>;
    executeCustom: (commandName: string, executable: string, args: string[]) => Promise<string>;
  };
}