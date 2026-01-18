### ✅ **Phase 1 : Infrastructure Backend du Système de Slash Commands Extensible**

-   **Architecture Générale :**
    -   **Concept de Registry Centralisé :** Mise en place d'un registre global qui unifie les Core Commands (built-in, hardcodées) et les Custom Commands (scripts utilisateur chargés dynamiquement depuis le dossier `commands/`).
    -   **Séparation des Responsabilités :** Le système est divisé en trois couches distinctes : (1) Types et contrats (`TCommand.ts`), (2) Logique métier (registry + executor), (3) Exposition IPC pour le renderer.

-   **Types et Contrats (`src/types/TCommand.ts`) :**
    -   **`CommandManifest`** : Interface définissant la structure du fichier `manifest.json` que les utilisateurs créeront pour leurs custom commands. Contient : `name`, `trigger`, `description`, `icon`, `executable`, et `inputs[]`.
    -   **`CommandInput`** : Interface pour les paramètres d'entrée d'une commande. Chaque input a un `key`, `label`, `type` (text/select/checkbox), et optionnellement `required`, `default`, et `options[]`. Permet de générer des formulaires dynamiques et de construire des arguments CLI.
    -   **`RegisteredCommand`** : Format unifié pour toutes les commandes dans le registry. Contient `type` ('core' | 'custom'), `trigger`, `name`, `description`, `icon`, et optionnellement le `manifest` complet (uniquement pour les custom commands).

-   **Registry Backend (`src/ipc/handlers/commands-registry.ts`) :**
    -   **`loadCommandsRegistry()`** : Fonction appelée au démarrage de l'application. Charge d'abord les Core Commands hardcodées (/file, /tree), puis scanne le dossier `commands/` pour détecter les Custom Commands.
    -   **Scan des Custom Commands :** Parcourt tous les sous-dossiers de `commands/`, lit le fichier `manifest.json` de chacun, parse le JSON, et valide que `trigger` et `executable` sont présents. Les commandes invalides sont ignorées avec un warning dans la console.
    -   **Création Automatique du Dossier :** Le dossier `commands/` est créé automatiquement (`{ recursive: true }`) s'il n'existe pas, pour éviter les erreurs au premier lancement.
    -   **`getRegistry()`** : Retourne le tableau de `RegisteredCommand[]` en cache. Doit être appelé après `loadCommandsRegistry()`.
    -   **`getCommandsFolder()`** : Retourne le chemin absolu du dossier `commands/`. Utilisé par l'executor pour déterminer le CWD lors de l'exécution des scripts.

-   **Executor de Commandes (`src/ipc/handlers/command-executor.ts`) :**
    -   **`executeCommand(executable, args, cwd)`** : Fonction qui exécute un script externe via `child_process.spawn()`.
    -   **Parsing de l'Executable :** L'executable peut contenir plusieurs mots (ex: "python3 crawl.py"). Le premier mot est la commande, le reste sont des arguments de base qui sont combinés avec les `args` fournis.
    -   **Utilisation de `spawn` au lieu de `exec` :** Permet de gérer des outputs très volumineux sans limite de buffer. Les streams stdout et stderr sont collectés au fur et à mesure.
    -   **Gestion des Erreurs :** Collecte stderr, détecte les exit codes non-zéro, et gère les erreurs de spawn (ex: commande introuvable). Reject la Promise avec un message d'erreur clair.
    -   **Shell Mode :** `shell: true` activé pour permettre les pipes et autres features shell, mais attention à la sécurité (les args sont passés en array pour éviter l'injection).
    -   **Logging Détaillé :** Console logs pour tracer l'exécution, les erreurs stderr, et le statut final (succès/échec).

-   **Initialisation au Démarrage (`src/main.ts`) :**
    -   **Ordre d'Initialisation :** Ajout de `await loadCommandsRegistry()` après `initialize()` (database) et avant `registerIPC()`. Garantit que le registry est chargé avant que la fenêtre soit créée et que les handlers IPC soient enregistrés.
    -   **Import Minimal :** Ajout uniquement de l'import nécessaire (`loadCommandsRegistry`), sans modifier le style ou la structure du fichier original.

-   **Exposition IPC (`src/ipc/server.ts`) :**
    -   **Handler `commands:getRegistry`** : Retourne `commandsRegistry.getRegistry()` directement. Permet au renderer de récupérer la liste complète des commandes disponibles au démarrage.
    -   **Handler `commands:execute`** : Appelle `commandExecutor.executeCommand(executable, args, cwd)` avec les trois paramètres fournis par le renderer. Retourne le stdout (Markdown) ou rejette avec une erreur.

-   **Interface IPC Renderer (`src/ipc/types.ts` et `src/ipc/client.ts`) :**
    -   **Extension de `ElectronAPI`** : Ajout de l'interface `commands` contenant deux méthodes :
        -   `getRegistry(): Promise<RegisteredCommand[]>` : Inféré automatiquement via `ApiFunction` depuis la signature de `commandsRegistry.getRegistry`.
        -   `execute(executable: string, args: string[], cwd: string): Promise<string>` : Inféré depuis `commandExecutor.executeCommand`.
    -   **Implémentation Client (`src/ipc/client.ts`)** : Ajout de la section `commands` dans l'objet `api` exposé via `contextBridge`. Les deux méthodes utilisent `ipcRenderer.invoke()` pour communiquer avec le main process.

-   **État du Système :**
    -   L'infrastructure backend est complète et fonctionnelle.
    -   Le registry peut charger et exposer les commandes (Core + Custom).
    -   L'executor peut exécuter des scripts externes et retourner leur output.
    -   Le renderer peut interroger le registry et exécuter des commandes via IPC.
    -   **Prochaine étape nécessaire :** Refactoriser le `SlashCommandPlugin` pour charger dynamiquement le registry au lieu d'une liste hardcodée, et implémenter l'UI d'exécution pour les Custom Commands.

### ✅ **Phase 2 : Interface Utilisateur et Système d'Exécution des Custom Commands**

-   **Architecture Frontend du Système de Commandes :**
    -   **Modal d'Exécution Générique (`CommandExecutionModal`)** : Création d'un composant React autonome qui gère l'exécution de toutes les Custom Commands sans nécessiter de code UI spécifique par commande. Ce composant est le point d'entrée universel pour toutes les commandes utilisateur.
    -   **Génération Dynamique de Formulaires** : Le système construit automatiquement l'interface utilisateur en parsant le `manifest.inputs` de chaque commande, supportant trois types d'inputs : `text` (champs texte libres), `select` (dropdowns avec options prédéfinies), et `checkbox` (booléens stockés comme strings 'true'/'false' pour uniformité).
    -   **Principe d'Uniformité** : Toutes les Custom Commands, quel que soit leur langage d'implémentation (Python, Go, Bash, etc.), utilisent la même UI générique. L'utilisateur remplit un formulaire standard, valide, et le résultat Markdown est inséré dans l'éditeur.

-   **Composant `CommandExecutionModal` (`src/editor/plugins/slash-command-plugin/components/command-execution-modal.tsx`) :**
    -   **Gestion du State** : Trois states principaux : `inputValues` (dictionnaire key-value des inputs utilisateur, initialisé avec les valeurs par défaut du manifest), `isExecuting` (loading state pendant l'exécution), et `error` (messages d'erreur capturés lors de l'exécution).
    -   **Initialisation des Valeurs par Défaut** : Au mount, le state `inputValues` est pré-rempli avec les valeurs `default` du manifest. Les checkboxes sont initialisées à 'false' si aucune valeur par défaut n'est fournie.
    -   **Validation des Inputs** : Fonction `validateInputs()` qui vérifie que tous les champs marqués `required: true` dans le manifest sont remplis avant l'exécution. Si la validation échoue, un message d'erreur s'affiche et l'exécution est bloquée.
    -   **Construction des Arguments CLI** : Transformation des `inputValues` en array d'arguments pour `child_process` : chaque paire key-value devient `["--key", "value"]`. Les valeurs vides sont omises pour éviter de passer des flags sans valeur.
    -   **Exécution via IPC** : Appel à `window.electronAPI.commands.execute(executable, args, trigger)` où le trigger est passé comme CWD (résolu en chemin complet par le backend). Le stdout est capturé et inséré dans l'éditeur via `insertSlashCommandOutput`.
    -   **Gestion des Erreurs Robuste** : Try-catch autour de l'exécution. Si la Promise est rejetée (script fail, timeout, etc.), le message d'erreur est affiché dans une zone rouge en bas du formulaire, et la modal reste ouverte pour permettre à l'utilisateur de corriger ou annuler.
    -   **UX et Accessibilité** : Autofocus sur le premier champ, raccourcis clavier (`Esc` pour fermer, `Ctrl+Enter` pour exécuter), désactivation de tous les inputs pendant l'exécution, spinner dans le bouton "Execute", et hints visuels pour les champs requis (astérisque rouge).
    -   **Rendu via Portal** : Utilisation de `ReactDOM.createPortal` pour injecter la modal dans `document.body`, garantissant un z-index correct et évitant les conflits avec le layout de l'éditeur Lexical.

-   **Refactorisation du `SlashCommandPlugin` (`src/editor/plugins/slash-command-plugin/slash-command-plugin.tsx`) :**
    -   **Chargement Dynamique du Registry** : Ajout d'un `useEffect` au mount qui appelle `window.electronAPI.commands.getRegistry()` pour charger la liste complète des commandes (Core + Custom). Le résultat est stocké dans le state `registry`.
    -   **Génération Dynamique des Options** : Suppression de la fonction `getBaseOptions()` hardcodée. Remplacement par un `useMemo` qui itère sur le `registry` et génère un `ComponentPickerOption` pour chaque commande. Le filtrage par `queryString` (recherche fuzzy) est préservé.
    -   **Router dans `onSelectOption`** : Logique de routing complètement refactorisée pour distinguer les deux types de commandes :
        -   **Core Commands (`type === 'core'`)** : Pour `/file`, ouverture de la `FilePickerModal` existante (aucun changement de comportement). Pour `/tree`, exécution directe via `window.electronAPI.system.readTree()` puis insertion avec `insertSlashCommandOutput()`.
        -   **Custom Commands (`type === 'custom'`)** : Ouverture de la `CommandExecutionModal` avec la commande complète (incluant son manifest). Le formulaire est généré automatiquement.
    -   **Gestion des États de Modal** : Ajout de deux nouveaux states : `showCommandModal` (booléen pour afficher/masquer la modal d'exécution) et `selectedCommand` (la commande Custom sélectionnée, ou null). Ces states sont gérés en parallèle avec les states existants pour la `FilePickerModal`.
    -   **Suppression du Code Obsolète** : Retrait des imports `slashFilePickerOption` et `slashTreeOption`, qui étaient des fonctions de génération d'options maintenant remplacées par le système de registry.
    -   **Amélioration de la Gestion d'Erreurs** : Ajout de `toast.error` pour informer l'utilisateur en cas de worktree manquant, erreur de chargement du file tree, ou échec de la commande `/tree`.
    -   **Backward Compatibility** : La logique existante pour `/file` et `/tree` est préservée à 100%. Les utilisateurs ne voient aucun changement de comportement pour ces commandes, garantissant une transition en douceur.

-   **Résolution Automatique du CWD dans l'Executor (`src/ipc/handlers/command-executor.ts`) :**
    -   **Paramètre `cwdOrTrigger`** : Renommage du paramètre `cwd` en `cwdOrTrigger` pour refléter sa double fonction : accepter soit un chemin absolu, soit un trigger de commande.
    -   **Logique de Résolution** : Ajout d'une condition `path.isAbsolute(cwdOrTrigger)` pour détecter si le paramètre est déjà un chemin complet. Si oui, il est utilisé tel quel. Sinon, il est considéré comme un trigger et résolu vers `{COMMANDS_FOLDER}/{trigger}/` en utilisant `getCommandsFolder()` depuis le registry.
    -   **Séparation des Responsabilités** : Le frontend ne connaît que le trigger (ex: "crawl"), le backend gère la résolution des chemins filesystem. Cela centralise la logique de sécurité et évite de hardcoder des chemins dans le renderer process.
    -   **Import de `getCommandsFolder`** : Ajout de l'import depuis `commands-registry.ts` pour accéder au chemin de base du dossier `commands/`.
    -   **Flexibilité Future** : Le système supporte toujours les chemins absolus, permettant des cas d'usage avancés (ex: exécuter une commande dans un dossier custom hors de `commands/`).

-   **Nettoyage des Fichiers Obsolètes :**
    -   **`file-option.tsx`** : Suppression de l'export `slashFilePickerOption()` qui était une fonction de génération d'option pour le menu. Cette fonction est maintenant remplacée par la génération depuis le registry. Les éléments conservés : types `FileTreeItem` et `FileContent`, helpers `flattenFileTree`, `collectFilesFromFolder`, `insertFolderNode`, et le composant `FilePickerModal`. Un TODO reste en place dans `insertFolderNode` suggérant de refactoriser pour utiliser `insertSlashCommandOutput` (optimisation future, hors scope).
    -   **`tree-option.tsx`** : Suppression complète du fichier. La logique de la commande `/tree` est maintenant directement intégrée dans le router du `SlashCommandPlugin`. Ce fichier n'a plus de raison d'exister.

-   **Exemple de Custom Command (`/crawl`) :**
    -   **Manifest (`database/commands/crawl/manifest.json`)** : Définition complète d'une commande Custom réelle. Contient trois inputs pour démontrer les trois types supportés : `url` (text, required), `depth` (text avec valeur par défaut "1"), et `include-images` (checkbox avec défaut "false"). L'icône utilisée est "globe" (Lucide).
    -   **Script Python (`database/commands/crawl/crawl.py`)** : Script production-ready de 130+ lignes qui démontre les bonnes pratiques : parsing d'arguments avec `argparse`, gestion robuste des erreurs (timeout, connection error, HTTP error), vérification des dépendances au runtime, output Markdown structuré sur stdout, messages d'erreur détaillés sur stderr, et exit codes appropriés (0 pour succès, 1 pour échec).
    -   **Fonctionnalité Réelle** : Le script utilise `requests` pour fetcher une page web et `markdownify` pour la convertir en Markdown. Il filtre optionnellement les images selon le paramètre `include-images`. Il ajoute un header avec l'URL crawlée et un séparateur visuel avant le contenu.
    -   **Gestion des Erreurs** : Try-except autour de la requête HTTP pour capturer spécifiquement `Timeout`, `ConnectionError`, et `HTTPError`, avec des messages d'erreur explicites. Propagation via `sys.exit(1)` pour que l'executor détecte l'échec.
    -   **Dépendances (`requirements.txt`)** : Fichier minimal avec les deux packages nécessaires (`requests>=2.31.0`, `markdownify>=0.11.6`), permettant une installation simple via `pip install -r requirements.txt`.

-   **Flux d'Exécution End-to-End :**
    -   **Démarrage** : `loadCommandsRegistry()` au boot de l'app scanne le dossier `commands/` et enregistre `/crawl` dans le registry avec son manifest complet.
    -   **UI** : L'utilisateur tape `/crawl`, le menu affiche "crawl - Download a webpage and convert it to Markdown" (généré depuis le manifest).
    -   **Sélection** : L'utilisateur clique sur `/crawl`, le router détecte `type === 'custom'` et ouvre la `CommandExecutionModal`.
    -   **Formulaire** : La modal affiche dynamiquement trois champs : un input text pour l'URL (requis), un input text pour la profondeur (avec "1" pré-rempli), et une checkbox pour inclure les images.
    -   **Validation** : L'utilisateur remplit l'URL (ex: "https://docs.python.org"), les autres champs gardent leurs valeurs par défaut, et appuie sur "Execute" ou `Ctrl+Enter`.
    -   **Exécution** : Le frontend appelle `window.electronAPI.commands.execute("python3 crawl.py", ["--url", "https://docs.python.org", "--depth", "1", "--include-images", "false"], "crawl")`.
    -   **Backend** : L'executor résout "crawl" vers `{APP_DATA}/commands/crawl/`, exécute `python3 crawl.py` avec les args, et collecte stdout/stderr.
    -   **Insertion** : Si le script réussit (exit code 0), le Markdown est passé à `insertSlashCommandOutput(editor, 'crawl', 'https://docs.python.org', output)`, créant un `SlashCommandOutputNode` collapsable avec l'icône globe et l'URL comme metadata.
    -   **Erreur** : Si le script échoue (exit code 1 ou exception), le message d'erreur (stderr) est affiché dans la modal en rouge, permettant à l'utilisateur de corriger l'URL ou annuler.

-   **État Final du Système :**
    -   **Architecture Complète** : Le système de slash commands extensible est pleinement fonctionnel end-to-end. Les utilisateurs peuvent créer leurs propres commandes en ajoutant simplement un dossier avec un `manifest.json` et un script exécutable, sans toucher au code source de l'application.
    -   **Uniformité Garantie** : Toutes les commandes (Core et Custom) respectent le même format de sortie (Markdown → `SlashCommandOutputNode`), la même interaction (menu → sélection → exécution), et le même comportement visuel (collapsable, avec icône et metadata).
    -   **Extensibilité Prouvée** : L'exemple `/crawl` démontre que le système fonctionne avec un langage externe (Python), des dépendances tierces (requests, markdownify), et des inputs multiples de types différents.
    -   **Backward Compatibility** : Les Core Commands existantes (`/file`, `/tree`) n'ont subi aucune régression de comportement. L'application fonctionne exactement comme avant pour les utilisateurs qui n'utilisent pas de Custom Commands.


### ✅ **Phase 3 : Refactoring et Optimisation du Système de Slash Commands Extensible**

-   **Unification du Modèle de Données (Suppression du Concept de Trigger) :**
    -   **Problématique Initiale :** Le système utilisait deux identifiants pour chaque commande : `trigger` (identifiant technique, ex: "crawl") et `name` (nom d'affichage, ex: "Web Crawler"). Cette dualité créait de la confusion sur la source de vérité et complexifiait inutilement le code.
    -   **Solution Adoptée :** Unification autour d'un seul champ `name` qui sert à la fois d'identifiant unique et de nom de commande. Pour `/crawl`, le manifest contient désormais `"name": "crawl"` au lieu de `"trigger": "crawl"` + `"name": "Web Crawler"`.
    -   **`src/types/TCommand.ts`** : Suppression complète du champ `trigger` dans `CommandManifest` et `RegisteredCommand`. Mise à jour des commentaires pour clarifier que `icon` doit être en PascalCase (nom exact du composant Lucide, ex: "Globe", "GitGraph").
    -   **`src/ipc/handlers/commands-registry.ts`** : Refactorisation complète pour utiliser `name` au lieu de `trigger`. Ajout d'une validation stricte : le nom du dossier de la commande **doit** matcher `manifest.name` (ex: dossier `commands/crawl/` → `manifest.name: "crawl"`). Les Core Commands ont été mises à jour avec des icônes en PascalCase (`'File'`, `'GitGraph'`) et des descriptions complètes.
    -   **`src/editor/plugins/slash-command-plugin/slash-command-plugin.tsx`** : Remplacement de tous les usages de `command.trigger` par `command.name` dans la génération des options, la recherche de commandes, et le routing. Les keywords du menu utilisent maintenant `[cmd.name, cmd.description]` au lieu de `[cmd.trigger, cmd.name]`.
    -   **`src/editor/plugins/slash-command-plugin/components/command-execution-modal.tsx`** : Utilisation de `command.name` pour l'exécution et l'insertion. Le header de la modal affiche maintenant l'identifiant technique (ex: "crawl") plutôt qu'un nom fancy, cohérent avec l'UX d'un terminal.
    -   **`commands/crawl/manifest.json`** : Mise à jour de l'exemple pour supprimer `trigger`, renommer `name` en "crawl", et corriger l'icône en `"Globe"` (PascalCase).

-   **Simplification de la Gestion du Working Directory (CWD) :**
    -   **Problématique Initiale :** L'executor acceptait soit un path absolu, soit un "trigger" comme CWD, avec une logique de résolution conditionnelle (`path.isAbsolute()`). Le frontend devait passer un paramètre ambigu, et la responsabilité de résolution des paths était dispersée.
    -   **Solution Adoptée :** Séparation des responsabilités claire : le frontend ne connaît que le nom de la commande, le backend résout automatiquement le CWD vers `{COMMANDS_FOLDER}/{commandName}/`.
    -   **`src/ipc/handlers/commands-registry.ts`** : Ajout de la fonction `resolveCustomCommandCwd(commandName: string): string` qui retourne le chemin absolu du dossier de la commande. Résolution simple et prévisible : `path.join(COMMANDS_FOLDER, commandName)`.
    -   **`src/ipc/handlers/command-executor.ts`** : Simplification radicale de la fonction `executeCommand()`. Suppression de toute la logique `isAbsolute()` et résolution conditionnelle. Le paramètre `cwd` est désormais **toujours** un path absolu, point final. L'executor devient une fonction pure qui exécute un script dans un dossier donné sans se soucier de la provenance du path.
    -   **`src/ipc/server.ts`** : Ajout d'un handler IPC spécialisé `commands:executeCustom` qui prend `(commandName, executable, args)` au lieu de `(executable, args, cwd)`. Ce handler résout automatiquement le CWD avec `resolveCustomCommandCwd(commandName)` puis délègue à `executeCommand()`. Le handler générique `commands:execute` reste disponible pour usage futur.
    -   **`src/ipc/types.ts` + `src/ipc/client.ts`** : Ajout de `executeCustom: (commandName: string, executable: string, args: string[]) => Promise<string>` dans l'interface `ElectronAPI.commands`. Implémentation côté client avec `ipcRenderer.invoke('commands:executeCustom', ...)`.
    -   **`command-execution-modal.tsx`** : Remplacement de l'appel `execute(executable, args, command.name)` par `executeCustom(command.name, executable, args)`. API plus claire : le frontend passe juste le nom, pas de notion de filesystem.

-   **Système de Mapping d'Icônes Ultra-Simple :**
    -   **Objectif :** Permettre aux Custom Commands d'afficher leur icône personnalisée (du manifest) tout en préservant les icônes des Core Commands, sans créer de complexité inutile.
    -   **`src/editor/utils/icon-mapper.tsx`** (nouveau fichier) : Création de la fonction `getIconComponent(iconName: string, size?: number): React.ReactNode` qui fait un lookup direct dans `lucide-react` sans normalisation. L'utilisateur doit fournir le nom exact en PascalCase (ex: "Globe", "Terminal"). Si l'icône n'existe pas dans Lucide, fallback silencieux sur `<File />`. Approche volontairement simple : pas de transformation de strings, pas de magie, juste du lookup direct.
    -   **`src/editor/nodes/slash-command-output-node.tsx`** : Ajout du champ `__icon?: string` à la classe. Mise à jour du constructor, de la serialization (`exportJSON`, `importJSON`, `SerializedSlashCommandOutputNode`), et de la factory `$createSlashCommandOutputNode` pour accepter et gérer le paramètre `icon`.
    -   **Première Implémentation de `getIcon()` (over-complexe, corrigée plus tard)** : Système de priorité avec mapping hardcodé pour les Core Commands en fallback. Cette approche créait de la duplication et définissait les icônes à 3 endroits différents (registry, handler, et node).
    -   **`src/editor/utils/insert-output.ts`** : Ajout du paramètre `icon?: string` à la fonction `insertSlashCommandOutput()` et passage de ce paramètre au node via `$createSlashCommandOutputNode(type, metadata, extension, true, icon)`.

-   **Extraction et Organisation des Core Command Handlers :**
    -   **Objectif :** Sortir la logique métier des Core Commands du plugin principal pour améliorer la maintenabilité et faciliter l'ajout de nouvelles commandes.
    -   **`src/editor/plugins/slash-command-plugin/handlers/types.ts`** (nouveau fichier) : Définition des contrats des handlers. `CoreCommandContext` contient le context minimal (editor, worktree, fileExclusions, icon). `FileCommandContext` étend ce context avec des callbacks pour contrôler la File Picker Modal. Type `CoreCommandHandler` pour la signature générique.
    -   **`src/editor/plugins/slash-command-plugin/handlers/file-handler.ts`** (nouveau fichier) : Extraction de toute la logique de `/file` dans `handleFileCommand()`. Responsabilité : charger l'arborescence du worktree et ouvrir la File Picker Modal. Error handling centralisé avec vérification du worktree et gestion des erreurs de lecture.
    -   **`src/editor/plugins/slash-command-plugin/handlers/tree-handler.ts`** (nouveau fichier) : Extraction de toute la logique de `/tree` dans `handleTreeCommand()`. Responsabilité : générer la structure du worktree via `readTree()` et insérer le résultat dans l'éditeur. Error handling avec message explicite si la commande `tree` n'est pas installée.
    -   **`slash-command-plugin.tsx`** : Refactorisation complète de `onSelectOption()`. Suppression de tous les blocs `if/else` avec logique inline (~40 lignes). Remplacement par un mapping propre de handlers : `const coreHandlers: Record<string, () => Promise<void>>` qui associe chaque nom de commande à son handler. Ajout d'un error handling centralisé avec `.catch()` qui affiche un toast uniforme pour toutes les erreurs. Fallback pour commandes non implémentées avec message clair. Ajout également d'un `.catch()` au chargement du registry pour éviter les crashs silencieux.

-   **Fix Critique : Simplification Radicale du Système d'Icônes :**
    -   **Bug Détecté :** Les icônes ne s'affichaient plus pour `/tree` et ne fonctionnaient pas pour `/crawl`. Cause : complexité inutile avec icônes définies à 3 endroits (registry, handlers hardcodés, mapping dans `getIcon()`), créant des désynchronisations.
    -   **Principe de la Solution :** **Une seule source de vérité** pour les icônes : le registry (Core Commands) ou le manifest (Custom Commands). Toutes les icônes doivent être passées via context/props depuis le registry jusqu'au node, sans aucun hardcoding intermédiaire.
    -   **`slash-command-output-node.tsx` (correction)** : Simplification radicale de `getIcon()` en une seule ligne : `return getIconComponent(this.__icon || 'File')`. Suppression complète du mapping hardcodé `coreCommandIcons`. Le node utilise maintenant directement `this.__icon` qui provient **toujours** du registry.
    -   **`handlers/types.ts` (correction)** : Ajout de `icon: string` au `CoreCommandContext`. Tous les handlers reçoivent maintenant l'icône du registry via le context.
    -   **`handlers/tree-handler.ts` (correction)** : Remplacement de l'icône hardcodée `'GitGraph'` par `context.icon`. Le handler utilise maintenant l'icône passée en paramètre : `insertSlashCommandOutput(editor, 'tree', worktree, content, undefined, undefined, icon)`.
    -   **`handlers/file-handler.ts` (correction)** : Extraction de `icon` depuis le context. Note documentée que l'icône doit être passée à la File Picker Modal (implémenté dans la partie suivante).
    -   **`options/file-option.tsx` (correction)** : Ajout de `icon: string` aux props de `FilePickerModal`. Utilisation de cette icône lors de l'insertion d'un fichier : `insertSlashCommandOutput(..., icon)`. Mise à jour également de `insertFolderNode()` pour accepter l'icône en paramètre et la passer aux nodes enfants : `$createSlashCommandOutputNode('file', file.path, file.extension, true, icon)`.
    -   **`slash-command-plugin.tsx` (correction finale)** : Ajout d'un state `fileCommandIcon` pour stocker l'icône de la commande `/file`. Dans le `baseContext`, ajout de `icon: command.icon` provenant directement du registry. Pour `/file`, stockage de l'icône avant d'ouvrir la modal : `setFileCommandIcon(command.icon)`. Passage de cette icône à la `FilePickerModal` via props : `<FilePickerModal ... icon={fileCommandIcon} />`.

-   **Résultat Final de l'Architecture :**
    -   **Modèle de Données Unifié :** Un seul champ `name` par commande, défini une fois dans le registry (Core) ou le manifest (Custom).
    -   **Gestion du CWD Automatisée :** Le frontend passe juste le nom de la commande, le backend résout le path automatiquement. L'executor est une fonction pure qui n'a aucune connaissance de la structure des dossiers.
    -   **Système d'Icônes Simple :** Chaque icône est définie une fois dans le registry, passée via context/props, et utilisée directement sans mapping. `getIcon()` fait une seule ligne. Aucun hardcoding nulle part.
    -   **Handlers Modulaires :** Chaque Core Command a son propre fichier handler, testable unitairement. Ajout d'une nouvelle Core Command = créer un handler + une ligne dans le mapping du plugin.
    -   **Extensibilité Maximale :** Les utilisateurs peuvent créer des Custom Commands en ajoutant simplement un dossier avec un manifest et un script, sans toucher au code source. Le système charge, valide, et exécute automatiquement.


### ✅ **Phase 4 : Correction des Bugs Post-Refactoring du Système de Slash Commands**

-   **Diagnostic et Résolution de 4 Bugs Majeurs :**
    -   **Contexte :** Suite au refactoring complet du système de slash commands (Phase 3), plusieurs régressions visuelles et fonctionnelles ont été identifiées. Cette phase documente l'investigation méthodique et la résolution de chaque problème.

-   **Problème 1 : Détection du Worktree pour la Commande /tree :**
    -   **Bug Initial :** La commande `/tree` affichait "Failed to generate tree structure. Ensure the 'tree' command is installed" au lieu de "No worktree defined" quand aucun worktree n'était configuré.
    -   **Cause Racine :** Le check `!worktree` ne détectait pas la valeur sentinelle `/no/worktree/selected` utilisée par l'application pour indiquer l'absence de worktree. De plus, le try-catch masquait le vrai problème avec un message générique.
    -   **Solution (`tree-handler.ts`)** : Ajout d'un check explicite pour la valeur sentinelle : `if (!worktree || worktree.trim() === '' || worktree === '/no/worktree/selected')`. Amélioration du error handling dans le catch pour distinguer les différents types d'erreurs (ENOENT, EACCES) et afficher des messages adaptés.

-   **Problème 3 : Labels Incomplets pour les Custom Commands :**
    -   **Bug Initial :** Les outputs de custom commands (ex: `/crawl`) n'affichaient que le metadata (URL, path) dans le header, sans le nom de la commande. Résultat : "https://ui.shadcn.com/..." au lieu de "crawl · https://ui.shadcn.com/...".
    -   **Cause Racine :** La méthode `getLabel()` dans `SlashCommandOutputNode` avait des cases spécifiques pour `file` et `tree`, mais le fallback retournait juste `this.__metadata` pour tous les autres types.
    -   **Solution (`slash-command-output-node.tsx`)** : Modification du fallback pour retourner un format uniforme : `return \`${this.__outputType} · ${this.__metadata}\`;`. Garantit que toutes les custom commands affichent "commandName · metadata" dans leur header.

-   **Problème 4 : Fence Info Incorrect dans l'Output Markdown :**
    -   **Bug Initial :** Les blocks de code affichaient "```crawl url" ou "```tree /path" au lieu de "```md ..." pour un rendu Markdown propre.
    -   **Cause Racine 1 :** Dans `insert-output.ts`, le fenceInfo par défaut utilisait `${type} ${metadata}` au lieu de `md ${metadata}`.
    -   **Cause Racine 2 :** Dans `command-execution-modal.tsx`, l'appel à `insertSlashCommandOutput` passait explicitement `\`${command.name} ${metadata}\`` comme fenceInfo, overridant le défaut.
    -   **Solution Double :**
        -   `insert-output.ts` : Changement du défaut de `const fenceText = fenceInfo || \`${type} ${metadata}\`;` vers `const fenceText = fenceInfo || \`md ${metadata}\`;`.
        -   `command-execution-modal.tsx` : Passage de `undefined` au lieu de `\`${command.name} ${metadata}\`` pour le paramètre fenceInfo, laissant le défaut s'appliquer.
    -   **Résultat :** Tous les outputs (core et custom) utilisent maintenant "```md [metadata]" pour un affichage Markdown uniforme et propre.

-   **Problème 2 : Icônes Non Affichées (Bug Critique) :**
    -   **Bug Initial :** Toutes les commandes affichaient l'icône "File" par défaut. Les icônes spécifiques (GitGraph pour /tree, Globe pour /crawl) ne s'affichaient jamais, alors qu'elles fonctionnaient avant le refactoring de la Phase 3.
    -   **Investigation Méthodique :** Ajout de `console.log` à chaque étape du flux d'icônes pour tracer leur propagation :
        -   `slash-command-plugin.tsx` : Log de la commande sélectionnée et de son icône au moment de l'exécution.
        -   `insert-output.ts` : Log des paramètres passés à la factory du node.
        -   `slash-command-output-node.tsx` : Log dans le constructor, `getIcon()`, et `createDOM()` pour vérifier `this.__icon`.
        -   `icon-mapper.tsx` : Log détaillé de la résolution d'icône avec type checking et fallback info.
    -   **Découverte Cruciale :** Les logs ont révélé que l'icône était correctement propagée (`this.__icon = "Globe"`), trouvée dans Lucide (`IconComponent lookup result: found`), mais **rejetée par le check de type** (`IconComponent type: object` → fallback sur File).
    -   **Cause Racine :** Le check `typeof IconComponent === 'function'` dans `getIconComponent()` assumait que les composants Lucide sont des fonctions. En réalité, Lucide exporte ses icônes comme des objets `React.ForwardRef` (créés avec `React.forwardRef()`), qui ont `typeof === 'object'` avec une structure `{ $$typeof: Symbol(react.forward_ref), render: function }`.
    -   **Solution (`icon-mapper.tsx`)** : Modification du check de validation pour accepter à la fois les fonctions ET les objets React valides :
        ```typescript
        if (IconComponent && (typeof IconComponent === 'function' || typeof IconComponent === 'object')) {
            return React.createElement(IconComponent, { size });
        }
        ```
    -   **Validation et Nettoyage :** Après confirmation que toutes les icônes s'affichent correctement (GitGraph, Globe, File, etc.), suppression de tous les `console.log` de debug ajoutés durant l'investigation dans les 4 fichiers modifiés.

-   **Architecture et Propagation des Icônes (Documentation du Flux) :**
    -   **Étape 1 - Registry :** Les icônes sont définies en PascalCase exact dans le registry (`'GitGraph'`, `'Globe'`, `'File'`).
    -   **Étape 2 - Plugin (`slash-command-plugin.tsx`)** : Au moment de la sélection d'une commande, création d'un `baseContext` avec `icon: command.icon` pour les Core Commands, ou passage de `command.icon` directement à la modal pour les Custom Commands.
    -   **Étape 3 - Handlers :** Les handlers (`tree-handler.ts`, `command-execution-modal.tsx`) reçoivent l'icône via context ou props et la passent à `insertSlashCommandOutput(..., icon)`.
    -   **Étape 4 - Insert Output (`insert-output.ts`)** : Création du node avec `$createSlashCommandOutputNode(type, metadata, extension, true, icon)`.
    -   **Étape 5 - Node (`slash-command-output-node.tsx`)** : Le constructor stocke l'icône dans `this.__icon`. La méthode `getIcon()` appelle `getIconComponent(this.__icon || 'File')`.
    -   **Étape 6 - Icon Mapper (`icon-mapper.tsx`)** : Résolution de l'icône par lookup direct dans `LucideIcons`, avec support des ForwardRef objects et fallback sur `File`.
    -   **Étape 7 - Rendu DOM :** Le composant React est converti en HTML statique via `renderToStaticMarkup` dans `createCollapsibleHeader`, puis injecté dans le header du node.

-   **Fichiers Modifiés :**
    -   `app/src/editor/plugins/slash-command-plugin/handlers/tree-handler.ts` : Fix check worktree + error handling amélioré.
    -   `app/src/editor/nodes/slash-command-output-node.tsx` : Fix `getLabel()` pour custom commands.
    -   `app/src/editor/utils/insert-output.ts` : Fix fenceInfo par défaut (`md` au lieu de type).
    -   `app/src/editor/plugins/slash-command-plugin/components/command-execution-modal.tsx` : Suppression du fenceInfo explicite.
    -   `app/src/editor/utils/icon-mapper.tsx` : **Fix critique** du check de type pour supporter React.ForwardRef.

### ✅ **Phase 5 : Correction de la Persistance des Icônes dans les Slash Command Output Nodes**

-   **Diagnostic du Problème :**
    -   **Bug Identifié :** Les icônes des `SlashCommandOutputNode` s'affichaient correctement lors de l'exécution d'une commande (ex: Globe pour `/crawl`), mais disparaissaient après un rechargement de page, remplacées par l'icône "File" par défaut.
    -   **Cause Racine :** Double défaillance dans le cycle de vie des nodes : (1) mauvaise extraction de l'icône lors de la synchronisation avec la DB, (2) icône non restaurée lors de la reconstruction des nodes au reload.
    -   **Exemple DB Bugué :** `"icon": "crawl"` (type de commande) au lieu de `"icon": "Globe"` (composant Lucide), puis après premier fix `"icon": "File"` (fallback) car le node n'avait pas l'icône au moment de la sync.

-   **Fix 1 : Synchronisation avec la Base de Données (`sync-slash-commands-plugin.tsx`) :**
    -   **Fonction `processOutputNode()`** : Correction de la construction de l'objet `SlashCommandOutputSection`. Remplacement de `icon: type` (qui utilisait `node.__outputType`, ex: "crawl") par `icon: node.__icon || 'File'` (qui extrait l'icône réelle stockée dans le node, ex: "Globe").
    -   **Garantie :** Les sections sauvegardées en DB contiennent désormais le nom exact du composant Lucide (`"icon": "Globe"`), permettant la restauration correcte au reload.

-   **Fix 2 : Reconstruction des Nodes au Reload (`index.tsx`) :**
    -   **Fonction `createOutputNodeFromSection()`** : Ajout du paramètre manquant `section.icon` (5ème argument) lors de l'appel à `$createSlashCommandOutputNode()`. Sans ce paramètre, le node reconstruit avait `__icon = undefined`, déclenchant le fallback "File" dans `getIcon()`.
    -   **Flux Complet Restauré :** Exécution → Node avec `__icon = 'Globe'` → Sync DB → `"icon": "Globe"` sauvé → Reload → Node reconstruit avec `__icon = 'Globe'` → Affichage `<Globe />` correct.

-   **Fichiers Modifiés :**
    -   `app/src/editor/plugins/sync-slash-sections-plugin/sync-slash-commands-plugin.tsx` (ligne 76)
    -   `app/src/editor/index.tsx` (lignes 106-111)