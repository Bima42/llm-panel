### ✅ **Phase 1 : Refactoring Complet du Système de Slash Commands - Architecture Modulaire et Provider Pattern**

---

#### **1. Architecture Globale - Infrastructure de Base**

-   **Provider React Centralisé (`/commands/context.tsx`) :**
    -   **État Global :** Gestion centralisée de l'état pour File Picker (`showFilePicker`, `fileTree`, `fileWorktree`) et Custom Commands Modal (`showCustomCommandModal`, `selectedManifest`).
    -   **Helpers Exposés :** `openFilePicker()`, `closeFilePicker()`, `openCustomCommand()`, `closeCustomCommand()` permettent aux commandes d'interagir avec le state sans manipulation directe.
    -   **Factory `createContext()` :** Génère un objet `CommandContext` prêt à l'emploi contenant `{ editor, commands, worktree, fileExclusions }`. Cette factory injecte automatiquement les helpers et les données du chat actuel dans le contexte d'exécution.
    -   **Hook `useCommands()` :** Consommation du context via un hook TypeScript type-safe, garantissant que le Provider wrap correctement les composants.

-   **Types Centralisés (`/commands/types.ts`) :**
    -   **`CommandsHelpers` :** Interface définissant les 4 fonctions exposées par le Provider (open/close file picker, open/close custom modal).
    -   **`CommandContext` :** Objet injecté dans `command.execute()` contenant `editor` (LexicalEditor), `commands` (helpers), `worktree` (string | undefined), et `fileExclusions` (string[]). Ce contexte enrichi permet aux commandes d'accéder aux données du chat sans appels IPC.
    -   **`Command` :** Interface générique définissant une commande (`type`, `name`, `description`, `icon`, `execute()`, `UIComponent?`). Ultra extensible car `UIComponent` n'a aucune contrainte de type.

-   **Registry System (`/commands/commands-registry.ts`) :**
    -   **Cache Global :** Variable `registryCache` pour éviter les rechargements multiples.
    -   **Fusion Core + Custom :** Spread de `CORE_COMMANDS` (frontend) puis récupération des custom commands via IPC backend (`window.electronAPI.commands.getRegistry()`).
    -   **Dynamic Import :** Import conditionnel de `createCustomCommand()` pour éviter les dépendances circulaires.
    -   **Graceful Degradation :** Si le chargement des custom commands échoue, continue avec les core commands uniquement.
    -   **Fonction `clearRegistryCache()` :** Utilitaire pour tests ou hot-reload.

-   **Liste Centralisée Core Commands (`/commands/core-commands.ts`) :**
    -   **Single Source of Truth :** Array `CORE_COMMANDS` contenant `fileCommand` et `treeCommand`.
    -   **Extensibilité :** Ajouter une nouvelle core command = créer le dossier + import + push dans l'array. Pas de logique conditionnelle.

-   **Type FileTreeItem (`/types/TFileTree.ts`) :**
    -   **Structure :** `{ name, path, type: 'file' | 'folder', children?, displayPath? }`.
    -   **Usage :** Représentation hiérarchique du filesystem pour le File Picker modal.

---

#### **2. Core Commands - Implémentation Complète**

##### **2.1. Commande `/file` - Sélection de Fichiers/Dossiers**

-   **Index (`/commands/core/file/index.tsx`) :**
    -   **Constantes Locales :** `ICON = 'File'`, `LABEL = 'File'`, `NAME = 'file'`, `DESCRIPTION = '...'` définies en haut du fichier (pas de fichier constants séparé).
    -   **`fileCommand` Object :** Implémentation de l'interface `Command` avec `type: 'core'`, les constantes, et la fonction `execute()`.
    -   **Logique `execute()` :** Récupère `worktree` et `fileExclusions` depuis `context` (injecté par le plugin), valide le worktree, charge l'arborescence via `window.electronAPI.system.readFileTree()`, puis appelle `context.commands.openFilePicker()` pour afficher la modal.
    -   **Composant `FileCommandUI` :** Consomme le Provider via `useCommands()`, vérifie `showFilePicker`, et render `<FilePickerModal>` si actif. Pas de props injectées depuis le plugin (autonome).
    -   **Export `FILE_CONSTANTS` :** `{ ICON, LABEL }` réutilisé dans `handler.ts` pour éviter duplication de strings.

-   **Handler (`/commands/core/file/handler.ts`) :**
    -   **`handleFileSelect()` :** Fonction async prenant `(editor, item, worktree, onClose)`. Valide le worktree, puis :
        -   **Fichier :** Lit le contenu via `readFileContent()`, calcule le chemin relatif au worktree, appelle `insertCollapsibleBlock()` avec `FILE_CONSTANTS.ICON` et `FILE_CONSTANTS.LABEL`.
        -   **Dossier :** Collecte tous les fichiers récursivement (`collectFilesFromFolder()`), lit leurs contenus en parallèle (`Promise.all`), puis appelle `handleFolderInsert()`.
    -   **`handleFolderInsert()` :** Crée un `FolderContentNode` via `$createFolderContentNode()`, itère sur chaque fichier pour créer des `CollapsibleBlockNode` contenant les wrappers Markdown (`\`\`\`md relativePath ... \`\`\``), puis insère le folder dans l'éditeur via `selection.insertNodes()`.
    -   **`collectFilesFromFolder()` :** Helper récursif qui traverse l'arborescence et retourne uniquement les fichiers (ignore les subfolders vides).
    -   **Gestion d'Erreurs :** Toast spécifique si worktree invalide, dossier vide, ou erreur IPC.

-   **Modal (`/commands/core/file/FilePickerModal.tsx`) :**
    -   **State Local :** `fileSearchQuery` (string), `selectedFileIndex` (number), `isLoading` (boolean).
    -   **Helper `flattenFileTree()` :** Transforme l'arborescence hiérarchique en array plat avec propriété `displayPath` pour recherche/affichage (ex: `"src/components/Button.tsx"`).
    -   **Filtrage :** `useMemo()` applique regex sur query, limite à `MAX_FILE_RESULTS = 10`.
    -   **Navigation Clavier :** `handleKeyDown()` gère ↑↓ (navigation), Enter (sélection), Esc (fermeture).
    -   **Callback `onSelect()` :** Appelle `handleFileSelect()` du handler, gère loading state.
    -   **Rendering :** Portal full-screen avec input de recherche, liste de fichiers/dossiers (icônes Lucide `File`/`Folder`), footer avec aide clavier.

##### **2.2. Commande `/tree` - Structure Projet**

-   **Index (`/commands/core/tree/index.tsx`) :**
    -   **Constantes Locales :** `ICON = 'GitGraph'`, `LABEL = 'Tree'`, `NAME = 'tree'`, `DESCRIPTION = '...'`.
    -   **`treeCommand` Object :** Pas de `UIComponent` (insertion directe sans modal).
    -   **Logique `execute()` :** Appelle directement `handleTreeCommand(context.editor, context.worktree, context.fileExclusions)`. Simple proxy vers le handler.
    -   **Export `TREE_CONSTANTS` :** `{ ICON, LABEL }` pour réutilisation.

-   **Handler (`/commands/core/tree/handler.ts`) :**
    -   **`handleTreeCommand()` :** Fonction async prenant `(editor, worktree, fileExclusions)`. Valide le worktree, exécute `window.electronAPI.system.readTree()`, puis insère via `insertCollapsibleBlock()` avec `TREE_CONSTANTS.ICON` et `TREE_CONSTANTS.LABEL`.
    -   **Gestion d'Erreurs Spécifique :**
        -   **ENOENT / command not found :** Toast indiquant que la commande `tree` n'est pas installée.
        -   **EACCES :** Toast pour permissions insuffisantes.
        -   **Autre :** Message générique avec détails de l'erreur.

---

#### **3. Custom Commands - Système Générique**

-   **Factory (`/commands/custom/index.tsx`) :**
    -   **Fonction `createCustomCommand(manifest)` :** Prend un `CommandManifest` (chargé depuis `/commands/{name}/manifest.json` côté backend) et retourne un objet `Command`.
    -   **Logique `execute()` :** Appelle simplement `context.commands.openCustomCommand(manifest)` pour ouvrir la modal. Pas de logique métier dans la factory.
    -   **`UIComponent` Direct :** Pointe directement sur `CommandExecutionModal` (pas de wrapper comme `CustomCommandUI`). Une seule modal partagée par toutes les custom commands.

-   **Modal Générique (`/commands/custom/CommandExecutionModal.tsx`) :**
    -   **Consommation Provider :** `useCommands()` pour récupérer `showCustomCommandModal` et `selectedManifest`. Pas de props (autonome).
    -   **Formulaire Dynamique :** Génère les inputs basés sur `selectedManifest.inputs` :
        -   **Type `text` :** `<input type="text">` avec placeholder, autofocus sur le premier champ.
        -   **Type `select` :** `<select>` avec options depuis `input.options`.
        -   **Type `checkbox` :** `<input type="checkbox">` avec label descriptif.
    -   **Validation :** Fonction `validateInputs()` vérifie que tous les champs `required` sont remplis. Affiche un message d'erreur si invalide.
    -   **Exécution :** `handleExecute()` construit les arguments CLI (`['--key', 'value', ...]`), appelle `window.electronAPI.commands.executeCustom(name, executable, args)`, récupère l'output, et l'insère via `insertCollapsibleBlock()` avec `manifest.icon` et `manifest.name`.
    -   **Metadata :** Utilise la valeur du premier input comme metadata (ex: URL pour commande `crawl`).
    -   **Keyboard Shortcuts :** Esc = annuler, Ctrl+Enter = exécuter.
    -   **Loading State :** Désactive tous les inputs pendant l'exécution, affiche spinner sur bouton Execute.

---

#### **4. Plugin SlashCommand - Refactor Complet**

-   **Simplification Drastique (`/editor/plugins/slash-command-plugin/slash-command-plugin.tsx`) :**
    -   **Hook `useCommands()` :** Consomme le Provider pour accès à `createContext()`.
    -   **Hook `useChatEditor()` :** Récupère `chat.worktree` et `chat.fileExclusions` depuis le context React du chat actuel.
    -   **Chargement Registry :** Appelle `loadCommandsRegistry()` au mount (useEffect), stocke dans state local `registry`.
    -   **Génération Options :** `useMemo()` transforme le registry en `ComponentPickerOption[]`, applique filtrage regex sur `queryString`.
    -   **Exécution Commande :** `onSelectOption()` trouve la commande dans le registry, supprime le node déclencheur, ferme le menu, génère le context via `commands.createContext(editor, worktree, fileExclusions)`, et appelle `command.execute(context)`.
    -   **Auto-Render UIComponents :** Simple `.map()` sur le registry pour render tous les `cmd.UIComponent` s'ils existent. Les composants se gèrent eux-mêmes (consomment le Provider).
    -   **Suppression State Manuel :** Plus de `showFilePicker`, `fileTree`, `showCommandModal`, `selectedCommand` dans le plugin (délégué au Provider).

-   **Base Helper (`/editor/plugins/slash-command-plugin/base.ts`) :**
    -   **Classe `ComponentPickerOption` :** Extend `MenuOption` de Lexical, définit `title`, `keywords`, `desc`, `onSelect()`.
    -   **Déplacé à la Racine :** Anciennement dans `/options/base.ts`, maintenant à la racine du plugin pour simplifier la structure (plus de sous-dossiers inutiles).

---

#### **5. Intégration Provider**

-   **Wrapper Plugin (`/editor/plugins/plugins.tsx`) :**
    -   **Import :** `import { CommandsProvider } from '@/commands/context';`.
    -   **Wrapper :** `<CommandsProvider><SlashCommandPlugin /></CommandsProvider>` au niveau des plugins (pas à l'intérieur du plugin lui-même).
    -   **Isolation :** Le Provider wrap uniquement le SlashCommandPlugin, pas les autres plugins (History, Streaming, etc.).

---

#### **6. Backend - Découplage Complet**

-   **Nettoyage Registry Backend (`/ipc/handlers/commands-registry.ts`) :**
    -   **Suppression Core Commands :** Retrait des `registry.push()` hardcodés pour `file` et `tree`. Le backend ne charge **que** les custom commands.
    -   **Architecture Découplée :**
        -   **Frontend :** Gère les core commands via `/commands/core-commands.ts`.
        -   **Backend :** Charge les custom commands depuis `/commands/` folder (filesystem).
        -   **Fusion :** Le loader frontend (`commands-registry.ts`) merge les deux sources.
    -   **Commentaires Mis à Jour :** Documentation claire du découplage et responsabilités de chaque couche.
    -   **Log Console :** "Backend registry initialized with X custom commands" au lieu de "Registry initialized with X commands".

---

#### **7. Fix Critique - Worktree Context Enrichi**

-   **Problème Identifié :** Les core commands (`/file` et `/tree`) ne pouvaient pas accéder au worktree du chat actuel car ils tentaient de le récupérer via IPC (`getChatById('current')`), ce qui échouait.

-   **Solution - Enrichissement `CommandContext` (`/commands/types.ts`) :**
    -   **Ajout Propriétés :** `worktree: string | undefined` et `fileExclusions: string[]` directement dans `CommandContext`.
    -   **Rationale :** Le worktree et fileExclusions sont des données du chat actuel, accessibles via `useChatEditor()` dans le plugin. Les passer via le context évite les appels IPC redondants et garantit la cohérence.

-   **Modification Factory (`/commands/context.tsx`) :**
    -   **Signature `createContext()` :** Modifiée pour accepter `(editor: LexicalEditor, worktree: string | undefined, fileExclusions: string[])`.
    -   **Retour Enrichi :** L'objet retourné inclut maintenant `{ editor, commands, worktree, fileExclusions }`.

-   **Adaptation Plugin (`/editor/plugins/slash-command-plugin/slash-command-plugin.tsx`) :**
    -   **Récupération Données :** `const { chat } = useChatEditor(); const worktree = chat.worktree; const fileExclusions = chat.fileExclusions || [];`.
    -   **Injection Context :** `const context = commands.createContext(editor, worktree, fileExclusions);` avant `command.execute(context)`.
    -   **Dépendances useCallback :** Ajout de `worktree` et `fileExclusions` dans le tableau de dépendances de `onSelectOption`.

-   **Utilisation Core Commands :**
    -   **`/file` :** `const { worktree, fileExclusions } = context;` au lieu d'appels IPC. Validation directe du worktree avant chargement du file tree.
    -   **`/tree` :** Handler modifié pour accepter `(editor, worktree, fileExclusions)` en paramètres. L'index passe `context.worktree` et `context.fileExclusions` au handler.

---

#### **8. Nettoyage Exhaustif - Suppression Anciens Fichiers**

-   **Dossier `/handlers/` - SUPPRIMÉ ENTIÈREMENT :**
    -   **`file-handler.ts`** → Remplacé par `/commands/core/file/handler.ts`.
    -   **`tree-handler.ts`** → Remplacé par `/commands/core/tree/handler.ts`.
    -   **`types.ts`** → Remplacé par `/commands/types.ts` (types centralisés).

-   **Dossier `/options/` - SUPPRIMÉ ENTIÈREMENT :**
    -   **`file-option.tsx`** → Logique migrée dans `/commands/core/file/`.
    -   **`tree-option.tsx`** → Logique migrée dans `/commands/core/tree/`.
    -   **`base.ts`** → Déplacé à la racine du plugin (`/editor/plugins/slash-command-plugin/base.ts`).

-   **Dossier `/components/` - SUPPRIMÉ ENTIÈREMENT :**
    -   **`command-execution-modal.tsx`** → Remplacé par `/commands/custom/CommandExecutionModal.tsx` (modal générique consommant le Provider).

-   **Réduction Verbosité :** ~600 lignes supprimées dans les anciens fichiers, logique redistribuée de manière modulaire et DRY (Don't Repeat Yourself).

---

#### **9. Structure Finale - Architecture Modulaire**

```
/commands/                              ← Nouvelle architecture modulaire
  ├─ context.tsx                        ← Provider + useCommands() hook
  ├─ types.ts                           ← Types centralisés (Command, CommandContext, CommandsHelpers)
  ├─ core-commands.ts                   ← Liste centralisée des core commands (CORE_COMMANDS array)
  ├─ commands-registry.ts               ← Loader (fusion core + custom, cache, graceful degradation)
  ├─ /core/
  │   ├─ /file/
  │   │   ├─ index.tsx                  ← fileCommand + FileCommandUI + FILE_CONSTANTS
  │   │   ├─ handler.ts                 ← handleFileSelect, handleFolderInsert, collectFilesFromFolder
  │   │   └─ FilePickerModal.tsx        ← Modal React avec recherche/navigation clavier
  │   └─ /tree/
  │       ├─ index.tsx                  ← treeCommand + TREE_CONSTANTS
  │       └─ handler.ts                 ← handleTreeCommand avec gestion d'erreurs spécifique
  └─ /custom/
      ├─ index.tsx                      ← Factory createCustomCommand(manifest)
      └─ CommandExecutionModal.tsx      ← Modal générique s'adaptant au manifest

/editor/plugins/slash-command-plugin/   ← Plugin simplifié et découplé
  ├─ slash-command-plugin.tsx           ← Orchestrateur (useCommands, loadRegistry, auto-render UIComponents)
  └─ base.ts                            ← Helper ComponentPickerOption

/ipc/handlers/
  └─ commands-registry.ts               ← Backend (custom commands uniquement, pas de core)

/types/
  └─ TFileTree.ts                       ← Type FileTreeItem (nouveau fichier)
```

### ✅ **Phase 2 : Correction TypeScript Strict Mode - Type Safety Error Handlers**

-   **Problème Identifié :**
    -   **Erreurs `noImplicitAny` :** Configuration TypeScript stricte détectant des paramètres non typés dans les callbacks (`forEach`, `catch`).
    -   **Localisation :** 4 fichiers affectés (handlers core commands, plugin SlashCommand, modal custom).

-   **Convention Appliquée :**
    -   **`unknown` vs `any` :** Remplacement systématique de `error: any` par `error: unknown` dans tous les catch blocks (convention TypeScript moderne, force la vérification de type).
    -   **Type-Safe Error Handling :** Ajout de checks `instanceof Error` avant accès à `.message` (protection contre throws non-Error).
    -   **Type Explicite Callbacks :** Typage explicite des paramètres de callbacks (`line: string`, `error: unknown`).

-   **Fichiers Corrigés :**
    -   **`/commands/core/file/handler.ts` :**
        -   `lines.forEach((line: string) => ...)` - Typage explicite du paramètre forEach.
        -   `catch (error: unknown)` + `instanceof Error` check dans `handleFileSelect()`.
    -   **`/commands/core/tree/handler.ts` :**
        -   `catch (error: unknown)` + `instanceof Error` check dans `handleTreeCommand()`.
    -   **`/editor/plugins/slash-command-plugin/slash-command-plugin.tsx` :**
        -   Suppression paramètre `matchingString: string` non utilisé dans `onSelectOption()`.
        -   `Promise.resolve(command.execute(context)).catch(...)` - Wrapper pour gérer le cas `void | Promise<void>` (évite erreur "Property 'catch' does not exist on type 'void'").
        -   `catch (error: unknown)` dans useEffect et onSelectOption.
    -   **`/commands/custom/command-execution-modal.tsx` :**
        -   `catch (err: unknown)` + `instanceof Error ? err.message : 'fallback'` dans `handleExecute()`.