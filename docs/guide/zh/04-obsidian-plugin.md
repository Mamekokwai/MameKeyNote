# Obsidian 插件与代码块指南

MameKeyNote 已上架 **Obsidian 官方社区插件市场**，零 Tauri 与 Node 专有依赖（`isDesktopOnly: false`），完整支持 **Windows / macOS / Linux 桌面端** 以及 **iOS / Android 移动端**。

## 1. 安装插件

### 方式一：官方社区插件市场（推荐）

1. 打开 Obsidian **设置 → 第三方插件 → 社区插件市场（浏览）**。
2. 搜索 **MameKeyNote**（或直接访问 [Obsidian 官方插件页](https://community.obsidian.md/plugins/mamekeynote)）。
3. 点击 **安装** 并 **启用**。

### 方式二：手动安装

1. 前往 [GitHub Releases](https://github.com/Mamekokwai/MameKeyNote/releases) 下载最新版本的 3 个文件：`main.js`、`manifest.json`、`styles.css`。
2. 放入 `<你的仓库>/.obsidian/plugins/mamekeynote/` 目录。
3. 重启 Obsidian 或刷新第三方插件列表并启用 **MameKeyNote**。

## 2. 两种 `mamehotkey` 代码块写法

### 引用写法（推荐 · 支持双向实时编辑）

直接引用仓库中的 JSON 文件；在笔记内点击任意键帽即可弹出编辑窗，修改后通过三方合并安全写回源文件，并在外部修改时自动刷新视图：

````markdown
```mamehotkey
file: 快捷键/SolidWorks.json
```
````

如需仅渲染特定修饰键层，可附加可选 `layer` 参数：

````markdown
```mamehotkey
file: 快捷键/SolidWorks.json
layer: Ctrl+Shift
```
````

- `file`：相对于 Obsidian 仓库根目录的文件路径（支持 `.json` 与 `.mamekey`）。
- `layer`：可选；省略时按规范顺序纵向堆叠显示全部有绑定的修饰键层。

### 内嵌写法（只读自包含快照）

适合分享笔记或归档静态快照，无需外部文件依赖；在桌面端工作台点击「更多 → 复制内嵌代码块」可一键生成（若使用了自定义 KLE 或 VIA/QMK 多层配列，会自动一并内嵌）：

````markdown
```mamehotkey
{
  "version": 1,
  "app": "SolidWorks",
  "layout": "ansi-87",
  "view": { "layer": ["Ctrl"] },
  "bindings": [
    { "mods": ["Ctrl"], "code": "KeyS", "action": "保存", "note": "", "category": "文件" }
  ]
}
```
````

## 3. 在笔记中的交互体验

- **命令面板一键插入**：按 `Ctrl + P`（macOS 为 `Cmd + P`）执行 **`MameKeyNote: 插入快捷键代码块`**，直接挑选仓库中的 JSON 文件插入。
- **防误退源码（Live Preview）**：在实时预览模式下，鼠标移入或点击键盘图不会意外把代码块打回原始源码；仅在悬停右上角并点击 `</>` 按钮时才展开源码。
- **多层配列与稀疏层**：若所引用的软件使用了 VIA/QMK 多层配列，确有换层绑定的修饰键层卡片头部会自动出现紧凑的 **配列层分段控件**（`基础层 | L1`），只读浏览与点击高亮互不干扰；相邻稀疏层自动并排展示。
- **搜索、练习与出图**：每个代码块均内置实时搜索（自动收起未命中层）、肌肉记忆练习模式、实体键跟随与一键复制高清 PNG（移动端自动回退保存图片至仓库）。
- **软件管理弹窗**：通过命令面板或插件设置页可独立新建、重命名（自动扫描受影响笔记并可选同步更新 `file:` 引用）、复制或删除软件 JSON，以及导入/编辑自定义配列。

## 4. 与桌面端协同与无污染同步

- 在 Obsidian 插件设置中配置 **快捷键数据目录**（例如 `快捷键`），同时在桌面端将数据目录指向同一文件夹，即可实现双端无冲突协同。
- 字体、视图模式、紧凑开关、导出主题等设备级偏好仅保存在本地 `localStorage`，**不写入插件 `data.json` 或快捷键 JSON**，避免跨桌面端与移动端同步时产生冲突。
