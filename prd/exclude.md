# Configuration d'exclusion de fichiers

## Vue d'ensemble

Chaque chat possède sa propre configuration d'exclusion de fichiers, initialisée depuis les settings globaux mais modifiable indépendamment.

## Déclenchement

Clic sur le bouton **ignore** dans la navbar ouvre une modal.

## UI de la modal

**Éléments :**
- Titre : "File exclusions"
- Zone de texte multiligne (style `.gitignore`)
- Compteur de patterns actifs en temps réel
- Bouton "Reset to default" : Recharge les `globalFileExclusions` depuis settings.json
- Bouton "Save" : Sauvegarde la configuration pour ce chat uniquement

## Format

```
node_modules/
*.sql
dist/
.git/
build/
*.log
```

**Syntaxe :**
- Un pattern par ligne
- Patterns identiques à `.gitignore` (globs standards)
- Support de `*`, `**`, `?`
- Lignes vides ignorées
- Commentaires avec `#` ignorés
- Case-sensitive

## Comportement

**Initialisation :**
- Nouveau chat → `fileExclusions` = copie de `globalFileExclusions`
- Les modifications dans settings.json n'affectent **pas** les chats existants

**Édition :**
- Modifications locales au chat actuel uniquement
- Sauvegarde dans le fichier JSON du chat
- "Reset to default" recharge depuis settings.json (écrase les modifications locales)

**Utilisation :**
- La commande `/file` utilise toujours les `fileExclusions` du chat actuel
- Pas de référence aux `globalFileExclusions` pendant l'utilisation
- Filtrage appliqué sur le worktree avant affichage de l'autocomplétion

## Impact sur `/file`

- Les fichiers/dossiers matchant un pattern sont **invisibles** dans l'autocomplétion
- Impossible d'insérer un fichier exclu (même en tapant le path complet)
- Les exclusions s'appliquent récursivement dans les dossiers