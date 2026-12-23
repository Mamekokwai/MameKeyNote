# Obsidian Plugin & Code Block Guide

MameKeyNote is officially listed in the **Obsidian Community Plugin Directory**. It has zero Tauri or Node-only dependencies (`isDesktopOnly: false`) and runs smoothly on **Windows, macOS, Linux, iOS, and Android**.

## 1. Installation

### Official Community Plugin Directory (Recommended)

1. Open Obsidian **Settings → Community plugins → Browse**.
2. Search for **MameKeyNote** (or open the [Obsidian Community Plugin Page](https://community.obsidian.md/plugins/mamekeynote)).
3. Click **Install** and **Enable**.

### Manual Installation

1. Download `main.js`, `manifest.json`, and `styles.css` from [GitHub Releases](https://github.com/Mamekokwai/MameKeyNote/releases).
2. Place all three files into `<Vault>/.obsidian/plugins/mamekeynote/`.
3. Restart Obsidian (or refresh the plugin list) and enable **MameKeyNote**.

## 2. Two `mamehotkey` Code Block Modes

### Reference Mode (Recommended · Live Two-Way Editing)

Points to a JSON file in your vault. Clicking any keycap inside a note opens an inline editor that safely merge-saves changes back to the JSON file and refreshes automatically on external updates:

````markdown
```mamehotkey
file: Shortcuts/SolidWorks.json
```
````

To display only one specific modifier layer, add an optional `layer` line:

````markdown
```mamehotkey
file: Shortcuts/SolidWorks.json
layer: Ctrl+Shift
```
````

- `file`: Path relative to your Obsidian vault root (supports `.json` and `.mamekey`).
- `layer`: Optional; when omitted, all populated modifier layers stack in canonical order.

### Inline Mode (Read-Only Self-Contained Snapshot)

Ideal for sharing notes or archiving static snapshots without external file dependencies. In the Desktop/Web workbench, click **More → Copy Inline Code Block** to generate it in one click (automatically embeds custom KLE or VIA/QMK multi-layer layouts when used):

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

## 3. Working Inside Obsidian Notes

- **Insert via Command Palette**: Press `Ctrl + P` (`Cmd + P` on macOS), run **`MameKeyNote: Insert shortcut code block`**, and select any JSON file in your vault.
- **Live Preview Protection**: Moving the cursor into or clicking a rendered keyboard never breaks Live Preview into raw source—only clicking the hover `</>` button reveals source code.
- **Multi-Layer Layouts & Sparse Cards**: When a referenced app uses a VIA/QMK multi-layer layout, cards with layer-routed bindings show a compact per-card **layout layer switcher** (`Base | L1`) in the card header; consecutive sparse layers automatically render side by side.
- **Search, Practice & PNG Copy**: Every block includes live cross-layer search, interactive Practice Mode, Live Key Radar, and one-click `1x / 2x / 3x` PNG copy (with vault file save fallback on mobile).
- **Standalone App & Layout Manager**: Create, rename (with affected-note scanning and optional `file:` reference updates), duplicate, delete, and import/edit custom layouts directly inside Obsidian.

## 4. Sharing a Vault Folder with the Desktop App

- Set the same subfolder in Obsidian plugin settings and Desktop **Settings → Data & Storage** to work seamlessly across both apps.
- Per-device display settings (fonts, compact toggle, export theme, view mode) live strictly in local `localStorage` and never modify `data.json` or synced shortcut JSON files.
