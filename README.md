# MameKeyNote

**English** | [简体中文](README.zh-CN.md) | [Website & Online Editor](https://mamekeynote.nywerya.xyz/) | [Obsidian Plugin](https://community.obsidian.md/plugins/mamekeynote) | [User Guide](docs/guide/en/01-getting-started.md)

`MIT License` · `Obsidian Community Plugin (Desktop & Mobile)` · `Windows Desktop (Tauri v2)` · `Zero-Database Local JSON`

A local-first, zero-database visual keyboard shortcut organizer for **Obsidian (Desktop & Mobile)**, **Windows Desktop (Tauri v2)**, and the **Web**. Map any app's shortcuts right onto an interactive keyboard diagram—from standard ANSI-87 to QMK / VIA multi-layer compact boards—stored as clean local JSON files.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="apps/web/public/screenshots/desktop-workbench-dark.png">
  <source media="(prefers-color-scheme: light)" srcset="apps/web/public/screenshots/desktop-workbench-light.png">
  <img alt="MameKeyNote Workbench Preview" src="apps/web/public/screenshots/desktop-workbench-light.png">
</picture>

---

## Highlights

- **Modifier Layers & QMK / VIA Multi-Layer Keyboards**: Canonical `Ctrl / Shift / Alt / Meta` + custom modifier layers, paired **VIA** (definition + `.layout.json`) & **QMK** (`info.json` + `keymap.json`) import, on-demand layout layer switcher, `⟨TT(1)+T⟩` path badges, modifier-availability checks, and non-destructive manual mappings.
- **Obsidian Live Embeds & Plain Local JSON**: Official Obsidian Community Plugin (`isDesktopOnly: false`) supporting live two-way editable `file:` reference blocks and self-contained inline snapshots, backed by 3-way merge and Recycle Bin safety.
- **`N×N` Keycap Grid Designer & Clean SVG / PNG Export**: Interactive `2×2`–`6×6` keycap grid with per-width rules, fixed `1u` viewport stage, side-by-side sparse layers, and crisp `1x / 2x / 3x` vector/PNG export (including non-base layout layers).
- **Official Shortcut Store**: Browse and import community presets from [MameKeyNote-Keymaps](https://github.com/Mamekokwai/MameKeyNote-Keymaps) with Win/Mac switching, multi-source mirror fallback, SHA256 verification, and non-destructive conflict merge.
- **Practice Mode & Live Key Radar**: Drill muscle memory with hidden answers, spoiler-free layer path hints, and missed-item retry; hold physical modifiers in Key Radar to follow layers and select keys live.
- **11 Quiet Pro Themes & Per-Device Settings Isolation**: Includes Argus Fluent, global font & UI scaling (`80%–150%`), and EN/ZH bilingual UI—all device preferences stay in `localStorage` without polluting synced vault files.

---

## Get MameKeyNote

| Platform | How to Get | Notes |
| --- | --- | --- |
| **Obsidian Plugin** *(Desktop, iOS & Android)* | [Obsidian Community Plugin Directory](https://community.obsidian.md/plugins/mamekeynote) | Search **MameKeyNote** in Obsidian Settings → Community plugins → Browse. Manual 3-file bundle (`main.js`, `manifest.json`, `styles.css`) available on [GitHub Releases](https://github.com/Mamekokwai/MameKeyNote/releases). |
| **Windows Desktop App** *(Tauri v2)* | [Official Website Downloads](https://mamekeynote.nywerya.xyz/downloads/) | Lightweight installer with 64-char SHA256 verification. *(GitHub Releases is reserved exclusively for the Obsidian plugin bundle.)* |
| **Online Editor** *(Zero Install)* | [mamekeynote.nywerya.xyz](https://mamekeynote.nywerya.xyz/) | Try live interactive demos and edit/export JSON or SVG/PNG directly in your browser. |

---

## Obsidian Plugin Preview

![Insert via Command Palette](apps/web/public/demos/obsidian-command.gif)

![Click Any Key to Edit Inline](apps/web/public/demos/obsidian-edit.gif)

---

## User Guide

| Topic | English | 简体中文 |
| --- | --- | --- |
| Getting Started & Data Directory | [01-getting-started.md](docs/guide/en/01-getting-started.md) | [快速上手与数据管理](docs/guide/zh/01-getting-started.md) |
| Custom KLE & QMK / VIA Multi-Layer Keyboards | [02-layouts-and-layers.md](docs/guide/en/02-layouts-and-layers.md) | [自定义配列与 QMK / VIA 多层键盘](docs/guide/zh/02-layouts-and-layers.md) |
| Keycap Grid Designer, Sparse Layers & Export | [03-keycap-grid-and-export.md](docs/guide/en/03-keycap-grid-and-export.md) | [键帽网格排版、稀疏层与纯净导出](docs/guide/zh/03-keycap-grid-and-export.md) |
| Obsidian Plugin & `mamehotkey` Code Blocks | [04-obsidian-plugin.md](docs/guide/en/04-obsidian-plugin.md) | [Obsidian 插件与代码块指南](docs/guide/zh/04-obsidian-plugin.md) |
| Shortcut Store, Practice Mode & FAQ | [05-store-practice-and-faq.md](docs/guide/en/05-store-practice-and-faq.md) | [快捷键商店、练习模式与常见问题](docs/guide/zh/05-store-practice-and-faq.md) |

---

## Architecture & Local Development

MameKeyNote is organized as a `pnpm` monorepo with strict package boundaries:

- `packages/core`: Pure TypeScript domain engine (zero React / DOM / Tauri dependencies) — data model, 3-way merge, KLE & VIA/QMK parsers, layer path resolver, search, keycap grid, store client, and SVG exporter.
- `packages/ui`: Shared React 19 + Quiet Pro UI component library (`--qp-*` semantic tokens) consumed by all three apps.
- `apps/desktop`: Tauri v2 + Rust Windows desktop shell.
- `apps/obsidian`: Obsidian plugin (Desktop & Mobile, see [apps/obsidian/README.md](apps/obsidian/README.md)).
- `apps/web`: Product showcase website & browser editor.

```bash
pnpm install
pnpm run check:all     # SSOT + palette + Obsidian checks + typecheck + arch + style lint + tests
pnpm dev:desktop       # Run Tauri v2 desktop app in dev mode
pnpm build:obsidian    # Build Obsidian plugin bundle (main.js + styles.css)
pnpm build:site        # Build website & online editor
```

---

## Sponsor

MameKeyNote is free and open-source under the [MIT License](LICENSE). Sponsorship is completely optional and never gates any feature:

- **Ko-fi**: [https://ko-fi.com/nywerya](https://ko-fi.com/nywerya)
- **WeChat Reward**: Open **About → Sponsor** inside the app or view [`apps/desktop/public/wechat-reward.png`](apps/desktop/public/wechat-reward.png)
