### ✅ **Phase 1 : Refactoring Complet du Système de Blocks Collapsables**

-   **Architecture & Concept :**
    -   **Migration SlashCommandOutputNode → CollapsibleBlockNode :** Refonte complète du système de nodes pour remplacer le couplage fort aux "slash commands" par un système générique de blocks collapsables réutilisable pour n'importe quel type de contenu (outputs de commandes, reasoning IA, tool calls, annotations utilisateur).
    -   **Simplification des propriétés :** Suppression de `__outputType` et `__extension` au profit d'un modèle plus simple avec uniquement `__icon`, `__label`, `__metadata`, `__collapsed`. Plus de logique conditionnelle basée sur le type.
    -   **Format standardisé :** Tous les blocks suivent désormais le format unifié `"ICON LABEL: METADATA"` avec wrapping Markdown systématique en `\`\`\`md METADATA`.

-   **Nouveaux Nodes Lexical :**
    -   **[`collapsible-block-node.tsx`] :** Création du node générique `CollapsibleBlockNode` avec 4 propriétés simples. Utilise les helpers existants `createCollapsibleHeader` et `updateCollapsibleHeader` pour la cohérence visuelle. Méthodes `getIcon()`, `getLabel()`, `getMetadata()` sont de simples accesseurs sans logique métier. Serialization complète pour persistence DB via `exportJSON()` / `importJSON()`.
    -   **[`nodes/index.ts`] :** Enregistrement du `CollapsibleBlockNode` dans le système Lexical. Suppression ultérieure de `SlashCommandOutputNode` après migration complète.

-   **Utilitaires d'Insertion :**
    -   **[`insert-collapsible-block.ts`] :** Fonction générique `insertCollapsibleBlock(editor, icon, label, metadata, content)` qui remplace `insertSlashCommandOutput()`. Génère automatiquement la structure avec fence Markdown (`\`\`\`md METADATA`), split du content en ParagraphNodes, et insertion d'un paragraph vide final pour permettre la continuation de saisie.
    -   **Export de `FENCES_PATTERN` :** Constante réutilisable pour garantir la cohérence des wrappers Markdown dans tout le système.

-   **Adaptation des Handlers de Commandes :**
    -   **[`file-option.tsx`] :** Remplacement de `insertSlashCommandOutput` par `insertCollapsibleBlock` dans `handleFileSelect`. Simplification de `insertFolderNode` en utilisant `$createCollapsibleBlockNode` avec extraction du nom de fichier depuis le path (`path.split('/').pop()`). Format unifié : `"File app.tsx: /src/app.tsx"`.
    -   **[`tree-handler.ts`] :** Appel simplifié avec label fixe `"Tree"` et metadata = path du worktree. Suppression des paramètres `outputType` et `extension` devenus inutiles.
    -   **[`command-execution-modal.tsx`] :** Adaptation pour custom commands avec utilisation du premier input comme metadata d'affichage. Format résultant : `"Globe crawl: https://example.com"` (icon depuis manifest + command name + metadata).

-   **Types & Contrats :**
    -   **[`TCollapsibleBlock.ts`] :** Création de l'interface `CollapsibleBlockSection` avec 4 champs (`range`, `icon`, `label`, `metadata`). Suppression du champ `type` et du `metadata` structuré complexe (plus de `{ filePath, extension }` ou `{ rootPath }`). Simple string pour metadata.
    -   **[`TChat.ts`] :** Renommage du champ `slash_command_output_sections: SlashCommandOutputSection[]` en `collapsible_blocks: CollapsibleBlockSection[]`. Mise à jour de l'import pour utiliser le nouveau type.

-   **Context Provider :**
    -   **[`chat-editor-provider.tsx`] :** Renommage complet de l'interface `MessageContextType` : `slashCommandSections` → `collapsibleBlocks`, `onSlashCommandSectionsChange` → `onCollapsibleBlocksChange`. Mise à jour du provider value pour utiliser `chat.collapsible_blocks || []` (gestion du cas undefined pour nouveaux chats). Props du composant renommées pour cohérence.

-   **Plugins de Synchronisation :**
    -   **[`sync-collapsible-blocks-plugin.tsx`] :** Nouveau plugin remplaçant `sync-slash-commands-plugin.tsx`. Fonction `processCollapsibleBlockNode()` ultra-simplifiée avec extraction directe des propriétés du node sans logique conditionnelle. Gestion des folders (identifiés par `icon === 'Folder'`) contenant des CollapsibleBlockNodes. Synchronisation temps réel avec DB via callbacks `onCollapsibleBlocksChange`, `onChatUpdate`, `onMessagesChange`. Skip des updates pendant streaming pour performance.
    -   **[`collapsible-block-exit-plugin.tsx`] :** Plugin permettant de sortir d'un CollapsibleBlockNode en pressant Enter à la fin du contenu. Détection via `$isCollapsibleBlockNode(parent)` et création d'un nouveau paragraph après le block pour continuer la saisie normale.
    -   **[`plugins.tsx`] :** Enregistrement des deux nouveaux plugins en remplacement des anciens.

-   **Reconstruction & Hydration :**
    -   **[`editor/index.tsx`] :** Refonte complète de `initializeEditorState()` pour reconstruire les CollapsibleBlockNodes depuis la DB. Identification des folders par `icon === 'Folder'` au lieu de `type === 'folder'`. Fonction `createBlockNodeFromSection()` simplifiée avec création directe via `$createCollapsibleBlockNode(section.icon, section.label, section.metadata, true)`. Gestion du cas `chat.collapsible_blocks` undefined avec fallback sur tableau vide. Mise à jour de `EditorProps` avec renommage de `onSlashCommandSectionsChange` → `onCollapsibleBlocksChange`. Type guard mis à jour (`collapsible-block` au lieu de `slash-command-output`).

-   **Nettoyage & Migration :**
    -   **[`chat.tsx`] :** Adaptation du composant parent pour utiliser les nouveaux types. Import de `CollapsibleBlockSection`, renommage de `handleSlashCommandSectionsChange` → `handleCollapsibleBlocksChange`, utilisation de `chat.collapsible_blocks` au lieu de `chat.slash_command_output_sections`.
    -   **[`nodes/index.ts`] :** Suppression de l'import et de l'enregistrement de `SlashCommandOutputNode` devenu obsolète.
    -   **Suppression de 5 fichiers obsolètes :**
        -   `editor/nodes/slash-command-output-node.tsx`
        -   `editor/utils/insert-output.ts`
        -   `types/TSlashCommand.ts`
        -   `editor/plugins/slash-command-plugin/slash-output-node-exit-plugin.tsx`
        -   `editor/plugins/sync-slash-sections-plugin/sync-slash-commands-plugin.tsx`

-   **Fixes & Edge Cases :**
    -   **Gestion des nouveaux chats :** Ajout de fallback `chat.collapsible_blocks || []` dans `initializeEditorState()` pour éviter l'erreur `Cannot read properties of undefined (reading 'filter')` lors de la création d'un draft ou d'un nouveau chat.
    -   **Gestion du context undefined :** Ajout de fallback dans le provider (`chat.collapsible_blocks || []`) pour garantir que tous les consumers du context reçoivent toujours un tableau (même vide), évitant l'erreur `Cannot read properties of undefined (reading 'length')` dans le plugin de sync.

-   **Résultat Final :**
    -   **Système unifié et générique :** Le `CollapsibleBlockNode` peut maintenant être utilisé pour n'importe quel type de contenu collapsable, pas seulement les slash commands.
    -   **Format cohérent :** Tous les blocks suivent le même format visuel `"ICON LABEL: METADATA"` avec Markdown wrapping systématique.
    -   **Code simplifié :** Suppression de ~300 lignes de logique conditionnelle et de code dupliqué.
    -   **Extensibilité :** Facilite l'ajout futur de nouveaux types de blocks (thinking, tool calls, annotations) sans modifier le système existant.

### ✅ **Phase 2 : Nettoyage Post-Refactor et Uniformisation du Format `/file`**

-   **Nettoyage Complet des Fichiers Deprecated :**
    -   **Suppression de 5 fichiers obsolètes :** Suite au refactor de la Phase 1, suppression définitive des fichiers liés à l'ancien système `SlashCommandOutputNode` qui n'avaient pas été nettoyés :
        -   **[`slash-command-output-node.tsx`]** : Ancien node Lexical remplacé par `CollapsibleBlockNode`. Contenait toute la logique conditionnelle basée sur `__outputType` et `__extension`.
        -   **[`insert-output.ts`]** : Ancienne fonction d'insertion `insertSlashCommandOutput()` avec logique spécifique aux slash commands, remplacée par `insertCollapsibleBlock()`.
        -   **[`TSlashCommand.ts`]** : Ancien type `SlashCommandOutputSection` avec structure complexe (`type`, `metadata` structuré), remplacé par `CollapsibleBlockSection` simplifié.
        -   **[`slash-output-node-exit-plugin.tsx`]** : Plugin pour gérer la sortie du `SlashCommandOutputNode` avec Enter, remplacé par `collapsible-block-exit-plugin.tsx`.
        -   **[`sync-slash-commands-plugin.tsx`]** : Plugin de synchronisation pour l'ancien système avec fonction `processOutputNode()` complexe, remplacé par `sync-collapsible-blocks-plugin.tsx`.

    -   **Renommage et nettoyage de `slash-node-output-node-ui.tsx` → `collapsible-block-helpers.tsx` :** Le fichier helper pour créer les headers collapsibles était mal nommé (référence aux "slash nodes") et contenait des classes CSS deprecated (`slash-command-node`). Renommé en `collapsible-block-helpers.tsx` pour refléter son usage générique par `CollapsibleBlockNode` et `FolderContentNode`. Suppression de la classe CSS `slash-command-node` dans `createCollapsibleHeader()` (ligne 25). Mise à jour de la documentation (ligne 14) pour supprimer les références aux "Slash Commands". Les imports dans `collapsible-block-node.tsx` et `folder-node.tsx` doivent pointer vers ce nouveau fichier.

-   **Correction des Imports Deprecated :**
    -   **[`code-block-fence-plugin.tsx`] :** Import de `FENCES_PATTERN` corrigé. Avant : importé depuis `@/editor/utils/insert-output` (fichier supprimé). Après : importé depuis `@/editor/utils/insert-collapsible-block` (ligne 5). Aucun autre changement nécessaire dans ce plugin.

    -   **[`code-highlight-plugin.tsx`] :** Migration complète vers le nouveau système de nodes. Import de `$isSlashCommandOutputNode` remplacé par `$isCollapsibleBlockNode` (ligne 20). Variable `isSlashNode` renommée en `isCollapsibleBlock` (ligne 49) pour clarté. Guard condition mise à jour (ligne 52) : `if (!isCollapsibleBlock && !isCodeNode) return;`. Logique de détermination du language simplifiée (lignes 64-73) : les `CollapsibleBlockNode` utilisent **toujours** le language `'markdown'` (pas de `__extension`), tandis que les `CodeBlockNode` conservent leur logique avec `EXTENSION_TO_LANG`. Commentaire JSDoc mis à jour (ligne 37).

    -   **[`tree-option.tsx`] :** Migration vers `insertCollapsibleBlock()`. Import de `insertSlashCommandOutput` remplacé par `insertCollapsibleBlock` (ligne 1). Ajout du paramètre `icon: string` dans la signature de `slashTreeOption()` (ligne 10). Validation renforcée du worktree (lignes 16-19) avec check pour `undefined`, chaîne vide, et sentinel value `/no/worktree/selected`. Appel à `insertCollapsibleBlock()` avec le nouveau format (lignes 24-31) : `icon` depuis le registry, label fixe `'Tree'`, `worktree` comme metadata, `treeContent` comme contenu. Gestion d'erreur améliorée (lignes 32-42) avec messages spécifiques selon le type d'erreur (ENOENT, EACCES, autres).

-   **Uniformisation du Format `/file` - Paths Relatifs au Worktree :**
    -   **Problème identifié :** Le format des fichiers insérés affichait le path absolu complet (`/Users/eddie/.../worktree/src/app.tsx`), ce qui était incohérent avec les autres commandes (`Tree`, `crawl`) et exposait des détails système inutiles. De plus, le label était le nom du fichier seul (`app.tsx`) au lieu d'un label fixe comme pour les autres commandes.

    -   **Objectif :** Format unifié `"ICON LABEL: METADATA"` où :
        -   Icon = `"File"` (icône Lucide)
        -   Label = `"File"` (fixe, comme `"Tree"` pour tree command)
        -   Metadata = path relatif au worktree (ex: `"src/app.tsx"`)

    -   **[`file-option.tsx`] - Fonction `handleFileSelect` :** 
        -   **Ligne 156-160 :** Ajout de validation stricte du worktree avec toast d'erreur si absent, vide, ou égal à `/no/worktree/selected`.
        -   **Ligne 166 :** Calcul du path relatif avec `item.path.replace(worktree, '').replace(/^\//, '')` pour supprimer le préfixe du worktree et le slash initial.
        -   **Lignes 169-172 :** Appel à `insertCollapsibleBlock()` avec nouveau format : `icon` = `"File"`, `label` = `"File"` (fixe), `metadata` = `relativePath` (ex: `"src/app.tsx"`), content du fichier. Suppression des paramètres `fenceInfo` et `extension` qui n'existent plus.
        -   **Ligne 11 :** Import de `toast` depuis `sonner` pour afficher les erreurs de validation.

    -   **[`file-option.tsx`] - Fonction `insertFolderNode` :**
        -   **Ligne 61-65 :** Ajout de validation du worktree identique à `handleFileSelect`.
        -   **Ligne 58 :** Ajout du paramètre `worktree: string` dans la signature de la fonction.
        -   **Ligne 90 :** Calcul du path relatif pour chaque fichier avec `file.path.replace(worktree, '').replace(/^\//, '')`.
        -   **Lignes 92-96 :** Création du `CollapsibleBlockNode` avec `$createCollapsibleBlockNode()` au lieu de `$createSlashCommandOutputNode()`. Label fixe `'File'`, metadata = `relativePath`.
        -   **Ligne 99 :** Le wrapper fence utilise aussi le path relatif (`${FENCES_PATTERN}md ${relativePath}`).
        -   **Ligne 182 :** Mise à jour de l'appel dans `handleFileSelect` pour passer `worktree` en paramètre.

    -   **[`file-option.tsx`] - Props de `FilePickerModal` :**
        -   **Ligne 131 :** Ajout de `worktree: string | undefined` dans l'interface `FilePickerModalProps`.
        -   **Ligne 137 :** Ajout de `worktree` dans les props destructurées du composant.
        -   **Ligne 189 :** Ajout de `worktree` dans les dépendances du `useCallback` de `handleFileSelect`.

    -   **[`slash-command-plugin.tsx`] :** 
        -   **Ligne 221 :** Ajout de la prop `worktree={worktree}` lors du render de `FilePickerModal`. Le `worktree` est déjà disponible via `useChatEditor()` (ligne 29), il suffit de le passer en prop pour permettre le calcul des paths relatifs.

-   **Résultat Final :**
    -   **Système complètement nettoyé :** Plus aucune trace de `SlashCommandOutputNode`, `insertSlashCommandOutput`, ou `SlashCommandOutputSection`. Tous les fichiers deprecated supprimés ou migrés.
    
    -   **Format unifié pour tous les blocks collapsables :**
        ```
        📄 File: src/app.tsx
        📄 File: src/components/Button.tsx
        🌳 Tree: /path/to/project
        🌐 crawl: https://example.com
        ```
        Tous suivent le pattern **ICON LABEL: METADATA** sans logique conditionnelle.

    -   **Paths relatifs au worktree :** Les fichiers insérés via `/file` affichent maintenant des paths relatifs au worktree (ex: `src/app.tsx` au lieu de `/Users/.../worktree/src/app.tsx`), ce qui est plus lisible et cohérent avec les autres commandes.

    -   **Validation renforcée :** Tous les handlers de commandes (`file`, `tree`) valident maintenant le worktree et affichent des toasts d'erreur explicites si absent ou invalide.

    -   **Code simplifié et maintenable :** Suppression complète de toute logique conditionnelle basée sur `outputType` ou `extension`. Le système est maintenant générique et extensible pour n'importe quel type de contenu collapsable (thinking, tool calls, annotations, etc.).