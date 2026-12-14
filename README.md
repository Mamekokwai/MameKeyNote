# MameKeyNote

**English** | [简体中文](README.zh-CN.md)

A visual keyboard shortcut organizer for Desktop (Tauri v2) and Obsidian (Desktop & Mobile). Click keys on an interactive keyboard diagram to document shortcuts for any software, organized by modifier layers, with local JSON files, pure SVG/PNG export, KLE custom layout import, and bilingual (English / Chinese) UI.

## Key Features

- **Standalone on Both Desktop & Obsidian**: Create, rename (with affected-note scanning and optional `file:` reference updating), duplicate, move-to-trash delete, and edit all shortcuts independently in either app.
- **Modifier Layers & Safe Merging**: Deterministic `Ctrl / Shift / Alt / Meta` layers, 3-way merge, external modification conflict prompts, and read-only protection for corrupted JSON files.
- **`mamehotkey` Code Blocks**:
  - **Reference mode** (`file: path/to/App.json`): Live editable right inside your notes, syncing cleanly with your JSON files.
  - **Inline mode**: Read-only self-contained JSON snapshots (automatically embeds custom KLE layouts when used).
- **Clean Vector SVG & PNG Export**: Renders crisp keyboard diagrams directly from data (no DOM screenshots, no buttons/search bars/chevrons), stitching only expanded & non-filtered layers at `1x / 2x / 3x` in light or dark theme (with vault save fallback on mobile).
- **KLE Layout Import**: Import `keyboard-layout-editor.com` JSON files (supports `x/y/w/h`, ISO Enter `x2/y2/w2/h2`, rotation `r/rx/ry`, and decals `d`), auto-matching `KeyboardEvent.code` with interactive physical-key recording. Custom layouts live in `<dataDir>/layouts/` and safely fall back to ANSI-87 if missing/corrupted.
- **Per-Device Settings, Fonts & i18n**: Auto-detect or switch between **English** and **简体中文**, customize fonts/sizes for key labels, key actions, and lists (searchable scrollable system font picker + manual entry), and toggle 4-char two-row keycap display. All device settings stay in `localStorage` without polluting synced vault files.

## Installation

### Desktop App
Download the latest installer from [GitHub Releases](https://github.com/Mamekokwai/MameKeyNote/releases).

### Obsidian Plugin
- **Manual**: Download `manifest.json`, `main.js`, and `styles.css` from the latest [GitHub Release](https://github.com/Mamekokwai/MameKeyNote/releases), copy them to `<Vault>/.obsidian/plugins/mamekeynote/`, reload Obsidian, and enable **MameKeyNote**.
- **BRAT**: Add `Mamekokwai/MameKeyNote` in the Obsidian BRAT plugin.

## Development

```bash
pnpm install
pnpm run check:all     # Typecheck + architecture boundaries + style lint + unit tests
pnpm dev:desktop       # Run Tauri v2 desktop app in dev mode
pnpm build:desktop     # Build desktop installer
pnpm build:obsidian    # Build Obsidian plugin bundle (main.js + styles.css)
```

## Sponsor

MameKeyNote is free and open-source. Sponsorship is completely optional and never gates any feature:

- **Ko-fi**: [https://ko-fi.com/nywerya](https://ko-fi.com/nywerya)
- **WeChat Reward**: See **About → Sponsor** inside the app or [`apps/desktop/public/wechat-reward.png`](apps/desktop/public/wechat-reward.png)

## License

[MIT](LICENSE)
