### ✅ **Phase 1 : Portage Complet du Cœur de l'Agent Python en TypeScript**

Cette phase a consisté à réaliser une transposition complète et fonctionnellement identique de la logique métier de l'agent Python. Le résultat est un module autonome et découplé (`/src/agent`), prêt à être consommé par le reste de l'application.

#### **Mise en Place des Fondations : Types et Schémas**
-   **Création d'un module de service isolé** dans `/src/agent` pour héberger toute la logique métier, la rendant indépendante de l'interface utilisateur (React, Zustand).
-   **Traduction exhaustive des schémas de données** depuis Pydantic (Python) vers des interfaces et classes TypeScript dans `src/agent/types.ts`. Cela inclut tous les formats d'événements (`ThinkEvent`, `AnswerEvent`, `ToolEvent`), les types de messages (`HumanMessage`, `AIMessage`), et les classes de configuration (`ModelConfig`, `ToolCall`).

#### **Implémentation de l'Architecture des Outils**
-   **Création d'une classe `BaseTool`** dans `src/agent/tools/base-tool.ts` agissant comme un wrapper pour transformer une fonction TypeScript standard en un outil structuré, miroir de son équivalent Python.
-   **Adaptation à la contrainte majeure de TypeScript** : les types étant effacés à la compilation, un schéma `zod` a été rendu obligatoire pour chaque outil afin de décrire explicitement ses arguments, remplaçant l'inférence automatique de Python.
-   **Génération de schémas compatibles API** via la librairie `zod-to-json-schema` pour convertir les schémas `zod` en `JSON Schema`, le format standard attendu par l'API OpenRouter/OpenAI.

#### **Construction du Moteur d'Exécution en Streaming**
-   **Développement du `LLMModel`** (`llm.ts`) comme point de contact unique avec l'API OpenRouter, en utilisant le SDK `openai` officiel pour la communication.
-   **Implémentation du streaming de bout en bout** à l'aide de générateurs asynchrones (`async function*`). Le `LLMModel` traite les fragments de données (`chunks`) de l'API en temps réel et les convertit (`yield`) en événements métier typés.
-   **Mise en place d'un `ToolsEngine` dédié** (`tools-engine.ts`) avec la responsabilité unique d'exécuter les outils demandés par le LLM. Il gère la distinction entre les outils standards et en streaming, et émet des `ToolEvent` pour suivre leur cycle de vie (`start`, `pending`, `end`, `error`).

#### **Finalisation de l'Orchestration : Logique de l'Agent**
-   **Intégration de l'orchestrateur principal, la classe `Agent`** (`agent.ts`), qui expose une unique méthode `stream()` pour gérer l'intégralité du flux conversationnel.
-   **Reproduction à l'identique de la logique de "double appel LLM"** :
    1. L'agent effectue un premier appel à l'API.
    2. Si le LLM demande l'utilisation d'outils, l'agent met en pause la conversation, passe les demandes au `ToolsEngine` et attend leur exécution.
    3. Il ajoute les résultats des outils à l'historique des messages.
    4. Il effectue un second appel à l'API avec cet historique enrichi pour obtenir une réponse finale qui prend en compte les résultats des outils.


### ✅ **Phase 2 : Intégration de l'Agent avec l'UI via Zustand**

Cette deuxième phase s'est concentrée sur la connexion du moteur de l'agent (créé en phase 1) à l'interface utilisateur React. L'objectif était de mettre en place une gestion d'état robuste avec Zustand et de créer une page de test pour valider le flux de streaming de bout en bout.

#### **Mise en Place de la Gestion d'État (Zustand)**
-   **Intégration de l'infrastructure Zustand** avec la mise en place d'un `StoreProvider` global, rendant les stores accessibles à l'ensemble de l'application.
-   **Création d'un `agent-store.ts` dédié**, agissant comme le point de contrôle unique et la source de vérité pour tout ce qui concerne l'agent côté client.
-   **Implémentation de l'action `sendMessage`** au cœur du store. Cette fonction instancie la classe `Agent`, appelle sa méthode `stream()`, et consomme le générateur asynchrone pour mettre à jour l'état du store en temps réel à chaque événement reçu.

#### **Création de la Page de Test Isolée (`/test`)**
-   **Mise en place d'une nouvelle route `/test`** et de son composant React associé, créant un environnement de développement isolé sans aucune dépendance avec la base de données ou les autres fonctionnalités de l'application.
-   **Développement d'une interface utilisateur minimale** mais fonctionnelle, comprenant une zone de saisie pour le prompt, un bouton d'envoi, et un panneau d'affichage pour visualiser les événements JSON bruts issus du streaming.
-   **Connexion du composant au `agent-store`** via le hook `useAgentStore`, permettant à l'UI de déclencher des actions et de réagir aux changements d'état (comme l'arrivée de nouveaux événements ou le statut `isStreaming`).

### ✅ **Phase 3 : Réarchitecture vers un Modèle Electron Sécurisé (IPC)**

Suite aux tests, l'intégration initiale s'est avérée non sécurisée car elle tentait d'exécuter une logique serveur (le SDK OpenAI avec clé API) côté client. Cette phase a consisté en un refactoring complet pour aligner l'agent sur les bonnes pratiques d'Electron, en utilisant le modèle de communication inter-processus (IPC) déjà en place.

#### **Centralisation de la Logique Backend (Processus `main`)**
-   **Création d'un fichier `agent-ipc.ts`** agissant comme point d'entrée unique pour toute la logique de communication de l'agent, centralisant le contrat, le handler backend et la création de l'API pour le frontend.
-   **Déplacement de l'instanciation de l'`Agent` dans le processus `main` d'Electron**. La clé d'API est désormais lue de manière sécurisée depuis un fichier `.env`, la protégeant de toute exposition côté client.
-   **Mise en place d'un handler IPC (`agentIPC.register()`)** qui écoute les requêtes de streaming et orchestre l'exécution de l'agent en arrière-plan.

#### **Découplage Complet du Frontend (Processus `renderer`)**
-   **Refactoring du `preload.ts`** pour utiliser une fonction `createPreloadAPI` centralisée, rendant le script plus propre et aligné sur les autres modules de l'application.
-   **Réécriture du `agent-store.ts` vers un modèle événementiel**. Le store n'a plus aucune connaissance de l'implémentation de l'agent. Il se contente d'envoyer une requête via IPC et de s'abonner à des événements (`onStreamChunk`, `onStreamError`, `onStreamEnd`) pour mettre à jour l'état de l'UI de manière réactive.
-   **Amélioration de la clarté du code du store** en séparant la logique de traitement des événements dans des actions dédiées (`_processStreamChunk`, `_processStreamError`).

### ✅ **Phase 4 : Migration de la Clé API vers la Base de Données**

Cette phase a consisté à déplacer la clé API OpenRouter d'un fichier `.env` statique vers la base de données de l'application, la rendant ainsi gérable directement par l'utilisateur.

-   **Mise à jour du modèle de données :** Le champ `openRouterApiKey` a été ajouté aux `Settings` de l'application, assurant un stockage persistant et sécurisé.
-   **Création d'une interface de gestion :** Une nouvelle section a été intégrée dans la page des paramètres, permettant à l'utilisateur de saisir, sauvegarder et modifier sa clé API. L'interface masque la clé par défaut pour plus de sécurité.
-   **Adaptation de la logique backend :** Le service de l'agent (`agent-ipc.ts`) a été refactorisé pour récupérer dynamiquement la clé API depuis la base de données au lieu de l'environnement, assurant que la configuration utilisateur est toujours prise en compte.
-   **Correction d'un bug d'initialisation :** Un problème de blocage de l'IPC (communication inter-processus) a été résolu en utilisant l'injection de dépendances dans `main.ts`, garantissant que les services de l'agent et de la base de données s'initialisent sans conflit.
-   

### ✅ **Phase 5 : Validation et Sécurisation de la Clé API OpenRouter**

Cette phase rapide a remplacé la validation factice de la clé API par un appel réel et sécurisé à l'API OpenRouter, améliorant ainsi la robustesse et l'expérience utilisateur dans la page des paramètres.

-   **Mise en place de la validation backend (sécurisée) :** Un nouveau handler IPC a été créé dans `agent-ipc.ts` pour gérer la validation de la clé. Cette logique utilise le SDK `@openrouter/sdk` pour appeler l'endpoint `getCredits`, confirmant la validité de la clé sans jamais l'exposer au frontend.
-   **Intégration Frontend et Amélioration de l'UX :** Le composant `OpenRouterApiKeyManager` a été mis à jour pour appeler la nouvelle fonction IPC (centralisée via l'`agent-store`). La fonction de sauvegarde affiche désormais un état de chargement, un message de succès, ou une erreur de validation claire et immédiate pour l'utilisateur.
-   **Confirmation par Logging :** Un log de confirmation a été ajouté dans le processus `main` pour tracer les validations réussies directement dans la console du serveur, facilitant le débogage.


### ✅ **Phase 6 : Intégration de la Sélection de Modèles OpenRouter**

Cette phase a remplacé le bouton de modèle statique par un sélecteur dynamique et interactif, permettant à l'utilisateur de choisir parmi tous les modèles disponibles sur OpenRouter.

-   **Exposition des modèles via IPC :** Un nouveau handler a été ajouté au backend (`agent-ipc.ts`) pour récupérer de manière sécurisée la liste complète des modèles depuis l'API OpenRouter et la transmettre au frontend.
-   **Gestion d'état centralisée :** Le store Zustand (`agent-store`) a été étendu pour gérer le cache de la liste des modèles, le modèle actuellement sélectionné, ainsi que les états de chargement et d'erreur associés.
-   **Composant d'interface dynamique :** Un composant `ModelSelectorDropdown` a été développé, intégrant un menu déroulant, une barre de recherche pour filtrer les modèles en temps réel, et un affichage conditionnel pour une expérience utilisateur fluide.
-   **Intégration au Footer :** Le nouveau composant a été intégré dans le pied de page de l'interface de chat, se connectant au store pour afficher le nom du modèle sélectionné et permettre sa modification.


### ✅ **Phase 7 : Centralisation de l'État du Chat via Zustand et Refactorisation des Composants React**

Cette phase a consisté à intégrer le `chatStore` (créé précédemment) dans l'interface utilisateur React, en remplaçant la gestion d'état locale par une source de vérité unique et centralisée.

-   **Refactorisation des Pages Principales :** Les composants `ChatPage` et `ChatHistoryPage` ont été entièrement réécrits pour utiliser les hooks `useChatStore`. Toute la logique de récupération, de création, de mise à jour et de suppression des conversations passe désormais par les actions du store, éliminant les appels directs à `useDatabase` et les états locaux (`useState`).
-   **Découplage des Composants :** Les composants enfants comme `Navbar` et `ChatHistoryDropdown`, qui recevaient auparavant la liste des chats via des `props`, ont été connectés directement au `chatStore`. Ils sont maintenant autonomes et la circulation des données est grandement simplifiée.
-   **Gestion du Cycle de Vie :** La logique de chargement du chat courant en fonction de l'URL (`chatId`) est désormais gérée de manière robuste dans `ChatPage` via un `useEffect` qui appelle l'action `loadChat` du store.

### ✅ **Phase 8 : Liaison du Modèle au Chat et Intégration de l'Interaction**

Cette phase a consisté en une refactorisation architecturale majeure pour lier la sélection du modèle LLM à une conversation (`Chat`) spécifique plutôt qu'à une configuration globale de l'application. L'interface d'interaction avec l'agent a également été intégrée dans la vue principale du chat.

#### **Refactorisation de la Gestion d'État (Zustand)**
-   **Transfert de Responsabilité :** Toute la logique de gestion des modèles (liste des modèles disponibles, modèle sélectionné) a été déplacée de `agent-store` vers `chat-store`. Le `chat-store` est désormais la source de vérité unique pour la configuration d'un chat.
-   **Simplification de l'Agent :** L'`agent-store` a été allégé pour devenir un service d'exécution pur, ne gérant que l'état d'une requête de streaming en cours, sans aucune connaissance du contexte du chat.
-   **Persistance en Base de Données :** Le modèle sélectionné est maintenant une propriété (`model`) de l'objet `Chat`, ce qui assure sa sauvegarde en base de données via l'action `updateCurrentChat` et sa persistance entre les sessions.

#### **Intégration de l'Interface d'Interaction**
-   **Migration de l'UI de Test :** Les composants de la page `/test` (zone de saisie, panneaux d'affichage) ont été encapsulés dans un nouveau composant réutilisable, `ChatInteraction`.
-   **Intégration Directe :** Ce composant a été intégré dans la vue `Chat.tsx`, permettant d'envoyer des requêtes à l'agent en utilisant le modèle spécifique au chat courant et de visualiser la réponse en streaming.
-   **Suppression du Code Obsolète :** La route et la page `/test` ont été supprimées, finalisant la migration.


### ✅ **Phase 9 : Correction de la Revue de Code et Optimisation du Store**

Cette phase finale a consisté à adresser les retours d'une revue de code, à corriger un bug d'initialisation de chat, et à optimiser en profondeur la gestion de l'état des conversations pour améliorer la réactivité de l'application.

-   **Correction du Bug d'Initialisation de Chat :** Rétablissement de la structure de message par défaut lors de la création d'un nouveau chat (`chat-page.tsx`), assurant l'affichage correct des éléments d'interface (comme le badge `USER`) dès le départ.

-   **Amélioration de la Communication Backend-Frontend :** Modification du backend (`database.ts` et son contrat `database-contract.ts`) pour que la fonction `updateChat` retourne désormais l'objet `Chat` mis à jour. Ce changement a été un prérequis essentiel pour l'optimisation côté client.

-   **Optimisation Complète des Opérations CRUD du `chat-store` :**
    -   Suppression des rechargements de données inefficaces (`fetchAllChats`, `loadChat`) après les opérations de création, mise à jour, et suppression.
    -   Remplacement par des manipulations directes et performantes de l'état Zustand en mémoire (en utilisant `push`, `map`, et `filter`), ce qui réduit drastiquement les appels IPC et augmente la réactivité de l'interface.

- **`ModelSelectorDropdown`**: Correction d'un bug où le menu déroulant pouvait être ouvert même lorsque le bouton était désactivé. L'état `disabled` est maintenant correctement propagé au `DropdownMenuTrigger` pour empêcher toute interaction.