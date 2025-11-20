### ✅ **Phase 1 : Refonte UX - Gestion des Brouillons (Drafts) et Nettoyage de l'Interface**

Cette phase a transformé l'expérience utilisateur en éliminant les états vides ("Empty States") et en introduisant une persistance intelligente ("Lazy Persistence"). L'objectif était de rendre l'application plus fluide, où un contexte de chat est toujours disponible, et de nettoyer l'interface pour se concentrer uniquement sur l'édition.

#### **Implémentation du Concept de "Chat Brouillon" (Draft)**
-   **Modification structurelle du `chat-store` :** Introduction d'une constante `DRAFT_CHAT_ID` et d'une action `initDraftChat`. Cette action initialise un objet chat complet en mémoire (avec la structure de messages stricte requise par l'éditeur) sans déclencher d'écriture en base de données.
-   **Logique de Persistance Paresseuse ("Lazy Persistence") :** Refonte de la fonction `updateCurrentChat` pour gérer deux comportements :
    -   **Mode Brouillon :** Les modifications de configuration (modèle, worktree) restent locales au store.
    -   **Déclencheur de Création :** La persistance en base de données (création réelle du chat) n'est déclenchée que lors d'une action significative de l'utilisateur : la modification du contenu du chat (via l'éditeur) ou le renommage du titre.

#### **Gestion Avancée du Cycle de Vie et de la Navigation**
-   **Suppression des États Vides :** Le composant `ChatPage` a été réécrit pour garantir qu'un chat est toujours chargé. Si aucun ID n'est présent dans l'URL, un brouillon est automatiquement initialisé, ou le chat précédent est conservé (rétention de contexte).
-   **Synchronisation Silencieuse d'URL :** Mise en place d'un mécanisme qui met à jour l'URL (de `/` vers `/chat/{uuid}`) de manière transparente dès qu'un brouillon est persisté, sans recharger la page ni interrompre le flux de l'utilisateur.
-   **Édition du Titre en Temps Réel :** La `Navbar` a été rendue interactive, permettant d'éditer le titre du chat directement. Cette action sert également de déclencheur pour la persistance d'un brouillon.

#### **Nettoyage et Affinage de l'Interface Utilisateur (UI)**
-   **Suppression des Outils de Debug :** Le composant `ChatInteraction` et les panneaux d'affichage technique (JSON brut, structure des messages) ont été retirés pour laisser place à une interface épurée.
-   **Mise en Avant de l'Éditeur :** Le composant `Editor` occupe désormais l'intégralité de l'espace disponible (`flex-1`, `h-full`).
-   **Intégration du Footer :** Le bouton "Send" du pied de page a été connecté directement au store pour déclencher l'envoi des messages, remplaçant l'ancienne interface de debug. Le compteur de tokens a été restauré et isolé dans son propre composant.

### ✅ **Phase 2 : Stabilisation du Flux de Création et Résolution des Conflits de Routage**

Cette phase s'est concentrée sur la résolution d'un bug critique où le bouton "New Chat" semblait inopérant. Le problème découlait d'une interaction complexe entre le routeur, le cycle de vie des composants React et la persistance asynchrone du store.

#### **Résolution du Conflit de Routage ("Route Masking")**
-   **Diagnostic :** L'URL `/chat/new` était interprétée par le routeur comme étant la route dynamique `/chat/$id` avec le paramètre `id="new"`. Cela provoquait une tentative de chargement d'un chat inexistant et empêchait l'initialisation correcte du mode brouillon.
-   **Solution :** Extraction de la logique de création hors du namespace `/chat/`. Une route racine dédiée `/draft` a été créée pour garantir qu'aucun conflit de paramètre ne puisse survenir.

#### **Correction de la "Race Condition" de Redirection**
-   **Le Problème (Boucle Infinie) :** Lors de la navigation depuis un chat existant vers `/draft`, le composant `ChatPage` se montait initialement avec l'ancien chat encore présent dans le store (état persistant). L'effet de redirection (conçu pour rediriger l'utilisateur après une sauvegarde) détectait cet ID réel et renvoyait immédiatement l'utilisateur vers l'ancien chat avant même que le nouveau brouillon n'ait pu être initialisé. Visuellement, "rien ne se passait".
-   **La Solution (Logique `prevChatIdRef`) :** Implémentation d'une référence (`useRef`) pour suivre l'historique de l'ID du chat.
    -   La redirection automatique vers `/chat/$id` est désormais conditionnée : elle ne s'active **que si** l'état précédent était un brouillon (`draft-...`).
    -   Si l'état précédent était un vrai ID (cas de la navigation depuis un autre chat), la redirection est bloquée, laissant le temps au store d'initialiser proprement le nouveau brouillon.

#### **Garantie de Rafraîchissement de l'Interface**
-   **IDs de Brouillon Dynamiques :** Passage d'un ID statique `DRAFT_CHAT_ID` à des IDs temporels (`draft-${timestamp}`). Cela force React à considérer chaque nouveau brouillon comme une entité distincte, déclenchant un démontage/remontage complet de l'éditeur (`Editor`), ce qui garantit que le buffer de texte est visuellement vidé à chaque création.


### ✅ **Phase 3 : Architecture "Simple & Distinct" - Séparation Stricte Draft/Chat**

Cette phase finale a résolu la dette technique ("The Mess") en implémentant une architecture propre et prévisible, éliminant les conditions de course et la complexité hybride.

#### **Refonte du Modèle de Données et du Store**
-   **Ségrégation des Types :** Création d'une hiérarchie claire avec `BaseChat` (propriétés communes), `DraftChat` (transitoire, sans ID) et `Chat` (persisté, avec ID). Cela permet un "Duck Typing" fluide dans l'UI tout en garantissant la rigueur des données.
-   **Stratégie "Dual State" :** Le store gère désormais deux états mutuellement exclusifs : `currentDraft` (pour la création) et `currentChat` (pour l'édition).
-   **Actions Explicites :** Introduction de `initDraft` (initialisation propre avec settings globaux) et `promoteDraft` (transition explicite de brouillon à chat persisté), remplaçant les logiques implicites et fragiles.
-   **Helpers d'Accès :** Ajout des fonctions `getModel()` et `getText()` dans le store pour centraliser la logique de lecture du contexte actif, simplifiant considérablement les consommateurs (Footer, Navbar).

#### **Spécialisation des Composants de Page**
-   **`DraftPage` (Nouveau) :** Composant dédié à la route `/draft` (et `/`), gérant le cycle de vie d'un brouillon et le déclenchement de la promotion (sur édition de texte ou de titre).
-   **`ChatPage` (Nettoyé) :** Refactorisation massive pour ne gérer que le chargement et l'édition de chats existants (`/chat/$id`), supprimant toute logique de création ou de redirection conditionnelle.
-   **Routing Logique :** La route racine `/` pointe désormais vers `DraftPage`, garantissant une expérience "New Chat" par défaut sans états vides.

#### **Simplification de l'UI Partagée**
-   **Footer Minimaliste :** Réécriture du `Footer` pour éliminer toute logique complexe. Il s'appuie désormais sur les helpers du store et une promotion inconditionnelle des brouillons avant envoi.
-   **Composants "Dumb" :** Adaptation de `Navbar`, `Chat` et `ModelSelector` pour accepter l'interface générique `BaseChat`, les rendant agnostiques au statut de persistance du chat.


### ✅ **Phase 4 : Personnalisation de la Fenêtre et Intégration Globale (Window Customization)**

Cette phase a remplacé la barre de titre native du système par une implémentation personnalisée et minimaliste, maximisant l'espace utile tout en intégrant le tracking de route de manière élégante.

#### **Configuration Système et Composant**
-   **Configuration Electron (`system.ts`) :** Masquage de la barre native via `titleBarStyle: 'hidden'` pour supprimer le titre par défaut ("File System Access"). Configuration de `titleBarOverlay` pour conserver les contrôles de fenêtre natifs (fermer/réduire/agrandir) tout en les adaptant au thème sombre de l'application.
-   **Composant Dédié (`window-title-bar.tsx`) :** Création d'un composant léger affichant la route active (`useLocation`). Implémentation de la propriété CSS critique `-webkit-app-region: drag` pour restaurer la capacité de déplacer la fenêtre ("drag & drop") qui est normalement perdue en cachant la barre native.

#### **Intégration Globale et Nettoyage**
-   **Architecture Racine (`__root.tsx`) :** Restructuration du layout global en Flexbox (`h-screen`, `flex-col`). Insertion de la `WindowTitleBar` au sommet de l'arbre de composants pour garantir sa présence constante et fixe, indépendamment du contenu défilant de la page (`Outlet`).
-   **Nettoyage UI (`navbar.tsx`) :** Suppression définitive de la barre de debug rouge, l'information de routage étant désormais intégrée nativement et proprement dans l'en-tête de la fenêtre.