# MameKeyNote 项目现状勘察报告（Project Status）

> 勘察日期：2026-12-20 · 安全点分支：`chore/health-optimize-20261220` · 基准提交：`0f2fcd1`
> 公共版本与元数据以 [`config/ssot.yaml`](../config/ssot.yaml) 为单一事实源（当前版本见该文件 `version` 与 `minAppVersion` 字段）。

## 1. 项目组成与技术栈

MameKeyNote 是一个面向多平台的「本地优先、零数据库」快捷键可视化记录与导图工具，采用 `pnpm` Monorepo 架构，包含 **2 个共享核心包 + 3 个终端应用 + 4 个工程门禁脚本**：

| 模块路径 | 角色与职责 | 技术栈 | 入口 / 构建方式 |
| --- | --- | --- | --- |
| `packages/core` | 纯 TypeScript 无头领域内核（数据结构、修饰键分层、三方合并、KLE 配列解析、跨软件全文搜索、SVG 矢量出图、SSOT 生成元数据） | TypeScript 5.8（零 React / DOM / Tauri 依赖） | 入口：`src/index.ts`；校验：`pnpm typecheck` / `pnpm test` |
| `packages/ui` | 跨端共享 Quiet Pro 界面组件库（工作台、键盘渲染、设置页、关于页、全局搜索、导出弹窗、共用基础控件 `Quiet*`） | React 19、Tailwind CSS v4（关闭 preflight）、Lucide Icons | 入口：`src/index.ts`；由各宿主打包 |
| `apps/desktop` | Windows 桌面端（自定义标题栏、原生文件存储/原子写入/回收站删除、系统字体扫描、应用内自动静默更新） | Tauri v2 + Rust + Vite 6 + React 19 | 前端：`src/main.tsx`；Rust：`src-tauri/src/lib.rs`；构建：`pnpm build:web` / `pnpm build:desktop` |
| `apps/obsidian` | Obsidian 社区插件（桌面 + 移动端兼容，支持 `mamehotkey` 引用/内嵌代码块、实时预览防跳源码、双向内联编辑、软件管理弹窗） | TypeScript + React 19 + esbuild + Obsidian API | 入口：`src/main.ts`；构建：`pnpm build:obsidian` |
| `apps/web` | 产品官网与零安装在线演示/编辑器（`mamekeynote.nywerya.xyz`，含 5 款内置软件示例与浏览器会话编辑） | Vite 6 + React 19 + 路由按需懒加载 | 入口：`src/main.tsx`；构建：`pnpm build:site` |
| `scripts/` | SSOT 同步与漂移校验、Obsidian 发布审核校验、架构边界扫描、Quiet Pro 样式零债务扫描 | Node.js ESM（零外部依赖） | `pnpm check:all` / `pnpm sync:ssot` / `pnpm check:ssot:release` |

## 2. 模块依赖拓扑

```text
config/ssot.yaml ──(sync:ssot)──▶ packages/core/src/generated/appMeta.ts
                                 └─▶ apps/desktop/src-tauri/src/generated_meta.rs

packages/core (Pure TS, 0 DOM/React/Tauri)
      ▲
      │
packages/ui (React UI, 0 Tauri, Storage 接口注入)
      ▲
      ├── apps/desktop   (src/platform/* 唯一收口 @tauri-apps/* IPC ◀──▶ src-tauri Rust)
      ├── apps/obsidian  (Vault 文件存储 / LivePreview 扩展 / 移动端兼容，0 Node API)
      └── apps/web       (LandingPage + 懒加载 WebEditorPage + WebMemoryStorage)
```

## 3. 当前完成度评估

- **架构与工程治理（高）**：已建立 SSOT 契约与同步脚本、架构边界扫描、Quiet Pro 样式零债务扫描、Obsidian 审核检查、IPC 契约单测与 GitHub Actions CI。
- **核心功能与多端交付（高）**：键盘可视化、修饰键分层、自定义修饰键、分类着色、KLE 配列导入、SVG/PNG 纯矢量导出、`Ctrl+K` 全局搜索、Obsidian 双向编辑与自动更新链路均已落地。
- **短板领域（中待补强）**：
  1. Rust 桌面后端（`apps/desktop/src-tauri`）当前单元测试数量为 **0**，关键文件安全校验与哈希/原子写入缺少自动化护栏。
  2. 运行时稳定性与边界体验存在缺口：桌面端与网页端缺少顶层 ErrorBoundary；网页在线编辑器切换语言会重建内存存储导致未保存编辑丢失；`TopBar` / `AppShell` 全局搜索提示重复显示 `(Ctrl+K)` 且左侧导航栏 Tooltip 未向右侧展开；桌面端自定义标题栏硬编码中文且不随系统拖拽最大化同步图标。
  3. 工程脚本缺少 `--help` 与未知参数拦截（例如 `sync-ssot.mjs --chek` 拼错参数会静默进入写盘模式）。
  4. 大型单文件维护压力：`AppShell.tsx`（1402 行）、`StackedKeymapView.tsx`（1015 行）、`LandingPage.tsx`（942 行）、`modals.tsx`（683 行）。

## 4. 阶段一基线指标（优化前实测）

| 检查项 | 命令 | 基线结果 | 耗时 / 关键产出 |
| --- | --- | --- | --- |
| 全量门禁 | `pnpm run check:all` | **通过**（0 失败） | 21 个测试文件 / **109** 个用例通过；SSOT / Obsidian / Typecheck / Arch / Style-debt 全绿 |
| 发版级 SSOT 校验 | `pnpm run check:ssot:release` | **通过** | 与 `Cargo.lock` 一致 |
| 官网构建 | `pnpm run build:site` | **通过** | 主包 `373.91 kB`（gzip `117.16 kB`），`WebEditorPage` 独立分包 `69.47 kB` |
| Obsidian 插件构建 | `pnpm run build:obsidian` | **通过** | 产出 `main.js` + `styles.css` |
| 桌面端前端构建 | `pnpm run build:web` | **通过** | 主包 `391.44 kB`（gzip `122.99 kB`） |
| Rust 测试套件 | `cargo test --manifest-path apps/desktop/src-tauri/Cargo.toml` | **通过（0 用例）** | 编译通过，但 **0 passed**（无 Rust 单测覆盖） |
| 完整安装包打包 | `pnpm run build:desktop` | 本阶段跳过 | 基线不重复触发耗时的 NSIS/MSI 完整打包，以 `cargo test` + `build:web` 覆盖前后端编译 |
