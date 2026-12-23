# Getting Started & Data Management

MameKeyNote is a local-first, zero-database visual keyboard shortcut organizer available as a **Windows Desktop App (Tauri v2)**, an **Obsidian Plugin (Desktop & Mobile)**, and a **zero-install Online Editor**. All three clients share the exact same plain JSON format and can work standalone or over the same folder.

## 1. Choose Your Client

| Client | Best For | Where to Get It |
| --- | --- | --- |
| **Windows Desktop App (Tauri v2)** | Daily shortcut editing, system font picker, in-app updates, crisp SVG/PNG export | Download the `.exe` installer (with SHA256 verification) from the [Official Website](https://mamekeynote.nywerya.xyz/) |
| **Obsidian Community Plugin** | Embedding live interactive keyboard maps in notes, inline two-way editing, and mobile lookup | Open Obsidian **Settings → Community plugins → Browse** and search **MameKeyNote** |
| **Online Editor** | Zero-install trial, quick viewing, and browser JSON / image export | Visit the [Official Website](https://mamekeynote.nywerya.xyz/) and launch the **Online Editor** |

## 2. Record Your First Shortcuts

1. Pick an app from the app selector, or click **New App** to create your own (supports both English and Chinese names).
2. Switch **modifier layers** above the keyboard (`Base`, `Ctrl`, `Shift`, `Alt`, `Meta` combinations, plus optional custom modifiers such as `Space` or `CapsLock`).
3. Click any keycap on the diagram and enter the **Action**, optional **Short label**, **Category**, and **Note** in the right inspector rail.
4. Changes auto-save with debounce and support multi-step **Undo / Redo** (`Ctrl + Z` / `Ctrl + Y` or `Ctrl + Shift + Z`). Press `Ctrl + K` anytime to open Global Search across all apps and layers.

> **About Short labels (`short`)**: For long action names, add a concise 2–4 character short label. Keycaps prioritize the short label with smart delimiter wrapping, while the list below and hover tooltips always keep the full action name.

## 3. Data Folder & Sharing with an Obsidian Vault

MameKeyNote uses no database. Each app is stored as a standalone JSON file, and custom keyboard layouts live in a sibling `layouts/` subfolder:

```text
<dataDir>/
├── SolidWorks.json
├── VSCode.json
└── layouts/
    └── ny-43.json
```

### Sharing One Folder with Your Obsidian Vault

1. In the Desktop app, open **Settings → Data & Storage → Data Directory** and click **Choose Folder**.
2. Point it directly to any subfolder inside your Obsidian vault (for example, `<Vault>/Shortcuts`).
3. The desktop app detects `.obsidian` vaults automatically. Shortcuts edited on desktop render live in Obsidian via `mamehotkey` code blocks, and inline edits made inside Obsidian merge safely back into the same JSON files.

## 4. Per-Device Settings Isolation

To prevent multiple computers or mobile devices from overwriting each other's UI preferences during vault sync, MameKeyNote strictly separates **synced data** from **per-device UI settings**:

- **Written to JSON files (synced with your vault)**: Shortcut bindings, category labels & colors, default locale tag, custom keyboard layouts, firmware layers, and manual layer mappings.
- **Stored in local `localStorage` only (never pollutes synced files)**: UI language (English / Chinese), 11 Quiet Pro themes (including Argus Fluent), global UI/mono fonts & sizes, UI scale (`80%–150%`), side/top navigation layout, fixed keycap scale (`small / medium / large`), keycap grid designer rules, compact/sparse toggles, and export scale.

See also:

- [Custom Layouts & QMK / VIA Multi-Layer Keyboards](./02-layouts-and-layers.md)
- [Obsidian Plugin & Code Block Syntax](./04-obsidian-plugin.md)
