# Système de commandes

## Déclenchement

Taper `/` dans l'éditeur affiche un dropdown avec la liste des commandes disponibles et leur description.

## Commandes natives

Deux commandes obligatoires incluses dans le projet :
- `/file` : Insertion de fichiers/dossiers
- `/prompt` : Insertion de prompts depuis la bibliothèque

Les autres commandes sont custom et optionnelles.

## `/file` - Insertion de fichiers

**Autocomplétion :**
- Après `/file`, taper pour filtrer les résultats
- Recherche fuzzy : match sur n'importe quelle partie du path (ex: `/file p` match `prd/` et `dump.md`)
- Navigation dans l'arborescence du worktree

**Insertion - Fichier unique :**
```markdown
```extension path/to/file.ext
[contenu du fichier]
```
```

**Insertion - Dossier :**
- Chaque fichier du dossier est inséré individuellement
- Filtrage automatique selon liste d'extensions exclues (définie dans settings)

**Affichage :**
- Bloc collapsable/dépliable
- Header : Extension + path complet du fichier
- État collapsed : Affiche une version condensée avec icône
- Tout reste éditable (pur markdown)

## `/prompt` - Insertion de prompts

**Autocomplétion :**
- Après `/prompt`, taper pour filtrer par nom
- Liste des prompts disponibles dans la bibliothèque

**Insertion :**
- Bloc collapsable/dépliable
- Contenu en pur texte (pas de code block)
- Header avec nom du prompt et icône distinctif
- État collapsed différent visuellement de `/file`
- Tout reste éditable

## Comportement général

- Toutes les commandes insèrent du markdown pur
- Contenu statique après insertion (pas de synchronisation)
- Blocs collapsables pour garder le chat lisible
- Édition libre du contenu inséré