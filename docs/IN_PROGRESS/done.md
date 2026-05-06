# Architecture Notes — Multi-Tab & Multi-Stream

---

## TabStore — `app/src/stores/tab-store.ts`

**Création du store Zustand vanilla**
Nouveau store conforme aux conventions (`createStore()` de `zustand/vanilla`).

**État :**
- `tabs: Tab[]`
- `activeTabId: string | null`
- `tabStreamIds: Map<string, string>` — mapping `tabId → streamId` actif
- `isLoading`
- `error`

**Interface `Tab` :**
```ts
{ id: string, chatId: string | null, title: string, worktree: string | undefined }
```
`chatId` est `null` tant que l'onglet contient un draft ; mis à jour après `promoteDraft()`.

**Actions exposées :**
`openTab(chatId?, worktree?)`, `closeTab(tabId)`, `switchTab(tabId)`, `updateTabTitle`, `updateTabWorktree`, `updateTabChatId`, `setTabStreamId`, `restoreTabs`, `getActiveTab`, `reset`.

**Annulation de stream au close :**
`closeTab` consulte `tabStreamIds` pour récupérer le `streamId` associé, puis appelle `agentStore.getState().cancelStream(streamId)` avant suppression — accès cross-store direct.

**Fermeture du dernier onglet :**
Ouvre automatiquement un nouvel onglet draft vide.

**Persistance automatique :**
Chaque action mutante appelle `persistTabs()` → `window.electronAPI.database.saveTabs({ tabs, activeTabId })`.

---

## TabPanelStack — `app/src/components/layout/tab-panel-stack.tsx`

Rendu persistent CSS show/hide.

**Montage simultané de tous les onglets :**
Tous les onglets sont rendus dans un stack `absolute inset-0`. Les onglets inactifs reçoivent la classe `hidden` (CSS `display: none`) — jamais démontés.

**Motivation :**
Garder vivants les éditeurs Lexical et les `StreamingPlugin` de chaque onglet pendant les switches, prérequis pour le streaming concurrent.

**Dispatch :**
- `tab.chatId` défini → `ChatPage`
- sinon → `DraftPage`

Les deux reçoivent `tabId` et `isActive` comme props.

---

## TabBar — `app/src/components/layout/tab-bar.tsx`

**Rendu :**
Affiche chaque onglet avec titre (tronqué via `truncate`), bouton close (`X`), et un bouton `+` pour nouvel onglet.

**Styles :**
- Onglet actif → `bg-surface-warm border-b-2 border-primary`
- Inactif → `text-muted-foreground hover:bg-accent/30`
- Min-width de `4.5rem`, `flex-1` pour partage équitable de l'espace

**Navigation :**
- `switchTab` → met à jour le store + `navigate()` vers l'URL de l'onglet cible
- `openTab` → crée un draft + `navigate('/draft')`
- `closeTab` → si l'onglet fermé était actif, navigue vers le nouvel onglet actif

---

## AgentStore — `app/src/stores/agent-store.ts`

Refactoring multi-stream.

**Remplacement des scalaires :**
`isStreaming`, `assistantResponse`, `streamingMessageId`, `streamingChatKey` remplacés par :
```ts
streams: Map<string, StreamState>
// StreamState = { isStreaming, assistantResponse, streamingMessageId }
```

**`sendMessages(messages, model)` → retourne `streamId` :**
Génère un UUID via `crypto.randomUUID()`, crée l'entrée dans la map, enregistre les listeners IPC scopés à ce `streamId`, puis invoque `agent.stream(streamId, messages, model)`. Retourne `null` si model/messages invalides.

**`cancelStream(streamId)` :**
Exécute le cleanup function stocké dans `streamCleanups` (Map module-level hors Zustand), appelle `agent.cancel(streamId)`, supprime l'entrée de `streams`.

**`isAnyDraftStreaming(tabs, tabStreamIds, excludeTabId)` :**
Sélecteur pour le guard concurrent des drafts — vérifie si un onglet draft (autre que celui exclu) a un stream actif.

**`setStreamingMessageId(streamId, id)` :**
Met à jour le `streamingMessageId` d'un stream spécifique.

**Gestion des listeners IPC :**
`streamCleanups: Map<string, () => void>` (module-level) stocke les fonctions de cleanup. Le callback `onStreamEnd` appelle `cleanupAll()` puis `_endStream(streamId)`.

**Helper `updateStream` :**
Fonction utilitaire pour immutabilité de la Map — crée une nouvelle Map, met à jour l'entrée ciblée via un updater.

---

## Transport IPC — `app/src/ipc/client.ts`, `app/src/ipc/server.ts`

Routage IPC par `streamId`.

**Client (preload) :**
- `agent.stream(streamId, msgs, model)`
- `agent.cancel(streamId)`
- Les listeners `onStreamChunk(streamId, cb)`, `onStreamError(streamId, cb)`, `onStreamEnd(streamId, cb)` filtrent les payloads par `streamId` avant d'appeler le callback — isolation totale.

**Payloads tagués :**
| Channel | Payload |
|---|---|
| `agent:stream:chunk` | `{ streamId, chunk }` |
| `agent:stream:error` | `{ streamId, error }` |
| `agent:stream:end` | `{ streamId }` |

**Server :**
Le handler `agent:stream` reçoit `streamId` en premier argument, le passe au générateur, et inclut `streamId` dans chaque `event.sender.send()`.

**Nouveaux channels :**
`db:tabs:save` et `db:tabs:load` pour la persistance des onglets.

---

## Registry de streams — Main process — `app/src/ipc/handlers/agent.ts`

Multi-concurrent.

**`activeStreams: Map<string, AbortController>` :**
Remplace le scalaire `currentAbortController`. Chaque stream a son propre controller indexé par `streamId`.

**`stream(streamId, messages, model)` :**
Crée un `AbortController`, l'enregistre dans la map, yield les chunks. Le `finally` block appelle `cleanupStream()`.

**`cleanupStream(streamId, controller)` :**
Ne supprime l'entrée que si le controller stocké correspond encore — guard contre les UUID réutilisés (improbable mais robuste).

**`cancel(streamId)` :**
Lookup dans `activeStreams`, abort + delete. No-op si le stream n'existe pas (déjà terminé, déjà annulé, jamais démarré).

**Interfaces exportées :**
`StreamChunkPayload`, `StreamErrorPayload`, `StreamEndPayload`.

---

## Persistance des onglets — `app/src/ipc/handlers/database.ts`

**`PersistedTabsData` :**
```ts
{ tabs: Array<{ id, chatId, title, worktree }>, activeTabId: string | null }
```

**`saveTabs(data)` :**
Écrit en JSON dans `database/tabs.json`.

**`loadTabs()` :**
Lit le fichier. Retourne `null` si ENOENT (premier lancement).

---

## TabStreamProvider — `app/src/providers/tab-stream-provider.tsx`

Provider React scopé par onglet.

**Fournit via `useTabStream()` :**
`tabId`, `currentStreamId`, `setCurrentStreamId`.

**Miroir vers TabStore :**
`setCurrentStreamId` appelle `tabStore.getState().setTabStreamId(tabId, id)` pour que `closeTab` puisse trouver le stream à annuler.

**Cleanup on unmount :**
Appelle `setTabStreamId(tabId, null)` au démontage.

**Wrapping :**
Chaque `ChatPage` et `DraftPage` est wrappé dans `<TabStreamProvider tabId={tabId}>`.

---

## ChatPage — `app/src/components/chat/chat-page.tsx`

Refactorisé.

**Props :**
Accepte `tabId`, `chatId`, `isActive` depuis `TabPanelStack`.

**État local :**
`localChat: SavedChat | null` chargé via `window.electronAPI.database.getChatById(chatId)` au mount — indépendant du slot global `chatStore.currentChat`.

**Push vers store quand actif :**
`useEffect` conditionné sur `isActive && localChat` appelle `setCurrentChat(localChat)`. Dépend aussi de `localChat` pour couvrir le cas async du premier chargement.

**Miroir store→local :**
Quand actif, surveille `storeChat` pour refléter les mutations externes (worktree depuis la titlebar). Guard par égalité de référence pour éviter les boucles.

**Onglet inactif :**
Les updates persistent directement via `window.electronAPI.database.updateChat()` sans toucher au store partagé.

---

## DraftPage — `app/src/components/chat/draft-page.tsx`

Refactorisé.

**Props :**
`tabId`, `isActive`.

**Construction locale du draft :**
Au mount, lit les `globalFileExclusions` depuis les settings, hérite du `worktree` de l'onglet via `tabStore.getState()`, construit un `DraftChat` complet en local.

**Push vers store :**
Même pattern que ChatPage — `setCurrentDraft(localDraft)` quand actif.

**Promotion :**
`handlePromote()` appelle `promoteDraft()` puis `updateTabChatId(tabId, newId)` + `navigate('/chat/$id', { replace: true })`.

**`DEFAULT_MODEL_ID` :**
`'anthropic/claude-3.5-sonnet'` (constante locale).

---

## Footer — `app/src/components/chat/footer.tsx`

Refactorisé.

**Streaming per-tab :**
Lit `currentStreamId` via `useTabStream()`, souscrit à `state.streams.get(currentStreamId)?.isStreaming` au lieu d'un flag global.

**Guard draft concurrent :**
`isBlockedByDraftStream` calculé via `isAnyDraftStreaming(tabs, tabStreamIds, tabId)`. Désactive visuellement le bouton Send si un autre draft streame déjà.

**TODO documenté :**
Commentaire référençant l'issue 11 pour le cas multi-draft futur.

**`handleSend` :**
Après `sendMessages()`, appelle `setCurrentStreamId(streamId)` pour binder le stream au tab.

---

## StreamingPlugin — `app/src/editor/plugins/streaming-plugin/streaming-plugin.tsx`

Refactorisé.

**Isolation par tab :**
Souscrit uniquement à `streams.get(currentStreamId)` via `useTabStream()`. Ref `activeStreamId` capture l'ID au démarrage pour le passer à `endStreaming()` après reset de `wasStreaming`.

**`startStreaming(streamId)` :**
Appelle `setStreamingMessageId(streamId, assistantMsgId)` sur le store agent.

**`endStreaming(streamId)` :**
Appelle `setStreamingMessageId(streamId, null)`.

**Toutes les `editor.update()` tagées `{ tag: 'streaming' }` :** inchangé.

**`appendContent` :**
Lecture de la root au lieu de `editor.getEditorState().read()` — simplification.

---

## ShortcutsPlugin — `app/src/editor/plugins/shortcuts-plugin/shortcuts-plugin.tsx`

Refactorisé.

**Streaming per-tab :**
`isStreaming` lu depuis le stream courant du tab. `cancelStream(currentStreamId)` sur Escape.

**Guard draft :**
`isBlockedByDraftStream` identique au Footer — bloque `Cmd+Enter` si un autre draft streame.

**Post-send :**
`setCurrentStreamId(streamId)` après envoi réussi.

---

## MessageBadgeNode — `app/src/editor/nodes/message-badge-node.tsx`

**Composant :**
Utilise `useTabStream()` pour obtenir `currentStreamId`, puis lit `state.streams.get(currentStreamId)` pour `isStreaming` et `streamingMessageId`.

**Spinner conditionnel :**
Affiché si le stream est actif, le rôle est `assistant`, et le `messageId` correspond au `streamingMessageId` du stream.

---

## Routes — Pattern `() => null`

- `app/src/routes/index.tsx`
- `app/src/routes/draft.tsx`
- `app/src/routes/chat.$id.tsx`

Exportent `component: () => null`. Existent uniquement pour que TanStack Router reconnaisse les URL. Le rendu réel est géré par `TabPanelStack`.

---

## Root Layout — `app/src/routes/__root.tsx`

Refactorisé.

**Restauration des onglets au démarrage :**
`useEffect` appelle `loadTabs()`, filtre les draft tabs (non restaurés), appelle `restoreTabs()` ou `openTab()` si aucun onglet sauvegardé.

**Sync titre/worktree :**
Deux `useEffect` surveillent `currentChat.name`/`currentDraft.name` et `worktree` pour les propager au tab actif via `updateTabTitle`/`updateTabWorktree`.

**Layout :**
`WindowTitleBar` + `TabBar` + zone de contenu (`flex-1 relative`). À l'intérieur : `TabPanelStack` (toujours monté, caché quand route non-tab) + `<Outlet />` (z-10, pour settings/history).

**Détection route tab :**
`isTabRoute = pathname === '/' || '/draft' || startsWith('/chat/')`.

---

## WindowTitleBar — `app/src/components/layout/title-bar.tsx`

Refactorisé.

**Worktree depuis TabStore :**
Lit `activeTab.worktree` au lieu de `currentChat.worktree` / `currentDraft.worktree`.

**`handleSelectWorktree` :**
Ouvre le dialog natif, propage le chemin vers le store chat (draft ou saved) ET vers `tabStore.updateTabWorktree(activeTabId, path)`.

---

## Cmd+click — Ouverture en nouvel onglet

**`app/src/lib/tab-navigation.ts` :**
Exporte `openChatInNewTab(chatId, navigate)` — appelle `tabStore.getState().openTab(chatId)` + `navigate('/chat/$id')`.

**`ChatHistoryDropdown` :**
Intercepte `Cmd+click` / `Ctrl+click` via `controlOrMeta()`, appelle `openChatInNewTab`.

**`ChatHistoryPage` :**
Même pattern — `handleLinkClick` détecte le modifier, `onOpenInNewTab` prop propagé à chaque `ChatItem`.

---

## StoreProvider — `app/src/providers/store-provider.tsx`

**Ajout de `tabStore` :**
Dans le context value.

**Hook `useTabStore` :**
Nouvelle fonction exposée, même pattern que les autres (`useStore(store.tabStore, selector)`).

**`resetAllStores` :**
Inclut `tabStore.getState().reset()`.

---

## ChatStore — `app/src/stores/chat-store.ts`

**`setCurrentDraft(draft: DraftChat | null)` :**
Nouvelle action pour que `DraftPage` puisse pousser son draft local dans le store sans passer par `initDraft()`.

**Interface `ChatStoreState` :**
Ajout de `setCurrentDraft` dans le type.

---

## `main.ts` — Modification mineure

`createMainWindow()` est maintenant `await`-é. `app.on('activate')` est `async`.

---

## Documentation mise à jour

### `docs/STORES.md`
Ajout de `tab-store.ts` et `tab-stream-provider.tsx` dans la liste des fichiers. Section complète `Tab Store` documentant shape, stream association, persistance, et `TabStreamProvider`. Mise à jour d'`AgentStore` pour refléter le pattern `Map<streamId, StreamState>`, le retour de `streamId` par `sendMessages`, et la suppression de `streamingChatKey`. Note sur `streamCleanups` module-level.

### `docs/FRONTEND.md`
Arbre de bootstrap mis à jour (TabBar, TabPanelStack). Route table avec `TabPanelStack → DraftPage/ChatPage`. Section `Tabs` complète (tabStore, TabBar, TabPanelStack, TabStreamProvider, per-tab local state, open in new tab, draft streaming constraint). Layout structure revue.

### `docs/EDITOR.md`
`ShortcutsPlugin` table mise à jour (guard draft, `setCurrentStreamId`). `StreamingPlugin` lifecycle mis à jour (per-stream state, `activeStreamId` ref, `streamId` passé à start/end). Tab coupling documenté.

### `docs/NODES.md`
`MessageBadgeNode` enrichi — toggle de rôle interactif, indicateur streaming lié à `useTabStream()` + `useAgentStore()`. Providers requis documentés. Conventions mises à jour sur les dépendances de providers pour `DecoratorNode`.

### `docs/IPC.md`
Section multi-stream routing ajoutée. `AgentEvents` signature mise à jour (`streamId` en premier paramètre). Payloads documentés. Section `cancel(streamId)` ajoutée. Channel naming étendu (`db:tabs:save`, `db:tabs:load`, domaine `menu`). Gotcha sur le drain ajoutée.

### `docs/OVERVIEW.md`
Arbre de fichiers mis à jour. Table des stores (4 stores). Send message flow complet avec `streamId`. Routing model avec tabs documenté. Bootstrap sequence complétée (étapes 4-5 ajoutées).
