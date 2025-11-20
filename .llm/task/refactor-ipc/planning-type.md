# Refactorisation Complète IPC : Architecture "Pure Logic" & Inférence

## 1. Vision et Architecture

L'objectif est de découpler totalement la logique métier de la couche de transport Electron, tout en garantissant un typage strict et automatique de bout en bout.

### Les 4 Piliers de la nouvelle architecture :
1.  **Handlers "Pure Logic"** : Les fonctions métier (dans `handlers/`) ne doivent plus jamais recevoir d'objet `event` ou `ipcMain`. Elles retournent des données brutes (`Promise` ou `AsyncGenerator`).
2.  **Streaming par Générateurs** : Pour le chat, au lieu d'envoyer des événements manuellement, la fonction `stream` retourne un `AsyncGenerator` (`yield chunk`). C'est propre, standard et testable.
3.  **Routeur Intelligent (`server.ts`)** : C'est le seul endroit qui touche à Electron. Il s'abonne aux générateurs et transforme les `yield` en événements IPC (`event.sender.send`).
4.  **Moteur d'Inférence (`types.ts`)** : Un type utilitaire avancé transforme automatiquement la signature Backend (`AsyncGenerator`) en signature Frontend (`Promise<void>` + Listeners), garantissant que le client ne peut pas se tromper.

---

## 2. Spécifications Détaillées des Fichiers

### 2.1. `src/ipc/handlers/agent.ts` (Logique Pure)
*Transformation majeure : Suppression de `IpcMainInvokeEvent` et passage aux Générateurs.*

```typescript
import { OpenRouter } from '@openrouter/sdk';
import { Model as OpenRouterModel } from '@openrouter/sdk/models';
import { getSettings } from './database';
import { Agent } from '../../agent/agent';
import { ModelConfig } from '../../agent/types/TModel';
import { Message } from '../../agent/types/TMessage';

// ✅ DÉFINITION DES ÉVÉNEMENTS (Colocated)
export interface AgentEvents {
  onStreamChunk: (callback: (chunk: string) => void) => () => void;
  onStreamError: (callback: (error: string) => void) => () => void;
  onStreamEnd: (callback: () => void) => () => void;
}

// ... (helpers createModelConfig inchangés) ...

/**
 * Fonction Pure : Retourne un AsyncGenerator.
 * Le handler ne sait pas qu'il est dans Electron.
 */
export async function* stream(
  messages: Message[], 
  model: OpenRouterModel
): AsyncGenerator<string, void, unknown> {
  const modelConfig = await createModelConfig(model);
  
  const agent = new Agent({
    model: modelConfig,
    system_prompt: 'You are a helpful assistant.',
  });

  // On délègue au générateur de l'agent
  for await (const chunk of agent.stream(messages)) {
    yield chunk;
  }
}

export async function validateApiKey(apiKey: string): Promise<{ success: boolean; error?: string }> {
  // ... (logique de validation inchangée) ...
}

export async function getModels(): Promise<OpenRouterModel[]> {
  // ... (logique de récupération inchangée) ...
}
```

### 2.2. `src/ipc/handlers/system.ts` (Logique Système)
*Ajout de l'interface des événements.*

```typescript
import { BrowserWindow, dialog, nativeTheme } from 'electron';
// ... imports ...

// ✅ DÉFINITION DES ÉVÉNEMENTS (Colocated)
export interface SystemEvents {
  onSystemThemeChange: (callback: (isDark: boolean) => void) => () => void;
}

// ... (createMainWindow inchangé) ...

export async function openDirectory(): Promise<DirectoryResult> {
  // ... (logique inchangée) ...
}

export async function getInitialSystemTheme(): Promise<boolean> {
  return nativeTheme.shouldUseDarkColors;
}
```

### 2.3. `src/ipc/server.ts` (Le Routeur)
*C'est ici que la magie opère : on connecte les générateurs aux événements IPC.*

```typescript
import { ipcMain } from 'electron';
import * as db from './handlers/database';
import * as agent from './handlers/agent';
import * as system from './handlers/system';

const AGENT_CHANNELS = {
  CHUNK: 'agent:stream:chunk',
  ERROR: 'agent:stream:error',
  END: 'agent:stream:end',
};

export function registerIPC(): void {
  // --- SYSTEM ---
  ipcMain.handle('sys:openDirectory', () => system.openDirectory());
  ipcMain.handle('sys:theme:get', () => system.getInitialSystemTheme());

  // --- DATABASE ---
  ipcMain.handle('db:getSettings', () => db.getSettings());
  ipcMain.handle('db:updateSettings', (_, s) => db.updateSettings(s));
  // ... (toutes les autres méthodes DB mappées simplement) ...

  // --- AGENT (Gestion Spéciale du Stream) ---
  ipcMain.handle('agent:stream', async (event, msgs, model) => {
    try {
      // 1. Exécution de la logique pure
      const generator = agent.stream(msgs, model);
      
      // 2. Boucle de transmission des données
      for await (const chunk of generator) {
        event.sender.send(AGENT_CHANNELS.CHUNK, chunk);
      }
      
      // 3. Fin du flux
      event.sender.send(AGENT_CHANNELS.END);
    } catch (error: any) {
      console.error('Agent stream error:', error);
      event.sender.send(AGENT_CHANNELS.ERROR, error.message || 'Unknown error');
    }
  });

  ipcMain.handle('agent:validateApiKey', (_, key) => agent.validateApiKey(key));
  ipcMain.handle('agent:getModels', () => agent.getModels());

  console.log('✅ All IPC handlers registered successfully');
}
```

### 2.4. `src/ipc/types.ts` (Le Moteur d'Inférence)
*Le cœur du système de types.*

```typescript
import { IpcMainInvokeEvent } from 'electron';
import * as database from './handlers/database';
import * as agent from './handlers/agent';
import * as system from './handlers/system';
import { AgentEvents } from './handlers/agent';
import { SystemEvents } from './handlers/system';

// Types partagés
export interface DirectoryResult { path: string; files: string[]; error?: string; }

/**
 * Transforme une fonction Backend en fonction Frontend.
 * 
 * CAS 1 : La fonction retourne un AsyncGenerator (ex: stream)
 * -> Le Frontend reçoit une Promise<void> (car les données arrivent par events)
 * 
 * CAS 2 : La fonction retourne une Promise ou une valeur directe
 * -> Le Frontend reçoit une Promise<Awaited<R>>
 */
type ApiFunction<T> = T extends (...args: infer Args) => AsyncGenerator<any, any, any>
  ? (...args: Args) => Promise<void>
  : T extends (...args: infer Args) => infer R
  ? (...args: Args) => Promise<Awaited<R>>
  : never;

type ApiModule<T> = { [K in keyof T]: ApiFunction<T[K]> };
type ApiModuleWithEvents<T, E> = ApiModule<T> & E;

export interface ElectronAPI {
  database: ApiModule<typeof database>;
  // Agent : Logique + Events
  system: ApiModuleWithEvents<typeof system, SystemEvents>;
  agent: ApiModuleWithEvents<typeof agent, AgentEvents>;
}
```

### 2.5. `src/ipc/client.ts` (Le Pont)
*L'implémentation stricte qui expose l'API au Renderer.*

```typescript
import { contextBridge, ipcRenderer } from 'electron';
import { ElectronAPI } from './types';

export function exposeIPC(): void {
  const api: ElectronAPI = {
    system: {
      openDirectory: () => ipcRenderer.invoke('sys:openDirectory'),
      getInitialSystemTheme: () => ipcRenderer.invoke('sys:theme:get'),
      onSystemThemeChange: (callback) => {
        const handler = (_: any, isDark: boolean) => callback(isDark);
        ipcRenderer.on('sys:theme:updated', handler);
        return () => ipcRenderer.removeListener('sys:theme:updated', handler);
      }
    },

    database: {
      getSettings: () => ipcRenderer.invoke('db:getSettings'),
      updateSettings: (s) => ipcRenderer.invoke('db:updateSettings', s),
      getAllChats: () => ipcRenderer.invoke('db:getAllChats'),
      getChatById: (id) => ipcRenderer.invoke('db:getChatById', id),
      createChat: (input) => ipcRenderer.invoke('db:createChat', input),
      updateChat: (id, up) => ipcRenderer.invoke('db:updateChat', id, up),
      deleteChat: (id) => ipcRenderer.invoke('db:deleteChat', id),
      getAllPrompts: () => ipcRenderer.invoke('db:getAllPrompts'),
      getPromptById: (id) => ipcRenderer.invoke('db:getPromptById', id),
      createPrompt: (input) => ipcRenderer.invoke('db:createPrompt', input),
      updatePrompt: (id, up) => ipcRenderer.invoke('db:updatePrompt', id, up),
      deletePrompt: (id) => ipcRenderer.invoke('db:deletePrompt', id),
    },

    agent: {
      stream: (msgs, model) => ipcRenderer.invoke('agent:stream', msgs, model),
      validateApiKey: (key) => ipcRenderer.invoke('agent:validateApiKey', key),
      getModels: () => ipcRenderer.invoke('agent:getModels'),

      onStreamChunk: (callback) => {
        const handler = (_: any, chunk: string) => callback(chunk);
        ipcRenderer.on('agent:stream:chunk', handler);
        return () => ipcRenderer.removeListener('agent:stream:chunk', handler);
      },
      onStreamError: (callback) => {
        const handler = (_: any, error: string) => callback(error);
        ipcRenderer.on('agent:stream:error', handler);
        return () => ipcRenderer.removeListener('agent:stream:error', handler);
      },
      onStreamEnd: (callback) => {
        const handler = () => callback();
        ipcRenderer.on('agent:stream:end', handler);
        return () => ipcRenderer.removeListener('agent:stream:end', handler);
      }
    }
  };

  contextBridge.exposeInMainWorld('electronAPI', api);
}
```

---

## 3. Plan de Migration (Checklist)

1.  **Refactorisation `agent.ts`** :
    *   Supprimer l'import `IpcMainInvokeEvent`.
    *   Transformer `stream` en `async function*`.
    *   Ajouter l'interface `AgentEvents`.
2.  **Mise à jour `system.ts`** :
    *   Ajouter l'interface `SystemEvents`.
3.  **Implémentation `server.ts`** :
    *   Mettre à jour le handler `agent:stream` pour consommer le générateur.
4.  **Refonte `types.ts`** :
    *   Implémenter le type `ApiFunction` avec support des générateurs.
    *   Définir `ElectronAPI` par inférence.
5.  **Validation `client.ts`** :
    *   Vérifier que l'implémentation matche parfaitement les types inférés.
6.  **Tests** :
    *   Lancer l'app.
    *   Vérifier le Chat (Streaming).
    *   Vérifier les Settings (Validation API Key).
    *   Vérifier le Thème (Changement dynamique).