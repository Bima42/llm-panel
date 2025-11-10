# Page principale - Éditeur de chat

## Vue d'ensemble

Interface minimaliste centrée sur l'éditeur, divisée en trois zones : navbar (top), éditeur (center), footer (bottom).

## Navbar

**Structure de gauche à droite :**

- **Nom du folder** : Affiche le worktree actuel
- **Titre du chat** : Éditable, vide (blank) si nouveau chat
- **Bouton ignore** : Ouvre la modal de configuration d'exclusion de fichiers
- **Bouton `+`** : Crée un nouveau chat vide
- **Bouton liste** : Ouvre la page d'historique des chats
- **Bouton code `</>`** : Ouvre le panel de gestion des prompts
- **Bouton `...`** : Ouvre la page des settings

## Zone d'édition

**Messages :**
- Alternance messages **You** et **Agent**
- Clic sur la box du message pour changer le type (You ↔ Agent)
- Tout le contenu est en markdown éditable
- Pas de rendering markdown (sauf coloration syntaxique)
- **UI uniforme** : Pas de différenciation visuelle entre types de messages (pas de couleurs différentes, juste des box simples et épurées)

**Interactions :**
- `Shift + Enter` : Ajoute une nouvelle section de message
- Édition libre de tous les messages existants
- **Paste d'images** : Support du collage d'images dans les messages You (combinaison texte + images)

**État de génération :**
- Le badge **Agent** affiche un état loading pendant la génération
- `Esc` : Stoppe la génération en cours

## Footer

**Structure de gauche à droite :**

- **Compteur de tokens** : Format `X.Xk / XXXk` (ex: `2.8k / 200k`)
- **Modèle sélectionné** : Affiche le modèle actuel avec icône (ex: `Claude Sonnet 4.5`)
- **Bouton Send** : Envoie le message (raccourci clavier disponible)

### Sélection de modèle

**Déclenchement :**
- Clic sur le sélecteur de modèle dans le footer ouvre un dropdown

**Chargement des modèles :**
- Fetch de tous les modèles disponibles via l'API OpenRouter à chaque ouverture du dropdown
- Liste complète des modèles avec leurs noms et icônes

**Recherche :**
- Fuzzy search intégrée au dropdown
- Filtrage en temps réel pendant la saisie
- Match sur n'importe quelle partie du nom du modèle

**Sélection :**
- Clic sur un modèle : Sélection et fermeture du dropdown
- Le modèle sélectionné s'affiche dans le footer avec son icône
- Le context window du modèle est utilisé pour le compteur de tokens