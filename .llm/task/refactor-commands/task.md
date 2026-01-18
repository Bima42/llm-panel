# 🎯 Plan de Refactor - Architecture des Commandes (Plan Final Définitif)

---

## Vue d'Ensemble

### Objectif
Refactorer le système de commandes pour avoir **une commande = un dossier** avec toute sa logique (handler, UI, types) au même endroit. Le plugin devient un orchestrateur agnostique qui s'adapte automatiquement aux commandes disponibles.

### Principes
1. **Provider React** pour gérer l'état global des commandes
2. **UI ultra extensible** (`UIComponent?: React.FC` sans contrainte)
3. **Constantes locales** (pas de fichier `constants.ts` séparé)
4. **Registry auto-loadé** (core + custom)
5. **Backend découplé** (uniquement custom commands)

---

## 1. Provider pour l'État Global

### Concept

Au lieu de gérer un `CommandGlobalState` brut dans le plugin, on crée un **Provider React** qui encapsule tout l'état et expose des fonctions helpers pour ouvrir/fermer les modals.

### Pourquoi ?

- ✅ **Idiomatique React**: Utilise le Context API proprement
- ✅ **Type-safe**: Les hooks garantissent le type checking
- ✅ **Extensible**: Facile d'ajouter du state pour de nouvelles commandes
- ✅ **Découplé**: Les commandes et les UI accèdent au même state via `useCommands()`

### Implémentation

**Fichier**: `/commands/context.tsx`

Le Provider expose:
- Le **state** (showFilePicker, fileTree, showCustomCommandModal, etc.)
- Des **helpers** pour ouvrir/fermer les modals
- Une **factory** `createContext(editor)` qui génère un `CommandContext` prêt à l'emploi

```typescript
interface CommandsContextType {
    // State
    showFilePicker: boolean;
    fileTree: FileTreeItem[];
    fileWorktree: string | undefined;
    showCustomCommandModal: boolean;
    selectedManifest: CommandManifest | null;
    
    // Helpers
    openFilePicker: (data: { tree: FileTreeItem[]; worktree: string }) => void;
    closeFilePicker: () => void;
    openCustomCommand: (manifest: CommandManifest) => void;
    closeCustomCommand: () => void;
    
    // ✅ Factory pour générer le context des commandes
    createContext: (editor: LexicalEditor) => CommandContext;
}
```

La fonction `createContext()` retourne un objet avec `editor` + `commands` (tous les helpers). Cela évite de reconstruire manuellement le context à chaque exécution.

**Snippet clé**:
```typescript
const createContext = useCallback((editor: LexicalEditor): CommandContext => {
    return {
        editor,
        commands: {
            openFilePicker,
            closeFilePicker,
            openCustomCommand,
            closeCustomCommand
        }
    };
}, [openFilePicker, closeFilePicker, openCustomCommand, closeCustomCommand]);
```

**Points clés**:
- Le Provider gère le state avec `useState`
- Les helpers (`openFilePicker`, etc.) sont des fonctions simples qui mettent à jour le state
- `createContext()` génère un objet `CommandContext` prêt à l'emploi
- Export d'un hook `useCommands()` pour consommer le context

---

## 2. Types Centralisés

### Fichier: `/commands/types.ts`

On définit les interfaces pour:
- `CommandsHelpers`: Les fonctions exposées par le Provider
- `CommandContext`: L'objet injecté dans `execute()`
- `Command`: La définition d'une commande

**Snippet**:
```typescript
export interface CommandsHelpers {
    openFilePicker: (data: { tree: FileTreeItem[]; worktree: string }) => void;
    closeFilePicker: () => void;
    openCustomCommand: (manifest: CommandManifest) => void;
    closeCustomCommand: () => void;
}

export interface CommandContext {
    editor: LexicalEditor;
    commands: CommandsHelpers;
}

export interface Command {
    type: 'core' | 'custom';
    name: string;
    description: string;
    icon: string;
    execute: (context: CommandContext) => Promise<void> | void;
    UIComponent?: React.FC;  // ✅ Ultra extensible
}
```

**Points clés**:
- `UIComponent?: React.FC` sans contrainte de type (modal/dropdown/none) → ultra extensible
- `CommandContext` reste minimal (juste `editor` + `commands`)
- `CommandsHelpers` regroupe toutes les fonctions exposées par le Provider

---

## 3. Core Command - File

### Structure

```
/core/file/
  index.ts              ← Constantes + fileCommand + UIComponent
  handler.ts            ← Logique métier (handleFileSelect)
  FilePickerModal.tsx   ← Modal React
  types.ts              ← FileTreeItem
```

### Fichier: `/commands/core/file/index.ts`

**Pourquoi les constantes ici ?**
- Évite un fichier `constants.ts` séparé (trop verbeux)
- Permet de les réutiliser dans `execute()` et `handler.ts`
- Tout reste colocalisé dans le même dossier

**Snippet**:
```typescript
// ✅ Constantes en haut du fichier
const ICON = 'File';
const LABEL = 'File';
const NAME = 'file';
const DESCRIPTION = 'Insert a file or folder from the worktree';

export const fileCommand: Command = {
    type: 'core',
    name: NAME,
    description: DESCRIPTION,
    icon: ICON,
    
    execute: async (context: CommandContext) => {
        try {
            // Récupérer les infos du chat via IPC
            const currentChat = await window.electronAPI.database.getChatById('current');
            const settings = await window.electronAPI.database.getSettings();
            
            const worktree = currentChat?.worktree;
            const fileExclusions = [...settings.globalFileExclusions, ...(currentChat?.fileExclusions || [])];
            
            if (!worktree || worktree === '/no/worktree/selected') {
                throw new Error('No worktree defined');
            }
            
            const tree = await window.electronAPI.system.readFileTree(worktree, fileExclusions);
            
            // ✅ Ouvrir le picker via le Provider
            context.commands.openFilePicker({ tree, worktree });
        } catch (error: any) {
            toast.error(error.message || 'Failed to load file tree');
        }
    },
    
    UIComponent: FileCommandUI  // ✅ Défini ci-dessous
};

// ✅ Composant UI (consomme le Provider)
function FileCommandUI() {
    const { showFilePicker, fileTree, fileWorktree, closeFilePicker } = useCommands();
    
    if (!showFilePicker) return null;
    
    return (
        <FilePickerModal
            fileTree={fileTree}
            icon={ICON}  // ✅ Réutilise la const
            worktree={fileWorktree}
            onClose={closeFilePicker}
        />
    );
}

// ✅ Export des constantes pour handler.ts
export const FILE_CONSTANTS = { ICON, LABEL };
```

**Points clés**:
- Constantes réutilisées dans `fileCommand` et `FileCommandUI`
- `execute()` appelle `context.commands.openFilePicker()` (pas de setState manuel)
- `UIComponent` consomme le Provider via `useCommands()`
- Export de `FILE_CONSTANTS` pour réutilisation dans `handler.ts`

---

### Fichier: `/commands/core/file/handler.ts`

**Rôle**: Logique métier pure (sélection de fichier, insertion dans l'éditeur)

**Snippet**:
```typescript
import { FILE_CONSTANTS } from './index';

export async function handleFileSelect(
    editor: LexicalEditor,
    item: FileTreeItem,
    worktree: string,
    onClose: () => void
) {
    try {
        if (item.type === 'file') {
            const file = await window.electronAPI.system.readFileContent(item.path);
            const relativePath = item.path.replace(worktree, '').replace(/^\//, '');
            
            // ✅ Utilise les constantes exportées
            insertCollapsibleBlock(
                editor,
                FILE_CONSTANTS.ICON,
                FILE_CONSTANTS.LABEL,
                relativePath,
                file.content
            );
        } else {
            await handleFolderInsert(editor, item, worktree);
        }
        
        onClose();
    } catch (error: any) {
        toast.error(error.message || 'Failed to insert file');
    }
}
```

**Points clés**:
- Importe `FILE_CONSTANTS` depuis `index.ts`
- Pas de duplication des valeurs "File", "file", etc.
- Logique isolée et testable

---

### Fichier: `/commands/core/file/FilePickerModal.tsx`

**Rôle**: Composant React pur pour le file picker

**Snippet** (tronqué):
```typescript
export function FilePickerModal({ fileTree, icon, worktree, onClose }: FilePickerModalProps) {
    const [editor] = useLexicalComposerContext();
    const [query, setQuery] = useState('');
    const [selectedIndex, setSelectedIndex] = useState(0);
    
    const onSelect = useCallback(async (item: FileTreeItem) => {
        if (!worktree) return;
        await handleFileSelect(editor, item, worktree, onClose);
    }, [editor, worktree, onClose]);
    
    // ... Keyboard navigation, rendering
}
```

**Points clés**:
- Gère son propre state local (query, selectedIndex)
- Appelle `handleFileSelect()` pour la logique métier
- `onClose` est injecté par le Provider (via `FileCommandUI`)

---

## 4. Core Command - Tree

### Structure

```
/core/tree/
  index.ts     ← Constantes + treeCommand (pas d'UI)
  handler.ts   ← handleTreeCommand
```

### Fichier: `/commands/core/tree/index.ts`

**Snippet**:
```typescript
const ICON = 'GitGraph';
const LABEL = 'Tree';
const NAME = 'tree';
const DESCRIPTION = 'Insert project file structure';

export const treeCommand: Command = {
    type: 'core',
    name: NAME,
    description: DESCRIPTION,
    icon: ICON,
    
    execute: async (context: CommandContext) => {
        await handleTreeCommand(context.editor);
    }
    
    // ❌ Pas d'UIComponent (insertion directe)
};

export const TREE_CONSTANTS = { ICON, LABEL };
```

**Points clés**:
- Pas d'UI (pas de `UIComponent`)
- `execute()` appelle directement le handler
- Constantes exportées pour `handler.ts`

---

### Fichier: `/commands/core/tree/handler.ts`

**Snippet**:
```typescript
import { TREE_CONSTANTS } from './index';

export async function handleTreeCommand(editor: LexicalEditor) {
    try {
        const currentChat = await window.electronAPI.database.getChatById('current');
        const settings = await window.electronAPI.database.getSettings();
        
        const worktree = currentChat?.worktree;
        const fileExclusions = [...settings.globalFileExclusions, ...(currentChat?.fileExclusions || [])];
        
        if (!worktree || worktree === '/no/worktree/selected') {
            throw new Error('No worktree defined');
        }
        
        const content = await window.electronAPI.system.readTree(worktree, fileExclusions);
        
        // ✅ Utilise les constantes
        insertCollapsibleBlock(editor, TREE_CONSTANTS.ICON, TREE_CONSTANTS.LABEL, worktree, content);
    } catch (error: any) {
        // Error handling avec toasts
    }
}
```

**Points clés**:
- Même pattern que file (constantes réutilisées)
- Error handling avec messages spécifiques (ENOENT, EACCES, etc.)

---

## 5. Custom Commands

### Structure

```
/custom/
  index.ts                     ← createCustomCommand() factory
  CommandExecutionModal.tsx    ← Modal générique (pas de wrapper)
```

### Fichier: `/commands/custom/index.ts`

**Pourquoi une factory ?**
- Chaque manifest génère une nouvelle instance de `Command`
- Permet de réutiliser le même `UIComponent` pour toutes les custom commands
- Propre et extensible

**Snippet**:
```typescript
export function createCustomCommand(manifest: CommandManifest): Command {
    return {
        type: 'custom',
        name: manifest.name,
        description: manifest.description,
        icon: manifest.icon,
        
        execute: async (context) => {
            // ✅ Ouvrir la modal via le Provider
            context.commands.openCustomCommand(manifest);
        },
        
        UIComponent: CommandExecutionModal  // ✅ Direct (pas de wrapper)
    };
}
```

**Points clés**:
- Factory pattern simple et propre
- `UIComponent` pointe directement sur la modal (pas de `CustomCommandUI.tsx` intermédiaire)
- Le manifest est passé au Provider via `openCustomCommand()`

---

### Fichier: `/commands/custom/CommandExecutionModal.tsx`

**Rôle**: Modal générique qui s'adapte au manifest de la commande en cours

**Snippet** (tronqué):
```typescript
export function CommandExecutionModal() {
    const [editor] = useLexicalComposerContext();
    
    // ✅ Consomme directement le Provider (pas de props)
    const { showCustomCommandModal, selectedManifest, closeCustomCommand } = useCommands();
    
    if (!showCustomCommandModal || !selectedManifest) return null;
    
    const [inputValues, setInputValues] = useState(() => {
        // Initialize from manifest defaults
    });
    
    const handleExecute = async () => {
        // Build args, execute via IPC, insert output
        const output = await window.electronAPI.commands.executeCustom(...);
        insertCollapsibleBlock(editor, selectedManifest.icon, selectedManifest.name, metadata, output);
        closeCustomCommand();
    };
    
    // ... Form rendering
}
```

**Points clés**:
- ❌ Pas de props (consomme directement le Provider)
- ❌ Pas de `CustomCommandUI.tsx` wrapper
- ✅ Affiche la modal si `showCustomCommandModal === true`
- ✅ Récupère le manifest depuis `selectedManifest`

---

## 6. Registry System

### Fichier: `/commands/core-commands.ts`

**Rôle**: Liste centralisée de toutes les core commands

**Snippet**:
```typescript
import { fileCommand } from './core/file';
import { treeCommand } from './core/tree';

/**
 * Pour ajouter une nouvelle core command:
 * 1. Créer le dossier /core/my-command/
 * 2. Importer ici
 * 3. Ajouter dans l'array
 */
export const CORE_COMMANDS = [
    fileCommand,
    treeCommand
];
```

**Pourquoi ?**
- Single source of truth pour les core commands
- Facile d'ajouter/retirer une commande
- Pas de push manuel dans le registry

---

### Fichier: `/commands/registry.ts`

**Rôle**: Charge toutes les commandes (core + custom) au démarrage

**Snippet**:
```typescript
import { CORE_COMMANDS } from './core-commands';
import { createCustomCommand } from './custom';

let registryCache: Command[] | null = null;

export async function loadCommandsRegistry(): Promise<Command[]> {
    if (registryCache) return registryCache;
    
    // ✅ Core commands (frontend)
    const registry: Command[] = [...CORE_COMMANDS];
    
    console.log(`✅ Loaded ${registry.length} core commands`);
    
    // ✅ Custom commands (backend via IPC)
    try {
        const backendRegistry = await window.electronAPI.commands.getRegistry();
        const customManifests = backendRegistry.filter(cmd => cmd.type === 'custom');
        
        const customCommands = customManifests.map(cmd => createCustomCommand(cmd.manifest));
        registry.push(...customCommands);
        
        console.log(`✅ Loaded ${customCommands.length} custom commands`);
    } catch (error) {
        console.error('❌ Failed to load custom commands:', error);
    }
    
    registryCache = registry;
    return registry;
}
```

**Points clés**:
- Spread de `CORE_COMMANDS` (pas de push manuel)
- Factory `createCustomCommand()` pour chaque manifest
- Graceful degradation si les custom commands échouent
- Cache pour éviter de recharger à chaque fois

---

## 7. Plugin Refactor

### Intégration du Provider

**Où ?** Dans le fichier parent `plugins.tsx` (qui regroupe tous les plugins Lexical)

**Pourquoi ?**
- Le Provider wrap le plugin sans créer de composant intermédiaire inutile
- Plus propre et idiomatique React

**Fichier**: `/editor/plugins/plugins.tsx`

**Snippet**:
```typescript
import { CommandsProvider } from '@/commands/context';
import SlashCommandPlugin from './slash-command-plugin/slash-command-plugin';

export default function EditorPlugins() {
    return (
        <>
            {/* ... autres plugins */}
            
            {/* ✅ Provider wrap le plugin */}
            <CommandsProvider>
                <SlashCommandPlugin />
            </CommandsProvider>
        </>
    );
}
```

**Points clés**:
- Le Provider est appliqué au niveau des plugins (pas dans le plugin lui-même)
- Évite un composant `SlashCommandPluginInner` inutile

---

### Plugin Principal

**Fichier**: `/editor/plugins/slash-command-plugin/slash-command-plugin.tsx`

**Rôle**: Orchestrateur agnostique qui charge le registry, génère le menu, exécute les commandes et render les UI

**Snippet clé** (execution):
```typescript
export default function SlashCommandPlugin() {
    const [editor] = useLexicalComposerContext();
    const [registry, setRegistry] = useState<Command[]>([]);
    
    // ✅ Consomme le Provider
    const commands = useCommands();
    
    // Load registry au mount
    useEffect(() => {
        loadCommandsRegistry().then(setRegistry);
    }, []);
    
    // Execute command
    const onSelectOption = useCallback((option, nodeToRemove, closeMenu) => {
        const command = registry.find(c => c.name === option.title);
        if (!command) return;
        
        nodeToRemove?.remove();
        closeMenu();
        
        // ✅ Context factory (pas de construction manuelle)
        const context = commands.createContext(editor);
        
        command.execute(context).catch(err => 
            console.error(`Failed to execute /${command.name}:`, err)
        );
    }, [registry, editor, commands]);
    
    return (
        <>
            <LexicalTypeaheadMenuPlugin ... />
            
            {/* ✅ Auto-render des UIComponents */}
            {registry.map(cmd => {
                const UIComponent = cmd.UIComponent;
                return UIComponent ? <UIComponent key={cmd.name} /> : null;
            })}
        </>
    );
}
```

**Points clés**:
- `commands.createContext(editor)` génère le context prêt à l'emploi (pas de construction manuelle)
- Auto-render des `UIComponent` ultra simple (juste un map)
- Les UIComponents consomment eux-mêmes le Provider (pas de props)

---

## 8. Backend (Inchangé)

**Fichier**: `/ipc/handlers/commands-registry.ts`

**Rôle**: Charge UNIQUEMENT les custom commands depuis le filesystem

**Points clés**:
- ❌ Aucune référence aux core commands
- ✅ Charge les manifests depuis `/commands/` (backend)
- ✅ Validation (folder name = manifest.name)
- ✅ Identique à l'actuel (pas de changement)

---

## 9. Structure Finale

```
/commands/
  context.tsx              ← Provider + useCommands() hook
  types.ts                 ← Command, CommandContext, CommandsHelpers
  core-commands.ts         ← export const CORE_COMMANDS = [fileCommand, treeCommand]
  registry.ts              ← loadCommandsRegistry() (core + custom)
  
  /core/
    /file/
      index.ts             ← Constantes + fileCommand + FileCommandUI + export FILE_CONSTANTS
      handler.ts           ← handleFileSelect (utilise FILE_CONSTANTS)
      FilePickerModal.tsx  ← Modal React
      types.ts             ← FileTreeItem
    /tree/
      index.ts             ← Constantes + treeCommand + export TREE_CONSTANTS
      handler.ts           ← handleTreeCommand (utilise TREE_CONSTANTS)
  
  /custom/
    index.ts               ← createCustomCommand() factory
    CommandExecutionModal.tsx  ← Modal générique (consomme le Provider directement)

/editor/plugins/
  plugins.tsx              ← <CommandsProvider><SlashCommandPlugin /></CommandsProvider>
  /slash-command-plugin/
    slash-command-plugin.tsx  ← Orchestrateur (useCommands() + auto-render UIComponents)
    base.ts                   ← ComponentPickerOption helper

/ipc/handlers/
  commands-registry.ts     ← UNIQUEMENT custom commands (inchangé)
```

---

## 10. Points d'Attention Critiques

### ✅ Provider avec Factory

Le Provider expose `createContext(editor)` qui génère un `CommandContext` avec `{ editor, commands: {...} }`. Cela évite de reconstruire l'objet manuellement dans le plugin.

### ✅ Pas de Wrapper pour Custom Commands

`createCustomCommand()` retourne un objet avec `UIComponent: CommandExecutionModal` directement. Pas de `CustomCommandUI.tsx` intermédiaire.

### ✅ Provider au Niveau Plugins

Le `<CommandsProvider>` wrap le plugin dans `plugins.tsx`, pas à l'intérieur du plugin lui-même. Évite un composant `SlashCommandPluginInner` inutile.

### ✅ Constantes Locales

Chaque commande définit ses constantes en haut de `index.ts` et les exporte via `COMMAND_CONSTANTS = { ICON, LABEL }` pour réutilisation dans `handler.ts`. Pas de fichier `constants.ts` séparé.

### ✅ UIComponents Autonomes

Tous les `UIComponent` consomment directement le Provider via `useCommands()`. Pas de props injectées. Le plugin se contente de les render avec `{cmd.UIComponent && <cmd.UIComponent key={cmd.name} />}`.

### ✅ Backend Découplé

`/ipc/handlers/commands-registry.ts` charge **uniquement** les custom commands. Aucune référence aux core commands. Identique à l'implémentation actuelle.

---

## 11. Checklist d'Implémentation

### Phase 1 - Infrastructure
- [ ] Créer `/commands/context.tsx` (Provider + hook)
- [ ] Créer `/commands/types.ts` (Command, CommandContext, CommandsHelpers)
- [ ] Créer `/commands/registry.ts` (loader)
- [ ] Créer `/commands/core-commands.ts` (liste centralisée)

### Phase 2 - Core Commands
- [ ] Migrer `/core/file/` (index.ts avec constantes + handler.ts + FilePickerModal.tsx)
- [ ] Migrer `/core/tree/` (index.ts avec constantes + handler.ts)

### Phase 3 - Custom Commands
- [ ] Créer `/custom/index.ts` (factory)
- [ ] Migrer `CommandExecutionModal.tsx` (consomme le Provider directement)

### Phase 4 - Plugin
- [ ] Refactor `slash-command-plugin.tsx` (useCommands + createContext)
- [ ] Wrapper dans `plugins.tsx` (<CommandsProvider>)

### Phase 5 - Nettoyage
- [ ] Supprimer anciens fichiers (handlers/, options/, components/)
- [ ] Vérifier que backend `commands-registry.ts` est inchangé