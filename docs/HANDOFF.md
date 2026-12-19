# MameKeyNote 项目交接（历史归档）

> **历史归档说明**：本文撰写于 2026-12-14（项目首行代码之前），仅保留作立项背景参考；现行架构边界、SSOT 权威源与门禁规范请以根目录 [`AGENTS.md`](../AGENTS.md) 与 [`config/ssot.yaml`](../config/ssot.yaml) 为准。

给接手的 AI：先读完本文，再动手。写本文时（2026-12-14）还没有写任何代码。

## 1. 要解决的问题

用户记录各软件快捷键很痛苦，表格不好查。需要在键盘图上点击按键，记录操作名（如“拉伸”）。
长期目标：支持导入键盘配列、导出图片和纯外观 HTML、做成 Obsidian 插件。
当前决定：**先做独立桌面软件，插件以后做。**

## 2. 技术与架构

- pnpm workspace、TypeScript strict、Tauri v2、React、Vite、Tailwind v4（关闭 preflight）、Vitest
- 数据用 JSON，一个软件一个文件；不用 SQLite，不引入 nusb / btleplug
- `packages/core`：纯 TS（类型、校验、配列、搜索）
- `packages/ui`：React，不得 import Tauri
- `apps/desktop`：Tauri 外壳，Rust 尽量薄
- `apps/obsidian`：只放占位 README
- 文件读写通过 `Storage` 接口（list / load / save）注入

数据格式：

```json
{ "version": 1, "app": "SolidWorks", "layout": "ansi-87",
  "bindings": [ { "mods": ["Ctrl"], "code": "KeyS", "action": "保存", "note": "", "category": "文件" } ] }
```

`code` 用 `KeyboardEvent.code`；`mods` 按 Ctrl / Shift / Alt / Meta 排序；`mods + code` 唯一。

## 3. 开工前先向用户确认

1. 是否需要连续按键（如 VS Code 的 Ctrl+K Ctrl+S）。需要的话，先改数据格式再写代码。
2. 键盘配列是否就用 ANSI 87 键（目前是默认假设）。

## 4. 必须满足的补充要求（建议项，请用户过目）

- 数据目录可选择并记住（方便指向 Obsidian 仓库），默认用应用数据目录
- 切换软件、切换目录、关闭窗口前，写完防抖中的保存
- 保存前检测外部修改，让用户选择重新载入或覆盖
- 损坏的文件只读提示，不得覆盖；写入采用临时文件替换
- 软件名支持中文，处理非法字符和重名
- README 写明第一版不支持的内容（鼠标操作等）

## 5. 第一版步骤（每步通过类型检查和测试后单独提交）

1. 脚手架：Git、workspace、AGENTS.md、README、示例数据
2. `core`：类型、修饰键排序、校验、87 键配列、搜索、增删改，附单元测试
3. `ui`：键盘图、修饰键分层、编辑侧栏、软件切换与新建、搜索、自动保存（jsdom + Testing Library）
4. `desktop`：Tauri 命令与 `TauriStorage`，运行 `cargo check` 和前端构建

验收：新建软件 → 给 Ctrl+S 写操作名 → 重启后仍在 → 搜索能定位到对应层和按键。

## 6. 后续版本（按此顺序，开始前各自确认）

1. 试用反馈与修复
2. 导入 keyboard-layout-editor.com 的 JSON 配列
3. 导出 SVG / PNG
4. 导出不含编辑代码的静态 HTML
5. Obsidian 插件：用 Vault API 实现 `Storage`，支持 `keymap` 代码块渲染与编辑，检查样式是否污染宿主

## 7. 协作要求

开始写代码前给出计划并等用户确认。用中文交流和写提交信息。不要自行扩大范围。
