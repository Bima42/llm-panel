# COMMANDS.md - Documentation Technique du Système de Slash Commands

## 📋 Vue d'Ensemble

Le système de **Slash Commands** permet d'insérer du contenu externe (fichiers, structures d'arborescence, résultats de scripts) dans l'éditeur Lexical via des commandes textuelles préfixées par `/`.

### Types de Commandes

1. **Core Commands** : Commandes intégrées au code source (`/file`, `/tree`)
2. **Custom Commands** : Scripts utilisateur chargés dynamiquement depuis le dossier `commands/` (ex: `/crawl`)

### Caractéristiques Clés

- **Registry Unifié** : Toutes les commandes (Core + Custom) sont enregistrées dans un registre global au démarrage
- **UI Générique** : Une seule interface pour toutes les Custom Commands, générée dynamiquement depuis leur manifest
- **Nodes Lexical Persistants** : Les outputs sont stockés dans des `SlashCommandOutputNode` collapsables avec icônes et métadonnées
- **Synchronisation DB** : Le contenu de l'éditeur est synchronisé en temps réel avec la base de données JSON

---

## 🏗️ Architecture Globale

```
┌─────────────────────────────────────────────────────────────────┐
│                         DÉMARRAGE APP                            │
│  main.ts → loadCommandsRegistry() → Scan commands/ + Register   │
└────────────────────────────┬────────────────────────────────────┘
                             │
                             ▼
┌─────────────────────────────────────────────────────────────────┐
│                    REGISTRY (In-Memory Cache)                    │
│  [{ type: 'core', name: 'file', icon: 'File', ... },            │
│   { type: 'core', name: 'tree', icon: 'GitGraph', ... },        │
│   { type: 'custom', name: 'crawl', icon: 'Globe', ... }]        │
└────────────────────────────┬────────────────────────────────────┘
                             │
                             ▼
┌─────────────────────────────────────────────────────────────────┐
│                    FRONTEND (Renderer Process)                   │
│  SlashCommandPlugin → Fetch Registry → Generate Menu Options    │
└────────────────────────────┬────────────────────────────────────┘
                             │
            ┌────────────────┴────────────────┐
            │                                 │
            ▼                                 ▼
    ┌──────────────┐                 ┌──────────────────┐
    │ Core Command │                 │ Custom Command   │
    │ Handler      │                 │ Modal + Execute  │
    └──────┬───────┘                 └────────┬─────────┘
           │                                   │
           └───────────┬───────────────────────┘
                       ▼
         ┌──────────────────────────────┐
         │  insertSlashCommandOutput()  │
         │  Create SlashCommandOutput   │
         │  Node in Lexical Editor      │
         └──────────────┬───────────────┘
                        │
                        ▼
         ┌──────────────────────────────┐
         │  SyncSlashSectionsPlugin     │
         │  Extract Sections from       │
         │  Editor → Update DB          │
         └──────────────┬───────────────┘
                        │
                        ▼
              ┌─────────────────┐
              │  Database (JSON) │
              │  Save sections   │
              └─────────────────┘
```

---

## 📦 Types et Contrats

### `src/types/TCommand.ts`

Définit les interfaces pour le système de commandes.

#### `CommandManifest`

Structure du fichier `manifest.json` pour les Custom Commands.

```typescript
interface CommandManifest {
    name: string;           // Identifiant unique: "crawl"
    description: string;    // Description UI: "Download a webpage..."
    icon: string;           // Nom exact du composant Lucide en PascalCase: "Globe"
    executable: string;     // Commande à exécuter: "python3 crawl.py"
    inputs: CommandInput[]; // Liste des paramètres
}
```

**Points Clés:**
- `name` sert à la fois d'identifiant technique et de nom de commande
- `icon` doit matcher exactement un composant `lucide-react` (ex: "Globe", "Terminal", "FileText")
- `executable` peut contenir plusieurs mots (ex: "python3 script.py")

#### `CommandInput`

Définition d'un paramètre d'entrée pour une Custom Command.

```typescript
interface CommandInput {
    key: string;            // Clé CLI: "url" → --url
    label: string;          // Label UI: "URL"
    type: 'text' | 'select' | 'checkbox';
    required?: boolean;     // Validation obligatoire
    default?: string;       // Valeur pré-remplie
    options?: string[];     // Pour type: 'select'
}
```

**Comportement:**
- Génère automatiquement le formulaire UI
- Construit les arguments CLI: `{ url: "https://..." }` → `["--url", "https://..."]`
- Les checkboxes sont stockées comme strings `"true"`/`"false"` pour uniformité

#### `RegisteredCommand`

Format unifié dans le registry pour toutes les commandes.

```typescript
interface RegisteredCommand {
    type: 'core' | 'custom';
    name: string;           // "file", "tree", "crawl"
    description: string;    // Description complète
    icon: string;           // Composant Lucide en PascalCase
    manifest?: CommandManifest; // Présent uniquement pour type: 'custom'
}
```

---

## 🔧 Backend: Registry & Execution

### Registry (`src/ipc/handlers/commands-registry.ts`)

#### Initialisation au Démarrage

**Fonction:** `loadCommandsRegistry(): Promise<RegisteredCommand[]>`

**Appelée dans:** `src/main.ts` (après `initialize()`, avant `registerIPC()`)

**Processus:**

1. **Enregistrement des Core Commands:**
   ```typescript
   registry.push({
       type: 'core',
       name: 'file',
       description: 'Insert a file or folder from the worktree',
       icon: 'File'
   });
   
   registry.push({
       type: 'core',
       name: 'tree',
       description: 'Insert project file structure',
       icon: 'GitGraph'
   });
   ```

2. **Scan du Dossier `commands/`:**
   - Crée le dossier s'il n'existe pas (`recursive: true`)
   - Parcourt tous les sous-dossiers
   - Pour chaque dossier, tente de lire `manifest.json`

3. **Validation des Manifests:**
   ```typescript
   // Champs requis
   if (!manifest.name || !manifest.executable) {
       console.warn('Skipping invalid command...');
       continue;
   }
   
   // Validation stricte: nom du dossier = manifest.name
   if (folder.name !== manifest.name) {
       console.warn('Skipping: folder name must match manifest.name');
       continue;
   }
   ```

4. **Enregistrement des Custom Commands:**
   ```typescript
   registry.push({
       type: 'custom',
       name: manifest.name,
       description: manifest.description,
       icon: manifest.icon,
       manifest  // ✅ Manifest complet inclus
   });
   ```

**Résultat:** Le registry contient toutes les commandes disponibles, accessible via `getRegistry()`.

#### Résolution du CWD

**Fonction:** `resolveCustomCommandCwd(commandName: string): string`

Retourne le chemin absolu du dossier d'une Custom Command:
```typescript
// Exemple: resolveCustomCommandCwd('crawl')
// Retourne: "/path/to/app-data/commands/crawl/"
return path.join(COMMANDS_FOLDER, commandName);
```

**Usage:** Permet au frontend de ne connaître que le nom de la commande, sans gérer les chemins filesystem.

---

### Executor (`src/ipc/handlers/command-executor.ts`)

#### Exécution de Scripts Externes

**Fonction:** `executeCommand(executable: string, args: string[], cwd: string): Promise<string>`

**Principe:** Fonction pure qui exécute un script dans un répertoire donné via `child_process.spawn()`.

**Implémentation:**

```typescript
// 1. Parse l'executable (peut contenir plusieurs mots)
const parts = executable.split(' ');
const command = parts[0];           // "python3"
const baseArgs = parts.slice(1);    // ["crawl.py"]
const allArgs = [...baseArgs, ...args]; // ["crawl.py", "--url", "..."]

// 2. Spawn le process
const proc = spawn(command, allArgs, {
    cwd,
    shell: true,
    env: { ...process.env }
});
```

**Gestion des Streams:**
- **stdout** : Collecté en entier, retourné comme résultat (Markdown)
- **stderr** : Loggé en console, utilisé comme message d'erreur si exit code ≠ 0

**Gestion des Erreurs:**
- Exit code non-zéro → Reject avec stderr
- Erreur de spawn (commande introuvable) → Reject avec message système
- Timeout → Doit être géré par le script lui-même

**Sécurité:** `shell: true` activé pour permettre les pipes, mais les args sont passés en array (pas de string concatenation) pour éviter l'injection.

---

### IPC Handlers (`src/ipc/server.ts`)

#### Handler: `commands:getRegistry`

```typescript
ipcMain.handle('commands:getRegistry', () => commandsRegistry.getRegistry());
```

Retourne le registry complet au renderer. Appelé une fois au mount du `SlashCommandPlugin`.

#### Handler: `commands:executeCustom`

```typescript
ipcMain.handle('commands:executeCustom', (_, commandName: string, executable: string, args: string[]) => {
    const cwd = commandsRegistry.resolveCustomCommandCwd(commandName);
    return commandExecutor.executeCommand(executable, args, cwd);
});
```

**Séparation des Responsabilités:**
- Le frontend passe `(commandName, executable, args)`
- Le backend résout automatiquement le CWD vers `commands/{commandName}/`
- L'executor exécute le script sans connaître la structure du registry

---

## 🎨 Frontend: Plugin & UI

### Slash Command Plugin (`src/editor/plugins/slash-command-plugin/slash-command-plugin.tsx`)

Composant central qui gère le menu de sélection des commandes et route leur exécution.

#### Chargement Dynamique du Registry

```typescript
const [registry, setRegistry] = useState<RegisteredCommand[]>([]);

useEffect(() => {
    window.electronAPI.commands.getRegistry()
        .then((commands) => {
            setRegistry(commands);
            console.log(`✅ Loaded ${commands.length} commands`);
        })
        .catch((error) => {
            console.error('❌ Failed to load registry:', error);
            toast.error('Failed to load slash commands');
        });
}, []);
```

**Une seule fois au mount**, pas de polling.

#### Génération Dynamique des Options

```typescript
const options = useMemo(() => {
    const opts = registry.map(
        (cmd) => new ComponentPickerOption(cmd.name, {
            keywords: [cmd.name, cmd.description],
            desc: cmd.description,
            onSelect: () => {} // Géré dans onSelectOption
        })
    );

    if (!queryString) return opts;

    // Filtrage fuzzy par queryString
    const regex = new RegExp(queryString, 'i');
    return opts.filter(
        (option) => regex.test(option.title) || 
                    option.keywords.some((kw: string) => regex.test(kw))
    );
}, [registry, queryString]);
```

**Résultat:** Menu dynamique qui affiche toutes les commandes disponibles, filtrables par recherche.

#### Router d'Exécution

```typescript
const onSelectOption = useCallback((selectedOption: ComponentPickerOption, ...) => {
    const command = registry.find((c) => c.name === selectedOption.title);
    if (!command) return;

    nodeToRemove?.remove();

    // Base context pour toutes les Core Commands
    const baseContext = {
        editor,
        worktree,
        fileExclusions: chat.fileExclusions,
        icon: command.icon  // ✅ Icône depuis le registry
    };

    if (command.type === 'core') {
        // Mapping des handlers pour Core Commands
        const coreHandlers: Record<string, () => Promise<void>> = {
            'file': () => {
                setFileCommandIcon(command.icon);
                return handleFileCommand({
                    ...baseContext,
                    setFileTree,
                    setShowFilePicker
                });
            },
            'tree': () => handleTreeCommand(baseContext)
        };

        const handler = coreHandlers[command.name];
        if (handler) {
            handler().catch((error) => {
                console.error(`Failed to execute /${command.name}:`, error);
                toast.error(`Command failed: ${error.message}`);
            });
        }
    } else {
        // Custom Commands: ouvrir la modal d'exécution
        setSelectedCommand(command);
        setShowCommandModal(true);
    }

    closeMenu();
}, [registry, ...]);
```

**Architecture:**
- **Type detection** : `command.type === 'core'` vs `'custom'`
- **Handlers mapping** : Dictionnaire des fonctions pour Core Commands
- **Error handling centralisé** : Tous les handlers propagent via `.catch()`

---

### Core Command Handlers

#### File Handler (`handlers/file-handler.ts`)

```typescript
export async function handleFileCommand(context: FileCommandContext): Promise<void> {
    const { worktree, fileExclusions, icon, setFileTree, setShowFilePicker } = context;
    
    // Validation
    if (!worktree) {
        toast.error('No worktree defined');
        return;
    }

    // Chargement de l'arborescence
    try {
        const tree = await window.electronAPI.system.readFileTree(worktree, fileExclusions);
        setFileTree(tree);
        setShowFilePicker(true);
        // L'icône est passée à FilePickerModal via props
    } catch (error) {
        toast.error('Failed to load file tree');
    }
}
```

**Responsabilité:** Charger les données et ouvrir la modal. L'insertion est gérée par `FilePickerModal`.

#### Tree Handler (`handlers/tree-handler.ts`)

```typescript
export async function handleTreeCommand(context: CoreCommandContext): Promise<void> {
    const { editor, worktree, fileExclusions, icon } = context;
    
    // Validation stricte du worktree
    if (!worktree || worktree.trim() === '' || worktree === '/no/worktree/selected') {
        toast.error('No worktree defined');
        return;
    }

    try {
        const content = await window.electronAPI.system.readTree(worktree, fileExclusions);
        insertSlashCommandOutput(
            editor,
            'tree',
            worktree,
            content,
            undefined,  // fenceInfo (use default)
            undefined,  // extension
            icon        // ✅ Icône depuis context
        );
    } catch (error: any) {
        // Error messages spécifiques selon le type d'erreur
        if (errorMessage.includes('ENOENT') || errorMessage.includes('command not found')) {
            toast.error('Ensure the "tree" command is installed');
        } else if (errorMessage.includes('EACCES')) {
            toast.error('Permission denied');
        } else {
            toast.error(`Failed: ${errorMessage}`);
        }
    }
}
```

**Responsabilité:** Exécuter la commande `tree` et insérer directement le résultat.

---

### Custom Command Modal (`components/command-execution-modal.tsx`)

Interface générique pour toutes les Custom Commands.

#### Gestion du State

```typescript
const [inputValues, setInputValues] = useState<Record<string, string>>(() => {
    const defaults: Record<string, string> = {};
    command.manifest?.inputs.forEach((input) => {
        if (input.default) {
            defaults[input.key] = input.default;
        } else if (input.type === 'checkbox') {
            defaults[input.key] = 'false';
        } else {
            defaults[input.key] = '';
        }
    });
    return defaults;
});

const [isExecuting, setIsExecuting] = useState(false);
const [error, setError] = useState<string | null>(null);
```

**Initialisation:** Pré-remplissage avec les valeurs par défaut du manifest.

#### Génération Dynamique du Formulaire

```tsx
{command.manifest.inputs.map((input) => (
    <div key={input.key}>
        <label>{input.label} {input.required && <span className="text-red-500">*</span>}</label>
        
        {/* Text Input */}
        {input.type === 'text' && (
            <input
                type="text"
                value={inputValues[input.key] || ''}
                onChange={(e) => handleInputChange(input.key, e.target.value)}
                placeholder={input.default || `Enter ${input.label.toLowerCase()}`}
                disabled={isExecuting}
            />
        )}
        
        {/* Select Input */}
        {input.type === 'select' && input.options && (
            <select
                value={inputValues[input.key] || ''}
                onChange={(e) => handleInputChange(input.key, e.target.value)}
                disabled={isExecuting}
            >
                <option value="">Select an option</option>
                {input.options.map((option) => (
                    <option key={option} value={option}>{option}</option>
                ))}
            </select>
        )}
        
        {/* Checkbox Input */}
        {input.type === 'checkbox' && (
            <input
                type="checkbox"
                checked={inputValues[input.key] === 'true'}
                onChange={(e) => handleInputChange(input.key, e.target.checked ? 'true' : 'false')}
                disabled={isExecuting}
            />
        )}
    </div>
))}
```

**Résultat:** Formulaire adaptatif généré à 100% depuis le manifest.

#### Validation et Exécution

```typescript
const validateInputs = (): boolean => {
    for (const input of command.manifest.inputs) {
        if (input.required) {
            const value = inputValues[input.key];
            if (!value || value.trim() === '') {
                setError(`Field "${input.label}" is required`);
                return false;
            }
        }
    }
    return true;
};

const handleExecute = useCallback(async () => {
    if (!validateInputs()) return;

    setIsExecuting(true);
    setError(null);

    try {
        // 1. Construire les arguments CLI
        const args: string[] = [];
        command.manifest.inputs.forEach((input) => {
            const value = inputValues[input.key];
            if (value && value.trim() !== '') {
                args.push(`--${input.key}`, value);
            }
        });

        // 2. Exécuter via IPC
        const output = await window.electronAPI.commands.executeCustom(
            command.name,
            command.manifest.executable,
            args
        );

        // 3. Déterminer metadata
        const firstInputKey = command.manifest.inputs[0]?.key;
        const metadata = firstInputKey ? inputValues[firstInputKey] : '';

        // 4. Insérer dans l'éditeur
        insertSlashCommandOutput(
            editor,
            command.name,
            metadata,
            output,
            undefined,      // fenceInfo (use default "md ${metadata}")
            'txt',          // extension par défaut
            command.icon    // ✅ Icône depuis le manifest
        );

        onClose();
    } catch (err: any) {
        setError(err.message || 'Command execution failed');
    } finally {
        setIsExecuting(false);
    }
}, [command, inputValues, editor, onClose]);
```

**Flux:**
1. Validation des champs requis
2. Construction des args: `{ url: "https://..." }` → `["--url", "https://..."]`
3. IPC call: `executeCustom('crawl', 'python3 crawl.py', args)`
4. Insertion du résultat Markdown dans l'éditeur

#### UX & Accessibilité

```typescript
const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Escape' && !isExecuting) {
        e.preventDefault();
        onClose();
    } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !isExecuting) {
        e.preventDefault();
        handleExecute();
    }
}, [isExecuting, onClose, handleExecute]);
```

- **Esc** : Fermer (disabled pendant exécution)
- **Ctrl+Enter** : Exécuter
- **Autofocus** : Premier champ
- **Spinner** : Dans le bouton pendant exécution
- **Erreurs** : Zone rouge en bas du formulaire

---

### Insertion de l'Output (`utils/insert-output.ts`)

Fonction unifiée pour insérer tous les types de commandes.

```typescript
export function insertSlashCommandOutput(
    editor: LexicalEditor,
    type: string,          // 'file', 'tree', 'crawl'
    metadata: string,      // "/path/file.ts", "/path/to/project", "https://..."
    content: string,       // Markdown content
    fenceInfo?: string,    // Override du fence (par défaut: "md ${metadata}")
    extension?: string,    // Extension pour syntax highlighting
    icon?: string          // Nom du composant Lucide (ex: "Globe")
) {
    editor.update(() => {
        const selection = $getSelection();
        if (!$isRangeSelection(selection)) return;

        const node = $createSlashCommandOutputNode(type, metadata, extension, true, icon);

        // 1. Wrapper Start: ```fenceInfo
        const startNode = $createParagraphNode();
        const fenceText = fenceInfo || `md ${metadata}`;
        startNode.append($createTextNode(`\`\`\`${fenceText}`));
        node.append(startNode);

        // 2. Content
        const lines = content.split('\n');
        lines.forEach((line) => {
            const p = $createParagraphNode();
            p.append($createTextNode(line));
            node.append(p);
        });

        // 3. Wrapper End: ```
        const endNode = $createParagraphNode();
        endNode.append($createTextNode('```'));
        node.append(endNode);

        // Insert node + paragraph vide pour pouvoir continuer à taper
        selection.insertNodes([node, $createParagraphNode()]);
    });
}
```

**Résultat:** Un `SlashCommandOutputNode` collapsable avec:
- Header avec icône + label
- Contenu Markdown wrappé dans ` ```md ... ``` `
- Syntax highlighting automatique (via `CodeHighlightPlugin`)

---

## 💾 Persistence & Synchronization

### Nodes Lexical

#### SlashCommandOutputNode (`nodes/slash-command-output-node.tsx`)

Node custom Lexical qui représente l'output d'une commande.

**Propriétés:**
```typescript
class SlashCommandOutputNode extends ElementNode {
    __outputType: string;   // 'file', 'tree', 'crawl'
    __metadata: string;     // Path, URL, ou autre
    __extension: string;    // Extension pour syntax highlighting
    __collapsed: boolean;   // État de collapse
    __icon?: string;        // Nom du composant Lucide (ex: "Globe")
}
```

**Méthodes:**

```typescript
getIcon(): React.ReactNode {
    return getIconComponent(this.__icon || 'File');
}

getLabel(): string {
    if (this.__outputType === 'file') {
        return this.__metadata.split('/').pop() || 'unknown';
    }
    if (this.__outputType === 'tree') {
        return `Tree: ${this.__metadata}`;
    }
    return `${this.__outputType} · ${this.__metadata}`;
}
```

**Sérialisation:**
```typescript
exportJSON(): SerializedSlashCommandOutputNode {
    return {
        ...super.exportJSON(),
        outputType: this.__outputType,
        metadata: this.__metadata,
        extension: this.__extension,
        collapsed: this.__collapsed,
        icon: this.__icon,  // ✅ Icône incluse
        type: 'slash-command-output',
        version: 1
    };
}

static importJSON(serializedNode: SerializedSlashCommandOutputNode): SlashCommandOutputNode {
    return $createSlashCommandOutputNode(
        serializedNode.outputType,
        serializedNode.metadata,
        serializedNode.extension,
        serializedNode.collapsed,
        serializedNode.icon  // ✅ Icône restaurée
    );
}
```

---

### Synchronisation avec la DB (`plugins/sync-slash-sections-plugin/sync-slash-commands-plugin.tsx`)

Plugin qui écoute les changements de l'éditeur et synchronise avec la base de données.

#### Processus de Synchronisation

```typescript
editor.registerUpdateListener(({ editorState, tags }) => {
    // Skip streaming pour performance
    if (tags.has('streaming')) return;

    editorState.read(() => {
        const root = $getRoot();
        const children = root.getChildren();

        let runningOffset = 0;
        let newText = '';
        const newSections: SlashCommandOutputSection[] = [];

        children.forEach((node) => {
            if ($isSlashCommandOutputNode(node)) {
                const result = processOutputNode(node, runningOffset);
                if (result) {
                    newText += result.text;
                    newSections.push(result.section);
                    runningOffset = result.newOffset;
                }
            } else {
                // Texte normal, message badges...
                newText += node.getTextContent();
                runningOffset += node.getTextContent().length;
            }
        });

        // Sauvegarde si changements détectés
        if (newText !== lastSyncedText.current) {
            onChatUpdate(newText);
        }
        if (JSON.stringify(newSections) !== JSON.stringify(slashCommandSections)) {
            onSlashCommandSectionsChange(newSections);
        }
    });
});
```

#### Extraction des Sections

```typescript
function processOutputNode(
    node: LexicalNode,
    runningOffset: number
): { text: string; section: SlashCommandOutputSection; newOffset: number } | null {
    if (!$isSlashCommandOutputNode(node)) return null;

    const nodeText = node.getTextContent();
    const start = runningOffset;
    const end = runningOffset + nodeText.length;

    const type = node.__outputType;
    const metadata = node.__metadata;
    const label = node.getLabel();

    // Construction de metadata structurée selon le type
    let sectionMetadata: any = { value: metadata };
    if (type === 'file') {
        sectionMetadata = {
            filePath: metadata,
            extension: metadata.split('.').pop() || 'txt'
        };
    } else if (type === 'tree') {
        sectionMetadata = {
            rootPath: metadata
        };
    }

    const section: SlashCommandOutputSection = {
        range: { start, end },
        icon: node.__icon || 'File',  // ✅ CRITIQUE: Extraction de l'icône réelle
        label: label,
        type: type,
        metadata: sectionMetadata
    };

    return { text: nodeText, section, newOffset: end };
}
```

**Point Clé:** `icon: node.__icon || 'File'` garantit que l'icône correcte (ex: "Globe") est sauvegardée, pas le type (ex: "crawl").

---

### Reconstruction au Reload (`editor/index.tsx`)

Fonction qui recrée les nodes Lexical depuis les données DB au chargement d'un chat.

```typescript
function initializeEditorState(editor: LexicalEditor, chat: BaseChat) {
    editor.update(() => {
        const root = $getRoot();
        root.clear();

        // Parse des sections pour reconstruire les nodes
        const allMetadata = [
            ...chat.messages.map((m) => ({ kind: 'message', ... })),
            ...chat.slash_command_output_sections.map((s) => ({ kind: 'section', ... }))
        ].sort((a, b) => a.start - b.start);

        allMetadata.forEach((item) => {
            if (item.kind === 'section') {
                const section = item.data;
                const fullContent = chat.text.substring(section.range.start, section.range.end);
                const node = createOutputNodeFromSection(section, fullContent);
                root.append(node);
            }
            // ... autres types (message, folder, texte)
        });
    });
}
```

#### Création des Nodes depuis Sections

```typescript
const createOutputNodeFromSection = (section: SlashCommandOutputSection, content: string) => {
    // Extraction du metadata selon le type
    let metadata = '';
    if (section.type === 'file') {
        metadata = section.metadata?.filePath as string;
    } else if (section.type === 'tree') {
        metadata = section.metadata?.rootPath as string;
    } else {
        metadata = (section.metadata as any)?.value || JSON.stringify(section.metadata);
    }

    // Création du node avec TOUS les paramètres
    const node = $createSlashCommandOutputNode(
        section.type, 
        metadata, 
        section.metadata?.extension as string,
        true,           // collapsed
        section.icon    // ✅ CRITIQUE: Restauration de l'icône depuis la DB
    );

    // Populate content (wrapper + lignes)
    const lines = content.split('\n');
    lines.forEach((line) => {
        const p = $createParagraphNode();
        p.append($createTextNode(line));
        node.append(p);
    });

    return node;
};
```

**Point Clé:** `section.icon` est passé comme 5ème paramètre, restaurant `__icon = "Globe"` correctement.

---

### Structure JSON en Base de Données

```json
{
  "id": "uuid",
  "name": "Chat Name",
  "text": "```md https://...\n# Crawled: ...\n...```\n",
  "slash_command_output_sections": [
    {
      "range": { "start": 0, "end": 42439 },
      "icon": "Globe",  // ✅ Nom du composant Lucide
      "label": "crawl · https://example.com",
      "type": "crawl",  // Type technique
      "metadata": {
        "value": "https://example.com"
      }
    }
  ],
  "messages": [
    {
      "id": { "replica_id": 0, "value": 0 },
      "start": 0,
      "metadata": { "role": "user", ... }
    }
  ]
}
```

**Champs Clés:**
- `text` : Contenu brut de l'éditeur (Markdown complet)
- `slash_command_output_sections` : Métadonnées des commandes (ranges, icônes, types)
- `messages` : Positions des badges User/Assistant

---

## 🎨 Système d'Icônes

### Icon Mapper (`utils/icon-mapper.tsx`)

Fonction ultra-simple qui résout un nom d'icône vers un composant React.

```typescript
export function getIconComponent(iconName: string, size: number = 14): React.ReactNode {
    if (!iconName) {
        return React.createElement(LucideIcons.File, { size });
    }
    
    const IconComponent = (LucideIcons as any)[iconName];
    
    // Support des fonctions ET des React.ForwardRef objects
    if (IconComponent && (typeof IconComponent === 'function' || typeof IconComponent === 'object')) {
        return React.createElement(IconComponent, { size });
    }
    
    console.warn(`Icon "${iconName}" not found in lucide-react, using File fallback`);
    return React.createElement(LucideIcons.File, { size });
}
```

**Points Clés:**
1. **Lookup Direct** : `LucideIcons[iconName]` sans transformation
2. **PascalCase Requis** : "Globe", "GitGraph", "FileText" (exactement comme dans lucide-react)
3. **Type Check Flexible** : Accepte `function` (composants classiques) ET `object` (React.ForwardRef)
4. **Fallback Silencieux** : Affiche "File" si l'icône n'existe pas, avec warning console

### Propagation des Icônes

**Flux Complet:**

```
Registry/Manifest
    icon: "Globe"
        ↓
SlashCommandPlugin
    baseContext.icon = command.icon
        ↓
Handler (file-handler.ts / command-execution-modal.tsx)
    insertSlashCommandOutput(..., icon)
        ↓
insert-output.ts
    $createSlashCommandOutputNode(..., icon)
        ↓
SlashCommandOutputNode
    this.__icon = "Globe"
        ↓
getIcon()
    getIconComponent(this.__icon || 'File')
        ↓
createCollapsibleHeader()
    renderToStaticMarkup(<Globe />)
        ↓
DOM
    <div class="header">
        <svg><!-- Globe icon --></svg>
        <span>crawl · https://...</span>
    </div>
```

**Principe:** **Une seule source de vérité** (Registry/Manifest), propagée via context/props, sans aucun hardcoding intermédiaire.

---

## 🔄 Flux Complets End-to-End

### Flux A: Core Command `/tree`

```
1. User types "/tree" in editor
   ↓
2. SlashCommandPlugin shows menu
   - Option: "tree - Insert project file structure"
   - Icon: GitGraph
   ↓
3. User selects "/tree"
   onSelectOption() → coreHandlers['tree']()
   ↓
4. handleTreeCommand(baseContext)
   - Validates worktree !== '/no/worktree/selected'
   - Calls window.electronAPI.system.readTree(worktree, fileExclusions)
   ↓
5. IPC → Backend executes "tree" command
   - Returns stdout (ASCII tree structure)
   ↓
6. insertSlashCommandOutput(editor, 'tree', worktree, treeOutput, undefined, undefined, 'GitGraph')
   ↓
7. Create SlashCommandOutputNode
   - __outputType: 'tree'
   - __metadata: '/path/to/project'
   - __icon: 'GitGraph'
   - Children: ParagraphNodes with tree content
   ↓
8. SyncSlashSectionsPlugin detects change
   - Extracts section with icon: 'GitGraph'
   - Saves to DB
   ↓
9. Database updated
   {
     "slash_command_output_sections": [
       { "icon": "GitGraph", "type": "tree", ... }
     ]
   }
   ↓
10. On reload: initializeEditorState()
    - Reads section.icon: 'GitGraph'
    - Creates node with __icon: 'GitGraph'
    - Renders with <GitGraph /> icon
```

---

### Flux B: Custom Command `/crawl`

```
1. App Startup
   main.ts → loadCommandsRegistry()
   - Scans commands/crawl/
   - Reads manifest.json: { name: "crawl", icon: "Globe", ... }
   - Registers in registry
   ↓
2. User types "/crawl" in editor
   ↓
3. SlashCommandPlugin shows menu
   - Option: "crawl - Download a webpage and convert it to Markdown"
   - Icon: Globe (from manifest)
   ↓
4. User selects "/crawl"
   onSelectOption() → command.type === 'custom'
   - setSelectedCommand(command)
   - setShowCommandModal(true)
   ↓
5. CommandExecutionModal opens
   - Generates form from manifest.inputs:
     * Text field: "URL" (required)
     * Text field: "Depth" (default: "1")
     * Checkbox: "Include Images" (default: false)
   ↓
6. User fills URL: "https://docs.python.org"
   User clicks "Execute" (or Ctrl+Enter)
   ↓
7. validateInputs() → ✅ Pass
   handleExecute():
   - Build args: ["--url", "https://docs.python.org", "--depth", "1", "--include-images", "false"]
   ↓
8. window.electronAPI.commands.executeCustom('crawl', 'python3 crawl.py', args)
   ↓
9. IPC Handler: commands:executeCustom
   - Resolves CWD: /app-data/commands/crawl/
   - Calls executeCommand('python3 crawl.py', args, cwd)
   ↓
10. Backend: spawn process
    - command: "python3"
    - args: ["crawl.py", "--url", "https://docs.python.org", ...]
    - cwd: /app-data/commands/crawl/
    ↓
11. Script executes
    - Fetches webpage via requests
    - Converts to Markdown via markdownify
    - Prints to stdout: "# Crawled: https://...\n\n[content]"
    - Exit code 0
    ↓
12. Executor collects stdout → Returns to renderer
    ↓
13. Modal: insertSlashCommandOutput(editor, 'crawl', 'https://docs.python.org', output, undefined, 'txt', 'Globe')
    ↓
14. Create SlashCommandOutputNode
    - __outputType: 'crawl'
    - __metadata: 'https://docs.python.org'
    - __icon: 'Globe'
    - Children: Markdown content wrapped in ```md ... ```
    ↓
15. Modal closes, user sees collapsible block with Globe icon
    ↓
16. SyncSlashSectionsPlugin detects change
    - processOutputNode() extracts:
      * icon: node.__icon → "Globe"
      * type: "crawl"
      * metadata: { value: "https://docs.python.org" }
    - Saves to DB
    ↓
17. Database updated
    {
      "slash_command_output_sections": [
        { "icon": "Globe", "type": "crawl", "label": "crawl · https://docs.python.org", ... }
      ]
    }
    ↓
18. On reload: initializeEditorState()
    - Reads section.icon: "Globe"
    - createOutputNodeFromSection() passes icon to factory
    - Node recreated with __icon: "Globe"
    - getIcon() returns <Globe />
    - User sees same Globe icon, fully restored
```

---

## 📁 Fichiers par Composant

### Types & Contrats
- `src/types/TCommand.ts` : Interfaces `CommandManifest`, `CommandInput`, `RegisteredCommand`

### Backend (Main Process)
- `src/main.ts` : Point d'entrée, appelle `loadCommandsRegistry()` au démarrage
- `src/ipc/handlers/commands-registry.ts` : Registry, scan du dossier `commands/`, validation
- `src/ipc/handlers/command-executor.ts` : Exécution de scripts via `spawn()`
- `src/ipc/server.ts` : Handlers IPC `commands:getRegistry` et `commands:executeCustom`
- `src/ipc/types.ts` : Interface TypeScript de l'API Electron exposée au renderer
- `src/ipc/client.ts` : Exposition de l'API via `contextBridge`

### Frontend (Renderer Process)

#### Plugin Principal
- `src/editor/plugins/slash-command-plugin/slash-command-plugin.tsx` : Menu de sélection + router

#### Handlers Core Commands
- `src/editor/plugins/slash-command-plugin/handlers/types.ts` : Contrats des handlers
- `src/editor/plugins/slash-command-plugin/handlers/file-handler.ts` : Logique `/file`
- `src/editor/plugins/slash-command-plugin/handlers/tree-handler.ts` : Logique `/tree`

#### UI Custom Commands
- `src/editor/plugins/slash-command-plugin/components/command-execution-modal.tsx` : Modal générique
- `src/editor/plugins/slash-command-plugin/options/file-option.tsx` : File Picker Modal

#### Insertion & Utils
- `src/editor/utils/insert-output.ts` : Fonction unifiée `insertSlashCommandOutput()`
- `src/editor/utils/icon-mapper.tsx` : Résolution d'icônes Lucide
- `src/editor/utils/slash-node-output-node-ui.tsx` : Helpers UI pour headers collapsables

#### Nodes Lexical
- `src/editor/nodes/slash-command-output-node.tsx` : Node custom pour outputs de commandes
- `src/editor/nodes/folder-node.tsx` : Node pour grouper plusieurs fichiers
- `src/editor/nodes/message-badge-node.tsx` : Badges User/Assistant
- `src/editor/nodes/index.ts` : Export de tous les nodes custom

#### Synchronisation
- `src/editor/plugins/sync-slash-sections-plugin/sync-slash-commands-plugin.tsx` : Plugin de sync Editor ↔ DB
- `src/editor/index.tsx` : Initialisation de l'éditeur + reconstruction des nodes au reload

### Custom Commands (Exemples)
- `database/commands/crawl/manifest.json` : Manifest d'exemple
- `database/commands/crawl/crawl.py` : Script Python d'exemple
- `database/commands/crawl/requirements.txt` : Dépendances

---

## 🔧 Points d'Extension

### Ajouter une Core Command

1. **Registry** (`commands-registry.ts`)
   ```typescript
   registry.push({
       type: 'core',
       name: 'moncommand',
       description: 'Description de la commande',
       icon: 'MonIcone'  // Composant Lucide en PascalCase
   });
   ```

2. **Handler** (`handlers/moncommand-handler.ts`)
   ```typescript
   export async function handleMonCommandCommand(context: CoreCommandContext): Promise<void> {
       const { editor, worktree, icon } = context;
       // Logique...
       insertSlashCommandOutput(editor, 'moncommand', metadata, content, undefined, undefined, icon);
   }
   ```

3. **Router** (`slash-command-plugin.tsx`)
   ```typescript
   const coreHandlers: Record<string, () => Promise<void>> = {
       'file': () => handleFileCommand(...),
       'tree': () => handleTreeCommand(...),
       'moncommand': () => handleMonCommandCommand(baseContext)  // ← Ajouter ici
   };
   ```

### Créer une Custom Command

1. **Créer le dossier** : `commands/{nom}/`

2. **Manifest** (`manifest.json`)
   ```json
   {
     "name": "nom",
     "description": "Description courte",
     "icon": "Terminal",
     "executable": "node script.js",
     "inputs": [
       {
         "key": "input1",
         "label": "Input 1",
         "type": "text",
         "required": true
       }
     ]
   }
   ```

3. **Script** (`script.js`, `script.py`, etc.)
   - Lire les arguments CLI (via `process.argv`, `argparse`, etc.)
   - Exécuter la logique
   - Print le résultat Markdown sur **stdout**
   - Exit avec code 0 si succès, 1 si erreur

4. **Restart l'app** : Le registry charge automatiquement la nouvelle commande

---

## 🐛 Debugging

### Console Logs Clés

- `✅ [SlashCommandPlugin] Loaded N commands` : Registry chargé
- `🚀 Executing command: python3 script.py --arg val` : Exécution d'une commande
- `✅ Command completed successfully` : Script terminé avec succès
- `❌ Command failed: [error]` : Échec d'exécution
- `⚠️ Icon "X" not found in lucide-react` : Icône invalide

### Vérifier le Registry

```typescript
// Dans SlashCommandPlugin useEffect
console.log('[Registry]', registry);
```

Doit afficher tous les commands avec leurs icônes en PascalCase.

### Vérifier la DB

Après exécution d'une commande, ouvrir le fichier JSON du chat :
```json
"slash_command_output_sections": [
  {
    "icon": "Globe",  // ✅ Doit être le nom Lucide, pas le type
    "type": "crawl",
    ...
  }
]
```

Si `icon === type`, le bug est dans `sync-slash-commands-plugin.tsx` (ligne `icon: node.__icon || 'File'`).

### Vérifier le Node au Reload

Ajouter un log dans `createOutputNodeFromSection()` :
```typescript
console.log('[Reload] Creating node with icon:', section.icon);
```

Doit afficher l'icône correcte. Si undefined, le problème est dans la reconstruction.
