# Design System

**Path:** `app/src/styles/styles.css` (CSS variables + global styles) + `app/tailwind.config.ts` (Tailwind config) + `app/src/providers/theme-provider.tsx` (theme engine) + `app/src/components/ui/` (primitive library)

Visual design system for the application. Defines every color, font, size, spacing pattern, animation, and component styling convention. Reading this file is sufficient to create new components that are visually indistinguishable from existing ones without looking at other components' source code.

## Boundaries

**Owns:**
- CSS variable definitions (all color tokens, light + dark)
- Tailwind configuration (colors, fonts, sizes, animations, plugins)
- Theme engine (ThemeProvider, dark class toggling, OS theme sync)
- Global styles (typography base, collapsible CSS rule)
- Component styling patterns (how primitives are styled, what conventions apply)
- Visual conventions (color usage, typography, icons, layout, animations)

**Does NOT own:**
- Component behavior / business logic — owned by `app/src/components/` (see `docs/FRONTEND.md`)
- Store state or actions — owned by `app/src/stores/` (see `docs/STORES.md`)
- Editor-specific node styling — owned by `app/src/editor/themes/` (Lexical theme classes, inline CSS)
- HTML structure / component composition — owned by individual components

## Theme System

### ThemeProvider (`app/src/providers/theme-provider.tsx`)

Manages the `dark` class on `<html>` and persists theme preference to the settings DB.

**Theme values:** `'system'` | `'light'` | `'dark'` (from `Settings.appearance` in `app/src/types/TSettings.ts`)

**Lifecycle:**

```mermaid
graph TD
    A["ThemeProvider mounts"] --> B["settingsStore.loadSettings()"]
    B --> C{"settings loaded?"}
    C -->|No| D["Render null (prevent flash)"]
    C -->|Yes| E["Read settings.appearance"]
    E --> F["IPC: system.getInitialSystemTheme()"]
    F --> G["Apply dark class + data-theme attribute"]
    G --> H["Subscribe to OS theme changes"]
    H --> I["Render children"]
```

**DOM manipulation:**

```ts
// On theme apply:
document.documentElement.setAttribute('data-theme', themeValue);  // 'system' | 'light' | 'dark'
document.documentElement.classList.toggle('dark', shouldUseDarkMode);
```

**Dark mode resolution:**

| `appearance` | `data-theme` | `dark` class |
|-------------|-------------|-------------|
| `'system'` | `"system"` | OS is dark → `true`, OS is light → `false` |
| `'light'` | `"light"` | `false` |
| `'dark'` | `"dark"` | `true` |

**OS theme sync:** When `data-theme === 'system'`, the OS change listener toggles the `dark` class in real time. When theme is explicitly `'light'` or `'dark'`, the listener is registered but does nothing (guarded by `data-theme` attribute check).

**Flash prevention:** `ThemeProvider` returns `null` until settings are loaded and theme is applied. The entire app (all routes, all components) renders nothing during the initial settings load. This prevents a light→dark flash on startup.

**Persistence:** `setTheme(newTheme)` calls `settingsStore.updateSettings({ appearance: newTheme })` which writes the full `Settings` object to `database/settings.json` via IPC.

### Tailwind Dark Mode

```ts
// app/tailwind.config.ts
darkMode: ["class"]
```

Tailwind's `dark:` variant responds to the `.dark` class on `<html>`. All dark mode styling uses `dark:` prefix in class names. No `@media (prefers-color-scheme)` usage — the ThemeProvider controls the class directly.

## CSS Variable System

All colors are defined as CSS custom properties using raw RGB triplets (no `rgb()` wrapper). Consumed by Tailwind as `rgb(var(--xxx))`.

**Files:**
- `app/src/styles/styles.css` — Neutral scale, semantic tokens, chat-specific tokens
- `app/src/styles/editor.css` — Editor syntax highlighting and markdown coloring tokens

### Neutral Scale

10-step grayscale. In dark mode, the scale is **inverted**: `--neutral-0` becomes near-black and `--neutral-900` becomes white. All intermediate steps flip accordingly.

| Variable | Light Mode | Dark Mode |
|----------|-----------|-----------|
| `--neutral-0` | `255 255 255` | `23 23 23` |
| `--neutral-50` | `250 250 250` | `38 38 38` |
| `--neutral-100` | `245 245 245` | `64 64 64` |
| `--neutral-200` | `229 229 229` | `82 82 82` |
| `--neutral-300` | `212 212 212` | `115 115 115` |
| `--neutral-400` | `163 163 163` | `163 163 163` |
| `--neutral-500` | `115 115 115` | `212 212 212` |
| `--neutral-600` | `82 82 82` | `229 229 229` |
| `--neutral-700` | `64 64 64` | `245 245 245` |
| `--neutral-800` | `38 38 38` | `250 250 250` |
| `--neutral-900` | `23 23 23` | `255 255 255` |

**Note:** `--neutral-400` is identical in both modes (`163 163 163`). This is the crossover point of the inversion.

### Semantic Colors

All semantic variables reference neutral steps. Because the neutral scale inverts in dark mode, semantic variables automatically invert too.

| Variable | Light Mode | Dark Mode | Usage |
|----------|-----------|-----------|-------|
| `--background` | `--neutral-0` | `--neutral-0` | Page background |
| `--foreground` | `--neutral-800` | `--neutral-800` | Primary text, icons |
| `--card` | `--neutral-0` | `--neutral-50` | Cards, dropdowns, dialogs |
| `--card-foreground` | `--neutral-800` | `--neutral-800` | Text in cards |
| `--muted` | `--neutral-100` | `--neutral-100` | Sidebars, subtle backgrounds |
| `--muted-foreground` | `--neutral-500` | `--neutral-500` | Secondary text, placeholders, labels |
| `--accent` | `--neutral-100` | `--neutral-200` | Hover/selection backgrounds |
| `--accent-foreground` | `--neutral-900` | `--neutral-900` | Text on accent backgrounds |
| `--secondary` | `--neutral-200` | `--neutral-200` | Secondary button backgrounds |
| `--secondary-hover` | `--neutral-300` | `--neutral-300` | Secondary button hover state |
| `--secondary-foreground` | `--neutral-800` | `--neutral-800` | Secondary button text |
| `--border` | `--neutral-200` | `--neutral-200` | Borders, separators |
| `--ring` | `--neutral-400` | `--neutral-500` | Focus rings |
| `--destructive` | `239 68 68` | `220 38 38` | Delete/error actions (red-500 / red-600) |
| `--destructive-hover` | `220 38 38` | `185 28 28` | Destructive hover (red-600 / red-700) |
| `--destructive-foreground` | `--neutral-0` | `--neutral-900` | Text on destructive backgrounds |
| `--chat-background` | `--neutral-100` | `39 39 40` | Editor area background |

**Special cases:**
- `--card` differs between modes: `--neutral-0` in light, `--neutral-50` in dark (slightly elevated from background)
- `--accent` differs between modes: `--neutral-100` in light, `--neutral-200` in dark (needs more contrast in dark)
- `--ring` differs between modes: `--neutral-400` in light, `--neutral-500` in dark
- `--chat-background` in dark mode is a hardcoded value (`39 39 40`) — not a neutral reference. This is a custom dark gray (#272728) distinct from any neutral step.
- `--destructive` and `--destructive-hover` are hardcoded RGB values (Tailwind red-500/600/700), not neutral references. They shift darker in dark mode for contrast.

### Editor Colors

Defined in `app/src/styles/editor.css`. Imported at the top of `app/src/styles/styles.css` via `@import './editor.css'`. These variables use hex values (not raw RGB triplets) because they are consumed directly via `var()` in inline styles and `text-[var(--xxx)]` Tailwind classes — not through the `rgb(var(--xxx))` pattern used by the neutral/semantic system.

**Markdown highlight colors** — consumed by `MarkdownHighlightPlugin` via the `markdownColors` export in `app/src/editor/themes/editor.ts`:

| Variable | Light Mode | Dark Mode | Usage |
|----------|-----------|-----------|-------|
| `--md-heading` | `#bc4c00` | `#f47067` | Heading markers (`#`, `##`, etc.) |
| `--md-list` | `#59636e` | `#9198a1` | List markers (`-`, `*`, `+`) |
| `--md-code` | `#0550ae` | `#6cb6ff` | Inline code backticks |

**Code syntax highlight colors** — consumed by Lexical theme `codeHighlight` classes in `app/src/editor/themes/editor.ts` via `text-[var(--code-xxx)]`:

| Variable | Light Mode | Dark Mode | Usage |
|----------|-----------|-----------|-------|
| `--code-keyword` | `#bc4c00` | `#f47067` | Keywords, booleans, constants, atrules, regex, symbols |
| `--code-string` | `#0a3069` | `#96d0ff` | Strings, chars, inserted text, selectors, attr-values |
| `--code-function` | `#6639ba` | `#dcbdfb` | Functions, attr-names, builtins |
| `--code-constant` | `#0550ae` | `#6cb6ff` | Numbers |
| `--code-comment` | `#59636e` | `#9198a1` | Comments, prologs, doctypes, cdata |
| `--code-tag` | `#0550ae` | `#8ddb8c` | Tags, deleted text, class-names, properties |
| `--code-variable` | `#953800` | `#f69d50` | Variables |

**Consumption pattern:**

```tsx
// Lexical theme codeHighlight classes — applied by Lexical to CodeHighlightNode elements
// app/src/editor/themes/editor.ts
codeHighlight: {
    keyword: 'text-[var(--code-keyword)]',
    string: 'text-[var(--code-string)]',
    // ...
}

// MarkdownHighlightPlugin — inline styles via node.setStyle()
// app/src/editor/plugins/markdown-highlight-plugin/markdown-highlight-plugin.tsx
import { markdownColors } from '@/editor/themes/editor';
// markdownColors.heading → 'var(--md-heading)'
// Applied as: node.setStyle(`color: ${markdownColors.heading}`)
```

**Unused GitHub Markdown CSS:** The directory `app/src/styles/github-markdown/` contains GitHub's official markdown CSS files (light, dark, dimmed, high-contrast, colorblind variants). These are NOT imported or consumed anywhere. They are kept as reference in case the project switches to GitHub's markdown rendering in the future. Do not import them unless making that switch.

### Variable Consumption Pattern

CSS variables are consumed exclusively through Tailwind color tokens. Never reference CSS variables directly in component code.

```tsx
// ✅ Correct — use Tailwind semantic token
<div className="bg-background text-foreground border-border" />

// ❌ Wrong — never reference CSS variables directly
<div style={{ backgroundColor: 'rgb(var(--background))' }} />

// ❌ Wrong — never use raw Tailwind colors
<div className="bg-gray-100 text-gray-800" />
```

**Exception:** Editor color variables (`--md-*` and `--code-*`) are consumed via `var()` directly because they are used in Lexical theme classes (`text-[var(--code-xxx)]`) and inline styles (`node.setStyle('color: var(--md-xxx)')`). This is the only place where CSS variables are referenced directly instead of through Tailwind's `rgb(var(--xxx))` pattern. This exception exists because Lexical applies these classes/styles outside of React's rendering — Tailwind cannot resolve them at build time.

## Tailwind Configuration

**File:** `app/tailwind.config.ts`

### Color Definitions

Every color in the Tailwind config maps to a CSS variable via `rgb(var(--xxx))`. No hardcoded color values in the config.

```ts
colors: {
    'chat-background': 'rgb(var(--chat-background))',
    border: 'rgb(var(--border))',
    background: 'rgb(var(--background))',
    foreground: 'rgb(var(--foreground))',
    ring: 'rgb(var(--ring))',
    card: { DEFAULT: 'rgb(var(--card))', foreground: 'rgb(var(--card-foreground))' },
    secondary: {
        DEFAULT: 'rgb(var(--secondary))',
        hover: 'rgb(var(--secondary-hover))',
        foreground: 'rgb(var(--secondary-foreground))'
    },
    destructive: {
        DEFAULT: 'rgb(var(--destructive))',
        hover: 'rgb(var(--destructive-hover))',
        foreground: 'rgb(var(--destructive-foreground))'
    },
    muted: { DEFAULT: 'rgb(var(--muted))', foreground: 'rgb(var(--muted-foreground))' },
    accent: { DEFAULT: 'rgb(var(--accent))', foreground: 'rgb(var(--accent-foreground))' },
    neutral: { /* 0-900 mapped to CSS variables */ }
}
```

**Usage in classes:**

| Tailwind Class | Resolves To |
|---------------|-------------|
| `bg-background` | Page background |
| `text-foreground` | Primary text |
| `bg-card` | Card/dropdown/dialog background |
| `text-muted-foreground` | Secondary text |
| `bg-accent` | Hover/selection background |
| `bg-secondary` | Secondary button background |
| `bg-secondary-hover` | Secondary button hover |
| `text-secondary-foreground` | Secondary button text |
| `border-border` | Standard border |
| `bg-destructive` | Delete/error background |
| `text-destructive` | Delete/error text color |
| `bg-chat-background` | Editor area background |

### Font Sizes

| Token | Size | Usage |
|-------|------|-------|
| `text-xs` | 12px (0.75rem) | UI chrome: buttons, labels, metadata, timestamps, badge text |
| `text-sm` | 14px (0.875rem) | Content areas, list items, input text, dropdown items |
| `text-base` | 16px (1rem) | Rarely used — prompt editor textarea |
| `text-lg` | 18px (1.125rem) | Page titles only (Settings, Prompts) |

**Rule:** Default to `text-xs` for UI controls and `text-sm` for readable content. Never use `text-base` or larger for UI chrome.

### Border Radius

| Token | Size | Usage |
|-------|------|-------|
| `rounded-sm` | 4px | Small elements, tags |
| `rounded-md` | 6px | Buttons, inputs, dropdowns, dialogs — **default for most elements** |
| `rounded-lg` | 8px | Tabs, larger containers |
| `rounded-full` | 9999px | Badges, avatars |

### Animations

Defined in `tailwind.config.ts → keyframes` and `animation`. Used by Radix primitives for enter/exit transitions.

| Animation | Duration | Easing | Usage |
|-----------|----------|--------|-------|
| `fade-in` / `fade-out` | 200ms | ease-out | Opacity transitions |
| `zoom-in` / `zoom-out` | 200ms | ease-out | Scale transitions (0.95 ↔ 1) |
| `slide-in-from-top` | 200ms | ease-out | Dropdowns appearing from top |
| `slide-in-from-bottom` | 200ms | ease-out | Dropdowns appearing from bottom |
| `slide-in-from-left` | 200ms | ease-out | Panels from left |
| `slide-in-from-right` | 200ms | ease-out | Panels from right |
| `spin` | 1000ms | linear | Loading spinners |

**Combined animations:**
- `animate-in` = fade-in + zoom-in (200ms ease-out) — used for Radix content enter
- `animate-out` = fade-out + zoom-out (200ms ease-out) — used for Radix content exit

**Radix animation classes** (applied by Radix primitives, not manually):
- `data-[state=open]:animate-in` + `data-[state=closed]:animate-out`
- `data-[state=closed]:fade-out-0` + `data-[state=open]:fade-in-0`
- `data-[state=closed]:zoom-out-95` + `data-[state=open]:zoom-in-95`
- `data-[side=bottom]:slide-in-from-top-2` etc.

### Plugin

```ts
plugins: [require("tailwindcss-animate")]
```

Provides `animate-in`, `animate-out`, and `data-[state=]` animation utilities used by Radix primitives.

## Global Styles

**Files:**
- `app/src/styles/styles.css` — Main stylesheet: CSS variable definitions, typography base, collapsible rule
- `app/src/styles/editor.css` — Editor-specific variables (syntax highlighting, markdown colors, code block layout)

`editor.css` is imported at the top of `styles.css` via `@import './editor.css'`. This separation keeps editor-specific tokens isolated from the app-wide design system.

### Typography Base

```css
body { @apply font-mono; }
```

**Monospace everywhere.** The entire app uses the system monospace font stack. No sans-serif anywhere. This is a developer tool aesthetic — code-like text in all UI elements.

### Collapsible Node Rule

```css
.collapsible-node.is-collapsed > :nth-child(n+3) { display: none !important; }
```

Hides all children after the 2nd when a collapsible node is collapsed. The `!important` is required to override inline styles from Lexical.

### Code Block Layout Rule

```css
.code-block > p {
    margin-bottom: 0;
}
```

Removes default paragraph spacing inside `CodeBlockNode` elements. Without this, Lexical's `ParagraphNode` children inside code blocks inherit the theme's `mb-1 last:mb-0` paragraph spacing, creating visual gaps between code lines. Defined in `app/src/styles/editor.css`.

### No Other Global CSS

All other styling is done via Tailwind utility classes in components. No custom CSS classes, no `@layer components`, no `@apply` in component files. The only non-Tailwind CSS rules are the collapsible node rule, the code block layout rule, and the CSS variable definitions.

## Typography Conventions

### Font Family

`font-mono` on `body`. Every element inherits monospace. No component overrides this.

### Size Usage by Context

| Context | Size | Examples |
|---------|------|---------|
| Toolbar buttons, action icons | `text-xs` | Navbar buttons, Footer send button, SimpleButton with `textSize="xs"` |
| Metadata, timestamps | `text-xs` | Chat history timestamps, token counter, route pathname |
| Input fields | `text-xs` | Search bars, API key input, file ignore input |
| Dropdown items | `text-xs` | Model selector items, chat history items |
| Dialog titles | `text-lg` | Settings sections, confirmation dialog title |
| Page titles | `text-lg` | "Settings", "Prompts" headers |
| Editor content | `text-xs` | Prompt textarea, chat text |
| Badge text | `text-xs` | Message badges, pattern tags |
| Button text (with label) | `text-xs` | Footer "Send" / "Stop", SimpleButton `textSize="xs"` |

**Rule of thumb:** If it's UI chrome (not user-authored content), it's `text-xs`. If it's a page header, it's `text-lg`. `text-sm` and `text-base` are rare.

### Font Weight

| Weight | Usage |
|--------|-------|
| `font-medium` (500) | Button text, selected items, section titles |
| `font-semibold` (600) | Page titles ("Settings"), group headers in history |
| Default (400) | Body text, input text, metadata |

### Letter Spacing

| Token | Usage |
|-------|-------|
| `tracking-wide` | Window title bar (worktree path, route pathname) |
| Default | Everything else |

## Color Conventions

### Semantic Tokens Only

Components MUST use semantic color tokens, never raw Tailwind colors or direct CSS variable references.

```tsx
// ✅ Correct
<div className="bg-background text-foreground" />
<button className="bg-secondary text-secondary-foreground hover:bg-secondary-hover" />
<span className="text-muted-foreground" />

// ❌ Wrong
<div className="bg-white text-gray-800" />
<button className="bg-gray-200 text-gray-800 hover:bg-gray-300" />
```

### Color Usage by Context

| Context | Background | Text | Border |
|---------|-----------|------|--------|
| Page | `bg-background` | `text-foreground` | — |
| Card / Dialog | `bg-card` | `text-card-foreground` | `border-border` |
| Sidebar / Muted area | `bg-muted` | `text-muted-foreground` | — |
| Hover state | `bg-accent` | `text-accent-foreground` | — |
| Secondary button | `bg-secondary` | `text-secondary-foreground` | — |
| Secondary button hover | `bg-secondary-hover` | `text-secondary-foreground` | — |
| Destructive action | `bg-destructive` | `text-destructive-foreground` | — |
| Destructive hover | `bg-destructive-hover` | `text-destructive-foreground` | — |
| Input field | `bg-transparent` or `bg-muted/40` | `text-foreground` | `border-input` |
| Editor area | `bg-chat-background` | `text-foreground` | — |
| Tooltip | `bg-neutral-900` (light) / `bg-neutral-50` (dark) | `text-neutral-50` (light) / `text-neutral-900` (dark) | — |

### Hover States

| Element | Hover Style |
|---------|------------|
| SimpleButton (default) | `hover:bg-accent` |
| SimpleButton (secondary) | `hover:bg-secondary-hover` |
| SimpleButton (destructive) | `hover:bg-red-50 dark:hover:bg-red-900/20` |
| Dropdown menu item | `hover:bg-accent` (from Radix) |
| List item (chat history) | `hover:bg-accent` |
| Input field | `hover:bg-muted/60` (when not focused) |
| Tag / chip | `hover:border-border` (border appears on hover) |

### Focus States

| Element | Focus Style |
|---------|------------|
| Input | `focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]` |
| Button | `focus-visible:outline-none` (no visible ring on buttons) |
| Dropdown item | `focus:bg-accent` (from Radix) |
| EditableText | `focus:border-border` (border appears) |

### Error / Validation States

| Element | Error Style |
|---------|------------|
| Input (error) | `border-destructive focus-visible:ring-destructive/50` |
| API key (valid) | `border-green-500/50 dark:border-green-500/30` |
| API key (invalid) | `border-destructive` + error message with `AlertTriangle` icon |
| Inline error text | `text-destructive` with `AlertTriangle` icon |

**Green for valid** (`border-green-500/50`) is the only place where a non-semantic color is used directly. This is because there's no `--success` semantic token.

## Layout Patterns

### Page Structure

Every page follows the same vertical layout:

```
┌──────────────────────────────────────┐
│ WindowTitleBar (h-[30px], fixed)     │  ← Always visible, rendered in __root.tsx
├──────────────────────────────────────┤
│ Navbar (variable height)             │  ← Chat title + action buttons
├──────────────────────────────────────┤
│                                      │
│ Content Area (flex-1 min-h-0)        │  ← Editor / List / Settings form
│ overflow-hidden → ScrollArea inside  │
│                                      │
├──────────────────────────────────────┤
│ Footer (variable height)             │  ← Token count + model + send (chat only)
└──────────────────────────────────────┘
```

### Page Container

```tsx
<div className="h-full flex flex-col bg-background">
    <Navbar />
    <Content className="flex-1 min-h-0 overflow-hidden" />
    <Footer />
</div>
```

**Key classes:**
- `h-full` — fills parent (parent is `flex-1 overflow-hidden` from root layout)
- `flex flex-col` — vertical stack
- `flex-1 min-h-0` — content area grows, allows shrinking for scroll
- `overflow-hidden` — content area clips, scroll handled by `ScrollArea` inside

### Sidebar Layout (Prompts Page)

```tsx
<div className="h-full flex bg-background text-foreground">
    <aside className="w-64 border-r border-border flex flex-col bg-muted">
        {/* List */}
    </aside>
    <main className="flex-1 flex flex-col bg-chat-background">
        {/* Editor */}
    </main>
</div>
```

### ScrollArea Pattern

Any scrollable content uses Radix `ScrollArea`:

```tsx
<ScrollArea className="h-full">
    <div className="pl-3.5 pt-2">
        {/* Content */}
    </ScrollArea>
</ScrollArea>
```

Never use `overflow-y-auto` directly. Always wrap in `ScrollArea` for consistent scrollbar styling.

### Window Title Bar

```tsx
<div className="h-[30px] w-full flex items-center justify-between bg-background border-b border-border select-none"
     style={{ WebkitAppRegion: 'drag' }}>
    {/* Left: worktree */}
    <div className="pl-20 flex items-center h-full">
        <button style={{ WebkitAppRegion: 'no-drag' }}>...</button>
    </div>
    {/* Right: pathname */}
    <div className="pr-4 flex items-center h-full">
        <span className="text-[10px] text-muted-foreground font-mono tracking-wide opacity-50">...</span>
    </div>
</div>
```

**Key:** `WebkitAppRegion: 'drag'` on the bar, `no-drag` on interactive elements. `pl-20` offsets left content past the macOS traffic lights.

## Component Styling Patterns

### SimpleButton (`app/src/components/ui/simple-button.tsx`)

The primary interactive element. Used for all toolbar actions, navigation buttons, and inline controls.

**Size variants:**

| Size | Padding | Icon Size | Usage |
|------|---------|-----------|-------|
| `xs` | `p-0.5` | `w-2.5 h-2.5` | Rarely used |
| `sm` | `p-1` | `w-3 h-3` | Toolbar buttons, navbar actions |
| `md` | `p-1.5` | `w-3.5 h-3.5` | Default, most buttons |
| `lg` | `p-2` | `w-4 h-4` | Standalone actions |
| `xl` | `p-2.5` | `w-5 h-5` | Rarely used |

**Rounded variants:**

| Value | Class | Usage |
|-------|-------|-------|
| `sm` | `rounded-sm` | Tags, small elements |
| `md` | `rounded-md` | **Default** — most buttons |
| `lg` | `rounded-lg` | Larger buttons |
| `full` | `rounded-full` | Circular buttons |

**Base styling:**
```tsx
cn(
    'flex items-center gap-1.5 transition-colors',
    buttonSizes[size],
    roundedSizes[rounded],
    !noHover && 'hover:bg-accent',
    disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer',
    active && 'bg-accent',
    className
)
```

**Icon styling:**
```tsx
cn(iconSizes[size], 'text-muted-foreground', iconClassName)
```

**Text styling (when `text` prop provided):**
```tsx
cn(textSizeClass, 'font-medium')
```

**Tooltip:** If `label` prop is provided, wraps in `TooltipProvider > Tooltip > TooltipTrigger + TooltipContent`. Tooltip uses `side="bottom"`, `sideOffset={10}`, `text-xs font-medium`.

**Loading:** If `isLoading`, renders `LoadingSpinner` instead of icon/text. Button becomes `disabled`.

**Common patterns:**

```tsx
// Toolbar action (icon only, with tooltip)
<SimpleButton icon={Settings} label="Settings" size="sm" />

// Toolbar action with custom hover
<SimpleButton icon={Ban} label="File ignore" size="sm"
    className="text-secondary-foreground hover:bg-secondary-hover" />

// Send button (icon + text, conditional styling)
<SimpleButton
    icon={isStreaming ? Square : ArrowUp}
    text={isStreaming ? 'Stop' : 'Send'}
    size="sm" textSize="xs" rounded="md"
    className={isStreaming
        ? 'text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20'
        : 'text-secondary-foreground hover:bg-secondary-hover'}
/>

// Model selector trigger
<SimpleButton icon={ChevronDown} text={modelName} size="sm" textSize="xs" rounded="md"
    className="text-muted-foreground hover:bg-secondary-hover" />
```

### EditableText (`app/src/components/ui/editable-text.tsx`)

Transparent input that looks like plain text until focused.

**Base styling:**
```tsx
cn(
    'text-foreground bg-transparent',
    'border border-transparent focus:border-border',
    'outline-none',
    'placeholder:text-muted-foreground',
    'hover:bg-accent',
    'px-1.5 py-0.5 rounded',
    'transition-all cursor-text',
    className
)
```

**Behavior:** Border appears on focus. Commits on blur or Enter. Used for chat titles and prompt names.

### Input (`app/src/components/ui/input.tsx`)

Styled `<input>` element.

**Base styling:**
```tsx
cn(
    'h-9 w-full min-w-0 rounded-md border bg-transparent px-3 py-1 text-sm shadow-xs',
    'border-input',
    'focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]',
    'outline-none',
    'placeholder:text-muted-foreground',
    'disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50',
    className
)
```

**Common overrides:**
```tsx
// Search bar input
className="h-7 pl-8 pr-3 text-xs placeholder:text-xs border-border shadow-none
           hover:border-border focus-visible:border-border focus-visible:ring-0"

// API key input
className="pr-10 bg-muted/40 hover:bg-muted/60 cursor-pointer"
```

### Dialog (`app/src/components/ui/dialog.tsx`)

Radix Dialog with consistent styling.

**Overlay:** `fixed inset-0 z-50 bg-background/80 backdrop-blur-sm` + fade/zoom animation

**Content:** `fixed left-[50%] top-[50%] z-50 grid w-full max-w-lg translate-x-[-50%] translate-y-[-50%] gap-4 border border-border bg-card p-6 shadow-lg` + slide/zoom animation + `sm:rounded-lg`

**Close button:** `absolute right-4 top-4` with `X` icon, `opacity-70 hover:opacity-100`

**Title:** `text-lg font-semibold leading-none tracking-tight text-foreground`

**Description:** `text-sm text-muted-foreground`

**Footer:** `flex flex-col-reverse sm:flex-row sm:justify-end sm:space-x-2`

### DropdownMenu (`app/src/components/ui/dropdown-menu.tsx`)

Radix DropdownMenu with consistent styling.

**Content:** `z-50 min-w-[8rem] overflow-hidden rounded-md border p-1 shadow-md bg-popover text-popover-foreground` + slide/zoom animation

**Item:** `relative flex cursor-default gap-2 select-none items-center rounded-sm px-2 py-1.5 text-sm outline-none data-[disabled]:pointer-events-none data-[disabled]:opacity-50 data-[selected=true]:bg-accent data-[selected=true]:text-accent-foreground`

**Separator:** `-mx-1 my-1 h-px bg-border`

**Label:** `px-2 py-1.5 text-sm font-medium`

### ScrollArea (`app/src/components/ui/scroll-area.tsx`)

Radix ScrollArea.

**Root:** `relative`

**Viewport:** `size-full rounded-[inherit]`

**Scrollbar (vertical):** `h-full w-2.5 border-l border-l-transparent flex touch-none p-px transition-colors select-none`

**Thumb:** `bg-border relative flex-1 rounded-full`

### Tooltip (`app/src/components/ui/tooltip.tsx`)

Radix Tooltip.

**Content:** `z-50 overflow-hidden rounded-md px-3 py-1.5 text-xs animate-in fade-in-0 zoom-in-95 bg-neutral-900 text-neutral-50 dark:bg-neutral-50 dark:text-neutral-900`

**Note:** Tooltip colors are hardcoded (not semantic tokens). Light mode: dark background. Dark mode: light background. This ensures tooltips always contrast with the page.

**TooltipWrapper** convenience component:
```tsx
<TooltipWrapper text="Tooltip text" side="top" align="start" sideOffset={0} delayDuration={0}>
    {children}
</TooltipWrapper>
```

### Tabs (`app/src/components/ui/tabs.tsx`)

Radix Tabs. Used for appearance switcher.

**List:** `bg-muted text-muted-foreground inline-flex h-9 w-fit items-center justify-center rounded-lg p-[3px]`

**Trigger:** `inline-flex h-[calc(100%-1px)] flex-1 items-center justify-center gap-1.5 rounded-md border border-transparent px-2 py-1 text-sm font-medium whitespace-normal transition-[color,box-shadow]` + active state: `data-[state=active]:bg-background data-[state=active]:shadow-sm`

### Badge (`app/src/components/ui/badge.tsx`)

CVA-styled inline badge. Rarely used directly.

**Base:** `inline-flex items-center justify-center rounded-full border px-2 py-0.5 text-xs font-medium w-fit whitespace-nowrap shrink-0`

**Variants:** `default`, `secondary`, `destructive`, `outline`

### LoadingSpinner (`app/src/components/ui/loading-spinner.tsx`)

SVG spinner with size variants.

| Size | Dimensions |
|------|-----------|
| `sm` | 12px (`h-3 w-3`) |
| `md` | 14px (`h-3.5 w-3.5`) |
| `lg` | 16px (`h-4 w-4`) |

Default color: `text-gray-600`. Optional tooltip wrapper.

### SearchBar (`app/src/components/ui/search-bar.tsx`)

Input with search icon prefix.

```tsx
<div className="relative">
    <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
    <Input className="h-7 pl-8 pr-3 text-xs placeholder:text-xs border-border shadow-none
                      hover:border-border focus-visible:border-border focus-visible:ring-0" />
</div>
```

### Toaster (`app/src/components/ui/sonner.tsx`)

Sonner toast container. Position: `top-center`. Custom Lucide icons for each variant.

**Theme:** Reads from `next-themes` `useTheme()` — NOT from the app's `ThemeProvider`. This means the toaster's theme may not always match the app's actual theme if `next-themes` is not properly configured.

**Custom CSS variables** (applied inline):
```ts
{
    '--normal-bg': 'rgb(var(--card))',
    '--normal-text': 'rgb(var(--card-foreground))',
    '--normal-border': 'rgb(var(--border))'
}
```

## Icon Conventions

### Library

All icons from `lucide-react`. No other icon library. No custom SVG icons (except `LoadingSpinner`).

### Naming

PascalCase Lucide names. No normalization, no aliases.

```tsx
// ✅ Correct
import { Settings, File, ChevronDown } from 'lucide-react';

// ❌ Wrong — don't use different casing
import { settings, file, chevron-down } from 'lucide-react';
```

### Icon Resolution

`app/src/editor/utils/icon-mapper.tsx → getIconComponent(iconName, size)`:

Direct lookup into `lucide-react` by PascalCase name. Falls back to `File` icon if name not found. Used by `CollapsibleNode` rendering.

### Icon Sizes

| Context | Size | Import |
|---------|------|--------|
| SimpleButton `xs` | 10px (`w-2.5 h-2.5`) | Size prop |
| SimpleButton `sm` | 12px (`w-3 h-3`) | Size prop |
| SimpleButton `md` | 14px (`w-3.5 h-3.5`) | Size prop |
| SimpleButton `lg` | 16px (`w-4 h-4`) | Size prop |
| Search prefix | 14px (`size={14}`) | Direct prop |
| Inline with text | 14px (`size={14}`) | Direct prop |
| Delete button | 12-14px | Direct prop |
| Window title bar | 10px (`size={10}`) | Direct prop |

### Icon Color

Default: `text-muted-foreground`. Override via `iconClassName` on `SimpleButton` or direct class on icon element.

**Destructive hover pattern:**
```tsx
<SimpleButton icon={Trash2} className="group text-secondary-foreground hover:bg-secondary-hover"
    iconClassName="text-muted-foreground group-hover:text-destructive" />
```

Icon starts `text-muted-foreground`, transitions to `text-destructive` on button hover via `group-hover`.

## Spacing Conventions

### Padding

| Context | Padding |
|---------|---------|
| Page content | `p-3` or `p-6` |
| Sidebar | `p-1.5` or `p-2` |
| Dialog content | `p-6` |
| Dialog header sections | `py-4` |
| Input fields | `px-3 py-1` |
| Small input (search) | `pl-8 pr-3` (left padding for icon) |
| Button (SimpleButton) | Via size prop (`p-0.5` to `p-2.5`) |
| List items | `px-2 py-1` or `px-4 py-1.5` |
| Navbar | `pl-1 pr-2 py-1` |
| Footer | `px-4 py-1.5` |
| Tags/chips | `px-1.5 py-1` or `px-2 py-0.5` |

### Gaps

| Context | Gap |
|---------|-----|
| Button groups (navbar) | `gap-0.5` |
| Button groups (footer) | `gap-3` |
| Flex items (general) | `gap-1.5` or `gap-2` |
| Tag wraps | `gap-1.5` or `gap-2` |
| Form sections | `space-y-4` or `space-y-8` |

### Borders

| Context | Class |
|---------|-------|
| Standard separator | `border-b border-border` |
| Sidebar edge | `border-r border-border` |
| Input field | `border border-input` |
| Card/Dialog | `border border-border` |
| Tag/chip | `border border-transparent hover:border-border` |

## How to Create a New Component

### Step 1: Choose the right base

| If you need... | Use |
|----------------|-----|
| A clickable action | `SimpleButton` with icon + optional text + label |
| A text field | `Input` (single line) or `Textarea` (multi-line) |
| A popup with choices | `DropdownMenu` from `app/src/components/ui/dropdown-menu.tsx` |
| A modal | `Dialog` from `app/src/components/ui/dialog.tsx` |
| A toggle | `Toggle` from `app/src/components/ui/toggle.tsx` |
| A tabbed view | `Tabs` from `app/src/components/ui/tabs.tsx` |
| A scrollable area | `ScrollArea` from `app/src/components/ui/scroll-area.tsx` |
| A search input | `SearchBar` from `app/src/components/ui/search-bar.tsx` |
| Editable inline text | `EditableText` from `app/src/components/ui/editable-text.tsx` |
| A confirmation before action | `ConfirmationDialog` from `app/src/components/dialog/dialog-confirmation.tsx` |

### Step 2: Apply the page structure

```tsx
<div className="h-full flex flex-col bg-background text-foreground">
    <header className="flex-shrink-0 p-3 flex items-center gap-2 border-b border-border">
        {/* Navigation + title */}
    </header>
    <main className="flex-1 min-h-0 overflow-hidden">
        <ScrollArea className="h-full">
            <div className="p-6 space-y-8">
                {/* Content sections */}
            </div>
        </ScrollArea>
    </main>
</div>
```

### Step 3: Use semantic color tokens

```tsx
// Backgrounds
className="bg-background"    // Page
className="bg-card"          // Cards, dialogs, dropdowns
className="bg-muted"         // Sidebars, subtle areas
className="bg-chat-background" // Editor area
className="bg-accent"        // Hover/selection

// Text
className="text-foreground"           // Primary
className="text-muted-foreground"     // Secondary, labels, placeholders
className="text-secondary-foreground" // On secondary buttons
className="text-destructive"          // Error, delete

// Borders
className="border-border"    // Standard
className="border-input"     // Input fields
```

### Step 4: Use cn() for class composition

```tsx
import { cn } from '@/lib/utils';

<div className={cn(
    'flex items-center gap-1.5 rounded-md px-3 py-2 text-xs',
    'bg-muted/40 hover:bg-muted/60 cursor-pointer transition-colors',
    isActive && 'bg-accent font-medium',
    className
)} />
```

### Step 5: Add icon from Lucide

```tsx
import { Settings } from 'lucide-react';

// In a SimpleButton
<SimpleButton icon={Settings} label="Settings" size="sm" />

// Inline with text
<Settings className="h-4 w-4 text-muted-foreground mr-2" />
<span className="text-xs">Settings</span>
```

### Step 6: Add tooltip if needed

```tsx
// Via SimpleButton label (automatic)
<SimpleButton icon={Settings} label="Settings" size="sm" />

// Via TooltipWrapper
import { TooltipWrapper } from '@/components/ui/tooltip';
<TooltipWrapper text="Click to edit" side="top">
    <div className="cursor-pointer">...</div>
</TooltipWrapper>
```

## Current State & Gotchas

- **Sonner toaster theme uses `next-themes`, not the app's `ThemeProvider`.** The `Toaster` component (`app/src/components/ui/sonner.tsx`) imports `useTheme` from `next-themes`. Since no `next-themes` provider wraps the app, it defaults to `'system'`. The toaster's theme may not match the app's actual theme if the user has explicitly selected light or dark mode.
- **`border-input` is not defined as a CSS variable.** The `Input` component uses `border-input` which relies on Tailwind's default `input` color from the `border` scale. This is inconsistent with the rest of the system which uses CSS variable–backed tokens.
- **Green for valid state is hardcoded.** The API key input uses `border-green-500/50 dark:border-green-500/30` for the valid state. There is no `--success` semantic token. If a success color is needed elsewhere, it must be hardcoded similarly.
- **`bg-popover` and `text-popover-foreground` are used by Radix wrappers** but not defined in the CSS variable system. They fall back to Tailwind defaults. This means dropdown menus and command palettes may not perfectly match the semantic color system.
- **Monospace is non-negotiable.** Every element inherits `font-mono` from `body`. There is no `font-sans` anywhere. New components must not override this.
- **`animate-in` / `animate-out` require `tailwindcss-animate` plugin.** These are not standard Tailwind utilities. They come from the plugin and are used by Radix primitives. Don't use them manually on non-Radix elements.
- **`data-[state=open/closed]` and `data-[selected]` classes are Radix-specific.** They only work on Radix primitive elements that set these data attributes. Don't apply them to custom elements.
- **`SimpleButton` is the standard.** Don't use the `Button` component (`app/src/components/ui/button.tsx`) for new code. It uses CVA variants and is only kept for backward compatibility with `ConfirmationDialog`.
- **No `@apply` in component files.** All styling is via Tailwind utility classes directly in JSX. The only `@apply` usage is in `styles.css` for the `body` font rule.