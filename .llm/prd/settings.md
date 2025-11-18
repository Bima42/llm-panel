# Page Settings

## Format

Éditeur JSON brut dans une modal.

## Accès

Bouton `...` dans la navbar ouvre la modal settings.

## Structure

**Fichier :** `settings.json` stocké localement

**Paramètres initiaux :**
```json
{
  "appearance": "system",
  "globalFileExclusions": [
    "node_modules/",
    ".git/",
    "dist/",
    "build/",
    "*.log",
    ".next/",
    ".cache/",
    "coverage/",
    "*.sql"
  ]
}
```

## Paramètres

### `appearance`
- Valeurs possibles : `"system"`, `"light"`, `"dark"`
- Thème de l'application

### `globalFileExclusions`
- Array de patterns d'exclusion (format `.gitignore`)
- Utilisé comme **valeur par défaut** lors de la création d'un nouveau chat
- Chaque nouveau chat est initialisé avec une copie de ces patterns
- Modifiable dans le JSON des settings

## Comportement

- Édition directe du JSON dans la modal
- Sauvegarde manuelle des modifications
- Configuration globale pour toute l'application
- Extensible : possibilité d'ajouter de nouveaux paramètres facilement

## Évolution future

Structure prête à accueillir :
- API keys
- Shortcuts
- Autres paramètres selon besoins