<div align="center">
  <img src="apps/desktop/src-tauri/icons/128x128@2x.png" width="112" height="112" alt="MameKeyNote 图标" />

  <h1>MameKeyNote</h1>

  <p>本地优先、零数据库的跨平台快捷键可视化记录与肌肉记忆练习工具。</p>

  <p>
    <a href="README.md">English</a> | <strong>简体中文</strong>
  </p>

  <p>
    <a href="https://mamekeynote.nywerya.xyz/"><img src="https://img.shields.io/badge/官网-mamekeynote.nywerya.xyz-1f2328?style=flat-square" alt="官网" /></a>
    <a href="https://qm.qq.com/q/KA3Vf8OoQU"><img src="https://img.shields.io/badge/QQ群-1034418632-12B7F5?style=flat-square&logo=tencentqq&logoColor=white" alt="QQ群" /></a>
    <a href="https://discord.gg/7s6Ed8WF59"><img src="https://img.shields.io/badge/Discord-加入社群-5865F2?style=flat-square&logo=discord&logoColor=white" alt="Discord" /></a>
    <a href="https://ko-fi.com/nywerya"><img src="https://img.shields.io/badge/赞助-Ko--fi-ff5e5b?style=flat-square&logo=kofi&logoColor=white" alt="赞助" /></a>
    <a href="LICENSE"><img src="https://img.shields.io/badge/开源协议-MIT-0e8a16?style=flat-square" alt="MIT 协议" /></a>
    <a href="https://v2.tauri.app/"><img src="https://img.shields.io/badge/技术栈-Tauri%20v2%20%26%20Rust-f97316?style=flat-square&logo=rust&logoColor=white" alt="Tauri v2 & Rust" /></a>
    <br />
    <img src="https://img.shields.io/badge/支持平台-Windows%20%7C%20macOS%20%7C%20Linux%20%7C%20Obsidian%20%7C%20Web-4b5563?style=flat-square" alt="支持平台" />
  </p>

  <p>
    <a href="https://mamekeynote.nywerya.xyz/desktop/">
      <img src="docs/assets/download-cta-zh.svg" width="286" height="62" alt="下载 MameKeyNote — Windows · macOS · Linux · Obsidian" />
    </a>
  </p>

  <p>
    <a href="https://mamekeynote.nywerya.xyz/editor/">在线体验编辑器</a> ·
    <a href="https://community.obsidian.md/plugins/mamekeynote">Obsidian 官方插件市场</a> ·
    <a href="docs/guide/zh/01-getting-started.md">使用指南</a>
  </p>
</div>

---

## 概览

**MameKeyNote** 将任意软件的快捷键直接映射到交互式键盘图上——从标准 ANSI-87 到 QMK / VIA 多层客制化小配列——全部以纯净、可读的本地 JSON 文件存储，零数据库绑定。

同一套纯 TypeScript 领域内核驱动 **桌面端（Windows / macOS / Linux）**、**Obsidian 插件（桌面 & 移动端）** 与 **浏览器在线编辑器**。

| 维度 | 说明 |
| --- | --- |
| **轻量桌面端** | Tauri v2 + Rust 原生外壳（Windows 安装包 ~3.7 MB、macOS DMG ~5 MB、`.deb` ~5.6 MB） |
| **存储与安全** | 纯本地 JSON、字段级三方合并、删除走系统回收站，设备偏好独立不污染同步库 |
| **客制化键盘** | ANSI-87 / 60% / 75% + 成对导入 KLE / VIA / QMK 多层配列 + Raw HID 硬件换层同步 |
| **官方快捷键商店** | 开源 CC-BY-4.0 键位库（[MameKeyNote-Keymaps](https://github.com/Mamekokwai/MameKeyNote-Keymaps)），国内高速镜像、Win/Mac 切换与 SHA-256 校验 |
| **主题与可读性** | 12 套 Quiet Pro 皮肤（24 套浅/深配色），全量通过 WCAG AA ≥ 4.5:1 对比度门禁 |

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="apps/web/public/screenshots/desktop-workbench-dark.png">
  <source media="(prefers-color-scheme: light)" srcset="apps/web/public/screenshots/desktop-workbench-light.png">
  <img alt="MameKeyNote 工作台预览" src="apps/web/public/screenshots/desktop-workbench-light.png">
</picture>

---

## 核心亮点

- **悬浮查阅模式与三层独立 GPU 电子玻璃（Windows 专属增强）**：置顶悬浮不抢焦点、支持自定义全局热键一键双向切换、点击穿透、前台软件自动切表、实体键按压追踪，以及基于 WinRT `HostBackdropBrush` 的底板/顶栏/键帽三层独立毛玻璃。
- **修饰键分层与 QMK / VIA 多层键盘**：规范 `Ctrl / Shift / Alt / Meta` 与自定义修饰键分层；成对导入 **VIA** 与 **QMK** 配列，自动生成 `⟨TT(1)+T⟩` 路径徽标，支持 Raw HID 硬件换层键实时联动。
- **Obsidian 实时嵌入与本地纯 JSON**：已上架 Obsidian 官方社区插件市场（`isDesktopOnly: false`），支持双向可编辑 `file:` 引用块与内嵌快照，具备三方安全合并。
- **小/中/大三套独立键帽档案与纯净 `1x–3x` 导出**：可视化 `2×2`–`6×6` 键帽网格，小（`44px`）/ 中（`54px`）/ 大（`64px`）三档固定基准尺寸各自独立保存字体与排布，一键导出纯净矢量 SVG / PNG。
- **官方快捷键商店与肌肉记忆练习**：内置多源镜像回退的开放键位商店，支持隐藏键帽答案直接敲击物理键盘测速、连击统计与错题复练。

---

## 下载与安装

| 平台 | 提供包体 | 获取入口 |
| --- | --- | --- |
| **Windows**（x64） | NSIS 安装包（`.exe`）· 便携免安装版（`.zip`） | [官网桌面端下载页](https://mamekeynote.nywerya.xyz/desktop/) |
| **macOS**（Apple Silicon & Intel） | `aarch64.dmg`（M 系列）· `x64.dmg`（Intel） | [官网桌面端下载页](https://mamekeynote.nywerya.xyz/desktop/) |
| **Linux**（x86_64） | `amd64.AppImage` · Debian / Ubuntu `.deb` | [官网桌面端下载页](https://mamekeynote.nywerya.xyz/desktop/) |
| **Obsidian 插件**（桌面 / iOS / Android） | 官方社区插件市场一键安装 | [community.obsidian.md/plugins/mamekeynote](https://community.obsidian.md/plugins/mamekeynote) |
| **在线编辑器**（零安装） | 浏览器直接体验与导出 | [mamekeynote.nywerya.xyz/editor](https://mamekeynote.nywerya.xyz/editor/) |

> **下载与校验说明**：为严格遵守 Obsidian 社区插件审核规范，[GitHub Releases](https://github.com/Mamekokwai/MameKeyNote/releases) **仅托管** Obsidian 插件三件套（`main.js`、`manifest.json`、`styles.css`）。Windows / macOS / Linux 全平台桌面安装包及 64 位 SHA-256 校验值均发布在[官网下载页](https://mamekeynote.nywerya.xyz/desktop/)，唯一元数据权威源见 [`config/ssot.yaml`](config/ssot.yaml)。

---

## 使用指南

| 主题 | 简体中文 | English |
| --- | --- | --- |
| 快速上手与数据目录 | [01-getting-started.md](docs/guide/zh/01-getting-started.md) | [Getting Started](docs/guide/en/01-getting-started.md) |
| 自定义 KLE 与 QMK / VIA 多层键盘 | [02-layouts-and-layers.md](docs/guide/zh/02-layouts-and-layers.md) | [Layouts & Multi-Layer](docs/guide/en/02-layouts-and-layers.md) |
| 键帽网格排版、稀疏层与纯净导出 | [03-keycap-grid-and-export.md](docs/guide/zh/03-keycap-grid-and-export.md) | [Grid Designer & Export](docs/guide/en/03-keycap-grid-and-export.md) |
| Obsidian 插件与 `mamehotkey` 代码块 | [04-obsidian-plugin.md](docs/guide/zh/04-obsidian-plugin.md) | [Obsidian Plugin Guide](docs/guide/en/04-obsidian-plugin.md) |
| 快捷键商店、练习模式与常见问题 | [05-store-practice-and-faq.md](docs/guide/zh/05-store-practice-and-faq.md) | [Store, Practice & FAQ](docs/guide/en/05-store-practice-and-faq.md) |

---

## 项目架构与本地开发

仓库采用 `pnpm` Monorepo，严格隔离核心引擎与各端宿主：

- `packages/core`：纯 TypeScript 领域内核（零 React / DOM / Tauri 依赖）
- `packages/ui`：三端共享的 React 19 + Quiet Pro 界面组件库（全量 `--qp-*` 语义变量）
- `apps/desktop`：Tauri v2 + Rust 跨平台桌面外壳（Windows / macOS / Linux）
- `apps/obsidian`：Obsidian 社区插件（桌面 & 移动端，详见 [apps/obsidian/README.md](apps/obsidian/README.md)）
- `apps/web`：Astro 产品官网与浏览器在线编辑器

```bash
pnpm install
pnpm run check:all     # SSOT + 色板 + Obsidian 审核 + 类型 + 架构 + 样式债 + 全量单测
pnpm dev:desktop       # 启动 Tauri v2 桌面端开发模式
pnpm build:obsidian    # 构建 Obsidian 插件（main.js + styles.css）
pnpm build:site        # 构建产品官网与在线编辑器
```

---

## 交流社群与赞助

- **QQ 交流群**：`1034418632`（[一键加群](https://qm.qq.com/q/KA3Vf8OoQU)） · **Discord**：[discord.gg/7s6Ed8WF59](https://discord.gg/7s6Ed8WF59)
- **赞助支持（完全自愿）**：[Ko-fi](https://ko-fi.com/nywerya) · 微信赞赏（[`apps/desktop/public/wechat-reward.png`](apps/desktop/public/wechat-reward.png)）
- 基于 [MIT License](LICENSE) 开源。
