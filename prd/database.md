# Base de données locale - JSON Files

## Vue d'ensemble

L'application utilise une base de données **JSON locale** basée sur le système de fichiers. Toutes les données sont stockées dans un dossier dédié, organisé en structure simple.

## Localisation du dossier

Le dossier de données est créé automatiquement dans l'emplacement standard de l'OS :

```
macOS: ~/Library/Application Support/llm-panel/
Linux: ~/.config/llm-panel/
```

Accessible via : `app.getPath('userData')` dans Electron.

## Structure du dossier

```
llm-panel/
├── chats/
│   ├── [uuid-1].json
│   ├── [uuid-2].json
│   └── [uuid-3].json
├── prompts/
│   ├── [uuid-1].json
│   ├── [uuid-2].json
│   └── [uuid-3].json
└── settings.json
```

### `/chats`
- Un fichier JSON par chat sauvegardé
- Nom du fichier = UUID du chat
- Contient tout l'historique et la configuration du chat

### `/prompts`
- Un fichier JSON par prompt
- Nom du fichier = UUID du prompt
- Contient le contenu et les métadonnées

### `settings.json`
- Fichier unique de configuration globale
- Créé avec valeurs par défaut au premier lancement

## Formats de données

### Chat (`chats/[uuid].json`)
```json
{
  "id": "uuid",
  "name": "Nom du chat",
  "worktree": "/path/to/worktree",
  "model": "model-id",
  "createdAt": 1234567890,
  "updatedAt": 1234567890,
  "fileExclusions": [
    "node_modules/",
    "*.sql",
    "dist/"
  ],
  "messages": [
    {
      "id": "uuid",
      "type": "user" | "agent",
      "content": "...",
      "timestamp": 1234567890
    }
  ]
}
```

### Prompt (`prompts/[uuid].json`)
```json
{
  "id": "uuid",
  "name": "Nom du prompt",
  "content": "Contenu du prompt...",
  "createdAt": 1234567890,
  "updatedAt": 1234567890
}
```

### Settings (`settings.json`)
```json
{
  "appearance": "system",
  "globalFileExclusions": [
    "node_modules/",
    ".git/",
    "dist/",
    "build/",
    "*.log"
  ]
}
```

## Opérations

Toutes les opérations utilisent le module Node.js `fs/promises` :

- **Lecture** : `fs.readFile()` + `JSON.parse()`
- **Écriture** : `JSON.stringify()` + `fs.writeFile()`
- **Suppression** : `fs.unlink()`
- **Liste** : `fs.readdir()`

### Initialisation au premier lancement

```typescript
// Création des dossiers si inexistants
await fs.mkdir(path.join(APP_FOLDER, 'chats'), { recursive: true });
await fs.mkdir(path.join(APP_FOLDER, 'prompts'), { recursive: true });

// Création du settings.json avec valeurs par défaut
if (!fs.existsSync(path.join(APP_FOLDER, 'settings.json'))) {
  await fs.writeFile(
    path.join(APP_FOLDER, 'settings.json'),
    JSON.stringify(DEFAULT_SETTINGS, null, 2)
  );
}
```

## Avantages de cette approche

- **Simplicité** : Pas de serveur de base de données à gérer
- **Portabilité** : Le dossier peut être copié, sauvegardé, synchronisé
- **Transparence** : Fichiers lisibles et éditables manuellement
- **Performance** : Suffisante pour l'usage local (quelques dizaines/centaines de fichiers max)
- **Zéro configuration** : Fonctionne immédiatement après installation

## Gestion des erreurs

Les erreurs courantes à gérer :

- **ENOENT** : Fichier inexistant (chat/prompt supprimé)
- **Parse error** : JSON corrompu (restauration depuis backup ou valeurs par défaut)
- **Permission denied** : Problème de droits d'accès au dossier