# MameKeyNote

快捷键可视化记录工具。点击键盘图上的按键即可记录不同软件的快捷键，支持按修饰键分层查看与跨层搜索，数据以纯 JSON 文件存储，核心逻辑与 UI 可脱离 Tauri 复用（为后续 Obsidian 插件预留架构）。

## 目录结构

```text
packages/core/     类型定义、ANSI-87 配列、文件名规范化、搜索与校验（纯 TS，无 React/Tauri/DOM 依赖）
packages/ui/       React 组件库（Tailwind CSS v4 关闭 preflight，严禁 import Tauri API）
apps/desktop/      Tauri v2 桌面外壳与本地 JSON 存储实现
apps/obsidian/     Obsidian 插件占位目录
data/examples/     示例快捷键 JSON 数据
```

## 第一版功能

- 内置 ANSI 87 键（TKL）配列（数据结构保留 `x`/`y`/`w`/`h`，为后续 KLE 导入留出扩展空间）
- 新建、切换软件（支持中文名，自动校验并处理文件名非法字符与重名）
- 切换修饰键层（`Ctrl` / `Shift` / `Alt` / `Meta` 固定顺序组合），已绑定按键直接显示操作名
- 点击按键在侧栏编辑或删除 `action`、`note`、`category`
- 当前软件内搜索，高亮匹配按键并标明所在修饰键层，支持一键跳转到对应层
- 自动保存（带防抖），切换软件、切换数据目录或关闭窗口前自动落盘；写入失败明确提示
- 损坏文件只读保护（读取失败时禁止自动覆盖）
- 外部修改冲突检测（保存前校验文件内容是否被外部更改，冲突时提示选择「重新载入」或「覆盖保存」，不静默覆盖）
- 支持在界面中选择并记住自定义数据目录（例如指向 Obsidian 仓库内的文件夹），默认使用应用数据目录

## 第一版限制（暂不支持）

- 暂不支持**连续按键（和弦快捷键，如 `Ctrl+K Ctrl+S`）**与**鼠标操作**
- 暂不支持 KLE 配列导入、PNG/SVG/HTML 导出、Obsidian 插件本体及 USB/蓝牙硬件监听

## 环境要求

- **Node.js**：`>= 20`（推荐 LTS）
- **pnpm**：`>= 9`（本仓库使用 pnpm workspace）
- **Rust**：`>= 1.77`（含 `cargo`，用于编译 Tauri v2 桌面端）
- **系统依赖**：
  - Windows：WebView2 Runtime（Windows 10/11 通常已内置）与 Visual Studio C++ Build Tools
  - macOS：Xcode Command Line Tools
  - Linux：参照 [Tauri v2 前置依赖文档](https://v2.tauri.app/start/prerequisites/)

## 常用命令

```bash
# 安装全部 workspace 依赖
pnpm install

# 一键质量门禁（类型检查 + 架构边界 + Quiet Pro 样式债 + 全量测试）
pnpm run check:all

# 全仓 TypeScript 严格类型检查
pnpm typecheck

# 运行全部单元测试（core + ui）
pnpm test

# 启动桌面端开发模式（Tauri v2 + Vite 热更新）
pnpm dev:desktop

# 仅启动前端 Vite 开发服务器（浏览器调试用）
pnpm dev:web

# 构建桌面端安装包（Tauri v2）
pnpm build:desktop

# 构建 Obsidian 插件（生成 apps/obsidian/main.js 与 styles.css）
pnpm build:obsidian
```

## Obsidian 插件手动安装

1. 运行 `pnpm build:obsidian` 生成 `apps/obsidian/main.js` 与 `apps/obsidian/styles.css`。
2. 在你的 Obsidian 仓库内创建目录：`<Vault>/.obsidian/plugins/mamekeynote/`。
3. 复制 `apps/obsidian/manifest.json`、`apps/obsidian/main.js`、`apps/obsidian/styles.css` 到上述目录，重启 Obsidian 后在「第三方插件」中启用 **MameKeyNote**。
4. 在桌面端点击「复制引用」或「复制内嵌」，将 `mamehotkey` 代码块粘贴到笔记中即可渲染与编辑（详细语法见 `apps/obsidian/README.md`）。
