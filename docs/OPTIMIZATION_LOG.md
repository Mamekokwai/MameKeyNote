# MameKeyNote 优化执行日志（Optimization Log）

> 执行分支：`chore/health-optimize-20261220` · 基准提交：`0f2fcd1` · 记录日期：2026-12-20
> 公共版本与元数据以 [`config/ssot.yaml`](../config/ssot.yaml) 为单一事实源；所有改动均为本地原子提交，未执行 `git push`。

## 1. 提交对照表

| 提交哈希 | 提交信息 | 对应 H 编号 / 主题 |
| --- | --- | --- |
| `83422b6` | `chore(repo): 配置 Vitest 屏蔽 Node ExperimentalWarning 提示` | 无 H 编号（原工作区既有 `vitest.config.ts` 独立改动） |
| `9463688` | `fix(ui): 增强 QuietTooltip 定位交互并接入顶层错误边界` | H-04、H-05 |
| `0aabca1` | `fix(web): 防止在线编辑器切语言丢数据并完善官网可访问性` | H-01、H-07 |
| `5777d92` | `fix(desktop): 同步标题栏最大化状态与双语并补齐 Rust 校验单测` | H-03、H-06、H-08（注：CI 的 `build:web` 与 `rust-test` job 实际拆分为独立提交 `927a6bf`） |
| `6a165d4` | `fix(scripts): 为工程脚本增加 --help 并拒绝未知参数,补充 CLI 单测(H-02)` | H-02 |
| `927a6bf` | `ci: 增加 build:web 校验及独立 Windows rust-test job` | H-08（CI 增加 `build:web` 与独立 `rust-test` job） |
| `46e5e4f` | `fix(obsidian): 修复社区插件过审规范并加固静态门禁与下载说明` | Obsidian 过审修复（补充项） |
| `530701f` | `feat(repo): 补齐 Obsidian 发布打包与桌面端 Bundle 核验脚本` | Obsidian 打包与桌面 Bundle 核验脚本（补充项） |
| `8ff4fec` | `ci(repo): 新增 build:all 与 Tag 触发的 Obsidian 自动发布流` | `build:all` 与 Tag 触发发布流（补充项） |
| `e0cab59` | `chore(repo): 对齐 apps/web 开发依赖版本并同步 lockfile` | 依赖版本对齐（补充项） |

## 2. 验证命令与真实结果

| 验证命令 | 状态 | 实测结果与说明 |
| --- | --- | --- |
| `pnpm run check:all` | **通过** | SSOT 漂移校验、Obsidian 审核与源码红线扫描、5 个 workspace `typecheck`、`check:arch`、`check:style-debt` 与 Vitest 全绿：**21 个测试文件 / 113 个用例通过**（最新代码提交 `e0cab59` 的 `pre-commit` 实跑总耗时 `20.91s`，Vitest `10.97s`） |
| `pnpm run check:ssot:release` | **通过** | 发版级 SSOT 契约与 `Cargo.lock` 一致性校验通过（实测耗时 `0.75s`） |
| `cargo test --manifest-path apps/desktop/src-tauri/Cargo.toml` | **通过** | **7 passed; 0 failed**（提交 `5777d92` 阶段实测，总耗时 `30.02s`，测试执行 `0.02s`；后续代码提交未触碰 `apps/desktop/src-tauri`） |
| `pnpm run build:all` | **通过** | 三端全绿（总耗时 `7.24s`）：Obsidian 插件（`main.js` + `styles.css`）、桌面前端（主包 `394.91 kB` / gzip `124.44 kB`，`1.55s`）、官网（主包 `376.11 kB` / gzip `118.00 kB`、`WebEditorPage` `70.87 kB` / gzip `23.32 kB`，`1.53s`） |
| `pnpm run pack:obsidian` | **通过** | 输出至 `dist/obsidian-release/` 并通过 `checkObsidianRelease({ releaseDir })` 预检（耗时 `1.97s`）：`main.js` `153.26 kB`、`manifest.json` `0.37 kB`、`styles.css` `20.62 kB` |

## 3. 前后指标对比（基线取自 `docs/PROJECT_STATUS.md`）

| 指标项 | 优化前基线 | 优化后实测 | 变化 |
| --- | --- | --- | --- |
| Vitest 单元测试 | 21 文件 / **109** 用例通过 | 21 文件 / **113** 用例通过 | **+4** 用例（覆盖 Tooltip、ErrorBoundary、脚本 CLI 参数、Obsidian 源码红线） |
| Rust 后端单测（`cargo test`） | **0** 用例 | **7** passed（提交 `5777d92` 阶段实测） | **+7** 用例（覆盖文件名安全校验、指纹、原子写入、更新器校验） |
| `pnpm run check:ssot:release` | 通过 | 通过 | 保持全绿 |
| 桌面前端主包体积（`build:web`） | `391.44 kB`（gzip `122.99 kB`） | `394.91 kB`（gzip `124.44 kB`） | `+3.47 kB`（接入 `QuietErrorBoundary` 与窗口最大化订阅） |
| 官网主包体积（`build:site`） | `373.91 kB`（gzip `117.16 kB`）；`WebEditorPage` `69.47 kB` | `376.11 kB`（gzip `118.00 kB`）；`WebEditorPage` `70.87 kB` | `+2.20 kB`（接入 `QuietErrorBoundary`、可访问性与数据防丢逻辑） |
| Obsidian 插件构建与打包 | `build:obsidian` 通过 | `build:all` 与 `pack:obsidian` 均通过（`main.js` `153.26 kB`、`styles.css` `20.62 kB`） | 新增自动化打包预检与 SHA256 输出 |

## 4. 实施过程中的假设与决策

1. **行尾归一（CRLF → LF）**：`packages/ui/src/components/AppShell.tsx` 在工作区存在 CRLF 换行，提交前按 `AGENTS.md` 规范统一转换为 UTF-8（无 BOM）+ LF。
2. **AI 协作提交身份与本地边界**：所有提交均遵循 `AGENTS.md` 规范，通过 `git -c user.name="Gemini" -c user.email="gemini@agent.local"` 显式声明 Author 与 Committer，不改动本机全局 `git config`，不执行 `git push`。
3. **原子拆分期间的 `pre-commit` 协调**：由于 `.git/hooks/pre-commit` 会拦截 `scripts/sync-ssot.mjs` 与 `scripts/check-obsidian-release.mjs` 等 SSOT 门禁覆盖文件的未暂存改动，在分批提交 UI / Web / Desktop 改动期间曾将 `scripts/` 临时暂存至 `git stash`，待前序批次落库后再弹出并独立提交 `6a165d4`，确保每笔提交均完整通过 `pre-commit` 门禁。

## 5. 未验证项与核销记录

| 项目 | 当前状态 | 说明 |
| --- | --- | --- |
| ~~`.github/workflows/ci.yml` 新增 `rust-test` job~~ | **已验证（远端）** | PR #1 远端 GitHub Actions 检查 2/2 全部通过（`verify` + `rust-test`） |
| ~~`.github/workflows/release.yml` Tag 自动发布流~~ | **已验证（远端）** | 推送无 `v` 前缀 Tag `0.2.8` 后远端工作流 `Release Obsidian Plugin`（Run `#50619555676`）52s 全绿，成功创建 Release `0.2.8` 并严格仅上传 `main.js`、`manifest.json`、`styles.css` 三件套（SHA256 与本地构建逐字节一致） |
| ~~`pnpm run build:desktop`（NSIS/MSI 完整打包）~~ | **已验证** | `0.2.8` 发版准备阶段在本地 Windows 完整构建并产出 NSIS 安装包（`3.21 MiB`）与 MSI 安装包（`4.45 MiB`） |
| ~~`scripts/check-desktop-bundle.mjs` 实包校验分支~~ | **已验证** | `0.2.8` 发版准备阶段实测覆盖空 SHA256 拦截提示、时效校验（`mtime >= HEAD`）与回填后 64 位 SHA256 比对通过 |

## 6. 待人工决策清单（本轮有意未动）

1. **H-09：Obsidian `apps/obsidian/src/modals.tsx` 全面双语化**
   - **为何未动**：文件体量较大（约 683 行），原生 DOM 弹窗文案密集，单轮全量改写易引入交互或样式回归（本轮仅在 `46e5e4f` 中替换了违反过审红线的 `createEl("h3")` 为 `Modal.setTitle()`）。
   - **建议**：安排独立体验 PR，基于 `getObsidianDeviceSettings` 统一抽取 `pickText` 双语化，并补充弹窗渲染测试。
2. **H-10：超大组件拆分（`AppShell.tsx`、`StackedKeymapView.tsx`、`LandingPage.tsx`）**
   - **为何未动**：属于中大型结构性重构，涉及大量内部状态与回调透传，不符合本轮小步稳妥优化原则。
   - **建议**：按页面/区块拆分为 3 个独立 PR 渐进推进（例如优先拆分 `LandingPage.tsx` 的交互演示区与赞助区块）。
3. **H-11：工作台快捷键编辑撤销/重做（`Ctrl+Z` / `Ctrl+Y`）**
   - **为何未动**：涉及新功能行为设计，需先明确与 300ms 自动保存防抖、外部文件修改三方合并冲突提示之间的交互边界。
   - **建议**：先敲定产品语义（例如仅在当前打开软件的内存会话内维护历史栈，切换软件或外部重载时清空），再在 `useKeymapPersistence` 层统一实现并补充单测。
