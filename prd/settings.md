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
  "appearance": "system" // ou "light" / "dark"
}
```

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