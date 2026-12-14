# MameKeyNote Obsidian 插件

在 Obsidian 笔记中通过 `mamehotkey` 代码块可视化渲染并管理 MameKeyNote 快捷键键盘图。插件零 Tauri、零 Node 专有模块依赖，支持桌面端与移动端（`isDesktopOnly: false`）。

## 代码块语法

### 1. 引用写法（支持随外部 JSON 变更自动刷新）

````markdown
```mamehotkey
file: 快捷键/SolidWorks.json
layer: Ctrl+Shift
```
````

- `file`：相对于 Obsidian 仓库根目录的路径，支持 `.json` 与 `.mamekey`。
- `layer`：可选；不写则纵向堆叠显示全部有绑定的修饰键层。

### 2. 内嵌写法（只读快照）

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

## 构建与手动安装方法

1. 在仓库根目录执行构建：

```bash
pnpm install
pnpm build:obsidian
```

2. 构建会在 `apps/obsidian/` 下生成 `main.js` 和 `styles.css`。
3. 在你的 Obsidian 仓库中创建插件目录：

```text
<你的 Obsidian 仓库>/.obsidian/plugins/mamekeynote/
```

4. 将以下 3 个文件复制到该目录：
   - `apps/obsidian/manifest.json`
   - `apps/obsidian/main.js`
   - `apps/obsidian/styles.css`
5. 重启 Obsidian（或在「设置 → 第三方插件」中点击刷新列表），启用 **MameKeyNote** 即可生效。
