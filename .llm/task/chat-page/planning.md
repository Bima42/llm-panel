### 1. Compréhension et Analyse

J'ai bien compris les objectifs suivants :
*   **Suppression des "États Vides" :** L'utilisateur ne doit jamais voir d'écran "Aucun chat sélectionné". Un chat par défaut (Draft) doit toujours être présent.
*   **Persistance "Lazy" (Paresseuse) :** Un nouveau chat reste en mémoire (RAM) tant qu'il n'y a pas d'édition significative (changement de nom ou modification du texte dans l'éditeur).
*   **Modifications sans création :** Changer le modèle ou le worktree sur un chat "Draft" ne doit pas déclencher de création en base de données, mais seulement mettre à jour l'état local.
*   **Conservation du Contexte :** La navigation (aller dans Settings puis revenir) ne doit pas réinitialiser le chat en cours. Le `ChatPage` doit vérifier l'existence d'un chat dans le store avant d'en créer un nouveau.
*   **Nettoyage UI Drastique :** Suppression des panneaux de debug (`ChatInteraction`, `Message Structure`, `Configuration`). L'éditeur devient l'élément central et prend toute la place.

### 2. Informations Manquantes

Je n'ai pas de manques critiques bloquants, mais un point d'attention logique à gérer :
*   **Redirection URL après création :** Lorsqu'un "Draft" devient un "Vrai Chat" (après la première frappe au clavier), il obtient un ID. Il faudra gérer la mise à jour de l'URL (de `/` vers `/chat/123`) sans recharger la page pour que l'utilisateur reste dans son flux. Je vais l'inclure dans le plan.

### 3. Approche Détaillée de l'Implémentation

Je vais procéder en 3 phases distinctes pour isoler la logique métier de l'interface.

#### Phase 1 : Logique du Store (`chat-store.ts`)

C'est le cœur du changement. Je vais modifier le store pour gérer l'état "Draft".

1.  **Ajout d'une action `initDraftChat` :**
    *   Cette fonction créera un objet `Chat` en mémoire avec un ID temporaire (ex: `'draft'`) ou `null`, et des valeurs par défaut (modèle par défaut, worktree vide, texte vide).
    *   Elle mettra à jour `currentChat` sans appeler l'API `electronAPI.database.createChat`.

2.  **Refonte de `updateCurrentChat` (Logique Lazy) :**
    *   Je vais modifier cette fonction pour vérifier si `currentChat` est un Draft (pas d'ID réel).
    *   **Cas 1 : C'est un Draft et on change juste la config (model, worktree, exclusions).**
        *   On met à jour l'objet `currentChat` localement dans le store. Pas d'appel API.
    *   **Cas 2 : C'est un Draft et on modifie le contenu (`text` ou `name`).**
        *   C'est le déclencheur ("Trigger"). On appelle `createChat` avec les données du Draft + les nouvelles modifications.
        *   On remplace le Draft par le vrai chat retourné par l'API (qui contient maintenant un ID).
    *   **Cas 3 : C'est un chat existant.**
        *   Comportement actuel conservé (appel `updateChat` direct).

#### Phase 2 : Navigation et Cycle de Vie (`chat-page.tsx`)

Je vais modifier la façon dont la page charge les données pour assurer la continuité.

1.  **Montage du composant (`useEffect`) :**
    *   Si un `chatId` est présent dans l'URL : On charge ce chat (comportement actuel).
    *   Si **aucun** `chatId` n'est présent :
        *   On vérifie `useChatStore.getState().currentChat`.
        *   S'il y a déjà un chat (Draft ou Réel) en mémoire : **On ne fait rien**. C'est ce qui permet de revenir des Settings sans perdre le contexte.
        *   Si `currentChat` est `null` : On appelle la nouvelle action `initDraftChat()`.

2.  **Gestion de la transition Draft -> Réel :**
    *   Je vais ajouter un effet qui surveille `currentChat.id`.
    *   Si on est sur la route racine `/` et que `currentChat.id` change (passe de 'draft' à un vrai UUID), on utilise `navigate` pour changer l'URL vers `/chat/$id` silencieusement (replace: true).

3.  **Worktree :**
    *   La sélection d'un dossier mettra simplement à jour le store via `updateCurrentChat`. Grâce à la logique de la Phase 1, cela ne créera pas de chat inutilement.

#### Phase 3 : Nettoyage et Simplification UI (`chat.tsx` & `footer.tsx`)

1.  **Nettoyage de `Chat.tsx` :**
    *   Suppression de l'import et du composant `<ChatInteraction />`.
    *   Suppression de tout le bloc "Chat Configuration" (les détails techniques).
    *   Suppression du bloc "Message Structure".
    *   Suppression de la condition "Empty State" (le dossier avec "Select a chat"). Puisqu'on a toujours un Draft, ce cas n'existe plus.
    *   Ajustement CSS : Le conteneur de l'`Editor` passera en `flex-1 h-full` pour occuper tout l'espace vertical disponible entre la Navbar et le Footer.

2.  **Intégration du Footer (`footer.tsx`) :**
    *   Le bouton "Send" du Footer est actuellement inactif (`disabled`).
    *   Je vais le connecter à l'action `sendMessage` du store.
    *   Note : Puisque `ChatInteraction` gérait l'envoi, et qu'on le supprime, c'est le Footer (ou le raccourci clavier dans l'Editor) qui déclenchera l'envoi.

**Résumé des fichiers impactés :**
*   `src/stores/chat-store.ts` (Logique Draft + Lazy Create)
*   `src/components/chat/chat-page.tsx` (Logique d'init et de navigation)
*   `src/components/chat/chat.tsx` (Suppression du bruit visuel)
*   `src/components/chat/footer.tsx` (Activation du bouton Send - optionnel selon votre besoin strict, mais logique vu la suppression de ChatInteraction)