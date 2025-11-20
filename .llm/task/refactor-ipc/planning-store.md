## Architecture Frontend : Stores & State Management

Nous abandonnons totalement le pattern des Custom Hooks (`useDatabase`) au profit d'une architecture 100% Stores via **Zustand**.

### 1. La "Golden Rule" d'utilisation des Stores

⚠️ **RÈGLE ABSOLUE** ⚠️
Pour éviter les hallucinations des LLM et les erreurs de déstructuration, nous utilisons **toujours** la syntaxe suivante pour consommer un store dans un composant. Nous récupérons l'état complet via `(state) => state` et nous déstructurons ensuite.

**❌ NE JAMAIS FAIRE :**
```typescript
// INTERDIT : Sélecteurs multiples ou partiels complexes
const sendMessage = useAgentStore((s) => s.sendMessage);
const isStreaming = useAgentStore((s) => s.isStreaming);
```

**✅ TOUJOURS FAIRE :**
```typescript
// OBLIGATOIRE : Récupération de l'état global et déstructuration
const { 
  rawChunks, 
  assistantResponse, 
  isStreaming, 
  sendMessage 
} = useAgentStore((state) => state);
```

### 2. Définition des Nouveaux Stores

Chaque domaine fonctionnel possède son propre store. Les appels IPC (`window.electronAPI...`) sont effectués directement à l'intérieur des actions du store.

#### A. `src/stores/settings-store.ts`
Ce store centralise la configuration et la validation des clés.
*   **Responsabilités** : Thème, File Exclusions, API Keys.
*   **Migration** : La fonction `validateApiKey` quitte le domaine "Agent" pour rejoindre les "Settings".
*   **Actions** :
    *   `loadSettings()`: Charge via `electronAPI.database.getSettings`.
    *   `updateSettings(partial)`: Sauvegarde et met à jour le state.
    *   `validateApiKey(key)`: Appelle `electronAPI.agent.validateApiKey`.
    *   `setApiKey(key)`: Wrapper qui update les settings après validation.

#### B. `src/stores/prompt-store.ts`
Gestion CRUD des prompts utilisateurs.
*   **Responsabilités** : Liste des prompts, création, édition, suppression.
*   **Actions** :
    *   `fetchAllPrompts()`
    *   `createPrompt(input)`
    *   `updatePrompt(id, input)`
    *   `deletePrompt(id)`

#### C. `src/stores/chat-store.ts` (Refactor)
Gestion de l'historique et de la navigation.
*   **Changements** :
    *   Suppression de tout appel à `useDatabase`.
    *   Utilisation directe de `window.electronAPI.database`.
    *   Maintien de la logique de sélection de modèle (`setModelForCurrentChat`).
    *   Récupération de la liste des modèles disponibles (`fetchModels`).

#### D. `src/stores/agent-store.ts` (Stable)
Gestion du flux temps réel (Streaming).
*   **État** : Ce store reste focalisé sur l'action immédiate (le message en cours de génération).
*   **Note** : On ne touche pas à la logique interne, mais on s'assure que son utilisation dans les composants respecte la **Golden Rule**.

### 3. Mise à jour du Provider (`store-provider.tsx`)

Le provider doit exposer les nouveaux stores pour qu'ils soient accessibles via les hooks typés.

```typescript
interface StoreContextValue {
  agentStore: StoreApi<AgentStoreState>;
  chatStore: StoreApi<ChatStoreState>;
  promptStore: StoreApi<PromptStoreState>;   // Nouveau
  settingsStore: StoreApi<SettingsStoreState>; // Nouveau
  resetAllStores: () => void;
}

// Hooks d'accès
export function usePromptStore<T>(selector: (state: PromptStoreState) => T): T { ... }
export function useSettingsStore<T>(selector: (state: SettingsStoreState) => T): T { ... }
```

## 4. Plan de Migration (Mise à jour)
1.  **Refactorisation Frontend (Stores)** :
    *   Créer `src/stores/settings-store.ts` (incluant `validateApiKey`).
    *   Créer `src/stores/prompt-store.ts`.
    *   Mettre à jour `src/stores/chat-store.ts` (supprimer dépendance aux hooks).
    *   Mettre à jour `src/providers/store-provider.tsx`.
2.  **Nettoyage** :
    *   **Supprimer `src/hooks/use-database.ts`**.