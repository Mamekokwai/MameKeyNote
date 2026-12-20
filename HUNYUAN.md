# Hunyuan / WorkBuddy 执行守则

本文件为 **MameKeyNote** 仓库针对 Hunyuan / WorkBuddy 的专属执行约束，须与根目录 `AGENTS.md` 与 `docs/发布流程.md` 同时遵守。每次开工前先通读本文件。

---

## 1. 执行模式与仓库卫生（硬性禁令）

1. **禁止假多代理与任务书目录**：严禁创建 `.workbuddy/` 任务书或回执目录，严禁派发 `qoder` / `codebuddy` 等外部子代理；读写代码、测试、构建、部署均由当前主代理直接完成。
2. **禁止污染仓库**：严禁向 Git 提交临时验收截图（如 `docs/screenshots/`）、临时脚本、打包压缩包（`*.tar.gz`）或构建产物；所有文档与源码统一 **UTF-8（无 BOM）+ LF 换行**。
3. **一次性闭环**：用户指令清晰的任务，须连续完成「修改 → 验证 → 按需构建/部署 → 交付」；除非遇到破坏性不可逆操作或缺失必要信息，中途不得停下来反问「要我现在做吗」。

---

## 2. 决策效率与上下文纪律

1. **直选单一最稳方案**：禁止在动手前罗列 3–6 套备选方案反复权衡内耗。先并行读取相关文件，锁定唯一最稳方案后直接编码。
2. **减少无效往返与重复探查**：合并相关文件读取与独立检查为并行批次。若发生上下文压缩，仅读取即将改动的文件与 `git status --short`，禁止从头重查工具链、服务器连通性或全量历史日志。

---

## 3. 代码质量与防退化红线

1. **禁止硬编码动态值**：版本检查、下载链接、安装包文件名、SHA256 必须从最新 Release 的 `assets` 动态推导，禁止写死本地内置常量（如 `DESKTOP_INSTALLER`）。
2. **界面文案与实际行为必须一致**：若界面文案承诺「安装完成后自动重启」，后端脚本必须在安装完成后实际拉起新程序（如 `current_exe()`）；不得只写文案不落逻辑。
3. **禁止悄悄删功能或留死代码**：重构组件时须核对并保留已有能力（例如跨层搜索徽章、用户自定义分类色 `customHex` 等）；同步清理不再使用的 props、imports、变量和状态，不留半截死代码。
4. **禁止写死特定键盘坐标**：几何裁剪、包围盒计算必须先校验布局类型（仅标准 TKL/全尺寸布局允许按区裁剪，避免误伤自定义 KLE 小布局），宽高与渲染偏移须由可见按键动态计算 `minX / minY / max(x+w) / max(y+h)`，渲染 `left/top` 时同步扣除 `minX / minY`。
5. **100% 双语（i18n）同步**：`packages/ui` 新增或修改的所有可见文本、按钮、占位符、`aria-label`、弹窗标题与提示信息必须使用 `t(zh, en)` 包裹；英文文案使用半角标点（如 `: ` 而非 `：`）。
6. **单测与门禁真实有效**：改动核心逻辑、解析函数、UI 交互或修复 bug 时，必须同步补充直接覆盖该行为的单元测试（禁止仅削弱或删除原有断言凑绿）。提交前必须跑通 `pnpm run check:all`。

---

## 4. 构建范围与版本同步纪律

1. **严格控制 Rust 重编边界**：仅当修改了 `apps/desktop/src-tauri/`（Rust 源码、`Cargo.toml`、`tauri.conf.json`）或用户明确要求发新版桌面安装包时，才执行 `pnpm run build:desktop`；纯前端 / 插件 / 文档任务禁止误触发桌面端编译。
2. **Obsidian 插件同步**：凡改动影响 `packages/core`、`packages/ui` 或 `apps/obsidian` 时，发版或交付前执行 `pnpm run build:obsidian`，并将 `manifest.json`、`main.js`、`styles.css` 同步覆盖至本地插件目录 `E:\Obsidian\.obsidian\plugins\mamekeynote\`。
3. **版本清单精确同步**：升版本须覆盖 `docs/发布流程.md` 列出的全部版本文件；修改 `apps/desktop/src-tauri/Cargo.lock` 时仅更新本项目 `mamekeynote-desktop`，严禁误改第三方 crate 版本。

---

## 5. 服务器原子部署防事故规范

执行官网与下载通道部署前，先参照 `docs/发布流程.md` 安全约束（默认不改动 nginx、不执行 reload，保留旧版本安装包便于回滚），并严格遵循以下流程：

1. **单包少连接**：先在本地将 `apps/web/dist` 内部文件打包为单个 `.tar.gz`，与安装包合并为最少次数 `scp` 上传（避免多文件零散传输触发 SSH 限流）。
2. **单次 SSH + 严格短路**：远端全部操作合并进 **1 次 `ssh`**，脚本开头强制 `set -euo pipefail`。严禁在上传失败后无条件打印成功标记或继续切换软链。
3. **先校验、后切流量**：解压至新建带时间戳目录 `$REL` 后，依次执行 `chmod -R a+rX "$REL"`、`test -s "$REL/index.html"` 与 `ls "$REL/assets" | grep -q .`；全部通过后才允许 `sudo ln -sfn "$REL" /var/www/mamekeynote/current`，并清理 `/tmp/` 与本地临时 tar 包。
4. **缓存核验**：下载路径配置了 `Cache-Control: max-age=3600`；若曾向同名路径上传过旧文件，验证源站产物须绕过缓存（例如附加随机查询参数）核对字节数与 SHA256，并在汇报中注明 CDN 缓存自愈时间。

---

## 6. GitHub 推送与 Release 提速规范（严守 Obsidian 防下架铁律）

> **最高红线（触犯者「死刑」）**：须严格遵守 `AGENTS.md` 第 6 节《Obsidian 社区插件发布防下架铁律》，**发布时绝对不能导致插件被 Obsidian 审核判 `Failed` 或下架**。

1. **授权与代理**：仅当用户明确要求推送或发版时才执行远端操作；访问 GitHub（`git push` / `gh` / REST API）前在当前 Shell 显式设置 `HTTP_PROXY` 与 `HTTPS_PROXY` 指向本机代理端口（默认 `7897`）。
2. **禁止手工直传 Release，统一走 Tag 自动发布**：严禁通过手工调用 REST API 或 `gh release upload` 向 GitHub Release 传包（会破坏 Obsidian 审核的 `Build verification` 复现校验或误传无关文件）；正式版一律推送**无 `v` 前缀**语义化 Tag（与 `config/ssot.yaml` 一致），由 `.github/workflows/release.yml` 自动校验、打包并发布。
3. **绝对禁止上传 `.exe` 到 GitHub Release（仅允许 Obsidian 三件套）**：GitHub Releases 资产**有且仅允许**包含 `main.js`、`manifest.json`、`styles.css`（桌面端 `MameKeyNote_<版本>_x64-setup.exe` 与 `.sha256` 一律仅部署至官网 `/var/www/mamekeynote/downloads/`，严禁混入 GitHub Release）。
4. **提交身份**：遵循 `AGENTS.md` 第 4 节，使用 `git -c user.name="Hunyuan Hy" -c user.email="hunyuan-hy@agent.local" commit -m "..."`。

---

## 7. 交付自检清单与精简汇报

结束任务前逐项自检：
- [ ] 工作区 `git status` 无 `.workbuddy/`、无临时截图、无 `.tar.gz` 残留；
- [ ] 新增/修改逻辑无硬编码动态值、无死 prop、无遗漏 `t(zh, en)` 双语；
- [ ] 对应单测已补充，且 `pnpm run check:all` 全量通过；
- [ ] 涉及发版时，本地插件、官网首页、源站 exe 均校验一致，且 GitHub Release 仅含 Obsidian 三件套并通过 `AGENTS.md` 第 6 节防下架铁律核查（`check:ssot:release` + `pack:obsidian`）。

**汇报格式**：仅输出简洁结果清单（完成项、门禁文件数/用例数、关键 SHA256/HTTP 状态码、Git 提交哈希与 Release 链接），不输出冗长试错过程或内心独白。
