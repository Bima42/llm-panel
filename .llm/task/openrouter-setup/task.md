# Plan d'Intégration de l'Agent OpenRouter

## 1. Résumé de la Stratégie

### Objectif Principal

Réaliser un portage **à l'identique** de l'agent Python de référence vers TypeScript. Le comportement, l'architecture, et surtout le format du **flux d'événements JSON** doivent être rigoureusement identiques à l'implémentation Python existante.

### Principes Fondamentaux

1.  **Fidélité Absolue :** L'agent TypeScript sera un miroir fonctionnel de l'agent Python. La logique des classes `Agent`, `LLMModel` et `ToolsEngine` sera transposée directement.
2.  **Séparation des Rôles :** La logique métier de l'agent (`/src/agent`) est un service autonome. Un **store unique** (`/src/stores/agent-store.ts`) sert d'interface de haut niveau pour que les composants React puissent interagir avec ce service.
3.  **Développement Isolé :** Une route de test unique, `/test`, sera créée pour développer et valider l'agent de manière isolée.

---

## 2. Architecture & Fichiers Clés

#### 📁 `src/agent/` (Logique Métier - Le Moteur)

*   **`types.ts`**: Interfaces TypeScript pour les messages et les événements (`ThinkEvent`, `AnswerEvent`...). Transposition directe des schémas Pydantic.
*   **`agent.ts`**, **`llm.ts`**, **`tools-engine.ts`**: Portage direct de la logique Python. Ces fichiers constituent le cœur de l'agent, responsable de la communication avec l'API et de l'orchestration du flux.
*   **`tools/base-tool.ts`**: Portage de la classe `BaseTool`, prête à accueillir des outils.

#### 📁 `src/stores/` (Gestion d'État - Le Panneau de Contrôle)

*   **`store-provider.tsx`**, **`store-utils.ts`**: Boilerplate pour l'intégration de Zustand, basé sur l'exemple fourni.
*   **`agent-store.ts`**: Store Zustand **unifié** qui instancie et utilise le service Agent. Il est responsable de :
    1.  **Chercher et mettre en cache** la liste des modèles d'OpenRouter.
    2.  **Exposer les fonctions** pour interagir avec l'agent (ex: `sendMessage`).
    3.  **Conserver l'état** de la conversation (événements bruts, sortie parsée, statut `isLoading`).

#### 📁 `src/components/agent/` (Composants UI)

*   **`ModelSelectorDropdown.tsx`**: Composant de sélection de modèle, connecté au `agent-store`, incluant une barre de recherche.

#### 📁 `src/routes/` (Page de Test)

*   **`test.tsx`**: Route et page de test unique pour interagir avec l'agent.

---

## 3. Architecture de l'Intégration

### Couplage Agent / Store

C'est le point central de l'architecture. Le store **n'implémente pas** la logique de l'agent, il **l'utilise**.

1.  La logique métier (classe `Agent`) est développée et testable de manière indépendante dans `/src/agent`.
2.  Le store Zustand (`agent-store.ts`) importe et instancie la classe `Agent`.
3.  Les actions du store (ex: `sendMessage`) appellent les méthodes de l'instance de l'agent (ex: `agent.stream()`).
4.  Le store écoute le flux de retour de l'agent et met à jour son propre état (`rawEvents`, `parsedOutput`), ce qui déclenche les re-renders dans les composants React.

### SDK et Librairies

*   **Communication API :** Nous utiliserons le package officiel `openai` pour sa stabilité et sa compatibilité avec l'API OpenRouter.
*   **Définition des Outils :** Nous utiliserons `@langchain/core/tools` pour générer le schéma JSON des outils à partir de fonctions TypeScript et de leur **JSDoc**, répliquant ainsi le comportement de LangChain en Python.

---

## 4. Plan d'Action Séquentiel

### Étape 1 : Développement du Cœur de l'Agent (Logique Métier)

1.  **Créer l'arborescence** des fichiers dans `/src/agent`.
2.  **Définir tous les types** et interfaces nécessaires dans `agent/types.ts`.
3.  **Transposer la logique** des fichiers `llm.py`, `agent.py`, et `tools_engine.py` vers leurs équivalents TypeScript. À ce stade, le code est autonome et n'a aucune dépendance avec React ou Zustand.
4.  **Implémenter la classe `BaseTool`** dans `agent/tools/base-tool.ts` en utilisant `@langchain/core/tools`.

### Étape 2 : Exposition via le Store Zustand

1.  **Intégrer le boilerplate Zustand** (`store-provider.tsx`, `store-utils.ts`) dans l'application.
2.  **Créer `agent-store.ts`** :
    *   Définir l'interface de l'état du store (`AgentStoreState`).
    *   Dans le `createStore`, instancier le service `Agent` de l'Étape 1.
    *   Implémenter la fonction `fetchModels()` qui appelle l'API OpenRouter et stocke les modèles.
    *   Implémenter l'action `sendMessage(prompt: string)` qui appellera la méthode `agent.stream()`, écoutera les événements, et mettra à jour l'état du store (`rawEvents`, `parsedOutput`, `isLoading`).
3.  **Mettre à jour le `StoreProvider`** pour inclure le nouveau `agentStore` et l'exposer via un hook `useAgentStore`.

### Étape 3 : Création de l'Interface de Test

1.  **Créer la route `/test`** et son composant de page `test.tsx`.
2.  **Développer le composant `ModelSelectorDropdown.tsx`**. Il utilisera le hook `useAgentStore` pour récupérer la liste des modèles et la fonction pour définir le modèle sélectionné.
3.  **Assembler la page de test** (`test.tsx`) :
    *   Intégrer le `ModelSelectorDropdown`.
    *   Ajouter un `textarea` pour l'input utilisateur.
    *   Ajouter un bouton "Envoyer" qui appelle la fonction `sendMessage` du store.
    *   Créer deux panneaux d'affichage distincts :
        1.  **Raw Events**: Un bloc `<pre>` qui affiche la liste des événements JSON bruts, directement depuis `store.rawEvents`.
        2.  **Parsed Output**: Une `div` qui affiche la conversation formatée, assemblée à partir de `store.parsedOutput`.
    *   Utiliser l'état `isLoading` du store pour afficher un feedback visuel pendant le streaming.
