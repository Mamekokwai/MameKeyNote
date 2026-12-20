# MameKeyNote 优化方案与实施路线图（Optimization Plan）

> 排序原则：先处理高风险/低成本高收益的 P1 缺陷与体验短板，再推进低风险 P2；超大体量重构与跨模块交互新特性保持克制，不在此轮做大爆炸式重写。

## 路线图总览

### 批次 1（P1 · 风险极低）：共享 UI Tooltip 修复与全局崩溃保护
- **关联问题**：H-04、H-05
- **方案**：
  1. 在 `packages/ui/src/components/AppShell.tsx` 与 `TopBar.tsx` 移除全局搜索 Tooltip `label` 中硬编码的 `(Ctrl+K)`，由 `actionId="app.globalSearch"` 单一来源渲染动态快捷键徽章。
  2. 增强 `packages/ui/src/shared/QuietTooltip.tsx`：新增 `placement="right"` 支持并应用于左侧导航栏按钮；未完成首帧坐标测量前使用 `visibility: hidden` 避免 `(0,0)` 闪烁；新增 `Escape` 键与窗口滚动/缩放自动隐藏。
  3. 新增 `packages/ui/src/shared/QuietErrorBoundary.tsx`（支持中英双语、展示可读错误摘要、提供「重新尝试」与「刷新页面」动作），在 `apps/desktop/src/main.tsx` 与 `apps/web/src/main.tsx` 包裹根组件。
  4. 在 `packages/ui/tests/SharedControls.test.tsx` 补充 `QuietTooltip` 与 `QuietErrorBoundary` 单元测试。
- **涉及文件**：`packages/ui/src/shared/QuietTooltip.tsx`、`QuietErrorBoundary.tsx`、`packages/ui/src/shared/index.ts`、`packages/ui/src/components/AppShell.tsx`、`TopBar.tsx`、`apps/desktop/src/main.tsx`、`apps/web/src/main.tsx`、`packages/ui/tests/SharedControls.test.tsx`
- **验证方法**：`pnpm run check:all`、`pnpm run build:web`、`pnpm run build:site`
- **回滚方式**：`git revert <commit>`

### 批次 2（P1 · 低成本高收益）：网页端数据防丢失/可访问性与桌面端标题栏完善
- **关联问题**：H-01、H-06、H-07
- **方案**：
  1. `apps/web/src/components/WebEditorPage.tsx`：改为在组件生命周期内保持单一 `WebMemoryStorage` 实例（切换中英文时不再销毁工作区）；记录会话是否发生编辑/导入，在有未导出修改时注册 `beforeunload` 离开提醒，并提供状态语义化的导入提示（区分成功与失败颜色及 `role="status"` / `role="alert"`）。
  2. `apps/web/src/components/LandingPage.tsx`：使用 `<main>` 包裹主体内容区；切换示例或语言时 `demoFourChar` 同步遵循 `locale === "zh"`；为截图灯箱补齐 `role="dialog"`、`aria-modal="true"`、`Escape` 键关闭与打开时自动聚焦关闭按钮。
  3. `apps/web/src/storage/webStorage.ts`：延迟 `URL.revokeObjectURL`（1000ms），避免部分浏览器尚未开始读取 Blob 即被释放。
  4. `apps/desktop/src/platform/windowService.ts` 与 `apps/desktop/src/app/TitleBar.tsx`：新增 `subscribeWindowMaximized` 监听 Tauri 窗口 `onResized` 同步最大化/还原按钮状态；使用 SSOT 品牌名与双语（中/英）标题及按钮 `aria-label`。
- **涉及文件**：`apps/web/src/components/WebEditorPage.tsx`、`LandingPage.tsx`、`apps/web/src/storage/webStorage.ts`、`apps/desktop/src/platform/windowService.ts`、`apps/desktop/src/app/TitleBar.tsx`
- **验证方法**：`pnpm run check:all`、`pnpm run build:site`、`pnpm run build:web`
- **回滚方式**：`git revert <commit>`

### 批次 3（P1 · 安全与质量护栏）：Rust 文件名安全校验 + Rust 单元测试 + 脚本 CLI 防呆
- **关联问题**：H-02、H-03、H-08
- **方案**：
  1. `apps/desktop/src-tauri/src/lib.rs`：强化 `validate_safe_stem`，拦截 Windows 非法字符（`: * ? " < > |`）、尾随点/空格与 Windows 保留设备名（`CON`、`PRN`、`AUX`、`NUL`、`COM1-9`、`LPT1-9`），并补充 `#[cfg(test)]` 单元测试覆盖 `validate_safe_stem`、`compute_fingerprint`、`atomic_write` 与 `resolve_non_conflicting_json_path`。
  2. `apps/desktop/src-tauri/src/updater.rs`：补充 `#[cfg(test)]` 单元测试覆盖 `parse_sha256`（含 `sha256:` 前缀、长度/非法字符拦截）与 `validate_installer_name`（含路径遍历、非 `.exe` 拦截）。
  3. `scripts/sync-ssot.mjs`、`check-arch.mjs`、`check-style-debt.mjs`、`check-obsidian-release.mjs`：统一支持 `--help` / `-h` 用法输出，并对未知参数返回非零退出码和明确报错；在 `scripts/__tests__/ssot.test.ts` 补充 CLI 参数校验单测。
  4. `.github/workflows/ci.yml`：补齐 `pnpm run build:web` 构建步骤。
- **涉及文件**：`apps/desktop/src-tauri/src/lib.rs`、`updater.rs`、`scripts/sync-ssot.mjs`、`check-arch.mjs`、`check-style-debt.mjs`、`check-obsidian-release.mjs`、`scripts/__tests__/ssot.test.ts`、`.github/workflows/ci.yml`
- **验证方法**：`pnpm run check:all`、`pnpm run check:ssot:release`、`cargo test --manifest-path apps/desktop/src-tauri/Cargo.toml`、逐一验证 `--help` 与非法参数退出码
- **回滚方式**：`git revert <commit>`

### 暂不在此轮实施（列入待人工决策 / 后续版本）
- **H-09（Obsidian `modals.tsx` 全面双语化）**：涉及 683 行原生 DOM 弹窗文案重构，建议在 0.2.8 专项体验迭代中统一处理。
- **H-10（超大组件拆分）**：`AppShell.tsx` / `StackedKeymapView.tsx` / `LandingPage.tsx` 属于结构性重构，需分专题小步拆分以避免回归。
- **H-11（工作台撤销/重做栈）**：需明确与自动保存防抖、外部文件冲突三方合并及跨软件切换的交互语义后再实施。
- **CI Rust 交叉编译任务**：Ubuntu Runner 构建 Tauri 需额外安装 `webkit2gtk` 等系统依赖，是否启用 Windows Runner 留待仓库维护者决策。
