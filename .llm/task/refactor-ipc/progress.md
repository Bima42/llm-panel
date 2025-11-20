### ✅ **Phase 1 : Refactorisation et Centralisation de l'Architecture IPC**

Cette phase unique a consisté à transformer l'architecture de communication de l'application, passant d'un modèle dispersé et hétérogène à une structure centralisée, modulaire et strictement typée au sein du dossier `src/ipc`.

#### **Création du Module IPC Centralisé (`src/ipc`)**
-   **Définition du Contrat d'Interface (`types.ts`) :** Consolidation de toutes les signatures d'API (Système, Base de données, Agent) dans un fichier unique. Cela garantit une cohérence totale entre le processus *Main* et le processus *Renderer* grâce au partage des types TypeScript (`ElectronAPI`).
-   **Mise en place du Routeur IPC (`server.ts`) :** Création d'un point d'entrée unique pour l'enregistrement des handlers côté backend. Ce fichier mappe explicitement chaque canal IPC (ex: `'db:createChat'`) à sa fonction logique correspondante, éliminant l'enregistrement dynamique opaque.
-   **Standardisation du Pont Frontend (`client.ts`) :** Développement d'un module dédié à l'exposition de l'API via `contextBridge`. Il transforme les appels IPC bruts en méthodes typées et sécurisées, exposées globalement sous `window.electronAPI`.

#### **Migration de la Logique Métier vers des Handlers Purs**
-   **Extraction du Système (`handlers/system.ts`) :** La logique de gestion de la fenêtre principale, des dialogues de fichiers et du thème système a été extraite de `main.ts` pour être isolée dans un handler dédié. Correction critique du chemin du script `preload.js` pour supporter l'environnement de build.
-   **Transformation de la Base de Données (`handlers/database.ts`) :** Abandon de l'approche orientée classe (`Database`) au profit de fonctions pures exportées. Simplification de la gestion des chemins (`APP_DATA_PATH`) pour pointer correctement vers le dossier de données relatif à l'exécutable (`../database`).
-   **Refonte du Service Agent (`handlers/agent.ts`) :** Suppression de l'injection de dépendance complexe. Le handler agent importe désormais directement les fonctions de configuration nécessaires (`getSettings`), simplifiant l'initialisation et le flux de données pour le streaming.

#### **Nettoyage et Simplification des Points d'Entrée**
-   **Minimalisme du `main.ts` :** Le fichier principal a été réduit à son strict rôle d'orchestrateur : initialisation de l'application, enregistrement des IPC via `registerIPC()`, et création de la fenêtre. Tout le code métier a été supprimé.
-   **Délégation du `preload.ts` :** Le script de préchargement ne contient plus aucune logique. Il se contente d'importer et d'exécuter la fonction `exposeIPC()` du module client, assurant une maintenance nulle pour ce fichier à l'avenir.

#### **Standardisation de l'API Frontend et Nettoyage de la Dette**
-   **Adoption d'une API Namespaced :** Mise à jour des composants React (`ChatPage`, `ThemeProvider`) pour utiliser une structure d'appel hiérarchique et claire (ex: `window.electronAPI.system.openDirectory` au lieu de `openDirectory` à la racine).
-   **Suppression des Alias de Compatibilité :** Nettoyage final des interfaces `types.ts` et `client.ts` pour supprimer les méthodes dupliquées à la racine, imposant une architecture stricte et prévisible sans état hybride.

### ✅ **Phase 2 : Refactorisation Frontend et Gestion d'État (Stores)**

Cette phase a finalisé la migration en remplaçant les anciens hooks personnalisés par une architecture de gestion d'état centralisée avec **Zustand**, connectée directement à la nouvelle couche IPC.

#### **Architecture des Stores Centralisée**
-   **Création de `settings-store` :** Centralise la configuration (thème, exclusions) et la validation de la clé API. Gestion d'état asynchrone avec feedback immédiat pour l'UI.
-   **Création de `prompt-store` :** Gestion complète du CRUD des prompts. Les actions retournent désormais des objets typés (`Promise<Prompt>`) pour permettre une mise à jour réactive de l'interface (ex: sélection automatique après création).
-   **Nettoyage de `agent-store` :** Retrait de la logique de validation de clé API (déplacée vers les settings) pour respecter la séparation des responsabilités.

#### **Intégration et Sécurisation des Composants**
-   **Adoption de la "Golden Rule" :** Tous les composants consommateurs (`PromptsPage`, `ApiKeyManager`, `ThemeProvider`) utilisent désormais la syntaxe stricte de sélection d'état (`useStore((state) => state)`), éliminant les risques de re-rendus parasites.
-   **Suppression de `useDatabase` :** L'ancien hook intermédiaire a été totalement supprimé. Les composants interagissent désormais uniquement avec les stores, qui eux-mêmes appellent `window.electronAPI`.
-   **Provider Robuste :** Mise à jour de `StoreProvider` pour exposer l'ensemble des stores et implémenter un `resetAllStores` complet, remettant à zéro l'état de l'application de manière fiable.
-   **Correction de l'Initialisation :** Le `ThemeProvider` a été déplacé à l'intérieur du `StoreProvider` dans `renderer.tsx` pour garantir l'accès au store de settings dès le démarrage, évitant les "flashs" de thème incorrect.


### ✅ **Phase 3 : Refactorisation IPC "Pure Logic" & Inférence de Types**

Cette phase a marqué une évolution majeure de l'architecture en découplant totalement la logique métier de la couche de transport Electron, garantissant un typage strict de bout en bout par inférence.

#### **Architecture "Pure Logic" & Streaming**
-   **Handlers Agnostiques :** Transformation du handler `agent.ts` pour supprimer toute dépendance à `ipcMain` ou `IpcMainInvokeEvent`. La fonction `stream` retourne désormais un `AsyncGenerator` standard, rendant le code testable et portable.
-   **Routeur Intelligent (`server.ts`) :** Le routeur prend désormais en charge la complexité technique. Il itère sur les générateurs retournés par la logique métier et convertit les `yield` en événements IPC (`agent:stream:chunk`), agissant comme un pont transparent.

#### **Moteur de Typage par Inférence (`types.ts`)**
-   **Transformation Automatique :** Implémentation de types utilitaires avancés (`ApiFunction`) qui convertissent automatiquement les signatures Backend (ex: `AsyncGenerator`) en signatures Frontend (ex: `Promise<void>` + Listeners).
-   **Sécurisation de l'API :** Utilisation de `Omit` pour exclure chirurgicalement les fonctions de cycle de vie serveur (`initialize`, `createMainWindow`) de l'interface `ElectronAPI` exposée au client, éliminant les erreurs de typage et les risques de sécurité.

#### **Standardisation du Pont Client**
-   **Implémentation Stricte :** Mise à jour de `src/ipc/client.ts` pour implémenter rigoureusement l'interface `ElectronAPI` générée. Le client est maintenant mathématiquement lié au backend : toute modification d'un handler se répercute instantanément sur les types du frontend.
-   **Gestion des Événements :** Formalisation des interfaces d'événements (`AgentEvents`, `SystemEvents`) co-localisées avec les handlers, assurant que les callbacks côté client sont correctement typés.
