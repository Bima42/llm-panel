# Définition : Gestion des Exclusions de Fichiers (Unified Modal)

## 1. Contexte et Objectifs

### La Problématique
Nous devons permettre l'exclusion de fichiers (ex: `node_modules`, `.git`) à deux niveaux : **Global** (valeurs par défaut) et **Chat** (spécifique au contexte courant). L'interface actuelle (simple textarea) est insuffisante et l'édition au niveau du chat est inexistante.

### La Solution : Modale Unifiée
L'approche retenue est d'utiliser une **Modale (Dialog) unique** pour l'édition, quel que soit le contexte.
1.  **Dans les Settings** : On affiche une visualisation "read-only" (résumé) des exclusions. Au clic, la modale s'ouvre pour éditer les globaux. pré-remplie avec les exclusions global.
2.  **Dans le Chat** : Le bouton de la navbar ouvre cette même modale, pré-remplie avec les exclusions du chat courant.

### Objectifs
*   **Uniformité** : Une seule expérience d'édition (Ajout/Suppression de patterns).
*   **Ergonomie** : Une visualisation propre dans les settings (style "Click to edit" comme l'API Key).
*   **Guidance** : Aider l'utilisateur avec la syntaxe des patterns (Glob) directement dans la modale.

---

## 2. Spécifications Fonctionnelles

### A. Composant Partagé : `FileExclusionDialog`
Ce sera le cœur de la fonctionnalité. Une modale basée sur `Dialog` (shadcn/ui) qui gère une liste de chaînes de caractères.

*   **Props** :
    *   `isOpen`: boolean
    *   `onClose`: () => void
    *   `initialPatterns`: string[]
    *   `onSave`: (patterns: string[]) => Promise<void>
    *   `title`: string (ex: "Global Exclusions" ou "Chat Exclusions")
    *   `description`: string
*   **Contenu Interne** :
    *   **Zone d'ajout** : Input text + Bouton "Add" (support de la touche Entrée).
    *   **Liste des exclusions** : Liste scrollable des patterns actuels avec un bouton "Supprimer" (icône poubelle/croix) pour chacun.
    *   **Guide Syntaxique** : Un encart (Alert/Info) expliquant les wildcards (`*`, `**`, `/`).
*   **Comportement de Sauvegarde** :
    *   Les modifications sont locales à la modale tant qu'elle est ouverte.
    *   Au clic sur "Save" (ou "Done"), on appelle `onSave` avec la nouvelle liste et on ferme.

### B. Intégration Settings (`SettingsPage`)
Remplacement de la `Textarea` actuelle par un composant visuel interactif inspiré de `OpenRouterApiKeyManager`.

*   **Affichage** : Une "Box" (Input stylisé en read-only ou Card) qui affiche les patterns sous forme de tags (ex: `node_modules`, `.git`, `+ 3 others`...).
*   **Interaction** :
    *   **Hover** : Change de background pour indiquer l'interactivité.
    *   **Tooltip** : "Click to edit global exclusions".
    *   **Click** : Ouvre le `FileExclusionDialog` avec les données du `settingsStore`.
*   **Sauvegarde** : Appelle `updateSettings({ globalFileExclusions: ... })`.

### C. Intégration Chat (`Navbar`)
Activation du bouton existant "File exclusions".

*   **Interaction** :
    *   **Click** : Ouvre le `FileExclusionDialog` avec les données du `currentChat` (via `chatStore`).
*   **Sauvegarde** : Appelle `updateCurrentChat({ fileExclusions: ... })`.
*   **Indépendance** : Les modifications ici n'affectent que le chat en cours.

---

## 3. Interface Utilisateur (UI/UX)

### Le Guide Syntaxique (Dans la Modale)
Un composant informatif (ex: `Alert` variante `default` ou `secondary`) affiché en bas ou en haut de la liste :
> **Pattern Guide:**
> * `folder/` : Exclude directory
> * `*.log` : Exclude by extension
> * `file.txt` : Exclude specific file
> * `src/**/test` : Nested patterns

### Visualisation Settings
Au lieu d'une liste brute, on utilisera des **Badges** (shadcn/ui) pour afficher les premiers éléments dans la boîte "Click to edit", suivis d'un compteur si la liste est longue.

---

## 4. Plan Technique

1.  **Composants UI** :
    *   Créer `components/settings/file-exclusion-dialog.tsx` : La modale générique.
    *   Créer `components/settings/file-exclusion-trigger.tsx` : Le composant "Click to edit" pour la page settings (inspiré de `api-key.tsx`).

2.  **Intégration Settings** :
    *   Modifier `settings-page.tsx` pour utiliser le `FileExclusionTrigger`.
    *   Connecter le `onSave` au `settingsStore`.

3.  **Intégration Chat** :
    *   Modifier `navbar.tsx` pour gérer l'état `isDialogOpen`.
    *   Connecter le `onSave` au `chatStore` (méthode `updateCurrentChat`).

4.  **Logique Métier** :
    *   S'assurer que les inputs sont nettoyés (`trim()`) et dédoublonnés avant la sauvegarde.