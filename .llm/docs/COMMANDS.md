# COMMANDS.md - Documentation Technique du Système de Commandes

## 📋 Vue d'Ensemble

Le système de **Slash Commands** permet d'exécuter des actions dans l'éditeur en tapant `/` suivi du nom d'une commande.

### Concept

Une **commande** = une action qui peut:
- Ouvrir une UI (modal, picker)
- Insérer directement du contenu
- Exécuter des scripts externes

**Résultat:** Un `CollapsibleBlockNode` inséré dans l'éditeur.

### Types de Commandes

1. **Core Commands** : Built-in frontend (`/file`, `/tree`)
2. **Custom Commands** : Scripts utilisateur chargés depuis `commands/` (`/crawl`, etc.)

### Architecture Globale

```
Provider React (State Global)
    ↓
Registry (Core + Custom fusionnés)
    ↓
SlashCommandPlugin (Orchestrateur)
    ↓
    ├─ Core: Handler direct
    └─ Custom: Modal générique
        ↓
    insertCollapsibleBlock()
```

---

## 🎯 Principes Architecturaux

### 1. Provider Pattern

**Pourquoi ?** Gérer l'état global des modals (File Picker, Custom Command Modal) de manière idiomatique React.

**Comment ?** Un Provider expose:
- Le **state** (showFilePicker, fileTree, selectedManifest, etc.)
- Des **helpers** (openFilePicker, closeFilePicker, openCustomCommand, etc.)
- Une **factory** `createContext()` qui génère un objet prêt à l'emploi

**Avantage principal:** Les commandes et les UIs accèdent au même state sans props drilling.

### 2. Modularité par Dossier

**Règle:** Une commande = un dossier avec toute sa logique.

```
/core/file/
  index.tsx       ← Constantes + Command object + UIComponent
  handler.ts      ← Logique métier
  Modal.tsx       ← UI (si nécessaire)
```

**Pourquoi ?** Colocation → facile de désactiver/modifier/supprimer une commande sans toucher au reste.

### 3. UI Ultra Extensible

```typescript
interface Command {
    UIComponent?: React.FC;  // Aucune contrainte
}
```

**Possibilités:**
- Modal (Custom Commands)
- Picker (File)
- Rien (Tree - insertion directe)
- N'importe quel composant React

---

## 🏗️ Provider React

### `src/commands/commands-provider.tsx`

**Rôle:** Gérer l'état global et exposer des helpers.

**État Géré:**
- File Picker: `showFilePicker`, `fileTree`, `fileWorktree`
- Custom Modal: `showCustomCommandModal`, `selectedManifest`

**Helpers Exposés:**

```typescript
openFilePicker(data: { tree, worktree })
closeFilePicker()
openCustomCommand(manifest)
closeCustomCommand()
```

**Factory Context:**

```typescript
createContext(editor, worktree, fileExclusions) → CommandContext
```

**Points Clés:**
- Génère un objet `CommandContext` prêt à l'emploi
- Injecte automatiquement les helpers
- Enrichit avec `worktree` et `fileExclusions` (évite IPC dans les handlers)

**Hook:**

```typescript
const { showFilePicker, fileTree, openFilePicker, ... } = useCommands();
```

**Usage:** Tous les `UIComponent` consomment ce hook (pas de props).

---

## 📦 Types Centralisés

### `src/commands/types.ts`

**`CommandsHelpers`** : Interface des fonctions du Provider.

**`CommandContext`** : Objet injecté dans `execute()`.

```typescript
{
    editor: LexicalEditor,
    commands: CommandsHelpers,
    worktree: string | undefined,
    fileExclusions: string[]
}
```

**`Command`** : Définition générique.

```typescript
{
    type: 'core' | 'custom',
    name: string,
    description: string,
    icon: string,
    execute: (context) => void | Promise<void>,
    UIComponent?: React.FC
}
```

---

## 🗂️ Registry System

### Concept de Fusion

**Backend:** Charge **uniquement** les Custom Commands depuis le filesystem.

**Frontend:** Fusionne Core Commands (hardcodés) + Custom Commands (via IPC).

**Workflow:**

```
1. Frontend: Spread de CORE_COMMANDS
2. IPC: Récupération des custom manifests
3. Factory: createCustomCommand(manifest) pour chaque custom
4. Push dans le registry
5. Cache global (évite rechargements)
```

### `src/commands/commands-registry.ts`

**Fonction:** `loadCommandsRegistry()`

**Processus:**
- Retourne cache si déjà chargé
- Spread `CORE_COMMANDS`
- Fetch backend registry via IPC
- Dynamic import de `createCustomCommand()` (évite cycles)
- Map manifests → Command objects
- Graceful degradation si backend échoue

**Points Clés:**
- **Cache global** avec `registryCache`
- **Fusion simple** (spread + push)
- **Continue si erreur** (core commands toujours disponibles)

### `src/commands/core-commands.ts`

**Rôle:** Single source of truth pour les Core Commands.

```typescript
export const CORE_COMMANDS: Command[] = [
    fileCommand,
    treeCommand
];
```

**Workflow d'ajout:**
1. Créer le dossier `/core/mycommand/`
2. Importer ici
3. Push dans l'array

---

## 🔧 Core Commands - Structure

### Pattern Modulaire

Chaque Core Command suit cette structure:

**`index.tsx`:**
- Constantes locales (ICON, LABEL, NAME, DESCRIPTION)
- Command object
- UIComponent (si nécessaire)
- Export constants pour handler

**`handler.ts`:**
- Logique métier (validation, IPC, insertion)
- Import des constantes depuis index

**`Modal.tsx`** (optionnel):
- UI React
- Consomme le Provider via `useCommands()`

**Pourquoi les constantes dans index.tsx ?**
- Évite fichier `constants.ts` séparé (overkill pour 4 constantes)
- Réutilisables partout (`execute`, handler, UI)
- Colocation

---

## 📂 File Command

### Workflow

```
1. execute() → Valide worktree (depuis context)
2. IPC: readFileTree(worktree, fileExclusions)
3. openFilePicker(tree, worktree) → Provider update state
4. FileCommandUI render (via auto-render dans plugin)
5. FilePickerModal → User sélectionne fichier/dossier
6. handleFileSelect() → Lit contenu, calcule path relatif
7. insertCollapsibleBlock(icon, label, metadata, content)
8. closeFilePicker() → Provider reset state
```

### Points Clés

**Constantes Réutilisables:**
```typescript
export const FILE_CONSTANTS = { ICON, LABEL };
```

**Paths Relatifs:**
```typescript
const relativePath = item.path.replace(worktree, '').replace(/^\//, '');
```

**Folders:**
- Collecte récursive des fichiers
- Création d'un `FolderContentNode` contenant N `CollapsibleBlockNode`
- Lecture parallèle (`Promise.all`)

### FilePickerModal

**Helper `flattenFileTree()`:** Transforme hiérarchie → array plat avec `displayPath`.

**Navigation:** ↑↓ (navigate), Enter (select), Esc (cancel).

**Filtrage:** Regex sur `displayPath` ou `name`, limite 10 résultats.

---

## 🌳 Tree Command

### Workflow

```
1. execute() → handleTreeCommand(editor, worktree, fileExclusions)
2. Validation stricte (worktree !== '/no/worktree/selected')
3. IPC: readTree() → Execute "tree" command
4. insertCollapsibleBlock(icon, label, worktree, output)
```

### Points Clés

**Pas d'UI:** Insertion directe, pas de `UIComponent`.

**Error Handling Spécifique:**
- ENOENT → "tree command not installed"
- EACCES → "Permission denied"
- Autre → Message générique

---

## 🎨 Custom Commands - Guide Complet

### Vue d'Ensemble

Les Custom Commands permettent d'exécuter **n'importe quel script** (Python, Node.js, Bash, etc.) depuis l'éditeur.

**Workflow utilisateur:**
1. Créer un dossier `commands/{nom}/`
2. Écrire `manifest.json` (définition de la commande)
3. Écrire le script (Python, JS, etc.)
4. Restart app → Commande auto-chargée

---

### Structure d'une Custom Command

```
database/commands/crawl/
  ├─ manifest.json          ← Définition de la commande
  ├─ crawl.py               ← Script exécutable
  ├─ requirements.txt       ← Dépendances (optionnel)
  └─ README.md              ← Documentation (optionnel)
```

**Convention critique:** Le nom du dossier **DOIT** correspondre à `manifest.name`.

---

### Le Manifest (`manifest.json`)

#### Structure Complète

```json
{
  "name": "crawl",
  "description": "Download a webpage and convert it to Markdown",
  "icon": "Globe",
  "executable": "python3 crawl.py",
  "inputs": [
    {
      "key": "url",
      "label": "URL",
      "type": "text",
      "required": true
    },
    {
      "key": "depth",
      "label": "Crawl Depth",
      "type": "text",
      "default": "1"
    },
    {
      "key": "include-images",
      "label": "Include Images",
      "type": "checkbox",
      "default": "false"
    }
  ]
}
```

#### Champs du Manifest

**`name`** (string, requis)
- Identifiant unique et nom de la commande
- Doit matcher le nom du dossier **exactement**
- Utilisé pour `/name` dans l'éditeur
- Exemples: `"crawl"`, `"analyze"`, `"convert"`

**`description`** (string, requis)
- Description affichée dans le menu des commandes
- Courte et claire
- Exemple: `"Download a webpage and convert it to Markdown"`

**`icon`** (string, requis)
- Nom **exact** d'un composant [Lucide React](https://lucide.dev)
- **Doit être en PascalCase**
- Exemples: `"Globe"`, `"Terminal"`, `"FileText"`, `"Brain"`
- ❌ Pas: `"globe"`, `"terminal"` (minuscules invalides)

**`executable`** (string, requis)
- Commande pour exécuter le script
- Peut contenir plusieurs mots: `"python3 crawl.py"`, `"node index.js"`
- Exécuté depuis le dossier de la commande (CWD auto-résolu)

**`inputs`** (array, requis)
- Liste des paramètres à demander à l'utilisateur
- Peut être vide `[]` si pas de paramètres
- Chaque input génère un champ dans le formulaire

---

### Types d'Inputs

#### Input Type: `text`

**Usage:** Champ de texte simple.

```json
{
  "key": "url",
  "label": "URL",
  "type": "text",
  "required": true,
  "default": "https://example.com"
}
```

**Champs:**
- `key` : Nom du paramètre CLI (`--url`)
- `label` : Label affiché dans le formulaire
- `type` : `"text"`
- `required` : `true` (validation) ou `false`
- `default` : Valeur pré-remplie (optionnel)

**Génère:** `<input type="text" placeholder="Enter URL" />`

---

#### Input Type: `select`

**Usage:** Dropdown avec options prédéfinies.

```json
{
  "key": "format",
  "label": "Output Format",
  "type": "select",
  "options": ["markdown", "html", "json"],
  "default": "markdown"
}
```

**Champs:**
- `options` : Array de strings (requis pour `type: select`)
- `default` : Une des options

**Génère:** `<select><option>markdown</option>...</select>`

---

#### Input Type: `checkbox`

**Usage:** Toggle boolean.

```json
{
  "key": "include-images",
  "label": "Include Images",
  "type": "checkbox",
  "default": "false"
}
```

**Champs:**
- `default` : `"true"` ou `"false"` (string)

**Note:** Les valeurs sont des **strings** `"true"`/`"false"` pour uniformité avec les autres inputs.

**Génère:** `<input type="checkbox" />`

---

### Écrire le Script

#### Conventions

**Langage:** N'importe quel langage exécutable (Python, Node.js, Bash, Go, etc.).

**Arguments CLI:** Les inputs du manifest sont passés en arguments `--key value`.

**Output:** Le script **DOIT** print le résultat Markdown sur **stdout**.

**Exit Code:** 
- `0` = succès
- `!= 0` = erreur (stderr utilisé comme message)

---

#### Exemple: Script Python (`crawl.py`)

```python
#!/usr/bin/env python3
import argparse
import sys

# 1. Lire les arguments CLI
parser = argparse.ArgumentParser()
parser.add_argument('--url', required=True)
parser.add_argument('--depth', default='1')
parser.add_argument('--include-images', default='false')
args = parser.parse_args()

# 2. Exécuter la logique
try:
    # ... fetch webpage, convert to markdown ...
    result = f"# Crawled: {args.url}\n\n[content]"
    
    # 3. Print résultat sur stdout (Markdown)
    print(result)
    
    # 4. Exit code 0 (succès)
    sys.exit(0)
    
except Exception as e:
    # 5. Print erreur sur stderr
    print(f"Error: {str(e)}", file=sys.stderr)
    sys.exit(1)
```

**Points Clés:**
- **argparse** pour parser `--key value`
- **print()** pour stdout (résultat)
- **print(..., file=sys.stderr)** pour erreurs
- **sys.exit(0)** pour succès

---

#### Exemple: Script Node.js (`script.js`)

```javascript
#!/usr/bin/env node

// 1. Lire arguments CLI
const args = process.argv.slice(2);
const urlIndex = args.indexOf('--url');
const url = urlIndex !== -1 ? args[urlIndex + 1] : null;

if (!url) {
    console.error('Error: --url is required');
    process.exit(1);
}

// 2. Exécuter logique
try {
    const result = `# Result\n\nURL: ${url}`;
    
    // 3. Print résultat (Markdown)
    console.log(result);
    
    // 4. Exit code 0
    process.exit(0);
    
} catch (err) {
    console.error(`Error: ${err.message}`);
    process.exit(1);
}
```

---

### Workflow Complet - Création d'une Custom Command

#### Étape 1: Créer le Dossier

```bash
mkdir -p database/commands/mycommand
cd database/commands/mycommand
```

#### Étape 2: Créer `manifest.json`

```json
{
  "name": "mycommand",
  "description": "My custom command description",
  "icon": "Terminal",
  "executable": "python3 script.py",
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

**Vérifier:**
- ✅ `name === folder name` (`"mycommand"`)
- ✅ `icon` est un composant Lucide valide (`"Terminal"`)
- ✅ `executable` pointe vers un fichier existant

#### Étape 3: Créer le Script

```python
#!/usr/bin/env python3
import argparse
import sys

parser = argparse.ArgumentParser()
parser.add_argument('--input1', required=True)
args = parser.parse_args()

try:
    result = f"# Result\n\nInput: {args.input1}"
    print(result)
    sys.exit(0)
except Exception as e:
    print(f"Error: {str(e)}", file=sys.stderr)
    sys.exit(1)
```

**Rendre exécutable (optionnel):**
```bash
chmod +x script.py
```

#### Étape 4: Tester le Script Manuellement

```bash
cd database/commands/mycommand
python3 script.py --input1 "test"
```

**Doit afficher:**
```markdown
# Result

Input: test
```

#### Étape 5: Restart l'Application

Le registry scanne automatiquement `commands/` au démarrage.

**Vérification:**
- Ouvrir l'éditeur
- Taper `/`
- Chercher `mycommand` dans le menu

---

### Exemple Complet: Commande `/crawl`

#### `manifest.json`

```json
{
  "name": "crawl",
  "description": "Download a webpage and convert it to Markdown",
  "icon": "Globe",
  "executable": "python3 crawl.py",
  "inputs": [
    {
      "key": "url",
      "label": "URL",
      "type": "text",
      "required": true
    },
    {
      "key": "depth",
      "label": "Crawl Depth",
      "type": "text",
      "default": "1"
    },
    {
      "key": "include-images",
      "label": "Include Images",
      "type": "checkbox",
      "default": "false"
    }
  ]
}
```

#### `crawl.py`

```python
#!/usr/bin/env python3
import argparse
import sys
import requests
from markdownify import markdownify

parser = argparse.ArgumentParser()
parser.add_argument('--url', required=True)
parser.add_argument('--depth', default='1')
parser.add_argument('--include-images', default='false')
args = parser.parse_args()

try:
    # Fetch webpage
    response = requests.get(args.url, timeout=10)
    response.raise_for_status()
    
    # Convert to Markdown
    markdown = markdownify(response.text, heading_style="ATX")
    
    # Remove images if not requested
    if args.include_images == 'false':
        lines = markdown.split('\n')
        markdown = '\n'.join(line for line in lines if not line.strip().startswith('!['))
    
    # Print result
    print(f"# Crawled: {args.url}\n\n{markdown}")
    sys.exit(0)
    
except Exception as e:
    print(f"Error: {str(e)}", file=sys.stderr)
    sys.exit(1)
```

#### `requirements.txt`

```txt
requests>=2.31.0
markdownify>=0.11.6
```

**Installation:**
```bash
pip install -r requirements.txt
```

---

### Résolution de Problèmes (Custom Commands)

#### La commande n'apparaît pas dans le menu

**Vérifier:**
1. Folder name === `manifest.name` ?
2. `manifest.json` est du JSON valide ?
3. `manifest.executable` est défini ?
4. Restart l'app après création ?

**Debug:**
```typescript
// Dans commands-registry.ts (backend)
console.log('[Manifest]', manifest);
console.log('[Folder]', folder.name);
```

#### La commande échoue lors de l'exécution

**Vérifier:**
1. Le script est exécutable ?
2. Les dépendances sont installées ?
3. Le script fonctionne en ligne de commande ?

**Test manuel:**
```bash
cd database/commands/mycommand
python3 script.py --key "value"
```

**Debug:**
```typescript
// Dans command-executor.ts (backend)
console.log('Executing:', command, args);
console.log('CWD:', cwd);
```

#### L'output est vide ou corrompu

**Vérifier:**
1. Le script print sur **stdout** (pas stderr) ?
2. Exit code = 0 ?
3. Output est du Markdown valide ?

**Test:**
```bash
python3 script.py --key "value" > output.txt
echo $?  # Doit afficher 0
cat output.txt  # Doit afficher du Markdown
```

#### L'icône ne s'affiche pas

**Vérifier:**
1. Nom exact en PascalCase (ex: `"Globe"`, pas `"globe"`) ?
2. L'icône existe dans [Lucide](https://lucide.dev) ?

**Icônes populaires:**
- `Globe`, `Terminal`, `FileText`, `Code`, `Brain`
- `Zap`, `Settings`, `Search`, `Download`, `Upload`

---

## 🎛️ Plugin SlashCommand

### `src/editor/plugins/slash-command-plugin/slash-command-plugin.tsx`

**Rôle:** Orchestrateur qui:
1. Charge le registry au mount
2. Génère les options du menu
3. Exécute les commandes
4. Auto-render les UIComponents

### Workflow

**Chargement Registry:**

```typescript
useEffect(() => {
    loadCommandsRegistry().then(setRegistry);
}, []);
```

**Récupération Context:**

```typescript
const { chat } = useChatEditor();
const worktree = chat.worktree;
const fileExclusions = chat.fileExclusions || [];
```

**Génération Options:**

```typescript
const options = useMemo(() => {
    const opts = registry.map((cmd) => new ComponentPickerOption(...));
    return filteredByQuery(opts);
}, [registry, queryString]);
```

**Exécution:**

```typescript
const onSelectOption = (selectedOption, nodeToRemove, closeMenu) => {
    const command = registry.find(...);
    nodeToRemove?.remove();
    closeMenu();
    
    const context = commands.createContext(editor, worktree, fileExclusions);
    Promise.resolve(command.execute(context)).catch(...);
};
```

**Points Clés:**
- `commands.createContext()` génère le context
- `Promise.resolve()` gère `void | Promise<void>`

**Auto-Render UIComponents:**

```tsx
{registry.map((cmd) => {
    const UI = cmd.UIComponent;
    return UI ? <UI key={cmd.name} /> : null;
})}
```

---

## 🖥️ Backend

### Registry Backend

**`src/ipc/handlers/commands-registry.ts`:**

**Processus:**
1. Scan `commands/` folder
2. Lire `manifest.json` de chaque subfolder
3. Validation: `folder.name === manifest.name`
4. Push dans registry

**Points Clés:**
- ❌ Aucune référence aux core commands
- ✅ Graceful degradation

**Fonction `resolveCustomCommandCwd()`:**

Le frontend passe juste `commandName`, le backend résout le CWD.

### Command Executor

**`src/ipc/handlers/command-executor.ts`:**

**Signature:**
```typescript
executeCommand(executable: string, args: string[], cwd: string): Promise<string>
```

**Processus:**
1. Parse executable
2. Spawn process
3. Collect stdout
4. Resolve/reject selon exit code

---

## 🔄 Enrichissement du Context

**Ajout dans `CommandContext`:**

```typescript
{
    editor,
    commands,
    worktree: string | undefined,
    fileExclusions: string[]
}
```

**Injection dans le Plugin:**

```typescript
const context = commands.createContext(editor, chat.worktree, chat.fileExclusions);
```

**Avantage:** Évite IPC redondants.

---

## 🌊 Flux End-to-End

### Custom Command `/crawl`

```
1. App startup → Backend scan commands/crawl/
2. Validate manifest → Register
3. Frontend fetch registry → createCustomCommand(manifest)
4. User tape "/crawl" → Menu affiché
5. Select → openCustomCommand(manifest)
6. CommandExecutionModal render
7. User remplit formulaire
8. Execute → Build args → IPC
9. Backend spawn script → Collect stdout
10. insertCollapsibleBlock()
11. SyncPlugin save DB
```

---

## 🔧 Points d'Extension

### Ajouter une Core Command

```
1. Créer /core/mycommand/index.tsx + handler.ts
2. Importer dans core-commands.ts
3. Push dans CORE_COMMANDS
```

### Créer une Custom Command

```
1. Créer database/commands/mycommand/
2. Écrire manifest.json + script
3. Restart app
```

---

## 📁 Fichiers par Composant

**Provider:** `commands-provider.tsx`, `types.ts`

**Registry:** `core-commands.ts`, `commands-registry.ts`

**Core:** `core/file/*`, `core/tree/*`

**Custom:** `custom/index.tsx`, `custom/command-execution-modal.tsx`

**Plugin:** `slash-command-plugin.tsx`, `base.ts`

**Backend:** `ipc/handlers/commands-registry.ts`, `command-executor.ts`

---

## 🐛 Debugging

**Registry:**
```typescript
console.log('[Registry]', registry);
```

**Context:**
```typescript
console.log('[Context]', { worktree, fileExclusions });
```

**Backend:**
```typescript
console.log(`🚀 ${command} ${args}`);
console.log(`📁 CWD: ${cwd}`);
```

**Custom Missing:**
- Vérifier `folder.name === manifest.name`
- Vérifier JSON valide
- Vérifier `executable` défini