<div align="center">
  <img src="apps/desktop/src-tauri/icons/128x128@2x.png" width="112" height="112" alt="MameKeyNote icon" />

  <h1>MameKeyNote</h1>

  <p>A local-first, zero-database visual keyboard shortcut organizer &amp; trainer.</p>

  <p>
    <strong>English</strong> | <a href="README.zh-CN.md">简体中文</a>
  </p>

  <p>
    <a href="https://mamekeynote.nywerya.xyz/"><img src="https://img.shields.io/badge/Website-mamekeynote.nywerya.xyz-1f2328?style=flat-square" alt="Website" /></a>
    <a href="https://discord.gg/7s6Ed8WF59"><img src="https://img.shields.io/badge/Discord-Join-5865F2?style=flat-square&logo=discord&logoColor=white" alt="Discord" /></a>
    <a href="https://qm.qq.com/q/KA3Vf8OoQU"><img src="https://img.shields.io/badge/QQ%20Group-1034418632-12B7F5?style=flat-square&logo=tencentqq&logoColor=white" alt="QQ Group" /></a>
    <a href="https://ko-fi.com/nywerya"><img src="https://img.shields.io/badge/Sponsor-Ko--fi-ff5e5b?style=flat-square&logo=kofi&logoColor=white" alt="Sponsor" /></a>
    <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-0e8a16?style=flat-square" alt="MIT License" /></a>
    <a href="https://v2.tauri.app/"><img src="https://img.shields.io/badge/Built%20with-Tauri%20v2%20%26%20Rust-f97316?style=flat-square&logo=rust&logoColor=white" alt="Built with Tauri v2 and Rust" /></a>
    <br />
    <img src="https://img.shields.io/badge/Platforms-Windows%20%7C%20macOS%20%7C%20Linux%20%7C%20Obsidian%20%7C%20Web-4b5563?style=flat-square" alt="Platforms" />
  </p>

  <p>
    <a href="https://mamekeynote.nywerya.xyz/desktop/">
      <img src="docs/assets/download-cta-en.svg" width="286" height="62" alt="Download MameKeyNote — Windows · macOS · Linux · Obsidian" />
    </a>
  </p>

  <p>
    <a href="https://mamekeynote.nywerya.xyz/editor/">Try Online Editor</a> ·
    <a href="https://community.obsidian.md/plugins/mamekeynote">Obsidian Community Plugin</a> ·
    <a href="docs/guide/en/01-getting-started.md">User Guide</a>
  </p>
</div>

---

## Overview

**MameKeyNote** maps any app's shortcuts directly onto an interactive keyboard diagram—from standard ANSI-87 to QMK / VIA multi-layer compact boards—stored as clean, human-readable local JSON files with zero database lock-in.

It shares one pure-TypeScript core across **Desktop (Windows / macOS / Linux)**, **Obsidian (Desktop, iOS & Android)**, and the **Web**.

| Aspect | Details |
| --- | --- |
| **Desktop Footprint** | Tauri v2 + Rust native shell (~3.7 MB Windows installer, ~5 MB macOS DMG, ~5.6 MB `.deb`) |
| **Storage Format** | Plain local JSON files, field-level 3-way merge, OS Recycle Bin safety |
| **Keyboard Support** | ANSI-87 / 60% / 75% + paired KLE, VIA & QMK multi-layer import + Raw HID layer sync |
| **Shortcut Store** | Open CC-BY-4.0 catalog ([MameKeyNote-Keymaps](https://github.com/Mamekokwai/MameKeyNote-Keymaps)) with Win/Mac switching & SHA-256 verification |
| **Themes & Contrast** | 12 Quiet Pro themes (24 light/dark palettes), all verified WCAG AA ≥ 4.5:1 |

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="apps/web/public/screenshots/desktop-workbench-dark.png">
  <source media="(prefers-color-scheme: light)" srcset="apps/web/public/screenshots/desktop-workbench-light.png">
  <img alt="MameKeyNote Workbench Preview" src="apps/web/public/screenshots/desktop-workbench-light.png">
</picture>

---

## Highlights

- **Reference Overlay & 3-Layer GPU Electronic Glass *(Windows)***: Always-on-top lookup window that never steals focus, with customizable global toggle hotkey, click-through, foreground app auto-switching, live modifier/key tracking, and WinRT `HostBackdropBrush` Gaussian blur independently configurable for Backdrop, Header, and Keycaps.
- **Modifier Layers & QMK / VIA Multi-Layer Keyboards**: Canonical `Ctrl / Shift / Alt / Meta` + custom modifier layers, paired **VIA** & **QMK** import, `⟨TT(1)+T⟩` path badges, and live Raw HID physical layer-switch sync.
- **Obsidian Live Embeds & Plain Local JSON**: Official Obsidian Community Plugin (`isDesktopOnly: false`) supporting live two-way editable `file:` reference blocks and self-contained inline snapshots, backed by 3-way merge.
- **3 Independent Keycap Profiles & Clean `1x–3x` SVG / PNG Export**: Interactive `2×2`–`6×6` keycap grid with separate font/layout profiles for Small (`44px`), Medium (`54px`), and Large (`64px`) fixed base keycaps, plus crisp vector/PNG export.
- **Official Shortcut Store & Muscle Memory Practice**: Browse and import community keymaps with multi-source mirror fallback, then hide keycap labels to drill shortcuts by typing on your physical keyboard with streak, speed, and missed-item retry tracking.

---

## Download & Install

| Platform | Packages | Entry |
| --- | --- | --- |
| **Windows** *(x64)* | NSIS Installer (`.exe`) · Portable ZIP (`.zip`) | [Official Website Downloads](https://mamekeynote.nywerya.xyz/desktop/) |
| **macOS** *(Apple Silicon & Intel)* | `aarch64.dmg` (M-series) · `x64.dmg` (Intel) | [Official Website Downloads](https://mamekeynote.nywerya.xyz/desktop/) |
| **Linux** *(x86_64)* | `amd64.AppImage` · Debian / Ubuntu `.deb` | [Official Website Downloads](https://mamekeynote.nywerya.xyz/desktop/) |
| **Obsidian Plugin** *(Desktop, iOS & Android)* | Community Plugin Directory | [community.obsidian.md/plugins/mamekeynote](https://community.obsidian.md/plugins/mamekeynote) |
| **Online Editor** *(Zero Install)* | Browser Web App | [mamekeynote.nywerya.xyz/editor](https://mamekeynote.nywerya.xyz/editor/) |

> **Note on GitHub Releases & Checksums**: To comply with Obsidian Community Plugin verification rules, [GitHub Releases](https://github.com/Mamekokwai/MameKeyNote/releases) hosts **only** the 3-file Obsidian plugin bundle (`main.js`, `manifest.json`, `styles.css`). All desktop installers (Windows / macOS / Linux) and their 64-char SHA-256 checksums are published on the [official download page](https://mamekeynote.nywerya.xyz/desktop/) and tracked in [`config/ssot.yaml`](config/ssot.yaml).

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

## Architecture & Development

MameKeyNote is organized as a `pnpm` monorepo with strict package boundaries:

- `packages/core`: Pure TypeScript domain engine (zero React / DOM / Tauri dependencies)
- `packages/ui`: Shared React 19 + Quiet Pro UI component library (`--qp-*` semantic tokens)
- `apps/desktop`: Tauri v2 + Rust cross-platform desktop shell (Windows / macOS / Linux)
- `apps/obsidian`: Obsidian plugin (Desktop & Mobile, see [apps/obsidian/README.md](apps/obsidian/README.md))
- `apps/web`: Astro product website & browser online editor

```bash
pnpm install
pnpm run check:all     # SSOT + palette + Obsidian checks + typecheck + arch + style lint + tests
pnpm dev:desktop       # Run Tauri v2 desktop app in dev mode
pnpm build:obsidian    # Build Obsidian plugin bundle (main.js + styles.css)
pnpm build:site        # Build website & online editor
```

---

## Community & Sponsor

- **Discord**: [discord.gg/7s6Ed8WF59](https://discord.gg/7s6Ed8WF59) · **QQ Group**: `1034418632` ([Join](https://qm.qq.com/q/KA3Vf8OoQU))
- **Sponsor (Optional)**: [Ko-fi](https://ko-fi.com/nywerya) · WeChat Reward ([`apps/desktop/public/wechat-reward.png`](apps/desktop/public/wechat-reward.png))
- Released under the [MIT License](LICENSE).
