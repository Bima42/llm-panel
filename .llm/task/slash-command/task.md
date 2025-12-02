# Task: Architecture du Système de Slash Commands Extensible

## 1. État Actuel de l'Application

L'application est un **LLM Panel** construit avec Electron et React (Lexical). Le principe fondamental est **"Text is Truth"** : le chat est une string unique, et l'UI est une projection visuelle de cette string.

### Ce qui existe aujourd'hui
- Une commande `/file` hardcodée dans le code source
- Cette commande ouvre une Modal React custom (File Picker)
- Elle lit un fichier du worktree et l'insère dans le chat comme bloc Markdown
- L'output est un `FileContentNode` (Lexical) qui wrap le contenu et permet de le collapse

### Structure actuelle du Slash Command
```
src/components/editor/plugins/slash-command-plugin/
├── slash-command.tsx          # Le plugin Lexical (Typeahead Menu)
└── options/
    └── file-command.tsx       # La logique + UI de /file (Modal)
```

---

## 2. Le Problème

On veut ajouter beaucoup de commandes : `/tree`, `/git-diff`, `/doc`, `/crawl`, etc.

**Trois blocages :**

1. **Limitation TypeScript** : Certaines tâches sont complexes ou ont un écosystème riche en Python (scraping, parsing Git, RAG). On ne veut pas tout réécrire en TS.

2. **Scalabilité UI** : On ne peut pas coder une Modal React custom pour chaque nouvelle commande utilitaire.

3. **Extensibilité Utilisateur** : Les utilisateurs doivent pouvoir ajouter leurs propres commandes sans toucher au code source de l'app.

---

## 3. La Solution : Deux Types de Commandes

### Core Commands (Built-in)

Les Core Commands sont des commandes maintenues par nous, directement dans le code source de l'application. Tout le code TypeScript/React est à l'intérieur de `src/`.

On crée une Core Command quand on a besoin d'une **UI complexe** avec une interaction utilisateur riche. Par exemple, `/file` a besoin d'un File Picker avec recherche fuzzy, navigation dans l'arborescence, sélection multiple, etc. Ce genre d'interface ne peut pas être généré automatiquement.

Si une Core Command a besoin d'un **traitement lourd** ou d'une logique qui existe déjà dans un autre langage (Python pour du parsing Git, par exemple), on peut utiliser `child_process` pour déléguer ce traitement à un script externe bundlé avec l'application. Mais ce n'est pas obligatoire : une Core Command peut très bien faire tout son travail en TypeScript.

**Exemples** : `/file`, `/tree`, `/git-diff`

### Custom Commands (User Scripts)

Les Custom Commands sont des commandes ajoutées par l'utilisateur. Elles vivent dans un dossier spécial en dehors du code source, et sont chargées au démarrage de l'application.

Ces commandes sont **toujours exécutées via `child_process`**. Elles peuvent être n'importe quel type d'exécutable : Python, Go, Rust, TypeScript (via `ts-node` ou `npx tsx`), Bash, un binaire compilé, etc. L'application ne se soucie pas du langage, elle exécute simplement la commande définie dans le manifest.

L'UI des Custom Commands est **toujours la même** : un formulaire générique généré automatiquement à partir du manifest. Il n'y a pas de Modal custom, pas d'interaction riche. L'utilisateur remplit les champs, valide, et l'output Markdown est inséré dans le chat.

**Exemples** : `/crawl`, `/summarize`, `/translate`

---

## 4. Mécanisme Clé : Exécution de Scripts Externes via `child_process`

`child_process` est le module Node.js qui permet à Electron d'exécuter des programmes externes. C'est le pont entre notre application et les scripts Python/Go/Rust/etc.

### Quand est-ce utilisé ?

1. **Custom Commands** : Toujours. Chaque Custom Command est un script externe exécuté via `child_process`.

2. **Core Commands** : Optionnellement. Si une Core Command a besoin de déléguer un traitement lourd à Python (ou autre), elle peut spawner un script bundlé avec l'app.

### Le Flux d'Exécution

```
[UI (React)] 
     ↓ 
[IPC Invoke] 
     ↓
[Electron Main Process] 
     ↓
[child_process.spawn(executable, args)]
     ↓
[Script externe (Python/Go/etc.)]
     ↓
[stdout → Markdown]
     ↓
[IPC Response]
     ↓
[Insertion dans Lexical Editor]
```

### IPC Handler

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

---

## 5. Structure des Custom Commands

### Le Dossier des Commandes

Le dossier `commands/` est situé au même niveau que la database de l'application. Il est scanné au démarrage pour enregistrer toutes les commandes disponibles.

```
app-data/
├── database/
│   ├── chats/
│   ├── prompts/
│   └── settings.json
└── commands/              ← Nouveau
    ├── crawl/
    │   ├── manifest.json
    │   └── crawl.py
    └── summarize/
        ├── manifest.json
        └── summarize.sh
```

### Le Manifest

Chaque Custom Command a un `manifest.json` qui définit tout ce dont l'application a besoin pour l'exécuter :

```json
{
  "name": "Web Crawler",
  "trigger": "crawl",
  "description": "Télécharge une page web en Markdown",
  "icon": "globe",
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
      "label": "Profondeur",
      "type": "text",
      "default": "1"
    }
  ]
}
```

Les champs `name`, `icon` et `description` seront utilisés pour afficher l'output dans l'éditeur (voir section 6).

### Exécution

Quand l'utilisateur valide le formulaire, l'application construit la commande avec des flags :

```bash
python3 crawl.py --url="https://example.com" --depth="1"
```

Le script doit imprimer du Markdown sur `stdout`. C'est la seule règle.

### Script Exemple (`crawl.py`)

```python
#!/usr/bin/env python3
import argparse
import requests
from markdownify import markdownify

parser = argparse.ArgumentParser()
parser.add_argument('--url', required=True)
parser.add_argument('--depth', default='1')
args = parser.parse_args()

response = requests.get(args.url)
markdown = markdownify(response.text)

print(f"# Crawled: {args.url}\n\n{markdown}")
```

---

## 6. Output UI Standardisé : Le `CommandOutputNode`

### Le Problème

Actuellement, `/file` a son propre node Lexical (`FileContentNode`) avec une UI spécifique (icône fichier, path, collapse). Mais toutes les commandes vont produire du Markdown. On ne peut pas créer un node custom pour chaque commande.

### La Solution

Créer un node générique `CommandOutputNode` qui servira de **standard visuel** pour tous les outputs de commandes. Ce node sera :

- **Collapsable** : Comme `FileContentNode`, on peut réduire/étendre le contenu
- **Configurable** : L'icône, le titre et la description viennent du manifest (ou sont passés à la création)
- **Réutilisable** : Utilisé par toutes les Custom Commands, et potentiellement par certaines Core Commands

### Structure Visuelle

```
┌─────────────────────────────────────────────────┐
│ ▼ 🌐 Web Crawler                                │  ← Header (icon + name from manifest)
│   https://docs.python.org                       │  ← Subtitle (premier input ou description)
├─────────────────────────────────────────────────┤
│                                                 │
│   # Crawled: https://docs.python.org            │  ← Contenu Markdown (collapsable)
│                                                 │
│   Welcome to Python documentation...            │
│                                                 │
└─────────────────────────────────────────────────┘
```

Quand collapsed :

```
┌─────────────────────────────────────────────────┐
│ ▶ 🌐 Web Crawler · https://docs.python.org      │
└─────────────────────────────────────────────────┘
```

### Le Node Lexical

```typescript
// src/components/editor/nodes/command-output-node.tsx

export type SerializedCommandOutputNode = Spread<{
  commandName: string;
  commandIcon: string;
  commandTrigger: string;
  subtitle: string;
}, SerializedElementNode>;

export class CommandOutputNode extends ElementNode {
  __commandName: string;
  __commandIcon: string;
  __commandTrigger: string;
  __subtitle: string;
  __collapsed: boolean = false;

  // ... createDOM, updateDOM similaires à FileContentNode
  // mais avec les infos de la commande dans le header
}

export function $createCommandOutputNode(
  commandName: string,
  commandIcon: string,
  commandTrigger: string,
  subtitle: string
): CommandOutputNode {
  return new CommandOutputNode(commandName, commandIcon, commandTrigger, subtitle);
}
```

### Insertion dans l'Éditeur

Quand une Custom Command s'exécute avec succès :

```typescript
// Après exécution de la commande
editor.update(() => {
  const selection = $getSelection();
  if (!$isRangeSelection(selection)) return;

  const outputNode = $createCommandOutputNode(
    manifest.name,        // "Web Crawler"
    manifest.icon,        // "globe"
    manifest.trigger,     // "crawl"
    inputValues.url       // "https://docs.python.org" (premier input comme subtitle)
  );

  // Ajouter le contenu Markdown comme enfants (ParagraphNodes)
  const lines = markdownOutput.split('\n');
  lines.forEach(line => {
    const p = $createParagraphNode();
    p.append($createTextNode(line));
    outputNode.append(p);
  });

  selection.insertNodes([outputNode, $createParagraphNode()]);
});
```

---

## 7. Chargement des Commandes (Registry)

Au démarrage de l'application, on scanne le dossier `commands/` et on enregistre toutes les commandes disponibles (Core + Custom) dans un registry.

```typescript
// src/ipc/handlers/commands-registry.ts
import fs from 'fs/promises';
import path from 'path';

const COMMANDS_FOLDER = path.join(__dirname, '../../../commands');

export interface CommandManifest {
  name: string;
  trigger: string;
  description: string;
  icon: string;
  executable: string;
  inputs: CommandInput[];
}

export interface CommandInput {
  key: string;
  label: string;
  type: 'text' | 'select' | 'checkbox';
  required?: boolean;
  default?: string;
  options?: string[]; // Pour type: 'select'
}

export interface RegisteredCommand {
  type: 'core' | 'custom';
  trigger: string;
  name: string;
  description: string;
  icon: string;
  manifest?: CommandManifest; // Seulement pour custom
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
  
  // 2. Custom Commands (from folder)
  try {
    const folders = await fs.readdir(COMMANDS_FOLDER);
    
    for (const folder of folders) {
      const manifestPath = path.join(COMMANDS_FOLDER, folder, 'manifest.json');
      const data = await fs.readFile(manifestPath, 'utf-8');
      const manifest: CommandManifest = JSON.parse(data);
      
      registry.push({
        type: 'custom',
        trigger: manifest.trigger,
        name: manifest.name,
        description: manifest.description,
        icon: manifest.icon,
        manifest
      });
    }
  } catch (e) {
    console.warn('No custom commands folder or error loading:', e);
  }
  
  return registry;
}

export function getRegistry(): RegisteredCommand[] {
  return registry;
}
```

---

## 8. Flux Utilisateur Final

### Pour `/file` (Core Command)
1. User tape `/file`
2. Le Typeahead reconnaît une Core Command
3. Ouvre `FilePickerModal` (React custom)
4. User sélectionne un fichier
5. Le fichier est inséré comme `FileContentNode`

### Pour `/crawl` (Custom Command)
1. User tape `/crawl`
2. Le Typeahead reconnaît une Custom Command
3. Ouvre `GenericCommandModal` avec les inputs du manifest
4. User remplit : `url = "https://docs.python.org"`
5. App exécute : `python3 crawl.py --url="https://docs.python.org"`
6. App capture `stdout`
7. Le Markdown est inséré comme `CommandOutputNode` avec les métadonnées du manifest

---

## 9. Résumé des Composants à Créer

**File System**
- `commands/` folder : Stocke les Custom Commands de l'utilisateur

**JSON**
- `manifest.json` schema : Définit une Custom Command (trigger, inputs, executable, icon, etc.)

**Electron Handlers (Main Process)**
- `commands-registry.ts` : Charge et expose toutes les commandes au démarrage
- `command-executor.ts` : Exécute les scripts via `child_process`

**React Components**
- `GenericCommandModal.tsx` : UI générée depuis le manifest (formulaire dynamique)
- `CommandOutputNode.tsx` : Node Lexical standardisé pour afficher les outputs

**Lexical Plugin**
- `SlashCommand` (update) : Query le registry au lieu d'avoir une liste hardcodée

---

## 10. Ce qui ne Change Pas

- Le `/file` actuel reste identique
- L'output est toujours du Markdown inséré dans le chat
- La philosophie "Text is Truth" est préservée
- Les `SlashCommandOutputSection` continuent de tracker les ranges dans le texte