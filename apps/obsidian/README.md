# MameKeyNote Obsidian Plugin（占位）

本目录用于后续开发 Obsidian 插件版本。

## 复用方式

- 核心数据模型、配列定义、校验与搜索逻辑位于 `packages/core`。
- React 可视化界面位于 `packages/ui`（已关闭 Tailwind CSS v4 preflight，且不依赖任何 Tauri API）。
- 后续只需在 Obsidian 插件中基于 `app.vault.adapter` 实现 `@mamekeynote/core` 的 `Storage` 接口，并挂载 `@mamekeynote/ui` 的 `AppShell` 即可复用全部界面与交互逻辑。
