# Plan de Refactoring CSS - Version Finale

## 1. Résumé de la Stratégie

L'objectif de ce refactoring est de simplifier le développement, de garantir la cohérence visuelle de l'application et de faciliter la maintenance des styles.

**Ce qui a été accompli :**

1.  **Création de Variables de Couleurs Sémantiques** : Dans `styles.css`, nous avons défini une palette de variables CSS qui décrivent la *fonction* d'une couleur plutôt que sa valeur. Par exemple, au lieu de `neutral-0`, nous utilisons `--background`. Cela permet de changer le thème de toute l'application en modifiant un seul fichier.
2.  **Configuration de Tailwind CSS** : Dans `tailwind.config.ts`, nous avons exposé ces nouvelles variables pour qu'elles soient utilisables via des classes utilitaires simples et intuitives (ex: `bg-background`, `text-foreground`, `border`).
3.  **Application d'une Police Globale** : Nous avons défini la police `font-mono` comme police par défaut pour toute l'application directement dans `styles.css`, éliminant le besoin de la spécifier manuellement dans les composants.

**Principe fondamental :** Si un style est utilisé plus d'une fois, il mérite une variable sémantique. Sinon, on le laisse en `neutral-*` car c'est un cas unique et spécifique.

---

## 2. Fichiers de Configuration Finaux

### `llm-panel/app/src/styles/styles.css`

```css
@tailwind base;
@tailwind components;
@tailwind utilities;

@layer base {
  body {
    @apply font-mono;
  }

  :root {
    /* --- Palette de base (inchangée) --- */
    --neutral-0: 255 255 255;
    --neutral-50: 250 250 250;
    --neutral-100: 245 245 245;
    --neutral-200: 229 229 229;
    --neutral-300: 212 212 212;
    --neutral-400: 163 163 163;
    --neutral-500: 115 115 115;
    --neutral-600: 82 82 82;
    --neutral-700: 64 64 64;
    --neutral-800: 38 38 38;
    --neutral-900: 23 23 23;

    /* --- Variables Sémantiques (Light Mode) --- */
    --background: var(--neutral-0);           /* Fond principal de la page */
    --foreground: var(--neutral-800);         /* Texte & icônes principaux */

    --card: var(--neutral-0);                 /* Fond des cartes, dropdowns, dialogs */
    --card-foreground: var(--neutral-800);    /* Texte dans les cartes */
    
    --muted: var(--neutral-100);              /* Fond pour sidebars, sections subtiles */
    --muted-foreground: var(--neutral-500);   /* Texte secondaire, labels, placeholders */

    --accent: var(--neutral-100);             /* Fond pour survol (hover) & sélection */
    --accent-foreground: var(--neutral-900);  /* Texte sur les éléments "accent" */

    --secondary: var(--neutral-200);          /* Fond des boutons secondaires (ex: Cancel) */
    --secondary-hover: var(--neutral-300);    /* État hover des boutons secondaires */
    --secondary-foreground: var(--neutral-800); /* Texte des boutons secondaires */
    
    --border: var(--neutral-200);             /* Bordures & séparateurs */

    --destructive: 239 68 68;                 /* Couleur pour actions de suppression (red-500) */
    --destructive-hover: 220 38 38;           /* État hover des actions destructives (red-600) */
    --destructive-foreground: var(--neutral-0); /* Texte sur la couleur destructive */
  }

  .dark {
    /* --- Palette de base (inchangée) --- */
    --neutral-0: 23 23 23;
    --neutral-50: 38 38 38;
    --neutral-100: 64 64 64;
    --neutral-200: 82 82 82;
    --neutral-300: 115 115 115;
    --neutral-400: 163 163 163;
    --neutral-500: 212 212 212;
    --neutral-600: 229 229 229;
    --neutral-700: 245 245 245;
    --neutral-800: 250 250 250;
    --neutral-900: 255 255 255;

    /* --- Variables Sémantiques (Dark Mode) --- */
    --background: var(--neutral-0);
    --foreground: var(--neutral-800);

    --card: var(--neutral-50);
    --card-foreground: var(--neutral-800);

    --muted: var(--neutral-100);
    --muted-foreground: var(--neutral-500);

    --accent: var(--neutral-200);
    --accent-foreground: var(--neutral-900);

    --secondary: var(--neutral-200);
    --secondary-hover: var(--neutral-300);
    --secondary-foreground: var(--neutral-800);

    --border: var(--neutral-200);

    --destructive: 220 38 38;                 /* red-600 */
    --destructive-hover: 185 28 28;           /* red-700 */
    --destructive-foreground: var(--neutral-0);
  }
}
```

### `llm-panel/app/tailwind.config.ts`

```ts
import type { Config } from 'tailwindcss'
import { fontFamily } from 'tailwindcss/defaultTheme'

export default {
  darkMode: ["class"],
  content: [
    "./src/**/*.{js,jsx,ts,tsx,html}"
  ],
  theme: {
    extend: {
      colors: {
        border: 'rgb(var(--border))',
        background: 'rgb(var(--background))',
        foreground: 'rgb(var(--foreground))',
        card: {
          DEFAULT: 'rgb(var(--card))',
          foreground: 'rgb(var(--card-foreground))',
        },
        secondary: {
          DEFAULT: 'rgb(var(--secondary))',
          hover: 'rgb(var(--secondary-hover))',
          foreground: 'rgb(var(--secondary-foreground))',
        },
        destructive: {
          DEFAULT: 'rgb(var(--destructive))',
          hover: 'rgb(var(--destructive-hover))',
          foreground: 'rgb(var(--destructive-foreground))',
        },
        muted: {
          DEFAULT: 'rgb(var(--muted))',
          foreground: 'rgb(var(--muted-foreground))',
        },
        accent: {
          DEFAULT: 'rgb(var(--accent))',
          foreground: 'rgb(var(--accent-foreground))',
        },
        neutral: {
          '0': 'rgb(var(--neutral-0))',
          '50': 'rgb(var(--neutral-50))',
          '100': 'rgb(var(--neutral-100))',
          '200': 'rgb(var(--neutral-200))',
          '300': 'rgb(var(--neutral-300))',
          '400': 'rgb(var(--neutral-400))',
          '500': 'rgb(var(--neutral-500))',
          '600': 'rgb(var(--neutral-600))',
          '700': 'rgb(var(--neutral-700))',
          '800': 'rgb(var(--neutral-800))',
          '900': 'rgb(var(--neutral-900))',
        }
      },
      fontFamily: {
        mono: ['"SF Mono"', ...fontFamily.mono],
      },
      fontSize: {
        'xs': '0.75rem',      // 12px
        'sm': '0.875rem',     // 14px
        'base': '1rem',       // 16px
        'lg': '1.125rem',     // 18px
      },
      borderRadius: {
        'sm': '0.25rem',      // 4px
        'md': '0.375rem',     // 6px
        'lg': '0.5rem',       // 8px
        'full': '9999px'
      },
      keyframes: {
        'fade-in': {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' }
        },
        'fade-out': {
          '0%': { opacity: '1' },
          '100%': { opacity: '0' }
        },
        'zoom-in': {
          '0%': { transform: 'scale(0.95)' },
          '100%': { transform: 'scale(1)' }
        },
        'zoom-out': {
          '0%': { transform: 'scale(1)' },
          '100%': { transform: 'scale(0.95)' }
        },
        'slide-in-from-top': {
          '0%': { transform: 'translateY(-2px)' },
          '100%': { transform: 'translateY(0)' }
        },
        'slide-in-from-bottom': {
          '0%': { transform: 'translateY(2px)' },
          '100%': { transform: 'translateY(0)' }
        },
        'slide-in-from-left': {
          '0%': { transform: 'translateX(-2px)' },
          '100%': { transform: 'translateX(0)' }
        },
        'slide-in-from-right': {
          '0%': { transform: 'translateX(2px)' },
          '100%': { transform: 'translateX(0)' }
        }
      },
      animation: {
        'spin': 'spin 1s linear infinite',
        'in': 'fade-in 0.2s ease-out, zoom-in 0.2s ease-out',
        'out': 'fade-out 0.2s ease-out, zoom-out 0.2s ease-out',
        'fade-in': 'fade-in 0.2s ease-out',
        'fade-out': 'fade-out 0.2s ease-out',
        'zoom-in': 'zoom-in 0.2s ease-out',
        'zoom-out': 'zoom-out 0.2s ease-out',
      }
    },
  },
  plugins: [
    require("tailwindcss-animate"),
  ],
} satisfies Config
```

---

## 3. Guide de Remplacement ("Mapping")

Ce tableau sert de référence rapide pour convertir les anciennes classes en nouvelles classes sémantiques.

| Ancien Motif | Nouvelle Classe Sémantique | Raison du Changement |
| :--- | :--- | :--- |
| `bg-neutral-0` (fond de page) | `bg-background` | Fond principal de l'application. |
| `text-neutral-800`, `text-neutral-700` | `text-foreground` | Texte principal. |
| `text-neutral-600`, `text-neutral-500`, `text-neutral-400` | `text-muted-foreground` | Texte secondaire, labels, placeholders, timestamps. |
| `border-neutral-200` | `border` (ou `border-border` si explicite) | Bordures et séparateurs. |
| `hover:bg-neutral-100`, `focus:bg-neutral-100`, `hover:bg-neutral-50` | `hover:bg-accent`, `focus:bg-accent` | Indique une interaction de survol. |
| `bg-neutral-0` (dropdown/dialog) | `bg-card` | Fond des éléments flottants (dropdowns, dialogs). |
| `text-neutral-800` (dans card/dialog) | `text-card-foreground` | Texte dans les éléments flottants. |
| `bg-neutral-50`, `bg-neutral-100` (sidebars, sections) | `bg-muted` | Arrière-plans subtils, sidebars. |
| `bg-neutral-200` (bouton Cancel) | `bg-secondary` | Boutons secondaires. |
| `hover:bg-neutral-300` (hover bouton Cancel) | `hover:bg-secondary-hover` | État hover des boutons secondaires. |
| `text-neutral-800` (texte bouton Cancel) | `text-secondary-foreground` | Texte des boutons secondaires. |
| `bg-red-*` (bouton Delete) | `bg-destructive` | Actions destructrices. |
| `hover:bg-red-*` (hover bouton Delete) | `hover:bg-destructive-hover` | État hover des actions destructrices. |
| `text-white`, `text-neutral-0` (sur rouge) | `text-destructive-foreground` | Texte sur actions destructrices. |
| `text-red-500`, `hover:text-red-500` | `text-destructive`, `hover:text-destructive` | Texte/icônes indiquant suppression. |
| `font-mono` | (à supprimer) | Police appliquée globalement. |

### Cas Spécifiques à Conserver

Ces styles sont uniques et spécifiques à certains composants. Ils restent en `neutral-*` ou en couleurs spécifiques :

*   `text-amber-600` dans `chat.tsx` : Indicateur "Saving...".
*   `bg-blue-50`, `border-blue-200`, `bg-green-50`, `border-green-200` dans `chat.tsx` : Coloration syntaxique des messages (user/assistant).
*   `bg-neutral-200/60` dans `prompt-list.tsx` pour l'état sélectionné -> Remplacé par `bg-accent`.

---

## 4. Plan d'Action par Fichier

Voici la liste exhaustive et détaillée des modifications à apporter à chaque composant.

---

### 📁 `llm-panel/app/src/components/chat/`

#### `chat-history-dropdown.tsx`

**Modifications :**

1.  **DropdownMenuContent** :
    *   `className="w-64 bg-neutral-0 border border-neutral-200 shadow-md"`
    *   → `className="w-64 bg-card border shadow-md"`

2.  **DropdownMenuLabel** :
    *   `className="px-2 py-1 text-xs font-normal text-neutral-500"`
    *   → `className="px-2 py-1 text-xs font-normal text-muted-foreground"`

3.  **DropdownMenuItem** (chat individuel) :
    *   `className="cursor-pointer py-1 text-xs text-neutral-800 hover:bg-neutral-100 focus:bg-neutral-100 outline-none"`
    *   → `className="cursor-pointer py-1 text-xs text-card-foreground hover:bg-accent focus:bg-accent outline-none"`

4.  **span** (timestamp) :
    *   `className="text-[10px] text-neutral-400 shrink-0"`
    *   → `className="text-[10px] text-muted-foreground shrink-0"`

5.  **DropdownMenuItem** (disabled - "No recent chats") :
    *   `className="py-1 text-xs outline-none text-neutral-500"`
    *   → `className="py-1 text-xs outline-none text-muted-foreground"`

6.  **DropdownMenuItem** (view all) :
    *   `className="cursor-pointer py-1 text-xs italic text-neutral-500 hover:bg-neutral-50 hover:text-neutral-700 focus:bg-neutral-50 focus:text-neutral-700 outline-none"`
    *   → `className="cursor-pointer py-1 text-xs italic text-muted-foreground hover:bg-accent hover:text-accent-foreground focus:bg-accent focus:text-accent-foreground outline-none"`

---

#### `chat-history-page.tsx`

**Modifications :**

1.  **div** (root container) :
    *   `className="h-screen flex flex-col bg-neutral-0 text-neutral-800"`
    *   → `className="h-screen flex flex-col bg-background text-foreground"`

2.  **li** (ChatItem) :
    *   `className="group flex items-center justify-between px-4 py-1.5 hover:bg-neutral-100 cursor-pointer transition-colors"`
    *   → `className="group flex items-center justify-between px-4 py-1.5 hover:bg-accent cursor-pointer transition-colors"`

3.  **span** (timestamp) :
    *   `className="text-xs text-neutral-400"`
    *   → `className="text-xs text-muted-foreground"`

4.  **button** (delete icon) :
    *   `className="... text-neutral-500 hover:text-red-500"`
    *   → `className="... text-muted-foreground hover:text-destructive"`

5.  **h2** (section header) :
    *   `className="px-4 pb-1 pt-2 text-xs font-semibold text-neutral-500 uppercase tracking-wider"`
    *   → `className="px-4 pb-1 pt-2 text-xs font-semibold text-muted-foreground uppercase tracking-wider"`

6.  **p** (no results message) :
    *   `className="text-sm text-neutral-500"`
    *   → `className="text-sm text-muted-foreground"`

---

#### `chat-page.tsx`

**Modifications :**

1.  **div** (root container) :
    *   `className="h-screen flex flex-col bg-neutral-0"`
    *   → `className="h-screen flex flex-col bg-background"`

---

#### `chat.tsx`

**Modifications :**

1.  **div** (no chat selected - root) :
    *   `className="flex-1 flex items-center justify-center bg-neutral-0"`
    *   → `className="flex-1 flex items-center justify-center bg-background"`

2.  **div** (no chat selected - text container) :
    *   `className="text-center text-neutral-400"`
    *   → `className="text-center text-muted-foreground"`

3.  **div** (main container with chat) :
    *   `className="flex-1 bg-neutral-0 overflow-y-auto"`
    *   → `className="flex-1 bg-background overflow-y-auto"`

4.  **h2** (section titles) :
    *   `className="text-xs font-semibold text-neutral-500 mb-3 uppercase tracking-wide"`
    *   → `className="text-xs font-semibold text-muted-foreground mb-3 uppercase tracking-wide"`

5.  **div** (chat config box) :
    *   `className="border border-neutral-200 bg-neutral-50 rounded-lg p-4 space-y-2 text-xs font-mono text-neutral-700"`
    *   → `className="border bg-muted rounded-lg p-4 space-y-2 text-xs text-foreground"`
    *   **Note :** Supprimer `font-mono` (appliqué globalement maintenant).

6.  **span** (labels dans config box - "ID:", "Title:", etc.) :
    *   `className="font-semibold text-neutral-800"`
    *   → `className="font-semibold text-foreground"`

7.  **p** (dans les exclusions) :
    *   `className="font-semibold text-neutral-800 mb-1"` → `className="font-semibold text-foreground mb-1"`
    *   `className="list-disc list-inside pl-2 text-neutral-600"` → `className="list-disc list-inside pl-2 text-muted-foreground"`
    *   `className="italic text-neutral-500"` → `className="italic text-muted-foreground"`

8.  **span** (indicateur "Saving...") :
    *   `className="text-xs text-amber-600"`
    *   → **CONSERVER** (couleur spécifique, utilisée une seule fois).

9.  **div** (editor wrapper) :
    *   `className="border border-neutral-200 rounded-lg overflow-hidden"`
    *   → `className="border rounded-lg overflow-hidden"`

10. **div** (message segments - messages section title) :
    *   `className="text-xs font-semibold text-neutral-500 mb-3 uppercase tracking-wide"`
    *   → `className="text-xs font-semibold text-muted-foreground mb-3 uppercase tracking-wide"`

11. **span** (dans les messages - role) :
    *   **CONSERVER** les `bg-blue-50 border-blue-200` et `bg-green-50 border-green-200` (coloration syntaxique spécifique).

12. **span** (status) :
    *   `className="text-xs text-neutral-500"`
    *   → `className="text-xs text-muted-foreground"`

13. **div** (metadata message) :
    *   `className="mt-2 text-xs text-neutral-400"`
    *   → `className="mt-2 text-xs text-muted-foreground"`

14. **div** (worktree section title) :
    *   `className="text-xs font-semibold text-neutral-500 mb-3 uppercase tracking-wide"`
    *   → `className="text-xs font-semibold text-muted-foreground mb-3 uppercase tracking-wide"`

15. **div** (worktree contents box) :
    *   `className="border border-neutral-200 rounded-lg max-h-60 overflow-y-auto p-2"`
    *   → `className="border rounded-lg max-h-60 overflow-y-auto p-2"`

16. **li** (worktree file) :
    *   `className="px-2 py-1.5 text-xs font-mono text-neutral-700 hover:bg-neutral-50 rounded transition-colors"`
    *   → `className="px-2 py-1.5 text-xs text-foreground hover:bg-accent rounded transition-colors"`
    *   **Note :** Supprimer `font-mono`.

---

#### `footer.tsx`

**Modifications :**

1.  **div** (root) :
    *   `className="w-full bg-neutral-0 border-t border-neutral-200 px-4 py-1.5"`
    *   → `className="w-full bg-background border-t px-4 py-1.5"`

2.  **div** (token counter) :
    *   `className="text-xs text-neutral-600 font-mono"`
    *   → `className="text-xs text-muted-foreground"`
    *   **Note :** Supprimer `font-mono`.

---

#### `navbar.tsx`

**Modifications :**

1.  **div** (root) :
    *   `className="w-full bg-neutral-0 border-b border-neutral-200 px-4 py-1.5"`
    *   → `className="w-full bg-background border-b px-4 py-1.5"`

2.  **input** (chat name) :
    *   `className="text-sm font-medium text-neutral-800 bg-transparent border-none outline-none placeholder:text-neutral-400 hover:bg-neutral-50 px-1 py-0.5 rounded transition-colors cursor-text"`
    *   → `className="text-sm font-medium text-foreground bg-transparent border-none outline-none placeholder:text-muted-foreground hover:bg-accent px-1 py-0.5 rounded transition-colors cursor-text"`

---

#### `worktree.tsx`

**Modifications :**

1.  **div** (root) :
    *   `className="w-full bg-neutral-100 border-b border-neutral-200 px-3 py-1.5 cursor-pointer hover:bg-neutral-200 transition-colors"`
    *   → `className="w-full bg-muted border-b px-3 py-1.5 cursor-pointer hover:bg-accent transition-colors"`

2.  **div** (text container) :
    *   `className="flex items-center gap-1.5 text-xs text-neutral-600"`
    *   → `className="flex items-center gap-1.5 text-xs text-muted-foreground"`

3.  **span** (path) :
    *   `className="font-mono"`
    *   → Supprimer entièrement cette classe (ou supprimer `font-mono`).

---

### 📁 `llm-panel/app/src/components/dialog/`

#### `dialog-confirmation.tsx`

**Modifications :**

1.  **DialogContent** :
    *   `className="text-neutral-800"`
    *   → `className="text-foreground"` (ou supprimer si hérité).

2.  **DialogTitle** :
    *   `className="text-neutral-900"`
    *   → `className="font-semibold text-foreground"`

3.  **DialogDescription** :
    *   `className="text-neutral-500"`
    *   → `className="text-muted-foreground"`

4.  **SimpleButton** (Cancel) :
    *   `className="px-4 py-2 text-sm bg-neutral-200 text-neutral-800 hover:bg-neutral-300 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700"`
    *   → `className="px-4 py-2 text-sm bg-secondary text-secondary-foreground hover:bg-secondary-hover"`
    *   **Note :** Supprimer tous les styles `dark:`.

5.  **SimpleButton** (Confirm) :
    *   `className="px-4 py-2 text-sm bg-red-300 text-white hover:bg-red-400 dark:bg-red-600 dark:hover:bg-red-700"`
    *   → `className="px-4 py-2 text-sm bg-destructive text-destructive-foreground hover:bg-destructive-hover"`
    *   **Note :** Supprimer tous les styles `dark:`.

---

#### `dialog-delete-chat.tsx`

**Modifications :**

*   Aucune modification directe de classes. Ce composant réutilise `ConfirmationDialog`.

---

#### `dialog-delete-prompt.tsx`

**Modifications :**

1.  **strong** :
    *   `className="font-medium text-neutral-900"`
    *   → `className="font-medium text-foreground"`

---

### 📁 `llm-panel/app/src/components/prompts/`

#### `prompt-editor.tsx`

**Modifications :**

1.  **main** (root) :
    *   `className="flex-1 flex items-center justify-center bg-neutral-0"`
    *   → `className="flex-1 flex items-center justify-center bg-background"`

2.  **p** (placeholder text) :
    *   `className="text-sm text-neutral-500"` → `className="text-sm text-muted-foreground"`
    *   `className="text-xs text-neutral-400"` → `className="text-xs text-muted-foreground"`

3.  **main** (avec prompt sélectionné) :
    *   `className="flex-1 flex flex-col p-4 bg-neutral-0"`
    *   → `className="flex-1 flex flex-col p-4 bg-background"`

4.  **input** (name) :
    *   `className="flex-grow text-lg font-semibold text-neutral-500 bg-transparent border-none outline-none placeholder:text-neutral-500 hover:bg-neutral-100 px-2 py-1 rounded transition-colors"`
    *   → `className="flex-grow text-lg font-semibold text-foreground bg-transparent border-none outline-none placeholder:text-muted-foreground hover:bg-accent px-2 py-1 rounded transition-colors"`

5.  **span** (tokens) :
    *   `className="text-xs text-neutral-500"`
    *   → `className="text-xs text-muted-foreground"`

6.  **SimpleButton** (delete - icon color) :
    *   `iconClassName="text-neutral-500 group-hover:text-red-600"`
    *   → `iconClassName="text-muted-foreground group-hover:text-destructive"`

---

#### `prompt-list.tsx`

**Modifications :**

1.  **aside** (root) :
    *   `className="w-80 border-r border-neutral-200 flex flex-col bg-neutral-50/50"`
    *   → `className="w-80 border-r flex flex-col bg-muted"`
    *   **Note :** Supprimer `/50` (opacité).

2.  **header** :
    *   `className="flex-shrink-0 p-3 flex items-center gap-2 border-b border-neutral-200"`
    *   → `className="flex-shrink-0 p-3 flex items-center gap-2 border-b"`

3.  **li** (PromptItem - sélectionné) :
    *   `className="bg-neutral-200/60 font-medium text-neutral-800"`
    *   → `className="bg-accent font-medium text-accent-foreground"`

4.  **li** (PromptItem - normal) :
    *   `className="text-neutral-600 hover:bg-neutral-100"`
    *   → `className="text-muted-foreground hover:bg-accent"`

5.  **button** (delete) :
    *   `className="... text-neutral-500 hover:text-red-500"`
    *   → `className="... text-muted-foreground hover:text-destructive"`

6.  **p** (no results) :
    *   `className="text-sm text-neutral-500"`
    *   → `className="text-sm text-muted-foreground"`

---

#### `prompts-page.tsx`

**Modifications :**

1.  **div** (root) :
    *   `className="h-screen flex bg-neutral-0 text-neutral-800"`
    *   → `className="h-screen flex bg-background text-foreground"`

---

### 📁 `llm-panel/app/src/components/settings/`

#### `settings-page.tsx` (suite)

**Modifications :**

4.  **h2** (section title) :
    *   `className="text-base font-semibold text-neutral-700 mb-1"`
    *   → `className="text-base font-semibold text-foreground mb-1"`

5.  **p** (description text) :
    *   `className="text-sm text-neutral-500 mb-3"`
    *   → `className="text-sm text-muted-foreground mb-3"`

6.  **TabsList** :
    *   `className="bg-neutral-200 p-1 rounded-lg"`
    *   → `className="bg-secondary p-1 rounded-lg"`

7.  **TabsTrigger** :
    *   `className="data-[state=active]:bg-neutral-0 data-[state=active]:shadow-md rounded-md"`
    *   → `className="data-[state=active]:bg-background data-[state=active]:shadow-md rounded-md"`

8.  **div** (loading text dans FileExclusionsSet) :
    *   `className="text-neutral-500"`
    *   → `className="text-muted-foreground"`

9.  **Textarea** :
    *   `className="min-h-[120px] text-sm font-mono"`
    *   → `className="min-h-[120px] text-sm"`
    *   **Note :** Supprimer `font-mono`.



## 8. Notes Finales

*   **Police `font-mono`** : Appliquée globalement via `body { @apply font-mono; }`. Plus besoin de la spécifier dans les composants.
*   **Pas de modificateurs d'opacité** : Toutes les variations de couleur (hover, etc.) ont leur propre variable dédiée.
*   **Cas spécifiques conservés** : Les couleurs uniques (comme `text-amber-600` pour "Saving...") restent en `neutral-*` ou en couleurs spécifiques.
*   **Système évolutif** : Si de nouveaux besoins apparaissent (ex: couleur pour "info", "warning"), on peut facilement ajouter de nouvelles variables en suivant le même pattern.