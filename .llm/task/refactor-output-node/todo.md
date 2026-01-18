# TODO.md - Nettoyage Post-Refactor CollapsibleBlock

## 🔴 Phase 1 : Nettoyage des Fichiers Deprecated

### 1.1 - Nettoyer `tree-option.tsx`

**Fichier :** `src/editor/plugins/slash-command-plugin/options/tree-option.tsx`

**Problème :** Utilise encore `insertSlashCommandOutput` depuis `insert-output.ts` (deprecated)

**Actions :**
- [ ] Remplacer l'import `insertSlashCommandOutput` par `insertCollapsibleBlock`
- [ ] Supprimer l'import de `insert-output.ts`
- [ ] Adapter l'appel de fonction au nouveau format :
  ```typescript
  // ❌ Ancien
  insertSlashCommandOutput(editor, 'tree', worktree, treeContent);
  
  // ✅ Nouveau
  insertCollapsibleBlock(editor, icon, 'Tree', worktree, treeContent);
  ```

---

### 1.2 - Adapter `code-highlight-plugin.tsx`

**Fichier :** `src/editor/plugins/markdown-highlight-plugin/code-highlight-plugin.tsx`

**Problème :** Importe et utilise `$isSlashCommandOutputNode` (n'existe plus)

**Actions :**
- [ ] Remplacer l'import :
  ```typescript
  // ❌ Ancien
  import { $isSlashCommandOutputNode } from '@/editor/nodes/slash-command-output-node';
  
  // ✅ Nouveau
  import { $isCollapsibleBlockNode } from '@/editor/nodes/collapsible-block-node';
  ```

- [ ] Adapter la logique de détection du parent (ligne ~40-45) :
  ```typescript
  // Remplacer
  const isSlashNode = $isSlashCommandOutputNode(parent);
  
  // Par
  const isCollapsibleBlock = $isCollapsibleBlockNode(parent);
  ```

- [ ] Adapter la condition de guard :
  ```typescript
  if (!isCollapsibleBlock && !isCodeNode) return;
  ```

- [ ] Adapter la détermination du language :
  ```typescript
  if (isCollapsibleBlock) {
      language = 'markdown';  // Toujours Markdown pour les blocks
  } else if (isCodeNode) {
      // Logique existante pour CodeBlockNode
  }
  ```

---

### 1.3 - Supprimer Définitivement `slash-command-output-node.tsx`

**Fichier :** `src/editor/nodes/slash-command-output-node.tsx`

**Actions :**
- [ ] Vérifier qu'aucun fichier ne l'importe (recherche globale : `grep -r "slash-command-output-node" src/`)
- [ ] Supprimer le fichier : `rm src/editor/nodes/slash-command-output-node.tsx`

---

## 🔧 Phase 2 : Correction du Format `/file`

### 2.1 - Problème Actuel

**Format généré actuellement :**
```
📄 app.tsx: /Users/eddie/.../worktree/src/app.tsx
```

**Format attendu :**
```
📄 app.tsx: src/app.tsx
```

**Explication :** 
- Label = nom du fichier seul (sans path)
- Metadata = path **relatif** au worktree (pas path absolu)

---

### 2.2 - Adapter `file-option.tsx` - Fonction `handleFileSelect`

**Fichier :** `src/editor/plugins/slash-command-plugin/options/file-option.tsx`

**Localisation :** Ligne ~130-145 (fonction `handleFileSelect`)

**Actions :**

- [ ] **Ajouter validation du worktree :**
  ```typescript
  const handleFileSelect = useCallback(async (item: FileTreeItem) => {
      // ✅ Ajouter cette validation (comme dans tree-handler.ts)
      if (!worktree || worktree.trim() === '' || worktree === '/no/worktree/selected') {
          toast.error('No worktree defined. Please set a worktree in settings.');
          return;
      }
      
      setIsLoading(true);
      // ... reste du code
  }, [editor, icon, onClose, worktree]);  // ← Ajouter worktree dans les deps
  ```

- [ ] **Calculer le path relatif :**
  ```typescript
  if (item.type === 'file') {
      const file = await window.electronAPI.system.readFileContent(item.path);
      
      // Extraire le nom du fichier pour le label
      const fileName = item.path.split('/').pop() || 'unknown';
      
      // Calculer le path relatif au worktree pour metadata
      const relativePath = item.path.replace(worktree, '').replace(/^\//, '');
      
      insertCollapsibleBlock(
          editor,
          icon,           // "File"
          fileName,       // "app.tsx"
          relativePath,   // "src/app.tsx" (relatif au worktree)
          file.content
      );
  }
  ```

- [ ] **Importer `toast` :** `import { toast } from 'sonner';`

- [ ] **Récupérer `worktree` depuis le context :**
  ```typescript
  // Dans FilePickerModal props
  interface FilePickerModalProps {
      editor: LexicalEditor;
      fileTree: FileTreeItem[];
      icon: string;
      worktree: string | undefined;  // ✅ Ajouter
      onClose: () => void;
  }
  ```

---

### 2.3 - Adapter `file-option.tsx` - Fonction `insertFolderNode`

**Localisation :** Ligne ~45-75 (fonction `insertFolderNode`)

**Actions :**

- [ ] **Ajouter validation du worktree :**
  ```typescript
  async function insertFolderNode(
      editor: LexicalEditor,
      folderPath: string,
      folderName: string,
      files: FileTreeItem[],
      icon: string,
      worktree: string  // ✅ Ajouter paramètre
  ) {
      // ✅ Ajouter validation
      if (!worktree || worktree.trim() === '' || worktree === '/no/worktree/selected') {
          toast.error('No worktree defined. Please set a worktree in settings.');
          return;
      }
      
      // ... reste du code
  }
  ```

- [ ] **Calculer le path relatif pour chaque fichier :**
  ```typescript
  fileContents.forEach((file) => {
      const fileName = file.path.split('/').pop() || 'unknown';
      const relativePath = file.path.replace(worktree, '').replace(/^\//, '');
      
      const fileNode = $createCollapsibleBlockNode(
          icon,
          fileName,
          relativePath,  // ✅ Path relatif au lieu du path absolu
          true
      );
      
      // ... reste du code (wrapper + content)
  });
  ```

- [ ] **Mettre à jour l'appel dans `handleFileSelect` :**
  ```typescript
  else if (item.type === 'folder') {
      const files = collectFilesFromFolder(item);
      if (files.length > 0) {
          await insertFolderNode(editor, item.path, item.name, files, icon, worktree);  // ✅ Passer worktree
      }
  }
  ```

---

### 2.4 - Passer `worktree` à `FilePickerModal`

**Fichier :** `src/editor/plugins/slash-command-plugin/handlers/file-handler.ts`

**Localisation :** Ligne ~20-25

**Actions :**

- [ ] **Passer `worktree` dans `setShowFilePicker` :**
  
  Le context passé à `handleFileCommand` contient déjà `worktree`, il faut juste le passer à la modal.

- [ ] **Vérifier que `worktree` est bien dans `FileCommandContext` :** (normalement oui, depuis `types.ts`)

---

### 2.5 - Mettre à Jour l'Appel dans `slash-command-plugin.tsx`

**Fichier :** `src/editor/plugins/slash-command-plugin/slash-command-plugin.tsx`

**Localisation :** Ligne ~200 (render de FilePickerModal)

**Actions :**

- [ ] **Ajouter prop `worktree` à FilePickerModal :**
  ```typescript
  {showFilePicker && (
      <FilePickerModal 
          editor={editor} 
          fileTree={fileTree} 
          icon={fileCommandIcon}
          worktree={worktree}  // ✅ Ajouter
          onClose={() => setShowFilePicker(false)} 
      />
  )}
  ```

---

## 📝 Phase 3 : Documentation (Tout à la Fin)

**Fichier :** `.llm/docs/COMMANDS.md`

**Actions :**
- [ ] Remplacer toutes les références `SlashCommandOutputNode` → `CollapsibleBlockNode`
- [ ] Remplacer toutes les références `slash_command_output_sections` → `collapsible_blocks`
- [ ] Documenter le nouveau format des labels (fichiers avec path relatif)
- [ ] Mettre à jour les exemples de code

---

## ✅ Checklist Finale

- [ ] Phase 1.1 : Nettoyer tree-option.tsx
- [ ] Phase 1.2 : Adapter code-highlight-plugin.tsx
- [ ] Phase 1.3 : Supprimer slash-command-output-node.tsx
- [ ] Phase 2.1 : Validation worktree dans handleFileSelect
- [ ] Phase 2.2 : Path relatif dans handleFileSelect
- [ ] Phase 2.3 : Path relatif dans insertFolderNode
- [ ] Phase 2.4 : Passer worktree à FilePickerModal
- [ ] Phase 2.5 : Props dans slash-command-plugin.tsx
- [ ] Phase 3 : Documentation finale