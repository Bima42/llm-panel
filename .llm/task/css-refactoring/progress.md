### ✅ **Partie 1 : Mise en Place des Fondations Sémantiques**

-   **Définition des variables de couleurs sémantiques** dans `styles.css` pour décrire la fonction des couleurs (`--background`, `--foreground`, `--border`, `--accent`, `--card`, etc.).
-   **Intégration du support Dark Mode** natif via la classe `.dark`, qui redéfinit les variables sémantiques sans nécessiter de classes `dark:` dans les composants.
-   **Application de la police `font-mono` globalement** à toute l'application via le `body` pour unifier la typographie.
-   **Configuration de `tailwind.config.ts`** pour exposer les nouvelles variables CSS en tant que classes utilitaires (`bg-background`, `text-foreground`, `border-border`).

### ✅ **Partie 2 : Refactoring de l'Ensemble des Composants**

-   **Standardisation des fonds** : Remplacement de `bg-neutral-0`, `bg-neutral-50`, etc., par `bg-background`, `bg-card` (pour les popups) et `bg-muted` (pour les sidebars).
-   **Uniformisation des textes** : Utilisation de `text-foreground` pour les textes principaux et `text-muted-foreground` pour les textes secondaires, labels et placeholders.
-   **Harmonisation des interactions** : Remplacement de toutes les variations de `hover:bg-neutral-*` par la classe unique `hover:bg-accent`.
-   **Centralisation des boutons d'action** : Utilisation de `bg-secondary` (et `hover:bg-secondary-hover`) pour les boutons "Annuler" et `bg-destructive` (et `hover:bg-destructive-hover`) pour les boutons "Supprimer".
-   **Nettoyage du code** : Suppression de toutes les classes `dark:` et `font-mono` des composants, car elles sont maintenant gérées globalement.
-   **Périmètre couvert** : L'ensemble des composants des dossiers `chat/`, `dialog/`, `prompts/` et `settings/`.

### ✅ **Partie 3 : Correction et Finalisation des Bordures**

-   **Diagnostic du problème des bordures** en Dark Mode, identifié comme un contraste de couleur trop élevé.
-   **Ajustement de la variable `--border`** dans `styles.css` pour utiliser une couleur plus subtile en Dark Mode (`--border: var(--neutral-50);`).
-   **Correction de l'implémentation** dans tous les composants concernés en remplaçant la classe `border` par `border border-border` pour forcer l'utilisation de la variable sémantique personnalisée.