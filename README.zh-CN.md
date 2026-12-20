# MameKeyNote

[English](README.md) | **简体中文** | [官网与在线编辑器](https://mamekeynote.nywerya.xyz/) | [Obsidian 官方插件页](https://community.obsidian.md/plugins/mamekeynote)

快捷键可视化记录工具（**Obsidian 桌面 & 移动端插件** + **Tauri v2 桌面端** + **在线编辑器**）。点击键盘图上的按键即可记录不同软件的快捷键，支持修饰键分层、跨层搜索、纯矢量 PNG/SVG 出图、KLE 自定义配列导入、双排模式键帽、设备级字体设置与中英文双语切换，数据以纯 JSON 文件本地存储。

---

## Obsidian 插件操作演示

### 1. 命令面板一键插入快捷键图块（`Ctrl + P`）
执行 **`MameKeyNote: 插入快捷键代码块`**，选择仓库中的 JSON 文件即可在笔记中实时渲染键盘视图。

![命令面板一键插入快捷键图块](https://raw.githubusercontent.com/Mamekokwai/MameKeyNote/master/apps/web/public/demos/obsidian-command.gif)

### 2. 笔记内点击键帽直接编辑并落盘
引用块支持双向实时编辑：点击任意按键弹出编辑窗，录入操作名与分类后按 `Enter` 保存，自动通过三方合并安全写回 JSON 文件。

![笔记内点击键帽直接编辑](https://raw.githubusercontent.com/Mamekokwai/MameKeyNote/master/apps/web/public/demos/obsidian-edit.gif)

### 3. 实时搜索高亮与悬停 `</>` 切换源码
输入关键词即刻高亮匹配键并收起无关层；光标移入面板不会意外退回源码，仅在鼠标悬停右上角点击 `</>` 时才展开源码。

![实时搜索与悬停源码切换](https://raw.githubusercontent.com/Mamekokwai/MameKeyNote/master/apps/web/public/demos/obsidian-search-source.gif)

### 4. 紧凑 / 完整切换与一键复制高清 PNG
默认按紧凑模式隐藏无绑定的功能区，可随时切换完整键盘；支持 `1x / 2x / 3x` 倍率与深浅背景，一键复制高清 PNG 到剪贴板（移动端自动回退保存到仓库）。

![紧凑模式切换与一键复制高清图](https://raw.githubusercontent.com/Mamekokwai/MameKeyNote/master/apps/web/public/demos/obsidian-export.gif)

---

## 核心特性

- **双端独立完整可用**：Obsidian 插件（支持桌面端与 iOS / Android）与桌面端（Tauri v2）共用纯核心引擎与界面组件，均支持新建、重命名（自动扫描受影响笔记并可选更新引用）、复制、移入回收站删除软件及全部快捷键编辑。
- **修饰键分层与安全合并**：`Ctrl` / `Shift` / `Alt` / `Meta` 固定顺序分层，支持三方合并与外部修改冲突检测，损坏文件只读保护绝不静默覆盖。
- **Obsidian `mamehotkey` 代码块**：支持引用写法（`file:` 实时可编辑）与内嵌写法（只读快照，自动附带自定义配列）。
- **纯矢量 SVG / PNG 出图**：直接由数据生成纯净键盘图（不含按钮/搜索框/折叠箭头），仅紧密拼接当前展开且未被筛选的层，支持 1x/2x/3x 倍率与浅色/深色背景。
- **KLE 配列导入**：支持 `keyboard-layout-editor.com` JSON（含 ISO 回车 `x2/y2/w2/h2`、旋转 `r/rx/ry`、装饰键 `d`），自动识别 `KeyboardEvent.code` 并支持实体键录入修正；自定义配列存放在 `<dataDir>/layouts/`，缺失或损坏时自动回退 ANSI 87 并明确提示。
- **双排模式、设备级字体与多语言**：支持自动跟随系统 / 简体中文 / English 实时切换；支持「双排模式」（中文上 2 下 2 / 上 2 下 1、英文单词一上一下并用 `.` 缩略）与三处独立字体字号；全部设备设置存放在本地 `localStorage`，不污染仓库同步数据。

## 安装与使用

### 1. Obsidian 插件（推荐）
1. 在 Obsidian 中打开 **设置 → 第三方插件 → 社区插件市场**。
2. 搜索 **MameKeyNote**（或直接访问 [Obsidian 官方插件页](https://community.obsidian.md/plugins/mamekeynote)）。
3. 点击 **安装** 并 **启用** 即可。

*(手动安装：从 [GitHub Releases](https://github.com/Mamekokwai/MameKeyNote/releases) 下载 `manifest.json`、`main.js`、`styles.css`，放入 `<Vault>/.obsidian/plugins/mamekeynote/` 目录。GitHub Releases 资产仅用于发布 Obsidian 插件三件套。)*

### 2. 桌面端与在线编辑器
- **在线编辑器**：访问 [mamekeynote.nywerya.xyz](https://mamekeynote.nywerya.xyz/) 零安装直接体验。
- **Windows 桌面端**：前往官网稳定下载源 [mamekeynote.nywerya.xyz](https://mamekeynote.nywerya.xyz/) 获取轻量级 Tauri v2 安装包（附 SHA256 校验值）。

## 开发与构建命令

```bash
pnpm install
pnpm run check:all
pnpm dev:desktop
pnpm build:desktop
pnpm build:obsidian
pnpm build:site
```

## 赞助支持

MameKeyNote 是免费的开源工具，赞助完全自愿，不影响任何功能：

- **Ko-fi**：[https://ko-fi.com/nywerya](https://ko-fi.com/nywerya)
- **微信赞赏**：打开软件「关于与更新 → 赞助项目」或查看 [`apps/desktop/public/wechat-reward.png`](apps/desktop/public/wechat-reward.png)

## 许可

[MIT](LICENSE)
