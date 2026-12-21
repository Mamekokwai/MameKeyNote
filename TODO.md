# MameKeyNote 改进路线图与任务清单（TODO）

> 本文件跟踪 Argus 风格界面进化、键帽 `N×N` 等分网格自定义排版器及底层缺陷清理进度。每完成并通过 `pnpm run check:all` 验收一项，同步勾选对应条目并做独立原子提交。

---

## T1. 核心层：撤销重做栈、简化描述智能断行与键帽网格模型（`packages/core`）

- [x] **T1.1** 实现纯 TS 撤销/重做历史栈 `KeymapHistory`（上限 50 步，同键 600ms 内连续输入自动合并，删除/清空层/改色/导入独立建快照）及单元测试
- [x] **T1.2** 简化描述（`short`）免开关默认优先策略与分隔标点（`/ \ | · 、 ， , : ：`）智能断行/忽略处理（保留 `+ - % # & *` 等功能符号）及单元测试
- [x] **T1.3** 实现键帽固定基准尺寸（小 `44px` / 中 `54px` / 大 `64px`）与 `N×N`（`2×2`–`6×6`）等分网格排版模型 `keycapGrid.ts`（含非重叠校验、`键值`/`描述` 必填保护、同行空闲格自动延展、多 `u` 宽 `0.25u` 步长覆盖规则及 `exportSvg.ts` 矢量导出同步）

## T2. 底层缺陷修复：Rust 字体切片扫描与持久化竞态/快捷键一致性（`apps/desktop` & `packages/ui`）

- [x] **T2.1** 优化 Rust `list_system_fonts()`：改用 `File::seek` 仅读取 SFNT 表头与 `name` 表切片（消除整文件读入内存），同时提取 `nameID 16` 与 `nameID 1` 子字族名，接入 `spawn_blocking` 与内存缓存并补齐 Rust 单测
- [x] **T2.2** 修复 `useKeymapPersistence` 快速切换软件时的异步加载竞态（`loadSeqRef`）与双语错误提示；统一 `useAppShortcuts` 中 `Alt+1..4` 为互斥单层切换，并绑定 `Ctrl+Z` / `Ctrl+Y` / `Ctrl+Shift+Z` 撤销重做快捷键

## T3. Argus 主题色板、全局软件字体与界面缩放体系（`packages/ui`）

- [x] **T3.1** 在 `presets.ts` / `derive.ts` 新增 `argus`（Argus Fluent）主题配色预设（浅色 `#f3f3f3` + `#0067c0`、深色 `#202020` + `#4cc2ff`，严守零毛玻璃与 `--qp-*` Token 规范）
- [x] **T3.2** 扩展 `DeviceSettings` 与 `themeController.ts`：支持全局界面字体 `uiFontFamily`、全局等宽字体 `monoFontFamily`、全局基础字号 `uiFontSize`（`11–18px`，默认 `13px` 等比派生）、界面缩放 `uiScale`（`80%–150%`）、导航位置 `navPosition`（`side` / `top`）、侧栏展开态 `navExpanded`、键盘固定尺寸 `keyboardScale` 与键帽网格配置 `keycapGrid`（平滑兼容旧版配置）

## T4. 固定基准视口舞台与交互式 `N×N` 键帽网格排版器（`packages/ui`）

- [x] **T4.1** 重构 `KeyboardView` 与 `StackedKeymapView`：废除单键自适应缩字，改用固定 `1u` 像素基准（`44 / 54 / 64px`）+ 固定外框视口舞台（`overflow: auto` + 中键/空格拖拽平移，切换全配列/紧凑模式零面板跳动），并按 `KeycapGridConfig` 渲染顶层字体/字重/字号与单框九向对齐
- [x] **T4.2** 实现交互式 `KeycapGridDesigner` 组件：Pointer Events 拖拽移动与**右下角专属缩放手柄**、按 `画布边长 / 实际 1u 像素` 等比放大实时预览、顶层元素（`键值 / 符号 / 描述`）字体/字重（`300–700`）/字号编辑、单框对齐与删除保护提示、多键宽（`1u` 默认 + `1.25u/1.5u/2u/2.25u/6.25u` 快捷芯片 + `0.25u` 步长新建）及真实 `1:1` 小/中/大键帽选择器

## T5. Argus 风格壳层排版、可伸缩导航与设置卡片重构（`packages/ui` / `apps/desktop` / `apps/obsidian`）

- [x] **T5.1** 升级桌面 `TitleBar`、`AppShell` 与 `TopBar`：48px 标题栏（品牌 + 居中按比例宽度 `Ctrl+K` 搜索触发框 + 撤销/重做按钮 + `46×32px` 窗口控制键）与单行页面栏分离；支持侧边可折叠导航（`176px` 展开 ↔ `52px` 图标轨 + `3×16px` 强调色竖条指示器）与顶部标签导航切换
- [ ] **T5.2** 升级 `SettingsView` 为 Argus 式「左侧章节导览 + 右侧图标设置卡片」布局：接入全局软件字体/字号/缩放卡片、导航位置切换、`KeycapGridDesigner` 面板，移除冗余「简化描述」开关，并同步更新 `apps/obsidian/src/settingsTab.ts` 与 `codeblockRenderer.tsx`

## T6. 异构 Critic 终审、全量门禁与本地实装收口

- [ ] **T6.1** 通过研发中枢调度器派发异构模型 `[CRITIC]` 独立审查全量改动，修复所有 P0/P1 问题并将各子任务评分回写 Obsidian 台账
- [ ] **T6.2** 全量通过 `cargo test`、`pnpm run check:all`、`build:obsidian`、`build:site` 与 `@mamekeynote/desktop build`，并将最新构建的 Obsidian 插件三件套同步至本地 `E:\Obsidian\.obsidian\plugins\mamekeynote\`
