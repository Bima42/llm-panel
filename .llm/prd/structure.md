# Structure technique et stockage

## Architecture générale

Application Electron avec accès complet à la machine locale pour la lecture/écriture de fichiers et l'exécution de commandes Python.

## Folder de l'application

L'application fonctionne comme Obsidian : tout est installé dans un folder spécifique sur la machine locale.

**Structure du folder :**
```
app-folder/
├── settings/
├── chats/
├── prompts/
└── commands/
```

## Stockage

### Format

Tous les fichiers sont en JSON ou markdown, stockés localement.

### Structure détaillée

#### `/settings`
- `settings.json` : Configuration globale de l'application
  - Contient `globalFileExclusions` : patterns par défaut pour tous les nouveaux chats

#### `/chats`
- Un fichier JSON par chat sauvegardé
- Contient tout l'historique du chat en markdown
- **Structure d'un chat :**
```json
{
  "id": "uuid",
  "name": "Nom du chat",
  "worktree": "/path/to/worktree",
  "model": "model-id",
  "createdAt": "timestamp",
  "updatedAt": "timestamp",
  "fileExclusions": [
    "node_modules/",
    "*.sql",
    "dist/"
  ],
  "messages": [...]
}
```

**Champ `fileExclusions` :**
- Array de patterns d'exclusion spécifiques à ce chat
- **Initialisé avec une copie de `globalFileExclusions`** lors de la création du chat
- Modifiable via la modal de configuration d'exclusion (bouton ignore)
- Utilisé par la commande `/file` pour filtrer les fichiers du worktree
- Indépendant des settings globaux après création (modifications locales au chat)

#### `/prompts`
- Un fichier par prompt
- Format texte simple
- Métadonnées (nom, date de création, etc.)

#### `/commands`
- Un folder par commande custom
- Structure obligatoire identique pour toutes les commandes
- Chargement automatique au démarrage de l'application

## Système de commandes

### Commandes natives (obligatoires)

Deux commandes incluses dans l'application :
- `/file` : Accès au worktree
- `/prompt` : Accès à la bibliothèque de prompts

### Commandes custom

**Structure d'une commande :**
```
commands/
└── my-command/
    ├── config.json      # Métadonnées (nom, description, etc.)
    └── main.py          # Script Python exécutable
```

**Contraintes :**
- Toutes les commandes **doivent** respecter la même structure
- Output obligatoirement en markdown (texte)
- Chargement automatique au démarrage

**Comportement :**
- L'output est inséré dans l'éditeur
- Bloc **collapsed par défaut**
- Header avec :
  - Nom de la commande
  - Commande utilisée (ex: `/my-command arg1 arg2`)
  - Métadonnées si nécessaire

### Exécution Python

L'application Electron doit pouvoir :
- Détecter l'environnement Python de la machine
- Exécuter les scripts Python des commandes custom
- Récupérer l'output (stdout) pour l'insérer dans l'éditeur

## Chargement au démarrage

**Séquence :**
1. Lecture du folder `commands/`
2. Validation de la structure de chaque commande
3. Chargement des métadonnées (`config.json`)
4. Enregistrement des commandes disponibles
5. Les commandes apparaissent dans l'autocomplete après `/`

## Base de données JSON

Pas de base de données traditionnelle, tout repose sur :
- Fichiers JSON pour la configuration et les métadonnées
- Fichiers texte/markdown pour le contenu
- Structure de folders pour l'organisation

**Avantages :**
- Simplicité maximale
- Portabilité totale
- Édition manuelle possible
- Pas de dépendances externes