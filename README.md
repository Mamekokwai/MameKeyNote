# MameKeyNote

**English** | [简体中文](README.zh-CN.md) | [Website & Online Editor](https://mamekeynote.nywerya.xyz/) | [Obsidian Plugin Page](https://community.obsidian.md/plugins/mamekeynote)

A visual keyboard shortcut organizer for **Obsidian (Desktop & Mobile)**, **Desktop (Tauri v2)**, and the **Web**. Click keys on an interactive keyboard diagram to document shortcuts for any software, organized by modifier layers, with plain local JSON files, clean vector SVG/PNG export, KLE custom layout import, and bilingual (English / Chinese) UI.

---

## Obsidian Plugin in Action

### 1. Insert via Command Palette (`Ctrl + P`)
Run **`MameKeyNote: Insert shortcut code block`**, pick any vault JSON file, and render an interactive keyboard map directly inside your note.

![Insert via Command Palette](https://raw.githubusercontent.com/Mamekokwai/MameKeyNote/master/apps/web/public/demos/obsidian-command.gif)

### 2. Click Any Key to Edit Inline
Reference blocks support live two-way editing: click any keycap to open the inline popover, type the action & category, and press `Enter` to safely merge-save back to JSON.

![Click Any Key to Edit Inline](https://raw.githubusercontent.com/Mamekokwai/MameKeyNote/master/apps/web/public/demos/obsidian-edit.gif)

### 3. Live Search & Hover `</>` Source Toggle
Filter shortcuts in real time while hiding non-matching layers. Moving the cursor into the block never breaks Live Preview — only clicking the hover `</>` button reveals source code.

![Live Search and Source Toggle](https://raw.githubusercontent.com/Mamekokwai/MameKeyNote/master/apps/web/public/demos/obsidian-search-source.gif)

### 4. Compact / Full Toggle & One-Click PNG Copy
Hides unused F-row and navigation clusters by default with a one-click **Full** toggle, and copies crisp `1x / 2x / 3x` PNGs straight to your clipboard (with vault save fallback on mobile).

![Compact Toggle and PNG Copy](https://raw.githubusercontent.com/Mamekokwai/MameKeyNote/master/apps/web/public/demos/obsidian-export.gif)

---

## Key Features

- **Standalone on Both Obsidian & Desktop**: Create, rename (with affected-note scanning and optional `file:` reference updating), duplicate, move-to-trash delete, and edit all shortcuts independently in either app.
- **Modifier Layers & Safe Merging**: Deterministic `Ctrl / Shift / Alt / Meta` layers, 3-way merge, external modification conflict prompts, and read-only protection for corrupted JSON files.
- **`mamehotkey` Code Blocks**:
  - **Reference mode** (`file: path/to/App.json`): Live editable right inside your notes, syncing cleanly with your JSON files.
  - **Inline mode**: Read-only self-contained JSON snapshots (automatically embeds custom KLE layouts when used).
- **Clean Vector SVG & PNG Export**: Renders crisp keyboard diagrams directly from data (no DOM screenshots, no buttons/search bars/chevrons), stitching only expanded & non-filtered layers at `1x / 2x / 3x` in light or dark theme.
- **KLE Layout Import**: Import `keyboard-layout-editor.com` JSON files (supports `x/y/w/h`, ISO Enter `x2/y2/w2/h2`, rotation `r/rx/ry`, and decals `d`), auto-matching `KeyboardEvent.code` with interactive physical-key recording. Custom layouts live in `<dataDir>/layouts/` and safely fall back to ANSI-87 if missing/corrupted.
- **Two-Row Mode, Per-Device Fonts & i18n**: Auto-detect or switch between **English** and **简体中文**, enable **Two-row mode** (splits English words top/bottom with `.` truncation and formats CJK up to 4 chars), and customize fonts/sizes per device in `localStorage` without polluting synced vault files.

## Installation

### Obsidian Plugin (Recommended)
1. Open Obsidian **Settings → Community plugins → Browse**.
2. Search for **MameKeyNote** (or open the [Obsidian Community Plugin Page](https://community.obsidian.md/plugins/mamekeynote)).
3. Click **Install** and **Enable**.

*(Manual installation: download `manifest.json`, `main.js`, and `styles.css` from [GitHub Releases](https://github.com/Mamekokwai/MameKeyNote/releases) into `<Vault>/.obsidian/plugins/mamekeynote/`. GitHub Releases assets are reserved exclusively for the Obsidian plugin bundle.)*

### Desktop App & Online Editor
- **Online Editor**: Try it directly in your browser at [mamekeynote.nywerya.xyz](https://mamekeynote.nywerya.xyz/).
- **Desktop App (Windows)**: Download the lightweight Tauri v2 installer (with SHA256 verification) from the official website at [mamekeynote.nywerya.xyz](https://mamekeynote.nywerya.xyz/).

## Development

```bash
pnpm install
pnpm run check:all     # Typecheck + architecture boundaries + style lint + unit tests
pnpm dev:desktop       # Run Tauri v2 desktop app in dev mode
pnpm build:desktop     # Build desktop installer
pnpm build:obsidian    # Build Obsidian plugin bundle (main.js + styles.css)
pnpm build:site        # Build web showcase & online editor
```

## Sponsor

MameKeyNote is free and open-source. Sponsorship is completely optional and never gates any feature:

- **Ko-fi**: [https://ko-fi.com/nywerya](https://ko-fi.com/nywerya)
- **WeChat Reward**: See **About → Sponsor** inside the app or [`apps/desktop/public/wechat-reward.png`](apps/desktop/public/wechat-reward.png)

## License

[MIT](LICENSE)
