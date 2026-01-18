# COLLAPSIBLE-NODE.md - Documentation Technique du Système de Blocks Collapsables

## 📋 Vue d'Ensemble

Le système de **Collapsible Blocks** fournit une infrastructure générique et réutilisable pour afficher du contenu structuré collapsable dans l'éditeur Lexical.

### Concept

Un **Collapsible Block** est un node Lexical custom qui peut contenir n'importe quel type de contenu (Markdown, code, résultats de commandes, reasoning IA, etc.) avec:
- Un **header cliquable** (icône + label + metadata)
- Un **état collapse/expand**
- Un **contenu wrappé** dans des fences Markdown (` ```md ... ``` `)

### Pourquoi ce Refactor ?

L'ancien système (`SlashCommandOutputNode`) était trop couplé aux slash commands et contenait de la logique conditionnelle basée sur `outputType`. Le nouveau système est:
- ✅ **Générique** : Réutilisable pour n'importe quel type de contenu
- ✅ **Simple** : Pas de logique métier dans le node
- ✅ **Extensible** : Facile d'ajouter de nouveaux types de blocks
- ✅ **Unifié** : Format visuel cohérent pour tous les blocks

### Cas d'Usage

```
✅ Outputs de slash commands (/file, /tree, /crawl)
✅ Reasoning de modèles IA (thinking blocks)
✅ Résultats de tool calls
✅ Annotations/notes utilisateur
✅ Snippets de code importés
```

---

## 🎨 Format Visuel Unifié

Tous les collapsible blocks suivent cette structure:

```markdown
🔽 ICON  LABEL: METADATA            ← Header cliquable (toujours visible)
├─────────────────────────────────┤
│ ```md METADATA                   │ ← Fence wrapper (Markdown)
│ # Content                        │
│ Lorem ipsum...                   │
│ ```                              │
└─────────────────────────────────┘
```

**Exemples concrets:**

```
🔽 File  File: src/app.tsx
🔽 GitGraph  Tree: /path/to/project  
🔽 Globe  crawl: https://example.com
🔽 Brain  reasoning: Step-by-step analysis
```

**Principe:** Format prévisible et constant, quel que soit le type de contenu.

---

## 📦 Types et Contrats

### `src/types/TCollapsibleBlock.ts`

Interface minimale qui définit une section collapsable dans la DB.

```typescript
export interface CollapsibleBlockSection {
    range: {
        start: number;  // Position de début dans chat.text
        end: number;    // Position de fin dans chat.text
    };
    icon: string;       // Nom du composant Lucide en PascalCase: "File", "Globe", "Brain"
    label: string;      // Label du block: "File", "crawl", "reasoning"
    metadata: string;   // Metadata value: "/src/app.tsx", "https://...", "..."
}
```

**Points Clés:**
- ❌ Pas de `type` (inutile, `label` suffit)
- ❌ Pas de `extension` (toujours Markdown)
- ✅ Simple et générique
- ✅ Metadata est une string plate (pas d'objet complexe)

---

## 🧱 Le Node Lexical

### `src/editor/nodes/collapsible-block-node.tsx`

Node custom Lexical qui représente un block collapsable.

#### Propriétés

```typescript
class CollapsibleBlockNode extends ElementNode {
    __icon: string;        // "File", "Globe", "Brain"
    __label: string;       // "file", "crawl", "reasoning"
    __metadata: string;    // "/src/app.tsx", "https://...", "..."
    __collapsed: boolean;  // État UI
}
```

**Simplicité:** Pas de logique conditionnelle, juste des accesseurs directs.

#### Méthodes Principales

**Factory:**
```typescript
export function $createCollapsibleBlockNode(
    icon: string,
    label: string,
    metadata: string,
    collapsed: boolean = true
): CollapsibleBlockNode
```

**Type Guard:**
```typescript
export function $isCollapsibleBlockNode(
    node: LexicalNode | null | undefined
): node is CollapsibleBlockNode
```

**Getters:**
```typescript
getIcon(): React.ReactNode {
    return getIconComponent(this.__icon);  // Résout vers <File />, <Globe />, etc.
}

getLabel(): string {
    return this.__label;  // Simple accessor, pas de logique
}

getMetadata(): string {
    return this.__metadata;  // Simple accessor, pas de logique
}
```

**Rendering (createDOM):**

Génère la structure HTML avec:
1. Container div avec classe `collapsible-node`
2. Chevron toggle button (géré par `createCollapsibleHeader`)
3. Placeholder collapsé (icône + label: metadata)
4. Content wrapper pour les enfants (lignes de contenu)

```typescript
createDOM(config: EditorConfig, editor: LexicalEditor): HTMLElement {
    const fullLabel = `${this.getLabel()}: ${this.getMetadata()}`;
    
    const { container } = createCollapsibleHeader({
        icon: this.getIcon(),
        label: fullLabel,  // "file: /src/app.tsx"
        collapsed: this.__collapsed,
        onToggle: () => {
            editor.update(() => {
                const node = this.getWritable();
                node.__collapsed = !node.__collapsed;
            });
        }
    });

    return container;
}
```

#### Sérialisation

**Export (vers DB):**
```typescript
exportJSON(): SerializedCollapsibleBlockNode {
    return {
        ...super.exportJSON(),
        icon: this.__icon,
        label: this.__label,
        metadata: this.__metadata,
        collapsed: this.__collapsed,
        type: 'collapsible-block',
        version: 1
    };
}
```

**Import (depuis DB):**
```typescript
static importJSON(serializedNode): CollapsibleBlockNode {
    return $createCollapsibleBlockNode(
        serializedNode.icon,
        serializedNode.label,
        serializedNode.metadata,
        serializedNode.collapsed
    );
}
```

---

## 🎨 Helpers UI

### `src/editor/nodes/collapsible-block-helpers.tsx`

Fonctions réutilisables pour créer les headers collapsables (partagées entre `CollapsibleBlockNode` et `FolderContentNode`).

#### `createCollapsibleHeader()`

Génère la structure DOM complète d'un header collapsable.

**Signature:**
```typescript
function createCollapsibleHeader({
    icon: React.ReactNode,
    label: string,
    collapsed: boolean,
    onToggle: () => void,
    containerClass?: string
}): { container, placeholder, toggleBtn }
```

**Structure Générée:**
```html
<div class="collapsible-node is-collapsed">
  <!-- Toggle Chevron -->
  <div class="chevron-wrapper">
    <ChevronRight class="rotate-90" />
  </div>
  
  <!-- Collapsed Placeholder (visible quand collapsed) -->
  <div class="collapsed-placeholder flex">
    <span>[ICON]</span>
    <span>LABEL</span>
  </div>
  
  <!-- Content Wrapper (caché quand collapsed) -->
  <div class="folder-files-wrapper">
    <!-- Children here -->
  </div>
</div>
```

**Comportement:**
- Chevron rotate 90° quand expanded
- Placeholder affiché uniquement quand collapsed
- Click sur chevron OU placeholder toggle l'état

#### `updateCollapsibleHeader()`

Met à jour le DOM quand l'état `collapsed` change (appelé dans `updateDOM`).

```typescript
function updateCollapsibleHeader(dom: HTMLElement, collapsed: boolean): void {
    const placeholder = dom.querySelector('.collapsed-placeholder');
    const chevron = dom.querySelector('.chevron-icon');

    if (collapsed) {
        dom.classList.add('is-collapsed');
        chevron?.classList.remove('rotate-90');
        placeholder?.classList.remove('hidden');
        placeholder?.classList.add('flex');
    } else {
        dom.classList.remove('is-collapsed');
        chevron?.classList.add('rotate-90');
        placeholder?.classList.add('hidden');
        placeholder?.classList.remove('flex');
    }
}
```

**Usage:** Appelé dans `updateDOM()` des nodes pour synchroniser UI et state.

---

## 🔧 Insertion de Contenu

### `src/editor/utils/insert-collapsible-block.ts`

Fonction générique pour insérer un collapsible block dans l'éditeur.

#### `insertCollapsibleBlock()`

**Signature:**
```typescript
export function insertCollapsibleBlock(
    editor: LexicalEditor,
    icon: string,        // "File", "Globe", "Brain"
    label: string,       // "file", "crawl", "reasoning"
    metadata: string,    // "/src/app.tsx", "https://...", "..."
    content: string      // Markdown content
): void
```

**Processus:**

```typescript
editor.update(() => {
    const selection = $getSelection();
    if (!$isRangeSelection(selection)) return;

    // 1. Créer le node
    const node = $createCollapsibleBlockNode(icon, label, metadata, true);

    // 2. Ajouter wrapper start: ```md METADATA
    const startNode = $createParagraphNode();
    startNode.append($createTextNode(`${FENCES_PATTERN}md ${metadata}`));
    node.append(startNode);

    // 3. Split content en lignes et wrap dans des ParagraphNodes
    const lines = content.split('\n');
    lines.forEach((line) => {
        const p = $createParagraphNode();
        p.append($createTextNode(line));
        node.append(p);
    });

    // 4. Ajouter wrapper end: ```
    const endNode = $createParagraphNode();
    endNode.append($createTextNode(FENCES_PATTERN));
    node.append(endNode);

    // 5. Insérer le node + paragraph vide (pour continuer à taper)
    selection.insertNodes([node, $createParagraphNode()]);
});
```

**Structure Résultante:**
```
CollapsibleBlockNode
  ├─ ParagraphNode: "```md METADATA"
  ├─ ParagraphNode: "line 1"
  ├─ ParagraphNode: "line 2"
  ├─ ...
  └─ ParagraphNode: "```"
```

**Points Clés:**
- Les fences sont **toujours** `md` (pas d'autre extension)
- Le trailing `$createParagraphNode()` permet de continuer à taper après le block
- Tout le contenu est wrappé dans des ParagraphNodes (requis par Lexical)

#### Constante Exportée

```typescript
export const FENCES_PATTERN = '```';
```

Réutilisée dans:
- `insert-collapsible-block.ts` (insertion)
- `code-block-fence-plugin.tsx` (détection de fences manuels)
- `file/handler.ts` (insertion de folders)

---

## 📁 Nodes Spécialisés

### FolderContentNode (`src/editor/nodes/folder-node.tsx`)

Node spécialisé pour représenter un dossier contenant plusieurs fichiers.

#### Propriétés

```typescript
class FolderContentNode extends ElementNode {
    __folderPath: string;
    __folderName: string;
    __collapsed: boolean;
}
```

#### Comportement

- **Header:** Icône "Folder" + nom du dossier + compteur de fichiers
- **Contenu:** N CollapsibleBlockNodes (un par fichier)
- **Collapse:** Cache/affiche tous les fichiers enfants

**Exemple:**
```
🔽 Folder  business  3 files
├─ CollapsibleBlockNode (file 1)
├─ CollapsibleBlockNode (file 2)
└─ CollapsibleBlockNode (file 3)
```

#### Factory

```typescript
export function $createFolderContentNode(
    folderPath: string,
    folderName?: string
): FolderContentNode {
    const name = folderName || folderPath.split('/').pop() || 'unknown';
    return new FolderContentNode(folderPath, name);
}
```

#### Integration avec CollapsibleHeader

Utilise le même helper `createCollapsibleHeader()` pour cohérence visuelle:

```typescript
createDOM(config, editor): HTMLElement {
    const { container, placeholder } = createCollapsibleHeader({
        icon: <FolderIcon />,
        label: this.__folderName,
        collapsed: this.__collapsed,
        onToggle: () => { ... }
    });
    
    // Ajouter le wrapper pour les fichiers enfants
    const contentWrapper = document.createElement('div');
    contentWrapper.className = 'folder-files-wrapper pl-2';
    container.appendChild(contentWrapper);
    
    return container;
}
```

#### Reconstruction de Folders

Les folders sont identifiés dans la DB par `icon === 'Folder'`:

```json
{
  "collapsible_blocks": [
    {
      "icon": "Folder",
      "label": "business",
      "metadata": "/path/to/business",
      "range": { "start": 1000, "end": 5000 }
    },
    {
      "icon": "File",
      "label": "File",
      "metadata": "business/file1.md",
      "range": { "start": 1000, "end": 2000 }
    },
    {
      "icon": "File",
      "label": "File",
      "metadata": "business/file2.md",
      "range": { "start": 2001, "end": 3000 }
    }
  ]
}
```

**Logique de mapping:** Les blocks dont le `range` est **contenu** dans le range du folder sont ses enfants.

---

## 💾 Synchronisation avec la DB

### `src/editor/plugins/sync-collapsible-blocks-plugin/sync-collapsible-blocks-plugin.tsx`

Plugin qui écoute les changements de l'éditeur et synchronise les sections collapsables avec la DB.

#### Processus Global

```typescript
editor.registerUpdateListener(({ editorState, tags }) => {
    // Skip streaming pour performance
    if (tags.has('streaming')) return;

    editorState.read(() => {
        const root = $getRoot();
        const children = root.getChildren();

        let runningOffset = 0;
        let newText = '';
        const newSections: CollapsibleBlockSection[] = [];

        children.forEach((node) => {
            if ($isCollapsibleBlockNode(node)) {
                const result = processCollapsibleBlockNode(node, runningOffset);
                if (result) {
                    newText += result.text;
                    newSections.push(result.section);
                    runningOffset = result.newOffset;
                }
            } else if ($isFolderContentNode(node)) {
                // Traiter les folders et leurs enfants
            } else {
                // Texte normal, message badges, etc.
            }
        });

        // Sauvegarder si changements détectés
        if (newText !== lastSyncedText.current) {
            onChatUpdate(newText);
        }
        if (JSON.stringify(newSections) !== JSON.stringify(collapsibleBlocks)) {
            onCollapsibleBlocksChange(newSections);
        }
    });
});
```

#### `processCollapsibleBlockNode()`

Fonction helper qui extrait une section depuis un `CollapsibleBlockNode`.

```typescript
function processCollapsibleBlockNode(
    node: LexicalNode,
    runningOffset: number
): { text: string; section: CollapsibleBlockSection; newOffset: number } | null {
    if (!$isCollapsibleBlockNode(node)) return null;

    const nodeText = node.getTextContent();
    const start = runningOffset;
    const end = runningOffset + nodeText.length;

    // ✅ Extraction simple - pas de logique conditionnelle
    const section: CollapsibleBlockSection = {
        range: { start, end },
        icon: node.__icon,
        label: node.__label,
        metadata: node.__metadata
    };

    return {
        text: nodeText,
        section,
        newOffset: end
    };
}
```

**Points Clés:**
- **Ultra simple:** Accès direct aux propriétés du node
- **Pas de switch/case:** Le node contient déjà toutes les infos
- **Pas de transformation:** Les valeurs sont utilisées telles quelles

#### Gestion des Folders

```typescript
if ($isFolderContentNode(node)) {
    const folderStart = runningOffset;
    const folderChildren = node.getChildren();
    let folderText = '';

    // Traiter chaque CollapsibleBlockNode enfant
    for (const childNode of folderChildren) {
        const result = processCollapsibleBlockNode(childNode, runningOffset);
        if (result) {
            folderText += result.text;
            newSections.push(result.section);  // Ajouter les fichiers
            runningOffset = result.newOffset;
            
            // Newline entre fichiers
            if (childNode !== folderChildren[folderChildren.length - 1]) {
                folderText += '\n';
                runningOffset += 1;
            }
        }
    }

    const folderEnd = runningOffset;

    // Ajouter la section folder (placée AVANT ses enfants dans l'array)
    newSections.unshift({
        range: { start: folderStart, end: folderEnd },
        icon: 'Folder',
        label: node.getFolderName(),
        metadata: node.getFolderPath()
    });

    newText += folderText;
}
```

**Résultat:** Array de sections avec le folder en premier, puis ses fichiers.

---

## 🔄 Reconstruction au Reload

### `src/editor/index.tsx`

Fonction `initializeEditorState()` qui reconstruit les nodes Lexical depuis les données DB.

#### Processus Global

```typescript
function initializeEditorState(editor: LexicalEditor, chat: BaseChat) {
    editor.update(() => {
        const root = $getRoot();
        root.clear();

        // 1. Séparer folders et blocks
        const collapsibleBlocks = chat.collapsible_blocks || [];
        const folders = collapsibleBlocks.filter((s) => s.icon === 'Folder');
        const blocks = collapsibleBlocks.filter((s) => s.icon !== 'Folder');

        // 2. Mapper folders → blocks contenus
        const folderContentMap = new Map<string, CollapsibleBlockSection[]>();
        folders.forEach((folder) => {
            const contained = blocks.filter(
                (s) => s.range.start >= folder.range.start && s.range.end <= folder.range.end
            );
            folderContentMap.set(`${folder.range.start}-${folder.range.end}`, contained);
        });

        // 3. Identifier blocks standalone (pas dans un folder)
        const standaloneBlocks = blocks.filter(
            (s) => !folders.some((folder) => 
                s.range.start >= folder.range.start && s.range.end <= folder.range.end
            )
        );

        // 4. Créer allMetadata (messages + folders + standalone blocks)
        const allMetadata = [
            ...chat.messages.map((m) => ({ kind: 'message', ... })),
            ...folders.map((s) => ({ kind: 'folder', data: s, containedSections: [...] })),
            ...standaloneBlocks.map((s) => ({ kind: 'block', data: s }))
        ].sort((a, b) => a.start - b.start);

        // 5. Parcourir et reconstruire
        allMetadata.forEach((item) => {
            if (item.kind === 'block') {
                const section = item.data;
                const fullContent = chat.text.substring(section.range.start, section.range.end);
                const node = createBlockNodeFromSection(section, fullContent);
                root.append(node);
            } else if (item.kind === 'folder') {
                // Reconstruire le folder avec ses enfants
            }
            // ... autres types (message, texte)
        });
    });
}
```

#### `createBlockNodeFromSection()`

Helper qui reconstruit un `CollapsibleBlockNode` depuis une section DB.

```typescript
const createBlockNodeFromSection = (section: CollapsibleBlockSection, content: string) => {
    // 1. Créer le node (collapsed par défaut)
    const node = $createCollapsibleBlockNode(
        section.icon,
        section.label,
        section.metadata,
        true
    );

    // 2. Split content et wrap dans des ParagraphNodes
    const lines = content.split('\n');
    lines.forEach((line) => {
        const p = $createParagraphNode();
        p.append($createTextNode(line || ''));
        node.append(p);
    });

    return node;
};
```

**Points Clés:**
- Les wrappers (` ```md ... ``` `) sont **déjà inclus** dans le content (extrait depuis chat.text)
- Pas besoin de recréer manuellement les fences

#### Reconstruction de Folders

```typescript
if (item.kind === 'folder') {
    const folderSection = item.data;
    const containedSections = item.containedSections;

    // 1. Créer le FolderContentNode
    const folderNode = $createFolderContentNode(
        folderSection.metadata,  // folder path
        folderSection.label      // folder name
    );

    // 2. Ajouter chaque fichier comme CollapsibleBlockNode
    containedSections.forEach((childSection: CollapsibleBlockSection) => {
        const fullContent = chat.text.substring(childSection.range.start, childSection.range.end);
        const childNode = createBlockNodeFromSection(childSection, fullContent);
        folderNode.append(childNode);
    });

    root.append(folderNode);
}
```

---

## 🔌 Plugins Complémentaires

### Exit Plugin (`src/editor/plugins/collapsible-block-exit-plugin/collapsible-block-exit-plugin.tsx`)

Plugin qui permet de sortir d'un `CollapsibleBlockNode` en pressant Enter à la fin du contenu.

#### Problème

Sans ce plugin, presser Enter à la fin d'un block crée un nouveau `ParagraphNode` **à l'intérieur** du block. L'utilisateur reste coincé.

#### Solution

```typescript
editor.registerCommand(
    INSERT_PARAGRAPH_COMMAND,
    () => {
        const selection = $getSelection();
        if (!$isRangeSelection(selection)) return false;

        // 1. Trouver si on est dans un CollapsibleBlockNode
        let current = selection.anchor.getNode();
        let containerNode = null;
        while (current !== null) {
            const parent = current.getParent();
            if ($isCollapsibleBlockNode(parent)) {
                containerNode = parent;
                break;
            }
            current = parent;
        }

        if (!containerNode) return false;

        // 2. Vérifier qu'on est à la FIN du block
        const lastDescendant = containerNode.getLastDescendant();
        const isAtEnd = 
            selection.anchor.getNode() === lastDescendant &&
            selection.anchor.offset === lastDescendant.getTextContentSize();

        if (isAtEnd) {
            // 3. Créer un nouveau paragraph APRÈS le block
            const newParagraph = $createParagraphNode();
            containerNode.insertAfter(newParagraph);
            newParagraph.selectStart();
            return true;  // Empêcher comportement par défaut
        }

        return false;  // Laisser insérer normalement à l'intérieur
    },
    COMMAND_PRIORITY_HIGH
);
```

**Résultat:** Enter à la fin du block sort de celui-ci, Enter au milieu insère normalement.

---

### Code Highlight Plugin (`src/editor/plugins/markdown-highlight-plugin/code-highlight-plugin.tsx`)

Plugin qui applique le syntax highlighting Prism.js dans les `CollapsibleBlockNode` et `CodeBlockNode`.

#### Adaptation au Nouveau Système

```typescript
editor.registerNodeTransform(ParagraphNode, (node) => {
    const parent = node.getParent();

    // Guard: Uniquement dans CollapsibleBlock ou CodeBlock
    const isCollapsibleBlock = $isCollapsibleBlockNode(parent);
    const isCodeNode = $isCodeBlockNode(parent);

    if (!isCollapsibleBlock && !isCodeNode) return;

    // ✅ Détermination du language
    let language = 'txt';  // Fallback
    
    if (isCollapsibleBlock) {
        language = 'markdown';  // ✅ Toujours Markdown pour les blocks
    } else if (isCodeNode) {
        const rawLang = parent.__language;
        language = EXTENSION_TO_LANG[rawLang] || rawLang || 'txt';
    }

    // Apply Prism highlighting
    const tokens = Prism.tokenize(node.getTextContent(), Prism.languages[language]);
    // ... transformation en CodeHighlightNodes
});
```

**Points Clés:**
- **CollapsibleBlockNode:** Toujours `language = 'markdown'` (pas de `__extension`)
- **CodeBlockNode:** Language déterminé depuis `__language` (code fences manuels)

---

## 🔧 Points d'Extension

### Ajouter un Nouveau Type de Block

Tous les blocks collapsables utilisent le même `CollapsibleBlockNode`. Pour ajouter un nouveau type:

**Exemple: Block "Thinking" pour le reasoning du modèle**

```typescript
// 1. Dans le handler (ou modal)
insertCollapsibleBlock(
    editor,
    'Brain',                          // Icône Lucide
    'Thinking',                       // Label
    'Step-by-step analysis',          // Metadata
    '1. First thought...\n2. Second thought...'  // Content
);
```

**Résultat en DB:**
```json
{
  "collapsible_blocks": [
    {
      "icon": "Brain",
      "label": "Thinking",
      "metadata": "Step-by-step analysis",
      "range": { "start": 0, "end": 100 }
    }
  ]
}
```

**Aucune modification nécessaire dans:**
- ❌ `CollapsibleBlockNode` (déjà générique)
- ❌ `sync-collapsible-blocks-plugin.tsx` (extrait automatiquement)
- ❌ `editor/index.tsx` (reconstruit automatiquement)

**Seule contrainte:** L'icône doit exister dans `lucide-react`.

---

### Ajouter des Actions au Header

Exemple: Bouton "Copy" dans le header.

**Approche:**

1. **Modifier `createCollapsibleHeader()`** pour accepter un prop `actions: React.ReactNode[]`
2. **Render les actions** dans le header:
   ```typescript
   const actionsContainer = document.createElement('div');
   actionsContainer.className = 'flex gap-2';
   actionsContainer.innerHTML = renderToStaticMarkup(
       <>{actions.map((action, i) => <div key={i}>{action}</div>)}</>
   );
   container.appendChild(actionsContainer);
   ```
3. **Passer les actions depuis `createDOM()`:**
   ```typescript
   const { container } = createCollapsibleHeader({
       // ... props existants
       actions: [
           <button onClick={() => copyToClipboard(this.getTextContent())}>
               <Copy size={12} />
           </button>
       ]
   });
   ```

**Attention:** Les event handlers (onClick) doivent être attachés après insertion dans le DOM (pas via `renderToStaticMarkup`).

---

## 📁 Fichiers par Composant

### Types
- `src/types/TCollapsibleBlock.ts` : Interface `CollapsibleBlockSection`

### Nodes Lexical
- `src/editor/nodes/collapsible-block-node.tsx` : Node générique `CollapsibleBlockNode`
- `src/editor/nodes/folder-node.tsx` : Node spécialisé `FolderContentNode`
- `src/editor/nodes/collapsible-block-helpers.tsx` : Helpers UI `createCollapsibleHeader`, `updateCollapsibleHeader`
- `src/editor/nodes/index.ts` : Export de tous les nodes custom

### Utilitaires
- `src/editor/utils/insert-collapsible-block.ts` : Fonction `insertCollapsibleBlock()` + `FENCES_PATTERN`
- `src/editor/utils/icon-mapper.tsx` : Résolution `getIconComponent()`

### Plugins
- `src/editor/plugins/sync-collapsible-blocks-plugin/sync-collapsible-blocks-plugin.tsx` : Synchronisation Editor ↔ DB
- `src/editor/plugins/collapsible-block-exit-plugin/collapsible-block-exit-plugin.tsx` : Gestion Enter pour sortie
- `src/editor/plugins/markdown-highlight-plugin/code-highlight-plugin.tsx` : Syntax highlighting Prism.js
- `src/editor/plugins/plugins.tsx` : Enregistrement des plugins

### Initialization
- `src/editor/index.tsx` : Fonction `initializeEditorState()` + `createBlockNodeFromSection()`

### Database
- `src/types/TChat.ts` : Interface `BaseChat` avec champ `collapsible_blocks: CollapsibleBlockSection[]`

---

## 🎯 Workflow Complet - Exemple End-to-End

### 1. Insertion d'un Block (Commande `/tree`)

```
User execute /tree
    ↓
handleTreeCommand(context)
    ↓
insertCollapsibleBlock(editor, 'GitGraph', 'Tree', '/path/to/project', treeContent)
    ↓
create CollapsibleBlockNode
    __icon = 'GitGraph'
    __label = 'Tree'
    __metadata = '/path/to/project'
    children = [Paragraph(`\`\`\`md /path/to/project`), ...content, Paragraph(`\`\`\``)]
    ↓
Insert in editor via selection.insertNodes()
```

### 2. Synchronisation DB

```
Editor update detected
    ↓
SyncCollapsibleBlocksPlugin triggered
    ↓
processCollapsibleBlockNode(node, offset)
    extract: icon='GitGraph', label='Tree', metadata='/path/to/project', range={start, end}
    ↓
Create CollapsibleBlockSection
    ↓
onCollapsibleBlocksChange([section])
    ↓
Database updated
    {
      "collapsible_blocks": [
        { "icon": "GitGraph", "label": "Tree", "metadata": "/path/to/project", "range": {...} }
      ]
    }
```

### 3. Reload du Chat

```
Load chat from DB
    ↓
initializeEditorState(editor, chat)
    ↓
Parse collapsible_blocks
    ↓
Find section with icon='GitGraph'
    ↓
createBlockNodeFromSection(section, content)
    $createCollapsibleBlockNode('GitGraph', 'Tree', '/path/to/project', true)
    ↓
Populate children from chat.text.substring(range.start, range.end)
    ↓
Node reconstructed identically
    ↓
getIcon() → getIconComponent('GitGraph') → <GitGraph />
    ↓
Rendered in editor with GitGraph icon visible
```

---

## 🐛 Debugging

### Vérifier la DB

Après insertion d'un block, inspecter le JSON du chat:

```json
{
  "collapsible_blocks": [
    {
      "icon": "Globe",  // ✅ Doit être le nom Lucide exact
      "label": "crawl",
      "metadata": "https://example.com",
      "range": { "start": 0, "end": 1000 }
    }
  ]
}
```

**Si `icon` est incorrect:**
- Vérifier `insertCollapsibleBlock()` 3ème paramètre
- Vérifier `processCollapsibleBlockNode()` dans le plugin de sync (ligne `icon: node.__icon`)

### Vérifier le Node au Reload

Ajouter un log dans `createBlockNodeFromSection()`:

```typescript
console.log('[Reload] Creating node:', {
    icon: section.icon,
    label: section.label,
    metadata: section.metadata
});
```

Doit afficher les bonnes valeurs. Si `icon` est undefined, le problème est dans la reconstruction.

### Vérifier le Rendering

Inspecter le DOM:

```html
<div class="collapsible-node">
  <div class="chevron-wrapper">...</div>
  <div class="collapsed-placeholder">
    <span>[ICON SVG]</span>  <!-- Doit contenir le bon SVG -->
    <span>crawl: https://...</span>
  </div>
</div>
```

Si l'icône est incorrecte, ajouter un log dans `getIconComponent()`:

```typescript
console.log('[Icon Mapper] Resolving:', iconName, '→', IconComponent);
```