## 📋 DOCUMENTATION COMPLÈTE DU PROBLÈME : Icônes Perdues au Rechargement

---

## 🎯 Résumé du Problème

Les icônes des `SlashCommandOutputNode` s'affichent correctement lors de l'exécution d'une commande, mais **disparaissent après un rechargement de page** (Cmd+R / F5). Tous les nodes affichent l'icône "File" par défaut au lieu de leurs icônes spécifiques (Globe, GitGraph, etc.).

**Cause racine identifiée** : Les icônes ne sont pas correctement sauvegardées dans la base de données lors de la sérialisation des `slash_command_output_sections`.

---

## 📊 Contexte du Système

### Architecture des Slash Commands

Le système utilise deux types de commandes :
- **Core Commands** : Commandes built-in (`file`, `tree`) définies dans le code
- **Custom Commands** : Commandes utilisateur (ex: `crawl`) chargées depuis le dossier `commands/`

### Flux d'une Commande

```
1. Registry (commands-registry.ts)
   └─> { name: 'crawl', icon: 'Globe', ... }

2. Plugin (slash-command-plugin.tsx)
   └─> Passe icon: 'Globe' au handler

3. Handler / Modal
   └─> Appelle insertSlashCommandOutput(..., icon: 'Globe')

4. Node Creation (slash-command-output-node.tsx)
   └─> Constructor: this.__icon = 'Globe'
   └─> createDOM() utilise getIcon() qui retourne <Globe />

5. DB Serialization (❌ PROBLÈME ICI)
   └─> Sauvegarde { icon: 'crawl', ... } au lieu de { icon: 'Globe', ... }

6. Reload / Deserialization
   └─> Charge { icon: 'crawl' }
   └─> icon-mapper ne trouve pas 'crawl' dans Lucide
   └─> Fallback sur <File />
```

---

## ✅ Ce Qui Fonctionne

### Lors de l'Exécution Initiale

Quand on exécute `/crawl` ou `/tree`, tout fonctionne parfaitement :

**Console Logs (preuve que ça fonctionne) :**
```javascript
[SlashCommandPlugin] Selected command: { 
  name: 'crawl', 
  icon: 'Globe',  // ✅ Icône correcte dans le registry
  ...
}

[insert-output] Creating node with: { 
  type: 'crawl', 
  icon: 'Globe'  // ✅ Icône correctement passée
}

[SlashCommandOutputNode] Constructor: { 
  __icon: 'Globe'  // ✅ Icône stockée dans le node
}

[icon-mapper] Requested icon: Globe
[icon-mapper] IconComponent lookup result: found  // ✅ Trouvée dans Lucide
// Résultat : Affiche <Globe /> correctement
```

**Résultat visuel** : L'icône Globe s'affiche correctement dans l'éditeur.

---

## ❌ Ce Qui Ne Fonctionne Pas

### Après Rechargement de la Page

Quand on recharge (Cmd+R), l'icône devient "File" pour toutes les commandes.

**Données en Base de Données** :
```json
{
  "slash_command_output_sections": [
    {
      "range": { "start": 0, "end": 42439 },
      "icon": "crawl",  // ❌ ERREUR : type au lieu de l'icône Lucide
      "label": "crawl: https://letter-staging.up.railway.app/",
      "type": "crawl",
      "metadata": { "value": "https://letter-staging.up.railway.app/" }
    }
  ]
}
```

**Valeur attendue** :
```json
{
  "icon": "Globe",  // ✅ Nom du composant Lucide
  "type": "crawl",
  ...
}
```

**Lors du rechargement** :
1. Le chat est chargé depuis la DB
2. Les nodes sont recréés avec `icon: "crawl"`
3. `icon-mapper.tsx` cherche un composant Lucide nommé "crawl"
4. Aucun composant "crawl" n'existe dans Lucide
5. Fallback sur l'icône "File"

---

## 🔍 Analyse Technique Détaillée

### État des Nodes Lexical

Le `SlashCommandOutputNode` a ces propriétés :
```typescript
class SlashCommandOutputNode extends ElementNode {
  __outputType: string;  // Ex: 'crawl', 'tree', 'file'
  __metadata: string;    // Ex: 'https://...', '/path/...'
  __extension: string;   // Ex: 'txt', 'ts', 'md'
  __collapsed: boolean;
  __icon?: string;       // Ex: 'Globe', 'GitGraph', 'File'
}
```

**Important** :
- `__outputType` = identifiant technique ('crawl', 'tree')
- `__icon` = nom du composant Lucide ('Globe', 'GitGraph')

### Sérialisation JSON du Node (Correct)

La méthode `exportJSON()` du node est correcte :
```typescript
exportJSON(): SerializedSlashCommandOutputNode {
  return {
    ...super.exportJSON(),
    outputType: this.__outputType,  // 'crawl'
    metadata: this.__metadata,
    extension: this.__extension,
    collapsed: this.__collapsed,
    icon: this.__icon,  // ✅ 'Globe' - Correctement exporté
    type: 'slash-command-output',
    version: 1
  };
}
```

### Désérialisation JSON du Node (Correct)

La méthode `importJSON()` est également correcte :
```typescript
static importJSON(serializedNode: SerializedSlashCommandOutputNode): SlashCommandOutputNode {
  return $createSlashCommandOutputNode(
    serializedNode.outputType,
    serializedNode.metadata,
    serializedNode.extension,
    serializedNode.collapsed,
    serializedNode.icon  // ✅ Utilise l'icône du JSON
  );
}
```

### Le Problème : Extraction des Sections pour la DB

**Quelque part dans le codebase**, il existe une fonction qui :
1. Parse l'éditeur Lexical
2. Extrait les `SlashCommandOutputNode`
3. Crée les objets `slash_command_output_sections`
4. Les sauvegarde dans la DB

**Cette fonction utilise probablement** :
```typescript
// ❌ Code actuel (hypothèse)
const sections = nodes.map(node => ({
  range: { ... },
  icon: node.__outputType,  // ❌ ERREUR : utilise le type
  label: node.getLabel(),
  type: node.__outputType,
  metadata: { value: node.__metadata }
}));
```

**Elle devrait utiliser** :
```typescript
// ✅ Code correct
const sections = nodes.map(node => ({
  range: { ... },
  icon: node.__icon || 'File',  // ✅ Utilise l'icône réelle
  label: node.getLabel(),
  type: node.__outputType,
  metadata: { value: node.__metadata }
}));
```

---

## 🔎 Où Chercher le Code Responsable

### Fichiers Probables

Le code qui crée les `slash_command_output_sections` se trouve probablement dans :

1. **Providers / Hooks**
   - `src/editor/providers/chat-editor-context.tsx`
   - `src/hooks/use-chat-sync.ts`
   - `src/hooks/use-editor-sync.ts`

2. **Utils de Parsing**
   - `src/editor/utils/parse-sections.ts`
   - `src/editor/utils/extract-sections.ts`
   - `src/editor/utils/serialize-editor.ts`

3. **Database Handlers**
   - `src/ipc/handlers/database.ts` (fonction `updateChat`)

### Mots-clés à Rechercher

Dans ton éditeur de code, cherche :
- `slash_command_output_sections`
- `SlashCommandOutputSection` (le type TypeScript)
- `$isSlashCommandOutputNode(node)` (fonction de detection des nodes)
- `node.__outputType` (accès à la propriété)
- `.getLabel()` (méthode appelée sur les nodes)

### Pattern Typique du Code Bugué

```typescript
// Fonction qui parse probablement mal
function extractSections(editor: LexicalEditor): SlashCommandOutputSection[] {
  const sections: SlashCommandOutputSection[] = [];
  
  editor.getEditorState().read(() => {
    const nodes = $getRoot().getAllTextNodes();
    // ... parcours des nodes ...
    
    if ($isSlashCommandOutputNode(node)) {
      sections.push({
        range: { start: ..., end: ... },
        icon: node.__outputType,  // ❌ ICI LE BUG
        label: node.getLabel(),
        type: node.__outputType,
        metadata: { value: node.__metadata }
      });
    }
  });
  
  return sections;
}
```

---

## 🎯 Solution Attendue

Une fois le fichier trouvé, le fix sera simple :

```diff
  sections.push({
    range: { start: ..., end: ... },
-   icon: node.__outputType,
+   icon: node.__icon || 'File',
    label: node.getLabel(),
    type: node.__outputType,
    metadata: { value: node.__metadata }
  });
```
