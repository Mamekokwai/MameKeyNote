# MameKeyNote 工程规范

## 1. 原子化提交原则

1. **一提交一意图（One Logical Change Per Commit）**：工程骨架、核心逻辑、UI 组件、桌面外壳、脚本工具与文档规划须拆分为独立原子提交，禁止把跨领域无关改动混包提交。
2. **工作区干净可验证**：每次提交前必须通过 `git status` 与 `git diff --staged` 核查暂存区，确认未混入编译产物、临时脚本、大体积未压缩原始素材或敏感密钥；对应模块若有类型检查、构建或单元测试，须先验证通过。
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
- **人类提交不受影响**：用户本人在 IDE 或终端手动提交时继续使用个人 Git 配置。

---

## 5. 架构边界与文本编码规范

- `packages/core` 必须保持纯 TypeScript，不依赖 React、Tauri 或任何 DOM API。
- `packages/ui` 不得 `import` 任何 Tauri API，所有持久化均通过 `Storage` 接口注入；Tailwind CSS v4 关闭 preflight，以便未来嵌入 Obsidian。
- 所有文档、源码与配置文件统一使用 **UTF-8（无 BOM）** 与 LF 换行保存。
