# Design System

**Path:**
- `app/src/styles/styles.css` — CSS variable definitions (neutral scale, semantic tokens, chat background) + global rules
- `app/src/styles/editor.css` — editor-specific tokens (`--md-*`, `--code-*`); imported at the top of `styles.css`
- `app/tailwind.config.ts` — color tokens, font sizes, border radius, animations, plugin declaration
- `app/src/providers/theme-provider.tsx` — theme engine (dark class, OS sync, persistence)
- `app/src/components/ui/` — primitive component library (Radix wrappers + custom components)

## Theme System (`app/src/providers/theme-provider.tsx`)

Manages the `dark` class on `<html>`, syncs with OS, and persists preference to the settings database.

**Flash prevention:** Returns `null` until `settingsStore.loadSettings()` resolves and the class is applied. The entire app renders nothing during the initial settings load — prevents a light-to-dark flash on startup.

**DOM manipulation:**
- `document.documentElement.setAttribute('data-theme', themeValue)` — `'system'` | `'light'` | `'dark'`
- `document.documentElement.classList.toggle('dark', shouldUseDarkMode)`

**OS sync:** When `data-theme === 'system'`, a native theme listener updates the `dark` class in real time. When explicitly `'light'` or `'dark'`, the listener is registered but no-ops (guarded by the `data-theme` attribute check).

**Tailwind dark mode** (`app/tailwind.config.ts`): `darkMode: ["class"]`. The `dark:` variant responds to `.dark` on `<html>` — not `@media (prefers-color-scheme)`. `ThemeProvider` is the sole controller.

**Persistence:** `setTheme(newTheme)` calls `settingsStore.updateSettings({ appearance: newTheme })` → writes to `database/settings.json` via IPC.

## CSS Variable System

### Where Definitions Live

| What is defined | File |
|-----------------|------|
| Neutral scale (`--neutral-0` → `--neutral-900`) | `app/src/styles/styles.css` |
| Semantic tokens (`--background`, `--foreground`, `--card`, etc.) | `app/src/styles/styles.css` |
| Chat background (`--chat-background`) | `app/src/styles/styles.css` |
| Markdown coloring tokens (`--md-heading`, `--md-list`, `--md-code`) | `app/src/styles/editor.css` |
| Syntax highlight tokens (`--code-keyword`, `--code-string`, etc.) | `app/src/styles/editor.css` |
| Tailwind mappings `rgb(var(--xxx))` | `app/tailwind.config.ts` |

### Inversion Principle

The neutral scale **inverts in dark mode**: `--neutral-0` switches from white to near-black. All semantic tokens reference neutral steps — they invert automatically. `--neutral-400` is the crossover point, identical in both modes.

**Two exceptions in `app/src/styles/styles.css`:**
- `--chat-background` in dark mode is a hardcoded value, not a neutral reference
- `--destructive` / `--destructive-hover` are hardcoded Tailwind red values that shift darker in dark mode

### Consumption Pattern

CSS variables reach components via Tailwind tokens (`rgb(var(--xxx))` in `app/tailwind.config.ts`). Components use `bg-xxx` / `text-xxx` / `border-xxx` classes — never direct CSS variable references.

**Exception: editor colors** (`app/src/styles/editor.css`). These tokens use hex values and are consumed via `var()` directly — in Lexical theme classes `text-[var(--code-xxx)]` (`app/src/editor/themes/editor.ts`) and in `node.setStyle()` calls from plugins. Necessary because Lexical applies these classes outside the React render tree; Tailwind cannot resolve them at build time.

## Global Styles (`app/src/styles/styles.css`)

`body { @apply font-mono; }` — monospace everywhere. No component overrides.

Two CSS rules beyond variables (their rationale is not obvious):

- `.collapsible-node.is-collapsed > :nth-child(n+3) { display: none !important; }` — hides children when node is collapsed; `!important` required to override Lexical inline styles
- `.code-block > p { margin-bottom: 0; }` — defined in `app/src/styles/editor.css`; without it, the Lexical theme applies `mb-1 last:mb-0` to `ParagraphNode`s inside code blocks, creating visible gaps between code lines

## Primitive Library (`app/src/components/ui/`)

**Radix wrappers** — thin Tailwind layer over Radix/third-party primitives. Never replace with a custom implementation: Radix handles accessibility, keyboard navigation, and focus management.

| File | Package |
|------|---------|
| `dialog.tsx` | `@radix-ui/react-dialog` |
| `dropdown-menu.tsx` | `@radix-ui/react-dropdown-menu` |
| `popover.tsx` | `@radix-ui/react-popover` |
| `tabs.tsx` | `@radix-ui/react-tabs` |
| `toggle.tsx` | `@radix-ui/react-toggle` |
| `tooltip.tsx` | `@radix-ui/react-tooltip` |
| `scroll-area.tsx` | `@radix-ui/react-scroll-area` |
| `separator.tsx` | `@radix-ui/react-separator` |
| `command.tsx` | `cmdk` |

**Custom components:**

| File | Role |
|------|------|
| `button.tsx` | **The standard interactive element.** CVA-styled button. Used for all actions, dialogs, and toolbars. |
| `simple-button.tsx` | **Deprecated.** Legacy component. Must be progressively replaced by `Button` during refactors. |
| `editable-text.tsx` | Transparent input that looks like text until focused |
| `input.tsx` | Styled `<input>` |
| `textarea.tsx` | Styled `<textarea>` |
| `search-bar.tsx` | Input with prefixed search icon |
| `badge.tsx` | Inline badge CVA |
| `loading-spinner.tsx` | SVG spinner, `sm`/`md`/`lg` variants |
| `sonner.tsx` | Toast container (Sonner) |
| `path-picker.tsx` | Controlled folder path selector (`value`, `onChange`). Calls IPC `openDirectory`. No store knowledge. |
| `icon-mapper.tsx` | Lucide icon name → React element. Fallback to `File`. Relocated from `editor/utils/`. |

Always wrap scrollable content in `ScrollArea` (`scroll-area.tsx`) — never `overflow-y-auto` directly.

## Token Usage by Context

| Context | Background | Text | Border |
|---------|-----------|------|--------|
| Page | `bg-background` | `text-foreground` | — |
| Card / Dialog / Popover | `bg-card` | `text-card-foreground` | `border-border` |
| Sidebar / muted zone | `bg-muted` | `text-muted-foreground` | — |
| Hover / Selection | `bg-accent` | `text-accent-foreground` | — |
| Secondary button | `bg-secondary` | `text-secondary-foreground` | — |
| Secondary button hover | `bg-secondary-hover` | `text-secondary-foreground` | — |
| Destructive action | `bg-destructive` | `text-destructive-foreground` | — |
| Editor zone | `bg-chat-background` | `text-foreground` | — |

**Hover patterns:**
- Default action → `hover:bg-accent`
- Secondary action → `hover:bg-secondary-hover`
- Destructive preview → `hover:bg-red-50 dark:hover:bg-red-900/20`
- Icon in hoverable button → `group` on button + `group-hover:text-destructive` on icon

## Conventions

- **`Button` is the universal standard.** Do not use `SimpleButton` for new code. Replace existing `SimpleButton` instances with `Button` when touching adjacent code.
- **Explicit token overrides for third-party primitives.** When Radix or cmdk components default to tokens outside our system (e.g., `bg-popover`), override them using existing semantic tokens (e.g., `bg-card`, `border-border`) directly in the component's `className`. Do not pollute `styles.css` with single-use variables.
- **`text-xs` for UI chrome, `text-sm` for readable content.** Toolbar buttons, labels, metadata, timestamps → `text-xs`. Dropdown items, form text → `text-sm`. Page titles → `text-lg`.
- **`rounded-md` as default border radius.** Buttons, inputs, dropdowns → `rounded-md`. Tabs, large containers → `rounded-lg`. Badges → `rounded-full`.
- **`tailwindcss-animate` required.** The `animate-in` / `animate-out` utilities and `data-[state=]` selectors come from this plugin (declared in `app/tailwind.config.ts`). Used by all Radix primitives — do not apply manually on non-Radix elements.

## Current State & Gotchas

- **Sonner toaster uses `next-themes`, not `ThemeProvider`.** `app/src/components/ui/sonner.tsx` imports `useTheme` from `next-themes`. No `next-themes` provider wraps the app, so it defaults to `'system'` — the toaster theme may not match when the user has explicitly selected light or dark.
- **`border-input` is not a CSS variable.** Used in `app/src/components/ui/input.tsx`, falls back to the default Tailwind value. Inconsistent with the rest of the system.
- **Green for valid state is hardcoded.** `app/src/components/settings/api-key.tsx` uses `border-green-500/50 dark:border-green-500/30`. No `--success` token exists.
- **`bg-popover` / `text-popover-foreground` are not defined** in the CSS variable system. This is intentional. Components using them (like `dropdown-menu.tsx` and `command.tsx`) must explicitly override these classes with `bg-card` and `text-card-foreground` to maintain a lean CSS variable registry.
- **`app/src/styles/github-markdown/` is unused.** The official GitHub markdown CSS files are present as reference but not imported. Do not import without a decision to switch to GitHub markdown rendering.