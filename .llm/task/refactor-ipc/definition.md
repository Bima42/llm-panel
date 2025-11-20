# Définition : Refactorisation de l'Architecture IPC

## 1. Contexte et Problématique

### Situation Actuelle

Actuellement, la communication entre le processus `main` (backend) et `renderer` (frontend) de l'application est gérée via le système IPC d'Electron. Cependant, l'implémentation actuelle présente plusieurs incohérences et points de friction qui complexifient la maintenance et l'évolution du code.

Deux approches distinctes coexistent :

1.  **Module `database`** (`src/db/database.ts` et `database-contract.ts`) :
    *   Une classe `Database` contient à la fois la logique métier (opérations sur les fichiers) et la logique IPC (une méthode `registerIPC()`).
    *   Un fichier de contrat (`database-contract.ts`) définit les channels, qui sont ensuite lus par la méthode `registerIPC` pour enregistrer les handlers dynamiquement.
    *   Le `preload.ts` doit contenir une fonction spécifique (`createDatabasePreloadAPI`) pour générer l'API côté client.

2.  **Module `agent`** (`src/agent/agent-ipc.ts`) :
    *   Une classe `AgentIPC` enregistre manuellement chaque handler via des appels directs à `ipcMain.handle()`.
    *   Ce module contient également de la logique métier, comme la récupération de la clé API depuis la base de données, créant un couplage fort entre les deux services au niveau de la couche de communication.
    *   Le `preload.ts` appelle une méthode `createPreloadAPI()` de l'instance `AgentIPC`.

Dans les deux cas, le fichier `main.ts` doit explicitement initialiser et enregistrer chaque service IPC un par un.

### Problèmes Identifiés

Cette architecture hétérogène et manuelle pose plusieurs problèmes critiques :

1.  **Incohérence Architecturale** : Deux patterns complètement différents sont utilisés pour accomplir la même tâche (enregistrer des handlers IPC). Il n'y a pas de "bonne façon" standardisée de le faire dans le projet, ce qui augmente la charge cognitive pour les développeurs.

2.  **Couplage Fort et Responsabilités Floues** : La logique métier est mélangée à la logique de communication. Par exemple, `agent-ipc.ts` ne devrait pas savoir comment interagir avec la base de données. Son seul rôle devrait être de servir de pont. De même, la classe `Database` ne devrait pas être responsable de son propre enregistrement IPC.

3.  **Absence de Centralisation** : L'enregistrement des services est dispersé. Le fichier `main.ts` devient une longue liste d'appels d'initialisation (`database.registerIPC()`, `agent.registerIPC()`, etc.), ce qui est difficile à maintenir.

4.  **Boilerplate et Maintenance Élevée** : L'ajout d'une nouvelle fonctionnalité backend est fastidieux et source d'erreurs. Il nécessite de modifier plusieurs fichiers de manière non triviale :
    *   Créer le service backend.
    *   Créer la logique d'enregistrement IPC.
    *   Mettre à jour `main.ts` pour appeler cette logique.
    *   Mettre à jour `preload.ts` pour exposer la nouvelle API au frontend.

5.  **Manque de Scalabilité** : À mesure que l'application grandit, cette approche deviendra un goulot d'étranglement majeur. Ajouter 5 ou 10 nouveaux services backend rendrait le système actuel ingérable.

## 2. Objectifs de la Refactorisation

L'objectif de cette tâche est de remplacer l'architecture IPC actuelle par un système **centralisé, standardisé et scalable**.

Les buts principaux sont :

1.  **Séparer Strictement les Responsabilités** :
    *   Isoler toute la **logique métier** dans des fonctions pures et autonomes, situées dans un nouveau dossier `src/backend/`.
    *   Reléguer la **couche IPC** à un rôle de simple "plomberie" : recevoir des requêtes, appeler la bonne fonction backend, et renvoyer la réponse.

2.  **Centraliser et Automatiser l'Enregistrement** :
    *   Mettre en place un **`IPCRegistry`** unique qui gérera l'enregistrement de tous les modules.
    *   Le `main.ts` n'aura plus qu'à déclarer les modules à enregistrer, sans se soucier de l'implémentation.

3.  **Automatiser la Génération du Preload** :
    *   Le script `preload.ts` ne devra plus être modifié manuellement lors de l'ajout d'un service. L'API exposée sur `window.electronAPI` sera générée dynamiquement par le `IPCRegistry`.

4.  **Établir un Pattern Unique et Déclaratif** :
    *   Définir un modèle de **"Module IPC"** simple et clair. Pour ajouter une nouvelle API, il suffira de créer un nouvel objet de configuration (contrat + handlers) et de l'enregistrer.