# MameKeyNote 工程规范

## 1. 原子化提交原则

1. **一提交一意图（One Logical Change Per Commit）**：工程骨架、核心逻辑、UI 组件、桌面外壳、脚本工具与文档规划须拆分为独立原子提交，禁止把跨领域无关改动混包提交。
2. **工作区干净可验证**：每次提交前必须通过 `git status` 与 `git diff --staged` 核查暂存区，确认未混入编译产物、临时脚本、大体积未压缩原始素材或敏感密钥；提交前须通过 `pnpm run check:all` 门禁验证。
3. **联动更新 `TODO.md`**：若仓库存在 `TODO.md`，完成并验收明确任务编号（如 `T1.1`）后，同步勾选对应条目。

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

- **严禁冒用本机个人账号**：任何 AI Agent 执行 `git commit` 时，禁止沿用本机全局/仓库已配置的个人 Git 账号，也不得修改用户的全局 `git config`。
- **单次提交显式声明 Harness 身份**：AI 提交时必须通过 `git -c` 同时覆盖该次提交的 `Author` 与 `Committer`：

  ```text
  git -c user.name="<Harness名称>" -c user.email="<harness-slug>@agent.local" commit -m "..."
  ```

- **标准命名规范**：
  - Antigravity：`Antigravity <antigravity@agent.local>`
  - Claude Code：`Claude Code <claude-code@agent.local>`
  - Codex：`Codex <codex@agent.local>`
  - Cursor：`Cursor <cursor@agent.local>`
  - Gemini CLI：`Gemini CLI <gemini-cli@agent.local>`
  - Hunyuan / WorkBuddy：`Hunyuan Hy <hunyuan-hy@agent.local>`（执行任务时须同时遵守根目录 [`HUNYUAN.md`](./HUNYUAN.md) 专属守则）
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
9. **质量门禁与提交钩子**：
   - 提交前必须运行 `pnpm run check:all`（串行执行 SSOT 漂移校验、Obsidian 审核检查、类型检查、架构边界扫描、Quiet Pro 样式债扫描与全量单元测试）；发版前另跑 `pnpm run check:ssot:release`。
   - 安装本地提交钩子：`cp scripts/hooks/pre-commit .git/hooks/pre-commit`（拦截 SSOT 覆盖文件未暂存改动并运行 `pnpm run check:all`）。
