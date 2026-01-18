# PLANNING FINAL - Refactor: SlashCommandOutputNode → CollapsibleBlockNode

## 🎯 Objectif

Transformer le système actuel de "slash command output nodes" en un **système générique de blocks collapsables** réutilisable dans toute l'application, sans notion d'extension (toujours Markdown).

---

## 📊 État Actuel (Problème)

### Structure Actuelle

Le `SlashCommandOutputNode` est **trop couplé** au concept de slash commands:

```typescript
// ❌ Couplage fort avec les slash commands
class SlashCommandOutputNode {
    __outputType: string;  // 'file', 'tree', 'crawl' → spécifique aux commandes
    __metadata: string;
    __extension: string;   // ← Inutile, toujours Markdown
    __collapsed: boolean;
    __icon?: string;
    
    getLabel(): string {
        // ← Logique conditionnelle basée sur outputType
    }
}
```

### Problèmes Identifiés

1. **Inconsistances visuelles** : Core commands vs Custom commands n'ont pas exactement la même structure
2. **Logique métier dans le node** : `getLabel()` contient de la logique spécifique aux types de commandes
3. **Non réutilisable** : Impossible d'utiliser ce node pour autre chose (thinking, tool calls, etc.)
4. **Extension inutile** : Toujours Markdown, pas besoin de spécifier l'extension
5. **Nom trompeur** : "SlashCommandOutput" implique que c'est uniquement pour les slash commands

### Utilisations Futures Bloquées

Ce node devrait être utilisé pour:
- ✅ Outputs de slash commands (actuel)
- ❌ Thinking du modèle (bloqué)
- ❌ Tool calls générés par le modèle (bloqué)
- ❌ Annotations/notes utilisateur (bloqué)

---

## 🎨 Vision Cible

### Structure Visuelle Unifiée

```
┌─────────────────────────────────────────┐
│ 🔽 ICON  LABEL: METADATA                │ ← Header toujours identique
├─────────────────────────────────────────┤
│ ```md METADATA                          │ ← Fence toujours "md"
│ # Content                               │
│ Lorem ipsum...                          │
│ ```                                     │
└─────────────────────────────────────────┘
```

**Exemples concrets:**

```
🔽 File  file: /src/app.tsx
🔽 Globe  crawl: https://example.com
🔽 Brain  reasoning: Step-by-step analysis
🔽 GitGraph  tree: /path/to/project
```

### Node Générique

```typescript
class CollapsibleBlockNode {
    __icon: string;        // "File", "Globe", "Brain"
    __label: string;       // "file", "crawl", "reasoning"
    __metadata: string;    // "/src/app.tsx", "https://...", "..."
    __collapsed: boolean;
    
    // Plus de logique métier conditionnelle
}
```

---

## 🗺️ Plan d'Exécution Détaillé

### Phase 1 - Créer le Node Générique

#### 1.1 - Créer `CollapsibleBlockNode`

**Nouveau fichier:** `src/editor/nodes/collapsible-block-node.tsx`

**Structure de la classe:**

```typescript
export class CollapsibleBlockNode extends ElementNode {
    __icon: string;
    __label: string;
    __metadata: string;
    __collapsed: boolean;

    static getType(): string {
        return 'collapsible-block';
    }

    constructor(
        icon: string,
        label: string,
        metadata: string,
        collapsed: boolean = true,
        key?: NodeKey
    ) {
        // Stocker les propriétés
        // PAS de __extension
    }

    // Getters simples (pas de logique conditionnelle)
    getIcon(): React.ReactNode { ... }
    getLabel(): string { ... }
    getMetadata(): string { ... }

    // DOM methods
    createDOM(config, editor): HTMLElement {
        // Utiliser createCollapsibleHeader() avec:
        // - icon: this.getIcon()
        // - label: `${this.getLabel()}: ${this.getMetadata()}`
        // - collapsed: this.__collapsed
        // - onToggle: ...
    }

    updateDOM(prevNode, dom, config): boolean {
        // Si collapsed a changé, appeler updateCollapsibleHeader()
    }

    exportDOM(): DOMExportOutput {
        // data-lexical-collapsible-block="true"
        // data-icon, data-label, data-metadata
    }

    // Serialization
    static importJSON(serializedNode): CollapsibleBlockNode { ... }
    exportJSON(): SerializedCollapsibleBlockNode { ... }
    
    getTextContent(): string { ... }
    isInline(): boolean { return false; }
}
```

**Types à définir:**

```typescript
export type SerializedCollapsibleBlockNode = Spread<
    {
        icon: string;
        label: string;
        metadata: string;
        collapsed: boolean;
    },
    SerializedElementNode
>;
```

**Factory et type guard:**

```typescript
export function $createCollapsibleBlockNode(
    icon: string,
    label: string,
    metadata: string,
    collapsed: boolean = true
): CollapsibleBlockNode { ... }

export function $isCollapsibleBlockNode(
    node: LexicalNode | null | undefined
): node is CollapsibleBlockNode { ... }
```

**Points clés:**
- ❌ Pas de `__extension`
- ❌ Pas de `__outputType`
- ✅ Utiliser les helpers existants `createCollapsibleHeader` et `updateCollapsibleHeader`
- ✅ Format du label: toujours `"LABEL: METADATA"`

#### 1.2 - Enregistrer le nouveau node

**Fichier:** `src/editor/nodes/index.ts`

Ajouter:
```typescript
import { CollapsibleBlockNode } from './collapsible-block-node';

const nodes: Array<Klass<LexicalNode>> = [
    // ... autres nodes
    CollapsibleBlockNode,  // ✅ Ajouter
];
```

---

### Phase 2 - Créer la Fonction d'Insertion Générique

**Nouveau fichier:** `src/editor/utils/insert-collapsible-block.ts`

**Signature:**

```typescript
export function insertCollapsibleBlock(
    editor: LexicalEditor,
    icon: string,
    label: string,
    metadata: string,
    content: string
) {
    // 1. Créer le CollapsibleBlockNode
    // 2. Ajouter fence start: ```md metadata
    // 3. Ajouter content (split par \n, wrap dans ParagraphNode)
    // 4. Ajouter fence end: ```
    // 5. Insérer [node, ParagraphNode vide]
}
```

**Structure générée:**
```
CollapsibleBlockNode
  ├─ ParagraphNode: "```md METADATA"
  ├─ ParagraphNode: "line 1"
  ├─ ParagraphNode: "line 2"
  └─ ParagraphNode: "```"
```

**Points clés:**
- Toujours `\`\`\`md` (pas d'autre extension)
- Toujours insérer un ParagraphNode vide après pour pouvoir continuer à taper

---

### Phase 3 - Adapter les Slash Commands

#### 3.1 - Adapter File Handler

**Fichier:** `src/editor/plugins/slash-command-plugin/options/file-option.tsx`

**Dans `handleFileSelect`:**

```typescript
// ❌ AVANT
insertSlashCommandOutput(editor, 'file', path, content, fenceInfo, extension, icon);

// ✅ APRÈS
insertCollapsibleBlock(
    editor,
    icon,                                // "File"
    path.split('/').pop() || 'unknown',  // "app.tsx"
    path,                                // "/src/app.tsx"
    content
);
```

**Dans `insertFolderNode`:**

Remplacer la création de `SlashCommandOutputNode` par `CollapsibleBlockNode`:

```typescript
// Pour chaque fichier:
const fileNode = $createCollapsibleBlockNode(
    icon,                                // "File"
    file.path.split('/').pop() || 'unknown',
    file.path,
    true
);

// Ajouter les lignes de wrapper et content comme avant
// Utiliser FENCES_PATTERN (à importer depuis insert-collapsible-block)
```

#### 3.2 - Adapter Tree Handler

**Fichier:** `src/editor/plugins/slash-command-plugin/handlers/tree-handler.ts`

Remplacer:

```typescript
// ❌ AVANT
insertSlashCommandOutput(editor, 'tree', worktree, content, undefined, undefined, icon);

// ✅ APRÈS
insertCollapsibleBlock(
    editor,
    icon,       // "GitGraph"
    'Tree',     // Label fixe
    worktree,   // "/path/to/project"
    content
);
```

#### 3.3 - Adapter Custom Command Modal

**Fichier:** `src/editor/plugins/slash-command-plugin/components/command-execution-modal.tsx`

Dans `handleExecute`:

```typescript
// ❌ AVANT
insertSlashCommandOutput(editor, command.name, metadata, output, undefined, 'txt', command.icon);

// ✅ APRÈS
const firstInputKey = command.manifest.inputs[0]?.key;
const metadata = firstInputKey ? inputValues[firstInputKey] : '';

insertCollapsibleBlock(
    editor,
    command.icon,  // "Globe"
    command.name,  // "crawl"
    metadata,      // "https://example.com"
    output
);
```

---

### Phase 4 - Créer les Nouveaux Types

#### 4.1 - Créer `TCollapsibleBlock.ts`

**Nouveau fichier:** `src/types/TCollapsibleBlock.ts`

```typescript
export interface CollapsibleBlockSection {
    range: {
        start: number;
        end: number;
    };
    icon: string;     // Lucide component name
    label: string;    // Block label
    metadata: string; // Metadata value
}
```

**Points clés:**
- ❌ Pas de `type`
- ❌ Pas de `extension`
- ✅ Juste icon, label, metadata

#### 4.2 - Mettre à jour `TChat.ts`

**Fichier:** `src/types/TChat.ts`

Renommer:

```typescript
// ❌ AVANT
interface BaseChat {
    slash_command_output_sections: SlashCommandOutputSection[];
}

// ✅ APRÈS
interface BaseChat {
    collapsible_blocks: CollapsibleBlockSection[];
}
```

---

### Phase 5 - Mettre à Jour le Context Provider

**Fichier:** `src/editor/providers/chat-editor-provider.tsx`

**Changements:**

1. Importer le nouveau type:
```typescript
import { CollapsibleBlockSection } from '@/types/TCollapsibleBlock';
```

2. Renommer dans l'interface:
```typescript
interface MessageContextType {
    collapsibleBlocks: CollapsibleBlockSection[];           // ← Renommé
    onCollapsibleBlocksChange: (blocks: ...) => void;       // ← Renommé
}
```

3. Renommer dans le provider value:
```typescript
<ChatEditorContext.Provider value={{
    collapsibleBlocks: chat.collapsible_blocks,
    onCollapsibleBlocksChange: onCollapsibleBlocksChange,
    ...
}}>
```

4. Mettre à jour les props du composant (renommer les paramètres).

---

### Phase 6 - Adapter le Plugin de Synchronisation

#### 6.1 - Créer le nouveau plugin

**Nouveau fichier:** `src/editor/plugins/sync-collapsible-blocks-plugin/sync-collapsible-blocks-plugin.tsx`

**Structure:**

```typescript
// Imports
import { $isCollapsibleBlockNode } from '@/editor/nodes/collapsible-block-node';
import { CollapsibleBlockSection } from '@/types/TCollapsibleBlock';

// Helper: extraire section depuis CollapsibleBlockNode
function processCollapsibleBlockNode(node, runningOffset) {
    if (!$isCollapsibleBlockNode(node)) return null;
    
    const section: CollapsibleBlockSection = {
        range: { start, end },
        icon: node.__icon,
        label: node.__label,
        metadata: node.__metadata
    };
    
    return { text, section, newOffset };
}

// Plugin principal
export default function SyncCollapsibleBlocksPlugin() {
    const { onCollapsibleBlocksChange, collapsibleBlocks, ... } = useChatEditor();
    
    // registerUpdateListener
    // - Parcourir les children
    // - Appeler processCollapsibleBlockNode pour chaque node
    // - Gérer les folders (qui contiennent des CollapsibleBlockNodes)
    // - Gérer les message badges
    // - Synchroniser text, sections, messages
}
```

**Points clés:**
- Renommer `slashCommandSections` → `collapsibleBlocks`
- Utiliser `$isCollapsibleBlockNode` au lieu de `$isSlashCommandOutputNode`
- Pour les folders: leur icon devient "Folder" dans les sections

#### 6.2 - Enregistrer le plugin

**Fichier:** `src/editor/plugins/plugins.tsx`

Remplacer:
```typescript
// ❌ AVANT
import SyncSlashSectionsPlugin from '...';
<SyncSlashSectionsPlugin />

// ✅ APRÈS
import SyncCollapsibleBlocksPlugin from '...';
<SyncCollapsibleBlocksPlugin />
```

---

### Phase 7 - Adapter les Autres Plugins

#### 7.1 - Exit Plugin

**Nouveau fichier:** `src/editor/plugins/collapsible-block-exit-plugin/collapsible-block-exit-plugin.tsx`

Renommer et adapter:

```typescript
// Remplacer
if ($isSlashCommandOutputNode(parent)) {
    containerNode = parent;
}

// Par
if ($isCollapsibleBlockNode(parent)) {
    containerNode = parent;
}
```

**Logique:** Même principe qu'avant, mais avec le nouveau type guard.

**Enregistrer le plugin:**

Dans `plugins.tsx`, remplacer:
```typescript
// ❌ AVANT
<SlashOutputNodeExitPlugin />

// ✅ APRÈS
<CollapsibleBlockExitPlugin />
```

#### 7.2 - Code Highlight Plugin

**Fichier:** `src/editor/plugins/markdown-highlight-plugin/code-highlight-plugin.tsx`

**Changement principal:**

```typescript
// Détection du parent
const isCollapsibleBlock = $isCollapsibleBlockNode(parent);
const isCodeNode = $isCodeBlockNode(parent);

if (!isCollapsibleBlock && !isCodeNode) return;

// Détermination du language
let language = DEFAULT_LANGUAGE;

if (isCollapsibleBlock) {
    language = 'markdown';  // ✅ Toujours Markdown pour les blocks
} else if (isCodeNode) {
    const rawLang = parent.__language;
    language = EXTENSION_TO_LANG[rawLang] || rawLang || DEFAULT_LANGUAGE;
}
```

**Point clé:** Les `CollapsibleBlockNode` utilisent **toujours** le language 'markdown', pas de `__extension`.

---

### Phase 8 - Adapter la Reconstruction (Editor Index)

**Fichier:** `src/editor/index.tsx`

#### 8.1 - Mettre à jour les imports

```typescript
import { CollapsibleBlockSection } from '@/types/TCollapsibleBlock';
import { $createCollapsibleBlockNode } from './nodes/collapsible-block-node';
```

#### 8.2 - Adapter `initializeEditorState`

**Structure globale:**

```typescript
function initializeEditorState(editor: LexicalEditor, chat: BaseChat) {
    // 1. Extraire folders et blocks depuis chat.collapsible_blocks
    const folders = chat.collapsible_blocks.filter(s => s.icon === 'Folder');
    const blocks = chat.collapsible_blocks.filter(s => s.icon !== 'Folder');
    
    // 2. Mapper folders → contained blocks
    const folderContentMap = new Map<string, CollapsibleBlockSection[]>();
    
    // 3. Identifier standalone blocks
    const standaloneBlocks = blocks.filter(...);
    
    // 4. Créer allMetadata (messages + folders + blocks)
    const allMetadata = [
        ...messages,
        ...folders,
        ...standaloneBlocks
    ].sort(...);
    
    // 5. Parcourir et reconstruire
    allMetadata.forEach((item) => {
        if (item.kind === 'collapsible-block') {
            const node = createCollapsibleBlockFromSection(item.data, content);
            root.append(node);
        }
        // ... autres kinds
    });
}
```

**Fonction helper:**

```typescript
function createCollapsibleBlockFromSection(
    section: CollapsibleBlockSection,
    content: string
): CollapsibleBlockNode {
    const node = $createCollapsibleBlockNode(
        section.icon,
        section.label,
        section.metadata,
        true
    );
    
    // Ajouter les lignes de content (split + wrap ParagraphNode)
    
    return node;
}
```

#### 8.3 - Mettre à jour `EditorProps`

```typescript
interface EditorProps {
    chat: BaseChat;
    onCollapsibleBlocksChange: (blocks: CollapsibleBlockSection[]) => void;  // ← Renommé
    onChange: (text: string) => void;
    onMessagesChange: (messages: MessageMetadata[]) => void;
}
```

Et passer le bon prop au provider.

---

### Phase 9 - Nettoyage

#### 9.1 - Supprimer les anciens fichiers

**Liste des fichiers à supprimer:**

1. `src/editor/nodes/slash-command-output-node.tsx`
2. `src/editor/utils/insert-output.ts`
3. `src/types/TSlashCommand.ts`
4. `src/editor/plugins/slash-command-plugin/slash-output-node-exit-plugin.tsx`
5. `src/editor/plugins/sync-slash-sections-plugin/sync-slash-commands-plugin.tsx`

#### 9.2 - Nettoyer les imports obsolètes

**Rechercher et supprimer toute référence à:**

- `SlashCommandOutputNode`
- `$createSlashCommandOutputNode`
- `$isSlashCommandOutputNode`
- `insertSlashCommandOutput`
- `SlashCommandOutputSection`
- `onSlashCommandSectionsChange`
- `slashCommandSections`

**Commandes de recherche:**

```bash
grep -r "SlashCommandOutputNode" src/
grep -r "insertSlashCommandOutput" src/
grep -r "SlashCommandOutputSection" src/
grep -r "slashCommandSections" src/
```

#### 9.3 - Mettre à jour la documentation

**Fichier:** `.llm/docs/COMMANDS.md`

Remplacer partout:
- `SlashCommandOutputNode` → `CollapsibleBlockNode`
- `slash_command_output_sections` → `collapsible_blocks`
- `SlashCommandOutputSection` → `CollapsibleBlockSection`
- Supprimer les références à `__extension`

---

## 📋 Checklist Complète d'Exécution

### ✅ Phase 1 - Node Générique
- [ ] Créer `src/editor/nodes/collapsible-block-node.tsx`
- [ ] Implémenter `CollapsibleBlockNode` class
- [ ] Définir `SerializedCollapsibleBlockNode` type
- [ ] Implémenter `$createCollapsibleBlockNode()` factory
- [ ] Implémenter `$isCollapsibleBlockNode()` type guard
- [ ] Mettre à jour `src/editor/nodes/index.ts`

### ✅ Phase 2 - Insertion
- [ ] Créer `src/editor/utils/insert-collapsible-block.ts`
- [ ] Implémenter `insertCollapsibleBlock()`
- [ ] Tester l'insertion manuelle

### ✅ Phase 3 - Slash Commands
- [ ] Adapter `file-option.tsx` (handleFileSelect + insertFolderNode)
- [ ] Adapter `tree-handler.ts`
- [ ] Adapter `command-execution-modal.tsx`

### ✅ Phase 4 - Types
- [ ] Créer `src/types/TCollapsibleBlock.ts`
- [ ] Mettre à jour `src/types/TChat.ts`

### ✅ Phase 5 - Context Provider
- [ ] Mettre à jour `src/editor/providers/chat-editor-provider.tsx`
  - [ ] Interface
  - [ ] Provider value
  - [ ] Props

### ✅ Phase 6 - Synchronisation
- [ ] Créer `src/editor/plugins/sync-collapsible-blocks-plugin/sync-collapsible-blocks-plugin.tsx`
- [ ] Implémenter `processCollapsibleBlockNode()`
- [ ] Implémenter le hook principal
- [ ] Mettre à jour `src/editor/plugins/plugins.tsx`

### ✅ Phase 7 - Autres Plugins
- [ ] Créer/adapter `collapsible-block-exit-plugin.tsx`
- [ ] Adapter `code-highlight-plugin.tsx`
- [ ] Mettre à jour enregistrement dans `plugins.tsx`

### ✅ Phase 8 - Reconstruction
- [ ] Mettre à jour `src/editor/index.tsx`
  - [ ] Imports
  - [ ] `initializeEditorState()`
  - [ ] `createCollapsibleBlockFromSection()`
  - [ ] `EditorProps`

### ✅ Phase 9 - Nettoyage
- [ ] Supprimer les 5 anciens fichiers
- [ ] Nettoyer tous les imports obsolètes
- [ ] Mettre à jour `.llm/docs/COMMANDS.md`

### ✅ Phase 10 - Validation
- [ ] Tester `/file` (single + folder)
- [ ] Tester `/tree`
- [ ] Tester custom command `/crawl`
- [ ] Tester collapse/expand
- [ ] Tester syntax highlighting
- [ ] Tester save/reload
- [ ] Vérifier cohérence visuelle
- [ ] Vérifier DB structure

---

## 📁 Fichiers Impactés - Liste Exhaustive

### ✨ Nouveaux Fichiers (5)
1. `src/editor/nodes/collapsible-block-node.tsx`
2. `src/editor/utils/insert-collapsible-block.ts`
3. `src/types/TCollapsibleBlock.ts`
4. `src/editor/plugins/sync-collapsible-blocks-plugin/sync-collapsible-blocks-plugin.tsx`
5. `src/editor/plugins/collapsible-block-exit-plugin/collapsible-block-exit-plugin.tsx`

### 🔧 Fichiers à Modifier (10)
1. `src/editor/nodes/index.ts`
2. `src/editor/plugins/slash-command-plugin/options/file-option.tsx`
3. `src/editor/plugins/slash-command-plugin/handlers/tree-handler.ts`
4. `src/editor/plugins/slash-command-plugin/components/command-execution-modal.tsx`
5. `src/types/TChat.ts`
6. `src/editor/providers/chat-editor-provider.tsx`
7. `src/editor/plugins/plugins.tsx`
8. `src/editor/plugins/markdown-highlight-plugin/code-highlight-plugin.tsx`
9. `src/editor/index.tsx`
10. `.llm/docs/COMMANDS.md`

### ❌ Fichiers à Supprimer (5)
1. `src/editor/nodes/slash-command-output-node.tsx`
2. `src/editor/utils/insert-output.ts`
3. `src/types/TSlashCommand.ts`
4. `src/editor/plugins/slash-command-plugin/slash-output-node-exit-plugin.tsx`
5. `src/editor/plugins/sync-slash-sections-plugin/sync-slash-commands-plugin.tsx`

---

## 🎯 Points de Validation Critiques

### 1. Syntaxe des Blocks
Tous les blocks doivent avoir exactement cette structure:
```
ICON LABEL: METADATA
```md METADATA
content
```
```

### 2. Syntax Highlighting
- Les `CollapsibleBlockNode` utilisent **toujours** le language 'markdown'
- Les `CodeBlockNode` (code fences manuels) peuvent avoir d'autres languages

### 3. Database Structure
```json
{
  "text": "...",
  "collapsible_blocks": [
    {
      "range": { "start": 0, "end": 100 },
      "icon": "File",
      "label": "app.tsx",
      "metadata": "/src/app.tsx"
    }
  ]
}
```

### 4. Cohérence Visuelle

**UNIFIÉ (objectif):**
- Tous les blocks: `"ICON LABEL: METADATA"`
- Format prévisible et constant

---

## 🚀 Ordre d'Exécution Recommandé

1. **Phase 1** → Créer le nouveau node
2. **Phase 2** → Créer la fonction d'insertion
3. **Phase 4** → Créer les types
4. **Phase 5** → Adapter le provider
5. **Phase 3** → Adapter les handlers
6. **Phase 6** → Adapter la sync
7. **Phase 7** → Adapter les autres plugins
8. **Phase 8** → Adapter la reconstruction
9. **Phase 9** → Nettoyage
10. **Phase 10** → Validation