# MameKeyNote for Obsidian

**English** | [简体中文主说明](../../README.zh-CN.md) | [Full Obsidian Guide (EN)](../../docs/guide/en/04-obsidian-plugin.md) | [Obsidian 中文指南](../../docs/guide/zh/04-obsidian-plugin.md)

Render, search, drill, and live-edit visual keyboard shortcut maps directly inside your Obsidian notes via `mamehotkey` code blocks. Zero Tauri or Node-only dependencies (`isDesktopOnly: false`) — works smoothly on **Windows, macOS, Linux, iOS, and Android**.

## Installation

### Obsidian Community Plugin Directory (Recommended)

1. Open Obsidian **Settings → Community plugins → Browse**.
2. Search for **MameKeyNote** (or open the [Obsidian Community Plugin Page](https://community.obsidian.md/plugins/mamekeynote)).
3. Click **Install** and **Enable**.

### Manual Installation

1. Download `main.js`, `manifest.json`, and `styles.css` from [GitHub Releases](https://github.com/Mamekokwai/MameKeyNote/releases).
2. Copy all three files into `<Vault>/.obsidian/plugins/mamekeynote/`.
3. Restart Obsidian (or refresh the plugin list) and enable **MameKeyNote**.

## `mamehotkey` Code Block Syntax

### 1. Reference Mode (Live Two-Way Editing)

Points to a JSON file in your vault. Click any keycap inside the note to edit inline — changes merge-save safely back to JSON and auto-refresh on external edits:

````markdown
```mamehotkey
file: Shortcuts/SolidWorks.json
layer: Ctrl+Shift
```
````

- `file`: Vault-relative path to a `.json` or `.mamekey` file.
- `layer`: Optional; omit to stack all populated modifier layers in canonical order.

### 2. Inline Mode (Read-Only Self-Contained Snapshot)

Embeds the JSON directly in the note (including custom KLE or VIA/QMK multi-layer layouts when copied via **More → Copy Inline Code Block**):

````markdown
```mamehotkey
{
  "version": 1,
  "app": "SolidWorks",
  "layout": "ansi-87",
  "view": { "layer": ["Ctrl"] },
  "bindings": [
    { "mods": ["Ctrl"], "code": "KeyS", "action": "Save", "note": "", "category": "File" }
  ]
}
```
````

## Key Capabilities Inside Obsidian

- **Multi-Layer Keyboards & Sparse Cards**: Cards with layer-routed bindings (VIA / QMK / manual mappings) automatically show a compact per-card **layout layer switcher** (`Base | L1`), path badges (`⟨TT(1)+T⟩`), and amber/pink warnings; consecutive sparse layers render side by side.
- **Live Preview Protection**: Clicking keys or scrolling inside a rendered block never kicks Live Preview back to raw source — only the hover `</>` button reveals source code.
- **Search, Practice & PNG Copy**: Built-in cross-layer search, Practice Mode, Live Key Radar, and `1x / 2x / 3x` PNG copy (automatically falls back to saving PNG to your vault on mobile).
- **Shared Vault Workflow with Desktop**: Point the [Windows Desktop App](https://mamekeynote.nywerya.xyz/downloads/) to the same vault subfolder as the Obsidian plugin to edit seamlessly across both apps with 3-way merge protection.
- **Zero `data.json` Pollution**: Per-device display preferences (fonts, compact mode, view mode, export theme) are stored strictly in local `localStorage`, never polluting `data.json` or synced vault files.

## Building from Source

```bash
pnpm install
pnpm run pack:obsidian
```

The release-ready 3-file bundle (`main.js`, `manifest.json`, `styles.css`) is written to `dist/obsidian-release/`.
