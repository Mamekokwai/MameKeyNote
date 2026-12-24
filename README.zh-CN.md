# MameKeyNote

[English](README.md) | **简体中文** | [官网与在线编辑器](https://mamekeynote.nywerya.xyz/) | [Obsidian 官方插件页](https://community.obsidian.md/plugins/mamekeynote) | [使用指南](docs/guide/zh/01-getting-started.md)

`MIT 开源` · `Obsidian 社区插件（桌面 & 移动端）` · `Windows 桌面端（Tauri v2）` · `零数据库本地 JSON`

一款本地优先、零数据库的快捷键可视化记录工具，覆盖 **Obsidian 插件（桌面端 & 移动端）**、**Windows 桌面端（Tauri v2）** 与 **在线编辑器**。点击键盘图即可为任意软件记录快捷键——从标准 ANSI-87 到 QMK / VIA 多层小配列键盘——全部以纯文本 JSON 本地存储。

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="apps/web/public/screenshots/desktop-workbench-dark.png">
  <source media="(prefers-color-scheme: light)" srcset="apps/web/public/screenshots/desktop-workbench-light.png">
  <img alt="MameKeyNote 工作台预览" src="apps/web/public/screenshots/desktop-workbench-light.png">
</picture>

---

## 核心亮点

- **修饰键分层与 QMK / VIA 多层键盘**：规范 `Ctrl / Shift / Alt / Meta` 与自定义修饰键分层；支持 **VIA**（定义 + `.layout.json`）与 **QMK**（`info.json` + `keymap.json`）成对导入、配列层分段切换、`⟨TT(1)+T⟩` 路径小标签、修饰键可用性校验与配列内手动映射。
- **Obsidian 实时嵌入与本地纯 JSON**：已上架 Obsidian 官方社区插件市场（`isDesktopOnly: false`），支持双向可编辑的 `file:` 引用块与只读内嵌快照，具备三方安全合并与回收站保护。
- **`N×N` 键帽网格排版器与纯矢量出图**：可视化 `2×2`–`6×6` 键帽网格（支持按键宽独立配置）、固定 `1u` 视口舞台、稀疏层自动并排，以及纯净 `1x / 2x / 3x` SVG / PNG 导出（支持非基础层导出）。
- **官方快捷键商店**：接入 [MameKeyNote-Keymaps](https://github.com/Mamekokwai/MameKeyNote-Keymaps) 社区预设，支持 Win/Mac 切换、国内镜像优先多源回退、SHA256 校验与非破坏性智能合并。
- **肌肉记忆练习模式与实体键跟随**：隐藏键帽答案测速/连击/错题复练（换层路径提示防剧透）；实体键跟随支持按住物理修饰键实时切层预览与键位定位。
- **11 套 Quiet Pro 主题与设备级设置隔离**：内置 Argus Fluent 风格、全局字体与界面缩放（`80%–150%`）、中英双语实时切换；全部界面偏好仅存本地 `localStorage`，绝不污染同步仓库。

---

## 多端获取

| 端形态 | 获取渠道 | 说明 |
| --- | --- | --- |
| **Obsidian 插件**（桌面端 / iOS / Android） | [Obsidian 官方社区插件市场](https://community.obsidian.md/plugins/mamekeynote) | 在 Obsidian「设置 → 第三方插件 → 社区插件市场」搜索 **MameKeyNote** 一键安装；手动三件套（`main.js`、`manifest.json`、`styles.css`）见 [GitHub Releases](https://github.com/Mamekokwai/MameKeyNote/releases)。 |
| **Windows 桌面端**（Tauri v2） | [官网稳定下载源](https://mamekeynote.nywerya.xyz/downloads/) | 轻量级原生安装包，附 64 位 SHA256 校验清单。*（GitHub Releases 仅限发布 Obsidian 插件三件套，不托管 `.exe`。）* |
| **在线编辑器**（零安装） | [mamekeynote.nywerya.xyz](https://mamekeynote.nywerya.xyz/) | 浏览器直接体验在线演示、编辑快捷键并导出 JSON 或高清图片。 |

---

## Obsidian 插件演示

![命令面板一键插入快捷键图块](apps/web/public/demos/obsidian-command.gif)

![笔记内点击键帽直接编辑](apps/web/public/demos/obsidian-edit.gif)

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

- `packages/core`：纯 TypeScript 领域内核（零 React / DOM / Tauri 依赖）——数据模型、三方合并、KLE 与 VIA/QMK 解析、多层路径求解、搜索、键帽网格、商店客户端与 SVG 导出。
- `packages/ui`：三端共享的 React 19 + Quiet Pro 界面组件库（全量 `--qp-*` 语义变量）。
- `apps/desktop`：Tauri v2 + Rust Windows 桌面外壳。
- `apps/obsidian`：Obsidian 社区插件（桌面 & 移动端，详见 [apps/obsidian/README.md](apps/obsidian/README.md)）。
- `apps/web`：产品官网与浏览器在线编辑器。

```bash
pnpm install
pnpm run check:all     # SSOT + 色板 + Obsidian 审核 + 类型 + 架构 + 样式债 + 全量单测
pnpm dev:desktop       # 启动 Tauri v2 桌面端开发模式
pnpm build:obsidian    # 构建 Obsidian 插件（main.js + styles.css）
pnpm build:site        # 构建产品官网与在线编辑器
```

---

## 赞助支持

MameKeyNote 基于 [MIT License](LICENSE) 开源免费，赞助完全自愿，不影响任何功能：

- **Ko-fi**：[https://ko-fi.com/nywerya](https://ko-fi.com/nywerya)
- **微信赞赏**：打开软件「关于与更新 → 赞助项目」或查看 [`apps/desktop/public/wechat-reward.png`](apps/desktop/public/wechat-reward.png)
