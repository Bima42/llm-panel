import * as database from './handlers/database';
import * as agent from './handlers/agent';
import * as system from './handlers/system';
import * as commandsRegistry from './handlers/commands-registry';
import * as commandExecutor from './handlers/command-executor';
import { AgentEvents } from './handlers/agent';
import { SystemEvents } from './handlers/system';

export interface DirectoryResult {
    path: string;
    files: string[];
    error?: string;
}

type ApiFunction<T> = T extends (...args: infer Args) => AsyncGenerator<any, any, any>
    ? (...args: Args) => Promise<void>
    : T extends (...args: infer Args) => infer R
    ? (...args: Args) => Promise<Awaited<R>>
    : never;

type ApiModule<T, KOmit extends keyof T = never> = {
    [K in keyof Omit<T, KOmit>]: ApiFunction<T[K]>
};

type ApiModuleWithEvents<T, E, KOmit extends keyof T = never> = ApiModule<T, KOmit> & E;

export interface MenuEvents {
    onNavigate: (callback: (path: string) => void) => () => void;
}

export interface ElectronAPI {
    database: ApiModule<typeof database, 'initialize'>;
    system: ApiModuleWithEvents<typeof system, SystemEvents, 'createMainWindow' | 'setupNativeThemeListener'>;
    agent: ApiModuleWithEvents<typeof agent, AgentEvents>;
    commands: {
        getRegistry: ApiFunction<typeof commandsRegistry.getRegistry>;
        execute: ApiFunction<typeof commandExecutor.executeCommand>;
        executeCustom: (commandName: string, executable: string, args: string[]) => Promise<string>;
    };
    images: {
        save: (uuid: string, extension: string, buffer: Uint8Array) => Promise<void>;
        read: (uuid: string, extension: string) => Promise<Uint8Array>;
        delete: (entries: Array<{ id: string; extension: string }>) => Promise<void>;
    };
    menu: MenuEvents;
}