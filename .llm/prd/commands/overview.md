# Système de commandes

## Vue d'ensemble

Le système de commandes permet d'insérer du contenu structuré dans l'éditeur via des commandes préfixées par `/`. Toutes les commandes, qu'elles soient natives ou custom, partagent la même structure d'output et le même comportement.

## Déclenchement

Taper `/` dans l'éditeur affiche un dropdown avec la liste des commandes disponibles et leur description.

## Architecture des commandes

### Types de commandes

**Commandes natives :**
- `/file` : Insertion de fichiers/dossiers depuis le worktree
- `/prompt` : Insertion de prompts depuis la bibliothèque

**Commandes custom :**
- Stockées dans le folder `commands/`
- Écrites en Python
- Chargées automatiquement au démarrage
- Structure standardisée obligatoire

### Structure uniforme de l'output

**Tous les outputs de commandes suivent la même structure :**

Collapsed
> [COMMAND_ICON] /command-name arg1 arg2

Uncollapsed
v [COMMAND_ICON] /command-name arg1 arg2
```
[Full content when expanded]
```

**Caractéristiques communes :**
- Bloc collapsable/dépliable (collapsed par défaut)
- Header avec :
  - Icône distinctif de la commande
  - Commande complète utilisée (ex: `/file src/app.ts` ou `/my-command --option value`)
- État collapsed : Affiche un preview condensé avec icône
- État expanded : Affiche le contenu complet
- Contenu en **pur markdown** après insertion
- **Tout reste éditable** (header inclus)
- Pas de synchronisation après insertion (contenu statique)

**Différenciation visuelle :**
- Chaque type de commande a son propre icône
- Preview condensé adapté au type de contenu
- Même structure de bloc pour toutes

## Input : Arguments des commandes

Les commandes peuvent accepter des arguments de différentes manières :

**Syntaxe générale :**
```
/command-name arg1 arg2 --option value
```

**Exemples :**
- `/file src/app.ts` : Un seul argument (path)
- `/prompt task-description` : Un seul argument (nom du prompt)
- `/search --query "hello world" --limit 10` : Arguments avec options
- `/analyze folder/ --recursive --format json` : Arguments multiples

**Parsing :**
- Arguments séparés par des espaces
- Support des quotes pour arguments avec espaces
- Options préfixées par `--` ou `-`
- Gestion des arguments positionnels et nommés

## Comportement après insertion

**Statique :**
- Header de la commande est statique
- Le contenu inséré ne se met jamais à jour automatiquement
- Si le fichier source change, l'insertion reste identique
- Édition manuelle possible à tout moment

**Éditable :**
- Contenu modifiable (markdown complet)
- Aucune validation après édition

**Collapse/Expand :**
- Clic sur le header pour toggle l'état
- État sauvegardé avec le chat
- Permet de garder le chat lisible avec beaucoup de contenu

## Création d'une commande custom

### Structure obligatoire

```
commands/
└── my-command/
    ├── config.json
    └── main.py
```

### `config.json`

Définit les métadonnées de la commande chargées par le front :

```json
{
  "name": "my-command",
  "description": "Description courte pour l'autocomplete",
  "icon": "🔧"
}
```

**Champs :**
- `name` : Identifiant unique de la commande (utilisé après `/`)
- `description` : Texte affiché dans le dropdown d'autocomplete
- `icon` : Emoji ou caractère affiché dans le header

### `main.py`

Script Python qui contient la logique de la commande.

**Contraintes :**
- Doit pouvoir recevoir des arguments
- Doit avoir accès au worktree et à la codebase
- Doit pouvoir interagir avec le filesystem local
- Doit retourner du markdown

## Chargement au démarrage

1. Scan du folder `commands/`
2. Pour chaque sous-folder :
   - Validation de la structure (`config.json` + `main.py`)
   - Parsing du `config.json`
   - Enregistrement de la commande
3. Les commandes valides apparaissent dans l'autocomplete après `/`

## Exécution et communication Python ↔ Application

**Problématique :**
Il faut trouver une solution propre pour faire communiquer l'application Electron avec les scripts Python.

**Besoins :**
- Passer les arguments de la commande au script Python
- Fournir les métadonnées (worktree path, chat_id, etc.)
- Récupérer l'output en markdown
- Permettre au Python d'interagir avec le filesystem et la codebase

**Hypothèse : API REST**
Une solution possible serait d'exposer chaque commande via une API REST. Cela permettrait une communication claire et découplée entre l'application et les scripts Python.

**À investiguer :**
- Meilleure méthode de communication (API REST, autre protocol, exécution directe, etc.)
- Gestion du cycle de vie des processus Python
- Passage des arguments et métadonnées
- Récupération de l'output
- Gestion des erreurs et timeouts

Cette partie nécessite une investigation technique approfondie pour déterminer la solution la plus propre et maintenable.