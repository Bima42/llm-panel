# Planning Technique : Système de Slash Commands Extensible

## 1. Contexte et Situation Actuelle

### État du système
L'application LLM Panel dispose actuellement de :
- **Une commande `/file` hardcodée** dans le code source
- Une Modal React custom (FilePickerModal) pour sélectionner des fichiers
- Un système de nodes Lexical pour afficher les outputs :
  - `FileContentNode` (spécifique aux fichiers)
  - `FolderContentNode` (pour grouper plusieurs fichiers)
  - `SlashCommandOutputNode` (générique, nouvellement créé)

### Le problème à résoudre
On veut **ajouter beaucoup de nouvelles commandes** (`/tree`, `/git-diff`, `/doc`, `/crawl`, etc.) sans :
1. Devoir coder une Modal React custom pour chaque commande
2. Tout réécrire en TypeScript quand Python/Go/etc. sont mieux adaptés
3. Forcer les utilisateurs à modifier le code source de l'app pour ajouter leurs propres commandes

## 2. La Solution : Architecture à Deux Niveaux

### Core Commands (Built-in)
- Maintenues dans le code source (`src/`)
- Ont accès à des UI complexes si vraiment nécessaire (comme FilePickerModal pour `/file`)
- Peuvent utiliser `child_process` pour déléguer à des scripts bundlés si nécessaire
- **Toutes respectent le même format de sortie** : Markdown encapsulé dans un `SlashCommandOutputNode`
- **Exemple existant :** `/file` avec son FilePickerModal

### Custom Commands (User Scripts)
- Vivent dans un dossier externe `commands/` (à côté de `database/`)
- Définies par un `definition.json` + un script exécutable (Python, Go, Bash, etc.)
- **Toujours exécutées via `child_process`**
- **Même format de sortie** : Markdown → `SlashCommandOutputNode`
- UI simple : saisie des paramètres en mode CLI, puis Enter pour exécuter

### Le Principe Unifié

**TOUTES les commandes (Core et Custom) partagent :**
1. **Le même format de sortie** : Du Markdown inséré dans un `SlashCommandOutputNode`
2. **Le même comportement visuel** : Collapsable, avec icône et metadata
3. **Un loading state** : Pendant l'exécution, l'utilisateur voit que la commande est en cours
4. **La même interaction** : On tape la commande, on donne les paramètres, on appuie sur Enter

## 3. Architecture Technique

### 3.1 Structure du Dossier Commands

```
app-data/
├── database/
│   ├── chats/
│   ├── prompts/
│   └── settings.json
└── commands/              ← NOUVEAU
    ├── crawl/
    │   ├── definition.json
    │   └── crawl.py
    └── summarize/
        ├── definition.json
        └── summarize.sh
```

### 3.2 La Definition (Schema)

```typescript
// src/types/TCommand.ts
export interface CommandDefinition {
  name: string;           // "Web Crawler"
  trigger: string;        // "crawl"
  description: string;    // "Télécharge une page web en Markdown"
  icon: string;           // "globe" (pour l'UI)
  executable: string;     // "python3 crawl.py"
  parameters: CommandParameter[];
}

export interface CommandParameter {
  flag: string;           // "--url"
  label: string;          // "URL"
  required?: boolean;
  default?: string;
}
```

**Concept : Simple comme un CLI**
- Un paramètre = un flag CLI (ex: `--url`, `--depth`, `--branch`)
- Valeur par défaut optionnelle
- Required ou non
- C'est tout. Pas de type checkbox/select/etc.

**Exemple concret :**
```json
{
  "name": "Web Crawler",
  "trigger": "crawl",
  "description": "Télécharge une page web en Markdown",
  "icon": "globe",
  "executable": "python3 crawl.py",
  "parameters": [
    {
      "flag": "--url",
      "label": "URL",
      "required": true
    },
    {
      "flag": "--depth",
      "label": "Depth",
      "default": "1"
    }
  ]
}
```

### 3.3 Le Registry (Système Central)

Le registry centralise **toutes** les commandes disponibles (Core + Custom) et les expose au renderer via IPC.

```typescript
// src/ipc/handlers/commands-registry.ts

export interface RegisteredCommand {
  type: 'core' | 'custom';
  trigger: string;
  name: string;
  description: string;
  icon: string;
  definition?: CommandDefinition;  // Seulement pour custom
}

let registry: RegisteredCommand[] = [];

export async function loadCommandsRegistry(): Promise<RegisteredCommand[]> {
  registry = [];
  
  // 1. Core Commands (hardcoded)
  registry.push({ 
    type: 'core', 
    trigger: 'file',
    name: 'File',
    description: 'Insert a file from the worktree',
    icon: 'file'
  });
  
  // 2. Custom Commands (scan du dossier)
  const COMMANDS_FOLDER = path.join(__dirname, '../../../commands');
  try {
    const folders = await fs.readdir(COMMANDS_FOLDER);
    
    for (const folder of folders) {
      const definitionPath = path.join(COMMANDS_FOLDER, folder, 'definition.json');
      const data = await fs.readFile(definitionPath, 'utf-8');
      const definition: CommandDefinition = JSON.parse(data);
      
      registry.push({
        type: 'custom',
        trigger: definition.trigger,
        name: definition.name,
        description: definition.description,
        icon: definition.icon,
        definition
      });
    }
  } catch (e) {
    console.warn('No custom commands folder:', e);
  }
  
  return registry;
}

export function getRegistry(): RegisteredCommand[] {
  return registry;
}
```

### 3.4 Exécution via child_process

```typescript
// src/ipc/handlers/command-executor.ts
import { spawn } from 'child_process';

export async function executeCommand(
  executable: string,
  args: string[],
  cwd: string
): Promise<string> {
  return new Promise((resolve, reject) => {
    const proc = spawn(executable, args, { cwd, shell: true });
    
    let stdout = '';
    let stderr = '';
    
    proc.stdout.on('data', (data) => { stdout += data.toString(); });
    proc.stderr.on('data', (data) => { stderr += data.toString(); });
    
    proc.on('close', (code) => {
      if (code === 0) resolve(stdout);
      else reject(new Error(stderr || `Exit code: ${code}`));
    });
  });
}
```

## 4. Plan d'Exécution Étape par Étape

### Phase 1 : Infrastructure Backend (Main Process)

#### Étape 1.1 : Créer le système de Registry
**Fichiers à créer :**
- `src/ipc/handlers/commands-registry.ts`
- `src/types/TCommand.ts`

**Actions :**
1. Définir les types `CommandDefinition`, `CommandParameter`, `RegisteredCommand`
2. Implémenter `loadCommandsRegistry()` :
   - Hardcoder les Core Commands existantes (`/file`, `/tree`)
   - Scanner le dossier `commands/` pour les Custom Commands
   - Parser les `definition.json`
3. Validation basique : vérifier que `trigger` et `executable` existent
4. Exposer via IPC dans `src/ipc/server.ts` :
   ```typescript
   ipcMain.handle('commands:getRegistry', () => registry.getRegistry());
   ```

#### Étape 1.2 : Créer l'executor pour child_process
**Fichier à créer :**
- `src/ipc/handlers/command-executor.ts`

**Actions :**
1. Implémenter `executeCommand(executable, args, cwd)`
2. Gérer stdout/stderr/exit codes
3. **Important** : Le cwd doit être le dossier de la commande pour accéder aux dépendances locales
4. Exposer via IPC :
   ```typescript
   ipcMain.handle('commands:execute', (_, exec, args, cwd) => 
     executor.executeCommand(exec, args, cwd)
   );
   ```

#### Étape 1.3 : Initialiser le Registry au démarrage
**Fichier à modifier :**
- `src/main.ts`

**Actions :**
```typescript
app.whenReady().then(async () => {
  await initialize();
  await loadCommandsRegistry();  // ← AJOUTER
  registerIPC();
  await createMainWindow();
});
```

#### Étape 1.4 : Créer le dossier commands au setup
**Fichier à modifier :**
- `src/ipc/handlers/database.ts` (fonction `initialize()`)

**Actions :**
```typescript
const COMMANDS_FOLDER = path.join(APP_DATA_PATH, 'commands');
await fs.mkdir(COMMANDS_FOLDER, { recursive: true });
```

### Phase 2 : Interface Client (Renderer Process)

#### Étape 2.1 : Étendre les types IPC
**Fichier à modifier :**
- `src/ipc/types.ts`

**Actions :**
Ajouter dans l'interface `ElectronAPI` :
```typescript
commands: {
  getRegistry: () => Promise<RegisteredCommand[]>;
  execute: (executable: string, args: string[], cwd: string) => Promise<string>;
}
```

#### Étape 2.2 : UI d'Exécution des Commandes

**Approche Recommandée : Mode CLI Inline**

Dans le SlashCommandPlugin, quand l'utilisateur sélectionne une Custom Command depuis le menu :
1. On affiche une ligne d'input inline dans l'éditeur (comme une continuation de la commande)
2. L'utilisateur tape les valeurs des paramètres
3. Appui sur Enter → Exécution + Loading state + Insertion du résultat

**Structure visuelle :**
```
/ ← Menu s'ouvre
/crawl ← Sélection
/crawl --url https://docs.python.org ← Saisie des params
[Loading...] ← État pendant exécution
[SlashCommandOutputNode avec le Markdown] ← Résultat
```

**Fichier à modifier :**
- `src/editor/plugins/slash-command-plugin/slash-command-plugin.tsx`

**Implémentation :**
```tsx
// État pour gérer l'exécution
const [executingCommand, setExecutingCommand] = useState<{
  command: RegisteredCommand;
  params: string;
} | null>(null);

const handleCommandExecution = async (command: RegisteredCommand, paramsString: string) => {
  setExecutingCommand({ command, params: paramsString });
  
  try {
    // Parser les params depuis le string
    const args = parseCliParams(paramsString); // ex: "--url https://..." → ["--url", "https://..."]
    
    // CWD = dossier de la commande
    const commandFolder = path.join(COMMANDS_FOLDER, command.trigger);
    
    // Exécution
    const output = await window.electronAPI.commands.execute(
      command.definition!.executable,
      args,
      commandFolder
    );
    
    // Extraction du premier param comme metadata (pour l'affichage)
    const firstParamValue = args[1] || ''; // args[0] = flag, args[1] = value
    
    // Insertion comme SlashCommandOutputNode
    insertSlashCommandOutput(
      editor,
      command.trigger,
      firstParamValue,  // metadata
      output,           // content
      `${command.trigger} ${firstParamValue}`, // fenceInfo
      'txt'
    );
    
  } catch (error) {
    toast.error(`Command failed: ${error.message}`);
  } finally {
    setExecutingCommand(null);
  }
};
```

**Helper pour parser les params :**
```tsx
function parseCliParams(paramsString: string): string[] {
  // Simple regex pour parser "--flag value --flag2 value2"
  const regex = /(--[\w-]+)\s+([^\s-]+)/g;
  const args: string[] = [];
  let match;
  
  while ((match = regex.exec(paramsString)) !== null) {
    args.push(match[1], match[2]);
  }
  
  return args;
}
```

**Affichage du Loading State :**
```tsx
// Dans le return du composant
{executingCommand && (
  <div className="executing-command-indicator">
    <Loader2 className="animate-spin" />
    <span>Executing {executingCommand.command.name}...</span>
  </div>
)}
```

**Fallback : Modal Simple (si mode CLI trop complexe)**

Si l'implémentation inline s'avère trop compliquée avec Lexical, on peut créer une modal minimaliste :

```tsx
<Modal>
  <h2>{command.name}</h2>
  <p>{command.description}</p>
  
  <Input
    placeholder={`Parameters (ex: ${command.definition.parameters.map(p => `${p.flag} value`).join(' ')})`}
    value={paramsInput}
    onChange={(e) => setParamsInput(e.target.value)}
  />
  
  <Button onClick={handleExecute} disabled={isExecuting}>
    {isExecuting ? <Loader2 className="animate-spin" /> : 'Execute'}
  </Button>
</Modal>
```

Mais le mode CLI inline reste préférable.

#### Étape 2.3 : Refactoriser le SlashCommandPlugin
**Fichier à modifier :**
- `src/editor/plugins/slash-command-plugin/slash-command-plugin.tsx`

**Changements majeurs :**

1. **Charger le registry au mount :**
```tsx
const [registry, setRegistry] = useState<RegisteredCommand[]>([]);

useEffect(() => {
  window.electronAPI.commands.getRegistry().then(setRegistry);
}, []);
```

2. **Générer les options dynamiquement :**
```tsx
const options = useMemo(() => {
  const opts = registry.map(cmd => 
    new ComponentPickerOption(cmd.trigger, {
      keywords: [cmd.trigger, cmd.name],
      desc: cmd.description,
      onSelect: () => {} // géré dans onSelectOption
    })
  );
  
  if (!queryString) return opts;
  const regex = new RegExp(queryString, 'i');
  return opts.filter(opt => 
    regex.test(opt.title) || opt.keywords.some(k => regex.test(k))
  );
}, [registry, queryString]);
```

3. **Router vers la bonne logique dans onSelectOption :**
```tsx
const onSelectOption = useCallback((
  selectedOption: ComponentPickerOption,
  nodeToRemove: TextNode | null,
  closeMenu: () => void
) => {
  nodeToRemove?.remove();
  
  const command = registry.find(c => c.trigger === selectedOption.title);
  if (!command) return;
  
  if (command.type === 'core') {
    // Core Commands : logique spécifique existante
    if (command.trigger === 'file') {
      // Ouvrir FilePickerModal (existant)
      window.electronAPI.system.readFileTree(worktree, chat.fileExclusions)
        .then((tree) => {
          setFileTree(tree);
          setShowFilePicker(true);
        });
    } else if (command.trigger === 'tree') {
      // Exécution directe pour /tree
      window.electronAPI.system.readTree(worktree, chat.fileExclusions)
        .then((content) => {
          insertSlashCommandOutput(editor, 'tree', worktree, content);
        });
    }
  } else {
    // Custom Commands : 
    // Mode CLI inline OU modal simple selon implémentation choisie
    handleCustomCommandExecution(command);
  }
  
  closeMenu();
}, [registry]);
```

### Phase 3 : Enregistrer les Core Commands Existantes

#### Étape 3.1 : Enregistrer /file et /tree dans le Registry
**Fichier à modifier :**
- `src/ipc/handlers/commands-registry.ts`

**Actions :**
```typescript
// Dans loadCommandsRegistry()
registry.push({
  type: 'core',
  trigger: 'file',
  name: 'File',
  description: 'Insert a file from the worktree',
  icon: 'file'
});

registry.push({
  type: 'core',
  trigger: 'tree',
  name: 'Tree',
  description: 'Insert project file structure',
  icon: 'git-graph'
});
```

#### Étape 3.2 : Supprimer les fichiers d'options obsolètes
**Fichiers à supprimer :**
- `src/editor/plugins/slash-command-plugin/options/tree-option.tsx`

**Fichier à garder mais nettoyer :**
- `src/editor/plugins/slash-command-plugin/options/file-option.tsx`

La logique de FilePickerModal reste mais n'est plus une "option" au sens ComponentPickerOption. Elle est appelée directement depuis le router du plugin.

### Phase 4 : Exemple de Custom Command

#### Étape 4.1 : Créer un exemple `/crawl`
**Fichiers à créer :**
- `commands/crawl/definition.json`
- `commands/crawl/crawl.py`

**definition.json :**
```json
{
  "name": "Web Crawler",
  "trigger": "crawl",
  "description": "Download a webpage as Markdown",
  "icon": "globe",
  "executable": "python3 crawl.py",
  "parameters": [
    {
      "flag": "--url",
      "label": "URL",
      "required": true
    }
  ]
}
```

**crawl.py :**
```python
#!/usr/bin/env python3
import argparse
import requests
from markdownify import markdownify

parser = argparse.ArgumentParser()
parser.add_argument('--url', required=True)
args = parser.parse_args()

response = requests.get(args.url)
markdown = markdownify(response.text)

print(f"# Crawled: {args.url}\n\n{markdown}")
```

**Test :**
1. L'app démarre
2. Le registry charge `/crawl`
3. User tape `/crawl` → menu s'affiche
4. User sélectionne → saisit `--url https://docs.python.org`
5. Enter → Loading → Output inséré comme `SlashCommandOutputNode`

### Phase 5 : Garantir l'Uniformité du Format de Sortie

#### Étape 5.1 : Documenter le contrat de sortie
**Créer un fichier :**
- `commands/README.md`

**Contenu :**
```markdown
# Custom Commands Guide

## Output Format

All commands MUST output Markdown to stdout.

Example:
```python
print("# Title\n\nContent goes here...")
```

The application will automatically wrap this in a `SlashCommandOutputNode`.

## Definition Schema

See `definition.json` examples in existing commands.

## Execution

Commands are executed with:
- CWD = command folder (access to local dependencies)
- Args = user-provided parameters as CLI flags
```

#### Étape 5.2 : Vérifier que toutes les Core Commands respectent le format
**Commandes à vérifier :**
- `/file` : ✅ Insère déjà via `insertSlashCommandOutput()` (mais utilise `SlashCommandOutputNode` maintenant, plus `FileContentNode`)
- `/tree` : ✅ Utilise `insertSlashCommandOutput()`

**Action :** S'assurer que `/file` utilise bien `SlashCommandOutputNode` et non plus `FileContentNode` (qui peut rester pour compatibilité legacy ou être migré).

## 5. Points d'Attention et Décisions Techniques

### 5.1 Gestion du CWD pour l'exécution
**Problème :** Les Custom Commands doivent s'exécuter dans leur propre dossier pour accéder aux dépendances locales.

**Solution :**
```typescript
const COMMANDS_FOLDER = path.join(__dirname, '../../../commands');
const commandFolder = path.join(COMMANDS_FOLDER, command.trigger);
executeCommand(definition.executable, args, commandFolder);
```

### 5.2 Validation de la Definition
**Problème :** Une definition malformée peut crasher le registry.

**Solution :** Ajouter un try-catch + validation basique dans `loadCommandsRegistry()` :
```typescript
try {
  const definition = JSON.parse(data);
  if (!definition.trigger || !definition.executable) {
    throw new Error('Invalid definition: missing trigger or executable');
  }
  // ...
} catch (e) {
  console.warn(`Skipping invalid command in ${folder}:`, e);
  continue;
}
```

### 5.3 Sécurité : Injection de commandes
**Problème :** Les args construits depuis l'UI peuvent contenir des caractères dangereux.

**Solution :** Utiliser un array d'arguments plutôt qu'une string :
```typescript
// ❌ Dangereux
const cmd = `${executable} --url="${url}"`;

// ✅ Sécurisé
spawn(executable, ['--url', url], { cwd, shell: false });
```

### 5.4 Loading State Uniforme
**Problème :** L'utilisateur doit voir que la commande est en cours.

**Solution :** 
- State `executingCommand` dans le plugin
- Afficher un indicateur visuel (spinner + texte)
- Désactiver les interactions pendant l'exécution

### 5.5 Gestion des erreurs d'exécution
**Problème :** Si le script Python crash, l'utilisateur ne voit rien.

**Solution :** Catch dans le handler d'exécution et afficher une toast :
```typescript
try {
  const output = await window.electronAPI.commands.execute(...);
  // insert output
} catch (error) {
  toast.error(`Command failed: ${error.message}`);
}
```

### 5.6 Parsing des Paramètres CLI
**Problème :** Parser `--url https://example.com --depth 2` correctement.

**Solutions possibles :**
1. **Regex simple** (pour commencer) :
   ```typescript
   /(--[\w-]+)\s+([^\s-]+)/g
   ```
2. **Parser plus robuste** (si nécessaire plus tard) :
   - Gérer les guillemets : `--message "Hello World"`
   - Gérer les valeurs multiples : `--files a.txt b.txt c.txt`

Pour le MVP, la regex simple suffit.

## 6. Résumé des Fichiers à Créer/Modifier

### Créer (Backend)
- `src/ipc/handlers/commands-registry.ts`
- `src/ipc/handlers/command-executor.ts`
- `src/types/TCommand.ts`

### Créer (Frontend)
- (Aucun nouveau composant si mode CLI inline)
- OU `src/editor/plugins/slash-command-plugin/components/simple-command-modal.tsx` (si fallback modal)

### Modifier (Backend)
- `src/ipc/server.ts` (ajouter les handlers IPC)
- `src/ipc/handlers/database.ts` (créer le dossier commands)
- `src/main.ts` (appeler loadCommandsRegistry)

### Modifier (Frontend)
- `src/ipc/types.ts` (ajouter l'interface commands)
- `src/editor/plugins/slash-command-plugin/slash-command-plugin.tsx` (refactor majeur)

### Supprimer
- `src/editor/plugins/slash-command-plugin/options/tree-option.tsx`

### Créer (Documentation + Exemple)
- `commands/README.md`
- `commands/crawl/definition.json`
- `commands/crawl/crawl.py`

## 7. Ordre d'Exécution Recommandé

1. **Phase 1.1 → 1.4** : Infrastructure backend complète (registry + executor + init)
2. **Phase 2.1** : Types IPC
3. **Test intermédiaire** : Vérifier via DevTools que le registry se charge bien avec les Core Commands
4. **Phase 2.2 → 2.3** : UI Frontend (mode CLI inline ou modal simple)
5. **Phase 3** : Nettoyer les anciennes options, tout passe par le registry
6. **Phase 4** : Créer l'exemple `/crawl` et tester end-to-end
7. **Phase 5** : Vérifier l'uniformité du format de sortie, documenter