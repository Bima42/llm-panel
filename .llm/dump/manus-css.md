# 📘 Manus AI — Brand Color System

## 1. Core Brand Identity
The core identity relies on a vivid "Electric Blue" that shifts luminosity between modes to maintain accessibility, supported by a hidden spectrum of colors used for AI reasoning states.

### Primary Accent
*   **Brand Blue (Light Mode):** `#0081f2`
    *   *Usage:* Primary buttons, active states, progress bars.
*   **Brand Blue (Dark Mode):** `#1a93fe`
    *   *Usage:* Adjusted to be brighter against dark backgrounds for better contrast.
*   **Brand Glow:** `box-shadow: 0 0 10px #0081f2, 0 0 5px #0081f2`
    *   *Usage:* Applied to the progress bar and active loading states to create a neon/energy effect.

### The "AI Spectrum" (Reasoning Colors)
The CSS defines a specific HSL palette, likely used for the "thinking" animations or rainbow loaders.
*   **Color 1 (Red/Pink):** `0 100% 63%`
*   **Color 2 (Purple):** `270 100% 63%`
*   **Color 3 (Blue):** `210 100% 63%`
*   **Color 4 (Cyan):** `195 100% 63%`
*   **Color 5 (Green):** `90 100% 63%`

---

## 2. Text Hierarchy & Tones
Manus avoids pure black (`#000`) and pure white (`#fff`) for text to reduce eye strain. The Light Mode specifically uses **warm, organic grays** (brown undertones) rather than sterile metallic grays.

### Light Mode (Organic/Warm)
*   **Primary Text:** `#34322d` (Deep brownish-gray, high contrast but soft)
*   **Secondary Text:** `#5e5e5b` (Muted warm gray)
*   **Tertiary Text:** `#858481` (Meta data)
*   **Disabled Text:** `#b9b9b7`
*   **On-Black Text:** `#fff` (Text appearing on dark tooltips/buttons)

### Dark Mode (Cool/Clean)
*   **Primary Text:** `#dadada` (Off-white, slightly dimmed)
*   **Secondary Text:** `#acacac`
*   **Tertiary Text:** `#7f7f7f`
*   **Disabled Text:** `#5f5f5f`
*   **Shining Text:** `#474747` (Used for loading/skeleton states)

---

## 3. Surfaces & Backgrounds
The interface relies on a "Main" vs. "Card" structure.

### Light Mode Surfaces
*   **Main Background:** `#fff` (Pure White)
*   **Secondary Background:** `#f8f8f7` (Very light warm gray/off-white)
*   **Card Background:** `#fafafa`
*   **Navigation Background:** `#ebebeb`
*   **Selection Color:** `#b8d3f8` (Pale blue)

### Dark Mode Surfaces
*   **Main Background:** `#161618` (Deep charcoal, almost black but with purple/blue undertones)
*   **Secondary Background:** `#272728` (Dark gray)
*   **Card Background:** `#383739`
*   **Navigation Background:** `#212122`
*   **Selection Color:** `#6580a5` (Muted slate blue)

### Overlays & Masks
*   **Black Mask:** `#000000a6` (65% opacity)
*   **Preview Mask:** `#000000d9` (85% opacity)
*   **White Mask (Light Mode):** `#f8f8f7a6`
*   **White Mask (Dark Mode):** `#272728a6`

---

## 4. Borders & Dividers
Borders are defined using **opacity-based colors**. This allows the borders to blend seamlessly regardless of the background color behind them.

### Light Mode Borders
*   **Main Border:** `#0000000f` (Black at ~6% opacity)
*   **Button Border:** `#0000001f` (Black at ~12% opacity)
*   **Input Active Border:** `#0081f280` (Brand Blue at 50% opacity)

### Dark Mode Borders
*   **Main Border:** `#ffffff14` (White at ~8% opacity)
*   **Button Border:** `#ffffff1a` (White at ~10% opacity)
*   **Input Active Border:** `#1a93fe80` (Light Blue at 50% opacity)

---

## 5. Functional & Feedback Colors
Used for system messages. The system defines both a solid color and a "TSP" (Transparent) version for backgrounds.

### Error (Red)
*   **Solid:** `#f25a5a` (Light) / `#eb4d4d` (Dark)
*   **Transparent Background:** `#f25a5a14` (Light) / `#eb4d4d14` (Dark)

### Success (Green)
*   **Solid:** `#25ba3b` (Light) / `#5eb92d` (Dark)
*   **Transparent Background:** `#25ba3b14` (Light) / `#25ba3b1f` (Dark)

### Warning (Yellow/Orange)
*   **Solid:** `#efa201` (Light) / `#ffbf36` (Dark)
*   **Transparent Background:** `#efa2011f` (Light) / `#ffbf361f` (Dark)

---

## 6. Special Effects & Gradients (The "AI" Feel)
These specific gradients create the fluid, high-tech feel of the application.

### The "Thinking" Shimmer
A linear gradient used to animate text or loaders, moving from the text color to a lighter gray and back.
*   **Gradient:** `linear-gradient(90deg, var(--text-primary) 0%, #d9d8d8 50.48%, var(--text-primary) 99.04%)`

### The "Tool Used" Glass Effect
A vertical gradient with a transparent center, creating a subtle glass-like volume.
*   **Light Mode:** `linear-gradient(176deg, hsla(0, 0%, 100%, 0) 5.88%, hsla(0, 0%, 100%, .6) 51.28%, hsla(0, 0%, 100%, 0) 94.95%)`
*   **Dark Mode:** `linear-gradient(176deg, rgba(40, 40, 40, 0) 5.88%, hsla(0, 0%, 100%, .08) 51.28%, rgba(40, 40, 40, 0) 94.95%)`

### Share Header Fade
*   **Light Mode:** `linear-gradient(0deg, hsla(60, 7%, 97%, 0), #f8f8f7 45.05%)`
    *   *Note:* This confirms the warm/yellow undertone of the light mode (Hue 60).

---

## 7. UI Components Specifics

### Scrollbars
The application forces a custom, minimal scrollbar style.
*   **Width:** `thin` (Firefox) or `6px` (Webkit variable).
*   **Track Color:** `transparent`.
*   **Thumb Color:** Inherits from browser default but usually styled as a subtle pill.

### Progress Bar (Top Loader)
*   **Height:** `2px`
*   **Color:** `#0081f2`
*   **Z-Index:** `99999`
*   **Animation Duration:** `400ms`

### Transparency Tokens (The "TSP" System)
Manus uses a dedicated naming convention for transparent fills used in hover states and secondary buttons.
*   **Fill Blue:** `~8-12%` opacity of Brand Blue.
*   **Fill White Main:** `~6%` opacity.
*   **Fill White Dark:** `~12%` opacity.
*   **Fill Gray Dark:** `~28%` opacity (Dark Mode specific).