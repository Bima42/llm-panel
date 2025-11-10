## `/file` - Insertion de fichiers

**Autocomplétion :**
- Après `/file`, taper pour filtrer les résultats
- Recherche fuzzy : match sur n'importe quelle partie du path (ex: `/file p` match `prd/` et `dump.md`)
- Navigation dans l'arborescence du worktree
- **Les fichiers/dossiers exclus n'apparaissent pas dans l'autocomplétion**

**Filtrage :**
- Utilise les `fileExclusions` du chat actuel (pas les exclusions globales)
- Applique les patterns sur le worktree
- Les fichiers matchant un pattern sont invisibles dans l'autocomplétion

**Insertion - Fichier unique :**
```markdown
```extension path/to/file.ext
[contenu du fichier]
```
```

**Insertion - Dossier :**
- Chaque fichier du dossier est inséré individuellement
- Filtrage automatique selon les `fileExclusions` du chat actuel

**Affichage :**
- Bloc collapsable/dépliable
- Header : Extension + path complet du fichier
- État collapsed : Affiche une version condensée avec icône
- Tout reste éditable (pur markdown)
