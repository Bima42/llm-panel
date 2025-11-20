# Architecture IPC Refactorisée : "Explicite & Centralisée"

## 1. Vision et Philosophie

Nous passons d'une architecture dispersée à une architecture **centralisée et explicite**.
Tout le code Backend (Node.js) et la couche de communication (IPC) seront regroupés dans `src/ipc/`.

### Les Principes Directeurs
1.  **Centralisation** : Tout ce qui n'est pas de l'UI React va dans `src/ipc/`.
2.  **Explicite (WYSWYG)** : Chaque fonction est déclarée manuellement à trois endroits (Handler -> Server -> Client). Aucune abstraction magique.
3.  **Séparation des Rôles** :
    *   `handlers/` : Le "Cerveau" (Logique métier, FS, Window management).
    *   `server.ts` : Le "Routeur" (Mappe les channels Electron vers les handlers).
    *   `client.ts` : La "Porte" (Expose l'API au Renderer).
    *   `types.ts` : Le "Contrat" (Interface TypeScript pour l'autocomplétion).

---

## 2. Structure des Fichiers

```text
src/
├── ipc/                      # 📦 MODULE CENTRAL
│   ├── handlers/             # 🟢 LOGIQUE MÉTIER (Node.js context)
│   │   ├── database.ts       # Gestion Fichiers JSON (Chats, Prompts, Settings)
│   │   ├── agent.ts          # Gestion LLM (OpenRouter, Streaming)
│   │   └── system.ts         # Gestion OS (Window, Dialogs, Theme, Lifecycle)
│   │
│   ├── types.ts              # 🟡 TYPES PARTAGÉS (Interface ElectronAPI)
│   ├── server.ts             # 🔵 MAIN PROCESS (Enregistrement ipcMain)
│   └── client.ts             # 🟠 PRELOAD (Exposition contextBridge)
│
├── main.ts                   # 🔴 ENTRY POINT (Cycle de vie Electron)
├── preload.ts                # 🟠 BRIDGE (Point d'entrée Preload)
└── ...
```

---

## 3. Implémentation Détaillée

### 3.1. `src/ipc/handlers/system.ts` (Gestion Fenêtre & OS)
Ce fichier récupère toute la logique qui était auparavant dans `main.ts`. Il gère la fenêtre, les variables Vite, et le thème.

```typescript
import { BrowserWindow, dialog, nativeTheme, app } from 'electron';
import path from 'node:path';
import fs from 'node:fs/promises';

// Déclarations pour Vite (injectées au build)
declare const MAIN_WINDOW_VITE_DEV_SERVER_URL: string;
declare const MAIN_WINDOW_VITE_NAME: string;

let mainWindow: BrowserWindow | null = null;

/**
 * Crée ou restaure la fenêtre principale.
 * Gère le chargement de l'URL (Dev) ou du Fichier (Prod).
 */
export async function createMainWindow(): Promise<BrowserWindow> {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.focus();
    return mainWindow;
  }

  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: {
      preload: path.join(__dirname, '../preload.js'), // Attention au chemin relatif
    },
  });

  // Gestion du thème système
  nativeTheme.on('updated', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('sys:theme:updated', nativeTheme.shouldUseDarkColors);
    }
  });

  // Chargement du contenu (Vite vs Prod)
  if (MAIN_WINDOW_VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(MAIN_WINDOW_VITE_DEV_SERVER_URL);
  } else {
    mainWindow.loadFile(path.join(__dirname, `../renderer/${MAIN_WINDOW_VITE_NAME}/index.html`));
  }

  // DevTools
  // mainWindow.webContents.openDevTools(); 

  return mainWindow;
}

export async function openDirectory() {
  const { canceled, filePaths } = await dialog.showOpenDialog({
    properties: ['openDirectory']
  });
  
  if (!canceled && filePaths.length > 0) {
    try {
      const files = await fs.readdir(filePaths[0]);
      return { path: filePaths[0], files };
    } catch (error) {
      return { path: '', files: [], error: error instanceof Error ? error.message : 'Unknown error' };
    }
  }
  return { path: '', files: [] };
}

export async function getInitialSystemTheme() {
  return nativeTheme.shouldUseDarkColors;
}
```

### 3.2. `src/ipc/handlers/database.ts` (Logique Données)
Remplace la classe `Database`. Fonctions pures exportées.

```typescript
import fs from 'node:fs/promises';
import path from 'node:path';
import { Chat, CreateChatInput, UpdateChatInput } from '../../types/TChat';
import { Settings, DEFAULT_SETTINGS } from '../../types/TSettings';
// ... autres imports

const APP_DATA_PATH = path.join(__dirname, '../../../../database');
const CHATS_FOLDER = path.join(APP_DATA_PATH, 'chats');
const SETTINGS_FILE = path.join(APP_DATA_PATH, 'settings.json');
// ... autres constantes

export async function initialize() {
  await fs.mkdir(CHATS_FOLDER, { recursive: true });
  // ... création des dossiers et settings par défaut
}

export async function getSettings(): Promise<Settings> {
  try {
    const data = await fs.readFile(SETTINGS_FILE, 'utf-8');
    return JSON.parse(data) as Settings;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export async function createChat(input: CreateChatInput): Promise<Chat> {
  const id = crypto.randomUUID();
  // ... logique de création complète
  // ... écriture fichier
  return chat;
}

// ... implémenter updateChat, deleteChat, getAllChats, etc.
```

### 3.3. `src/ipc/handlers/agent.ts` (Logique IA)
Gère le streaming. Notez l'import direct de `database` pour récupérer la clé API.

```typescript
import { IpcMainInvokeEvent } from 'electron';
import { getSettings } from './database'; // 🟢 Import direct d'un autre handler
import { Agent } from '../../agent/agent'; // (On garde la classe Agent logique pure si elle existe, ou on la migre)

export async function stream(event: IpcMainInvokeEvent, messages: any[], model: any) {
  try {
    const settings = await getSettings();
    const apiKey = settings.openRouterApiKey;
    
    if (!apiKey) throw new Error("No API Key");

    // ... Initialisation de l'Agent ...

    // Boucle de streaming
    for await (const chunk of agent.stream(messages)) {
      event.sender.send('agent:stream:chunk', chunk);
    }
  } catch (error: any) {
    event.sender.send('agent:stream:error', error.message);
  } finally {
    event.sender.send('agent:stream:end');
  }
}

export async function getModels() {
  // ... logique récupération modèles OpenRouter
}
```

### 3.4. `src/ipc/server.ts` (Enregistrement Main)
Le fichier central qui mappe les événements.

```typescript
import { ipcMain } from 'electron';
import * as db from './handlers/database';
import * as agent from './handlers/agent';
import * as system from './handlers/system';

export function registerIPC() {
  // --- SYSTEM ---
  ipcMain.handle('sys:openDirectory', () => system.openDirectory());
  ipcMain.handle('sys:theme:get', () => system.getInitialSystemTheme());

  // --- DATABASE (Chats) ---
  ipcMain.handle('db:getAllChats', () => db.getAllChats());
  ipcMain.handle('db:getChatById', (_, id) => db.getChatById(id));
  ipcMain.handle('db:createChat', (_, input) => db.createChat(input));
  ipcMain.handle('db:updateChat', (_, id, up) => db.updateChat(id, up));
  ipcMain.handle('db:deleteChat', (_, id) => db.deleteChat(id));

  // --- DATABASE (Settings & Prompts) ---
  ipcMain.handle('db:getSettings', () => db.getSettings());
  ipcMain.handle('db:updateSettings', (_, s) => db.updateSettings(s));
  // ... handlers prompts ...

  // --- AGENT ---
  // Note: on passe 'event' pour permettre le reply (streaming)
  ipcMain.handle('agent:stream', (event, msgs, model) => agent.stream(event, msgs, model));
  ipcMain.handle('agent:getModels', () => agent.getModels());
  ipcMain.handle('agent:validateApiKey', (_, key) => agent.validateApiKey(key));
}
```

### 3.5. `src/ipc/client.ts` (Exposition Preload)
L'objet exposé au monde React.

```typescript
import { contextBridge, ipcRenderer } from 'electron';

export function exposeIPC() {
  contextBridge.exposeInMainWorld('electronAPI', {
    
    system: {
      openDirectory: () => ipcRenderer.invoke('sys:openDirectory'),
      getInitialSystemTheme: () => ipcRenderer.invoke('sys:theme:get'),
      onSystemThemeChange: (cb: (isDark: boolean) => void) => {
        const handler = (_: any, isDark: boolean) => cb(isDark);
        ipcRenderer.on('sys:theme:updated', handler);
        return () => ipcRenderer.removeListener('sys:theme:updated', handler);
      }
    },

    database: {
      getAllChats: () => ipcRenderer.invoke('db:getAllChats'),
      createChat: (input) => ipcRenderer.invoke('db:createChat', input),
      deleteChat: (id) => ipcRenderer.invoke('db:deleteChat', id),
      updateChat: (id, updates) => ipcRenderer.invoke('db:updateChat', id, updates),
      getSettings: () => ipcRenderer.invoke('db:getSettings'),
      updateSettings: (s) => ipcRenderer.invoke('db:updateSettings', s),
      // ... mapping complet de toutes les méthodes
    },

    agent: {
      stream: (msgs, model) => ipcRenderer.invoke('agent:stream', msgs, model),
      getModels: () => ipcRenderer.invoke('agent:getModels'),
      validateApiKey: (key) => ipcRenderer.invoke('agent:validateApiKey', key),
      
      // Listeners pour le streaming
      onStreamChunk: (cb) => {
        const handler = (_, chunk) => cb(chunk);
        ipcRenderer.on('agent:stream:chunk', handler);
        return () => ipcRenderer.removeListener('agent:stream:chunk', handler);
      },
      onStreamError: (cb) => { /* ... */ },
      onStreamEnd: (cb) => { /* ... */ },
    }
  });
}
```

### 3.6. `src/ipc/types.ts` (Définition TypeScript)
L'interface complète utilisée par React.

```typescript
// Imports des types existants (TChat, TSettings, etc.)

export interface SystemAPI {
  openDirectory: () => Promise<{ path: string; files: string[]; error?: string }>;
  getInitialSystemTheme: () => Promise<boolean>;
  onSystemThemeChange: (callback: (isDarkMode: boolean) => void) => () => void;
}

export interface DatabaseAPI {
  getAllChats: () => Promise<Chat[]>;
  createChat: (input: CreateChatInput) => Promise<Chat>;
  // ... définir TOUTES les méthodes DB explicitement
}

export interface AgentAPI {
  stream: (messages: Message[], model: any) => void;
  getModels: () => Promise<any[]>;
  // ... définir les listeners
}

export interface ElectronAPI {
  system: SystemAPI;
  database: DatabaseAPI;
  agent: AgentAPI;
}
```

---

## 4. Points d'Entrée (Main & Preload)

### `src/main.ts` (Refactorisé)
Il devient très propre et ne gère que le cycle de vie.

```typescript
import { app, BrowserWindow } from 'electron';
import { registerIPC } from './ipc/server';
import { initialize as initDb } from './ipc/handlers/database';
import { createMainWindow } from './ipc/handlers/system';

// Handle creating/removing shortcuts on Windows
if (require('electron-squirrel-startup')) {
  app.quit();
}

app.whenReady().then(async () => {
  // 1. Initialisation Infrastructure
  await initDb();
  
  // 2. Enregistrement des routes IPC
  registerIPC();

  // 3. Création de l'UI
  await createMainWindow();

  app.on('activate', () => {
    // On utilise la fonction du handler system qui gère le singleton
    createMainWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
```

### `src/preload.ts` (Refactorisé)

```typescript
import { exposeIPC } from './ipc/client';
import { ElectronAPI } from './ipc/types';

// Exécute la logique d'exposition définie dans client.ts
exposeIPC();

// Augmentation du type global Window
declare global {
  interface Window {
    electronAPI: ElectronAPI;
  }
}
```

---

## 5. Plan de Migration (Checklist)

1.  **Préparation** :
    *   Créer l'arborescence `src/ipc/handlers`.
2.  **Migration Handlers (Copier/Coller/Adapter)** :
    *   **Database** : Transférer tout le contenu de `src/db/database.ts` vers `src/ipc/handlers/database.ts`. Supprimer la classe, exporter les fonctions.
    *   **Agent** : Transférer la logique de `src/agent/agent-ipc.ts` vers `src/ipc/handlers/agent.ts`. Adapter l'injection de dépendance (utiliser `import { getSettings }`).
    *   **System** : Extraire la logique de création de fenêtre et de `dialog` depuis l'ancien `main.ts` vers `src/ipc/handlers/system.ts`.
3.  **Création du Contrat** :
    *   Rédiger `src/ipc/types.ts` avec toutes les interfaces.
4.  **Câblage IPC** :
    *   Rédiger `src/ipc/server.ts` (tous les `ipcMain.handle`).
    *   Rédiger `src/ipc/client.ts` (tous les `ipcRenderer.invoke`).
5.  **Mise à jour des Entrées** :
    *   Remplacer le contenu de `src/main.ts`.
    *   Remplacer le contenu de `src/preload.ts`.
6.  **Nettoyage** :
    *   Supprimer les anciens dossiers `src/db`, `src/agent/agent-ipc.ts`.
7.  **Tests** :
    *   Lancer l'app. Vérifier : Chargement des chats, Settings, Streaming Agent, Dark Mode, Ouverture dossier.