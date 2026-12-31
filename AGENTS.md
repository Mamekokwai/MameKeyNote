# MameKeyNote 工程规范

## 1. 原子化提交原则

1. **主分支直改与开工前净检**：直接在主分支上修改；开工前必须先运行 `git status --short`，若工作区不干净先停下向维护者汇报，不得在脏工作区上静默叠加改动。
2. **一提交一意图（One Logical Change Per Commit）**：每项独立改动单独提交；工程骨架、核心逻辑、UI 组件、桌面外壳、脚本工具与文档规划须拆分为独立原子提交，禁止把跨领域无关改动混包提交。
3. **工作区干净可验证**：每次提交前必须通过 `git status` 与 `git diff --staged` 核查暂存区，确认未混入编译产物、临时脚本、大体积未压缩原始素材或敏感密钥；提交前须通过 `pnpm run check:all` 门禁验证（涉及 Rust 改动须同步执行 `cargo check`）。
4. **联动更新 `TODO.md`**：若仓库存在 `TODO.md`，完成并验收明确任务编号（如 `T1.1`）后，同步勾选对应条目。

---

## 2. 中文 Commit Message 格式

统一采用 `类型(作用域): 简洁准确的中文动作描述`（首行不超过 50 个汉字，末尾不加句号；复杂背景可在空一行后补充中文要点）：

```text
<type>(<scope>): <中文摘要>

- 变更原因与核心决策说明（可选）
- 关联 TODO 编号或验证结论（可选）
```

- **允许的 `<type>`**：`feat` / `fix` / `refactor` / `style` / `docs` / `test` / `chore`
- **常用 `<scope>`**：`repo` / `docs` / `core` / `ui` / `desktop` / `obsidian` / `data` / `deploy`

---

## 3. 远端推送（Push）授权边界

- 默认所有原子提交均为**本地提交（Local Commit）**。仅当用户在当前任务中明确要求推送至指定远端仓库时才执行 `git push`；严禁未经明确授权执行 `push --force` 或重写公开历史。

---

## 4. AI 协作提交身份登记规范

- **严禁修改本机全局配置**：任何 AI Agent 执行 `git commit` 时，不得修改用户的全局或仓库 `git config`，也不得直接沿用个人用户名冒充人类提交。
- **单次提交显式声明模型身份与统一邮箱**：AI 提交时必须通过 `git -c` 同时覆盖该次提交的 `Author` 与 `Committer`——**`user.name` 填写当前执行任务的模型名称，`user.email` 统一填写 `nywerya@gmail.com`**（以便在 `git log` 中清晰区分不同模型的提交，同时在 GitHub 正确关联到仓库维护者账号）：

  ```text
  git -c user.name="<模型名称>" -c user.email="nywerya@gmail.com" commit -m "..."
  ```

- **命名示例**（按实际使用的模型填写，不要再使用 `@agent.local` 占位邮箱）：
  - Gemini / Antigravity：`Gemini <nywerya@gmail.com>`（或具体模型名如 `Gemini 2.5 Pro <nywerya@gmail.com>` / `Antigravity <nywerya@gmail.com>`）
  - Claude：`Claude <nywerya@gmail.com>`（如 `Claude Sonnet <nywerya@gmail.com>`）
  - GPT / Codex：`GPT <nywerya@gmail.com>` / `Codex <nywerya@gmail.com>`
  - Hunyuan / WorkBuddy：`Hunyuan Hy <nywerya@gmail.com>`（执行任务时须同时遵守根目录 [`HUNYUAN.md`](./HUNYUAN.md) 专属守则）
- **人类提交不受影响**：用户本人在 IDE 或终端手动提交时继续使用个人 Git 配置。

---

## 5. 架构边界与 Quiet Pro 视觉红线

1. **无头纯 TS 核心层（`packages/core`）**：必须保持 100% 纯 TypeScript，严禁依赖 React、Tauri 或任何 DOM/Browser API（`window`/`document`）。
2. **UI 零宿主依赖（`packages/ui`）**：严禁 `import` 任何 `@tauri-apps/*` API，所有持久化均通过 `Storage` 接口注入；Tailwind CSS v4 关闭 preflight，以便未来嵌入 Obsidian。
3. **桌面端单向依赖（`apps/desktop`）**：所有 `@tauri-apps/*` IPC 与窗口调用必须收口在 `apps/desktop/src/platform/`，业务组件不得直接 import `@tauri-apps/*`。
4. **单一当前实现命名**：禁止出现 `fooV2`、`LegacyXxx`、`newEditor` 等按新旧顺序命名的文件或导出符号。
5. **Quiet Pro 视觉规范**：
   - 严禁使用 `backdrop-filter` / `backdrop-blur`（毛玻璃）、鼠标跟随光斑、炫目渐变与强装饰阴影。
   - 所有颜色、字级、圆角、间距统一消费 `--qp-*` 语义 Token，业务样式表严禁硬编码 `#hex` 色值。
   - 多列网格卡片子项必须声明 `min-w-0` 并配合 `truncate`，防止长文本撑破布局。
6. **WebView2 拖拽规范**：凡涉及列表/卡片/元素拖拽排序，一律使用 Pointer Events（`onPointerDown/Move/Up`），禁止依赖 HTML5 Drag & Drop。
7. **文本编码与卫生**：严禁在仓库中生成 `*.bak` 或临时脚本；所有文档、源码与配置文件统一使用 **UTF-8（无 BOM）** 与 LF 换行保存。
8. **单一事实源（SSOT）铁律**：
   - 版本号、Obsidian 清单元数据、品牌与下载/赞助链接的唯一权威源为 `config/ssot.yaml`（契约：`config/ssot.schema.json`）；改元数据只改该文件，再运行 `pnpm run sync:ssot` 同步派生产物。
   - **严禁手改生成产物**：`packages/core/src/generated/appMeta.ts`、`apps/desktop/src-tauri/src/generated_meta.rs` 及同步的各端 `version` / `manifest.json` 均由生成器维护。
   - 叙述类文档只写流程与理由，不重复抄写版本号或地址表，直接指向 `config/ssot.yaml`。
9. **设置页唯一入口铁律（严禁重复入口）**：
   - 编辑态设置页（`SettingsView`）中，**任何配置项或功能重叠的控件只能存在唯一一个入口**，严禁在多个分区、或通过嵌入子面板（如 `ReferenceAppearancePanel`）重复暴露同一设置（例如全局主题/浅深色调/磨砂色调、键帽大小、按压显示等）。
   - 查阅模式独立浮窗（`popover`）可按需保留快捷调节入口，但嵌入设置页时必须隐藏所有与全局设置重复的控件；新增或修改设置项前须核查全页避免重复。
10. **键盘固定基准键帽尺寸铁律（严禁随容器自适应缩放）**：
   - 全应用任何展示键盘的区域（工作台、展开全部层、快捷键商店预览、Obsidian 嵌入块、官网预览等）**一律严格按用户设置的键帽基准尺寸（`小 44px / 中 54px / 大 64px`，`resolveKeyboardUnitPx(keyboardScale)`）固定渲染**。
   - **严禁**通过 `ResizeObserver` 或容器宽度反推动态缩放键帽单格尺寸（避免拉动窗口改变键盘大小及与滚动条形成抽搐振荡）；容器宽度不足时统一通过横向滚动（`overflow-x: auto`）展示（仅查阅悬浮窗允许用户在显式窗口缩放滑块 `70%–100%` 下对整体做等比 `transform: scale()`）。
11. **质量门禁与提交钩子**：
   - 提交前必须运行 `pnpm run check:all`（串行执行 SSOT 漂移校验、Obsidian 审核检查、类型检查、架构边界扫描、Quiet Pro 样式债扫描与全量单元测试）；发版前另跑 `pnpm run check:ssot:release`。
   - 安装本地提交钩子：`cp scripts/hooks/pre-commit .git/hooks/pre-commit`（拦截 SSOT 覆盖文件未暂存改动并运行 `pnpm run check:all`）。

---

## 6. Obsidian 社区插件发布防下架铁律（最高优先级，触犯者「死刑」）

> **不可妥协底线**：任何发布行为**绝对不能**导致插件被 Obsidian 官方审核判定 `Failed` 或从社区插件市场下架。本节优先级高于一切临时变通方案，**触犯任意一条即视为严重发布事故（「死刑」）**，所有人类维护者与 AI Agent 均须无条件执行。

1. **GitHub Release 资产绝对隔离（严禁混放桌面端包）**：
   - GitHub Releases 资产**有且仅允许**包含 Obsidian 插件三件套：`main.js`、`manifest.json`、`styles.css`。
   - **严禁**向 GitHub Releases 上传 `.exe`、`.msi`、`.zip`、`.dmg`、`.AppImage` 等任何非 Obsidian 插件文件（桌面端安装包一律仅通过官网 `/var/www/mamekeynote/downloads/` 稳定源分发）。
2. **必须走 Tag 自动构建发布（确保可复现构建）**：
   - 严禁在 GitHub 网页手工建 Release、严禁把本地手工编译产物直接 `gh release upload` 覆盖远端 Release（防止触发 Obsidian `Build verification` 复现失败）。
   - 发布必须严格通过 `config/ssot.yaml` + `pnpm run sync:ssot` 对齐版本号后，推送**无 `v` 前缀**的精确语义化 Tag（如 `0.2.8`，严禁 `v0.2.8`），由 `.github/workflows/release.yml` 自动校验、构建并发布三件套。
3. **Manifest / Versions / Tag 三方严格一致**：
   - 根目录 `manifest.json`、`apps/obsidian/manifest.json`、`versions.json`、`package.json` 与 Release Tag 的 `version` 及 `minAppVersion` 必须与 `config/ssot.yaml` 逐字一致；`isDesktopOnly` 保持 `false`；`id` / `name` / `description` 严禁包含 `Obsidian` 字样且 `description` 以英文句号结尾。
4. **Obsidian 源码与样式过审红线（零容忍）**：
   - `apps/obsidian/src/` 内**严禁**出现：`innerHTML` / `outerHTML` / `insertAdjacentHTML`、`document.createElement`、手写 `createEl("h1"~"h6")`、`console.log`、`vault.adapter` 底层读写、`vault.delete` / `vault.trash`（删除必须走 `fileManager.trashFile`，覆写已有文件必须走 `vault.process`）。
   - 设置页分组标题必须使用 `new Setting(containerEl).setName(...).setHeading()`，且标题文案**严禁**包含 `settings` 或插件名，英文统一 Sentence case；弹窗标题必须使用 `Modal.setTitle()`；无 `await` 的方法严禁声明 `async`；异步事件回调必须显式处理 Promise（避免 `no-misused-promises`）。
   - `apps/obsidian` 与其引用的 `packages/core`、`packages/ui` 打包进 `main.js` 的路径内，严禁引入 Node / Electron / Tauri 依赖、外部网络请求或破坏移动端（iOS/Android）的正则后行断言（`(?<=` / `(?<!`）。
   - `apps/obsidian/src/embed.css` 与 `tokens.css` 的全部选择器必须严格限定在 `.mkn-*` / `.qp-*` 作用域内，严禁污染 Obsidian 全局样式。
   - 仓库内任意 `eslint-disable*` / `@ts-expect-error` / `@ts-ignore` 注释必须在同行附带非空说明。
5. **发布前强制三道门禁 + 预审 + 发布后必验**：
   - 打 Tag 前必须依次通过 `pnpm run check:all`（已内置官方同款 `eslint-plugin-obsidianmd` 门禁 `pnpm run lint:obsidian`）、`pnpm run check:ssot:release` 与 `pnpm run pack:obsidian` 零报错；大版本打 Tag 前建议在 Obsidian 插件管理页先执行 **`Review branch`** 预扫；
   - 推送 Tag 后必须确认 `.github/workflows/release.yml` 全绿、GitHub Release 仅含三件套，并复核 Obsidian 社区插件页（`community.obsidian.md/plugins/mamekeynote`）最新 Review 状态为 `Completed`（若出现 `Failed`，立即停发并优先修复至重新 `Completed`）。
6. **GitHub Release 说明正文硬性要求（每次发版必做，不得只留自动生成的单行 Changelog）**：
   - 每次 `.github/workflows/release.yml` 创建 Release 后，**必须**通过 `gh release edit <version> --notes-file ...` 补全完整的 Release Notes（仅编辑正文文案，绝不改动 Release 附件资产），且正文**必须包含**：
     1. 官网主页地址（`https://mamekeynote.nywerya.xyz/`）及各端明确下载位置（Windows 安装包 `.exe` 官网直链、Windows 便携免安装版 `.zip` 官网直链、Obsidian 社区插件市场入口，并注明 GitHub Releases 附件仅含 Obsidian 插件三件套）；
     2. 当次版本的 Windows 安装包（`.exe`）与便携免安装版（`.zip`）完整 64 位 **SHA-256 校验值**及核对命令；
     3. 分类整理的新功能、体验优化与修复摘要，以及 `Full Changelog` 链接。
