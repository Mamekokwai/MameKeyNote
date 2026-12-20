# MameKeyNote 代码健康全面检查报告（Health Report）

> 检查基准分支：`chore/health-optimize-20261220`（提交 `0f2fcd1`）· 评级维度：严重程度（P0 / P1 / P2）× 修复成本（小 / 中 / 大）

## 1. 汇总评级总览

| 编号 | 模块 | 类别 | 问题摘要 | 证据位置 | 严重度 | 成本 | 本轮处理 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| H-01 | `apps/web` | 正确性 / 体验 | 在线编辑器切换中英文时重建 `WebMemoryStorage`，静默清空用户当前全部未导出编辑与导入文件；无页面离开提醒 | `apps/web/src/components/WebEditorPage.tsx:31-34` | **P1** | 小 | 本轮修复 |
| H-02 | `scripts` | 正确性 / 安全 | `sync-ssot.mjs` 与检查脚本未校验未知参数且无 `--help`；拼错 `--check`（如 `--chek`）会静默进入写盘模式 | `scripts/sync-ssot.mjs:537-570`、`scripts/check-arch.mjs`、`scripts/check-style-debt.mjs`、`scripts/check-obsidian-release.mjs` | **P1** | 小 | 本轮修复 |
| H-03 | `apps/desktop` (Rust) | 正确性 / 安全 / 测试 | `cargo test` 为 **0 用例**；`validate_safe_stem` 未拦截 Windows 非法字符（`: * ? " < > \|`）、尾随点/空格及保留设备名（`CON`/`NUL`/`COM1` 等） | `apps/desktop/src-tauri/src/lib.rs:116-127`、`apps/desktop/src-tauri/src/updater.rs` | **P1** | 中 | 本轮修复 |
| H-04 | `packages/ui` + `apps/desktop` + `apps/web` | 正确性 / 崩溃保护 | 桌面端与官网均缺少顶层 React ErrorBoundary，渲染期异常会直接白屏且无恢复操作 | `apps/desktop/src/main.tsx:10-14`、`apps/web/src/main.tsx:10-14` | **P1** | 小 | 本轮修复 |
| H-05 | `packages/ui` | 交互体验 | 全局搜索按钮 Tooltip 文案硬编码 `(Ctrl+K)`，与 `actionId="app.globalSearch"` 渲染的 `<kbd>` 重复；左侧导航栏 Tooltip 默认向下弹出易贴边遮挡且首帧存在 `(0,0)` 跳动，不支持 `Escape` 关闭 | `packages/ui/src/components/AppShell.tsx:966-979`、`packages/ui/src/components/TopBar.tsx:280-292`、`packages/ui/src/shared/QuietTooltip.tsx:41-147` | **P1** | 小 | 本轮修复 |
| H-06 | `apps/desktop` | 交互体验 / i18n / SSOT | `TitleBar.tsx` 硬编码中文副标题与窗口按钮 `aria-label`（忽略用户语言设置与 SSOT 常量）；仅挂载时查一次最大化状态，系统贴边/快捷键缩放后图标不同步 | `apps/desktop/src/app/TitleBar.tsx:18-88`、`apps/desktop/src/platform/windowService.ts:1-25` | **P1** | 小 | 本轮修复 |
| H-07 | `apps/web` | 可访问性 / 正确性 | 官网首页缺少 `<main>` 主内容语义地标；截图灯箱缺少 `role="dialog"`、`aria-modal="true"` 与 `Escape` 键关闭；切换语言或示例时强行将 `demoFourChar` 置为 `true`（与初始状态 `locale === "zh"` 矛盾）；`triggerBrowserDownload` 同步 revoke ObjectURL 存在跨浏览器竞态 | `apps/web/src/components/LandingPage.tsx:89,103-108,242,907-929`、`apps/web/src/storage/webStorage.ts:413-423` | **P1** | 小 | 本轮修复 |
| H-08 | `.github/workflows` | 依赖与构建 | CI 工作流未包含桌面端前端构建验证（`pnpm run build:web`），也未配置 Rust 编译/测试任务 | `.github/workflows/ci.yml:27-39` | **P2** | 小 | 补充 `build:web`；Rust CI 留待人工评估 |
| H-09 | `apps/obsidian` | i18n / 体验 | `modals.tsx`（683 行）中插入代码块与软件管理弹窗大量硬编码中文，与 `main.ts` / `settingsTab.ts` 的双语体验不一致 | `apps/obsidian/src/modals.tsx:41-130` | **P2** | 中 | 纳入待决策 / 后续迭代 |
| H-10 | `packages/ui` + `apps/web` | 可维护性 | 三个超大组件文件仍偏长：`AppShell.tsx`（1402 行）、`StackedKeymapView.tsx`（1015 行）、`LandingPage.tsx`（942 行） | 对应文件全量 | **P2** | 大 | 保持小步原则，列为后续拆分计划 |
| H-11 | `packages/ui` | 交互体验 | 工作台快捷键编辑暂无内存撤销/重做（`Ctrl+Z` / `Ctrl+Y`）历史栈 | `packages/ui/src/components/AppShell.tsx` | **P2** | 中 | 纳入后续功能迭代（需与自动保存/冲突合并协同设计） |

## 2. 维度专项审视结论

### 2.1 正确性与边界条件
- **已验证良好**：`packages/core` 三方合并（`merge.ts`）、校验（`validation.ts`）、KLE 解析（`kle.ts`）与 `useKeymapPersistence` 的冲突检测及退出落盘钩子均已完备。
- **发现缺陷**：H-01（Web 编辑器切语言丢数据）、H-03（Rust 端 Windows 文件名边界校验不足）、H-07（`demoFourChar` 状态矛盾与同步 `revokeObjectURL` 竞态）。

### 2.2 安全性
- **密钥与凭据**：全仓库未发现硬编码密钥、Token 或明文凭据；`apps/desktop/src-tauri/capabilities/default.json` 遵循最小权限集（无 shell / 任意 fs 插件权限）。
- **下载与路径安全**：`updater.rs` 已强制 128 MiB 上限、SHA256 校验与文件名遍历校验；`lib.rs` 的 `validate_safe_stem` 需补齐 Windows 非法字符与保留设备名拦截（H-03）。
- **脚本安全**：`sync-ssot.mjs` 缺少未知参数拦截可能导致误写文件（H-02）。

### 2.3 可维护性与架构规范
- `check:arch`、`check:style-debt`、`check:ssot`、`check:obsidian` 均为 0 违规。
- 主要债务为 `AppShell.tsx`、`StackedKeymapView.tsx`、`LandingPage.tsx`、`modals.tsx` 的文件体量偏大（H-10）及 `TitleBar.tsx` 未复用 SSOT 品牌常量（H-06）。

### 2.4 依赖、构建与 CI
- 无明显冲突或冗余依赖；`vitest.config.ts` 中通过 `poolOptions.execArgv` 屏蔽了 Node 22 `ExperimentalWarning`，测试输出干净。
- CI 已覆盖 `check:all`、`build:obsidian`、`build:site`，缺少 `build:web`（H-08）。

### 2.5 测试与文档
- TypeScript 侧已有 21 个测试文件、109 个用例，覆盖核心逻辑、共享控件、设置页、工作台与 SSOT/IPC 契约。
- **明显缺口**：Rust 后端 0 单测（H-03）；`QuietTooltip` / `QuietErrorBoundary` 与脚本 CLI 参数错误路径缺少单测覆盖（H-02、H-04、H-05）。

### 2.6 性能
- 官网编辑器与工作台低频视图/弹窗已启用 `React.lazy` 分包，`KeyboardView` 与 `LayerOverviewPanel` 已做 `React.memo` 与几何映射缓存，当前无明显渲染热点。
