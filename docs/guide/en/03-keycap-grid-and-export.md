# Keycap Grid Designer, Sparse Layers & Clean Export

MameKeyNote gives you fine-grained control over keyboard typography and layout density. All visual preferences stay synchronized across the workbench, Obsidian embeds, and SVG/PNG exports.

## 1. Fixed 1u Viewport Stage & `N×N` Keycap Grid Designer

Open **Settings → Keycaps & Layout** to customize keycap sizing and internal element placement:

- **True 1:1 Keyboard Scale**: Choose from three fixed `1u` pixel baselines—Small (`44px`), Medium (`54px`), or Large (`64px`)—inside a fixed viewport stage (pan with middle-click or `Space` + drag) so switching between compact and full views never causes layout jump.
- **Interactive `N×N` Grid Designer (`2×2` to `6×6`)**:
  - Drag and resize **Label**, **Symbol**, and **Action** boxes directly on the grid using the bottom-right resize handle.
  - Configure 9-point alignment (left/center/right × top/middle/bottom), font family, font weight (`300–700`), and font size per element.
  - Built-in non-overlap validation and last-box delete protection keep Label and Action safe, while free cells in the same row automatically expand text space.
- **Per-Width Rules**: Create independent layout rules for wide keycaps (`1.25u`, `1.5u`, `2u`, `2.25u`, `6.25u`, or any `0.25u` step) without affecting standard `1u` keys.

## 2. Keycap Styles, Themes & Two-Row Mode

- **11 Quiet Pro Themes**: Switch between Light, Dark, or Auto and pick from 11 semantic color palettes (including Argus Fluent) under **Settings → Appearance & Theme**, alongside global UI/mono fonts, base font size (`11–18px`), and UI scale (`80%–150%`).
- **Keycap & Bound Styles**: Mix `flat`, `outlined`, or `sculpted` keycap silhouettes with `solid`, `tinted`, or `accent-bar` bound key indicators (in `outlined` style, `accent-bar` switches cleanly to colored borders—as used in the Blueprint preset).
- **Two-Row Mode**: Stacks two-word English actions top/bottom (truncating overly long words with `.`) and formats CJK descriptions up to 4 characters (`2+2` or `2+1`), while keeping full descriptions intact in lists and tooltips.

## 3. Compact Mode & Side-by-Side Sparse Layers

Compact mode is enabled by default to keep keyboard references scannable:

- **Zone Trimming**: Automatically hides unused F-row, navigation, and arrow clusters on standard layouts (without clipping custom compact boards), with a one-click **Full layout** toggle.
- **Sparse Layer Cards**: Modifier layers with only a few shortcuts (default threshold: 6, configurable `1–12`) render as compact flowing keycap strips. In Obsidian stacked views, consecutive sparse layers arrange side by side to save vertical space.
- **Multi-Layer Focus**: Switching to a non-base layout layer (such as `L1`) in compact/sparse mode focuses strictly on the active layer-switch key and native bound keys of that layer.

## 4. Clean Vector SVG & High-DPI PNG Export

Use **More → Export Image** in the workbench (or **Copy Image** in Obsidian) to generate clean vector diagrams directly from data:

- **No UI Clutter**: Rendered directly from layout and binding data (never DOM screenshots)—zero buttons, search bars, or scrollbars.
- **SVG & `1x / 2x / 3x` PNG**: Export standalone `.svg` files or crisp `1x / 2x / 3x` `.png` images in Light or Dark themes, with one-click clipboard copy (and automatic vault save fallback on mobile).
- **Multi-Layer Export Consistency**:
  - Exporting the base layer keeps the header clean while appending `⟨TT(1)+T⟩` path badges to layer-routed items in the shortcut list.
  - Exporting while viewing a non-base layout layer (such as `L1`) redraws keycaps for that layer (highlighting layer-switch keys and dimming transparent keys) and appends a subtle layer tag (such as `· Layer 1`) to the title.
