# MameKeyNote

[English](README.md) | **简体中文**

快捷键可视化记录工具（桌面端 + Obsidian 插件）。点击键盘图上的按键即可记录不同软件的快捷键，支持修饰键分层、跨层搜索、PNG/SVG 出图、KLE 自定义配列导入、四字双排键帽、设备级字体设置与中英文双语切换，数据以纯 JSON 文件本地存储。

## 核心特性

- **双端独立完整可用**：桌面端（Tauri v2）与 Obsidian 插件（支持桌面端与移动端）共用纯核心引擎与界面组件，均支持新建、重命名、复制、移入回收站删除软件及全部快捷键编辑。
- **修饰键分层与安全合并**：`Ctrl` / `Shift` / `Alt` / `Meta` 固定顺序分层，支持三方合并与外部修改冲突检测，损坏文件只读保护绝不静默覆盖。
- **Obsidian `mamehotkey` 代码块**：支持引用写法（`file:` 实时可编辑，重命名软件时自动扫描受影响笔记并可选同步更新）与内嵌写法（只读快照，自动附带自定义配列）。
- **纯矢量 SVG / PNG 出图**：直接由数据生成纯净键盘图（不含按钮/搜索框/折叠箭头），仅紧密拼接当前展开且未被筛选的层，支持 1x/2x/3x 倍率、浅色/深色背景与移动端仓库回退保存。
- **KLE 配列导入**：支持 `keyboard-layout-editor.com` JSON（含 ISO 回车 `x2/y2/w2/h2`、旋转 `r/rx/ry`、装饰键 `d`），自动识别 `KeyboardEvent.code` 并支持实体键录入修正；自定义配列存放在 `<dataDir>/layouts/`，缺失或损坏时自动回退 ANSI 87 并明确提示。
- **设备级设置、四字描述与多语言**：支持自动跟随系统 / 简体中文 / English 实时切换；支持「四字描述」双排键帽显示与三处独立字体字号（可滚动选择系统字体或手动输入）；全部设备设置存放在 `localStorage`，不污染仓库同步数据。

## 安装与使用

### 1. 桌面端安装包
从 [GitHub Releases](https://github.com/Mamekokwai/MameKeyNote/releases) 下载对应平台的安装包（Windows 提供 `.exe`）。

### 2. Obsidian 插件安装
- **通过 GitHub Releases 手动安装**：从最新 Release 下载 `manifest.json`、`main.js`、`styles.css`，放入 `<Vault>/.obsidian/plugins/mamekeynote/` 目录并在「第三方插件」中启用。
- **通过 BRAT 安装**：在 Obsidian BRAT 插件中添加仓库 `Mamekokwai/MameKeyNote`。

## 开发与构建命令

```bash
pnpm install
pnpm run check:all
pnpm dev:desktop
pnpm build:desktop
pnpm build:obsidian
```

## 赞助支持

MameKeyNote 是免费的开源工具，赞助完全自愿，不影响任何功能：

- **Ko-fi**：[https://ko-fi.com/nywerya](https://ko-fi.com/nywerya)
- **微信赞赏**：打开软件「关于与更新 → 赞助项目」或查看 [`apps/desktop/public/wechat-reward.png`](apps/desktop/public/wechat-reward.png)

## 许可

[MIT](LICENSE)
