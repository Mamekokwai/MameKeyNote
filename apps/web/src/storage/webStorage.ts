import {
  parseCustomLayoutJson,
  parseKeymapJson,
  serializeCustomLayout,
  serializeKeymap,
  validateKeymap,
  type KeyboardLayout,
  type Keymap,
  type ResolvedLocale,
  type Storage,
} from "@mamekeynote/core";

export type DemoAppId = "solidworks" | "vscode";

const DEMO_SOLIDWORKS_ZH: Keymap = {
  version: 1,
  app: "SolidWorks",
  layout: "ansi-87",
  bindings: [
    { mods: [], code: "KeyQ", action: "圆心直径", note: "绘制中心圆", category: "草图" },
    { mods: [], code: "KeyW", action: "中心矩形", note: "从中心向外拉矩形", category: "草图" },
    { mods: [], code: "KeyE", action: "两点矩形", note: "对角点矩形", category: "草图" },
    { mods: [], code: "KeyR", action: "圆角", note: "草图或边线倒圆角", category: "特征" },
    { mods: [], code: "KeyT", action: "中心点槽", note: "中心直槽口", category: "草图" },
    { mods: [], code: "KeyS", action: "测量", note: "距离与角度测量", category: "工具" },
    { mods: [], code: "KeyD", action: "草图尺寸", note: "智能标注尺寸", category: "标注" },
    { mods: [], code: "KeyL", action: "直线", note: "绘制草图直线", category: "草图" },
    { mods: [], code: "KeyZ", action: "编辑草图", note: "进入当前草图编辑", category: "草图" },
    { mods: [], code: "KeyX", action: "普通构造", note: "切换实线与构造线", category: "草图" },
    { mods: [], code: "KeyC", action: "创建草图", note: "在选中基准面新建草图", category: "草图" },
    { mods: [], code: "KeyM", action: "镜像", note: "镜像实体或特征", category: "特征" },
    { mods: [], code: "Space", action: "完成草图", note: "sketch.finish", category: "草图" },
    { mods: ["Ctrl"], code: "KeyS", action: "保存", note: "保存当前零件或装配体", category: "文件" },
    { mods: ["Ctrl"], code: "KeyD", action: "重复上次操作", note: "edit.repeat", category: "编辑" },
    { mods: ["Ctrl"], code: "KeyF", action: "命令面板", note: "ui.palette", category: "导航" },
    { mods: ["Ctrl"], code: "KeyB", action: "重建模型", note: "重新计算特征树", category: "特征" },
    { mods: ["Alt"], code: "KeyA", action: "水平垂直", note: "几何约束", category: "约束" },
    { mods: ["Alt"], code: "KeyS", action: "重合", note: "点线重合约束", category: "约束" },
    { mods: ["Ctrl", "Shift"], code: "KeyS", action: "另存为", note: "导出 STEP / 另存副本", category: "文件" },
    { mods: ["Ctrl", "Shift"], code: "KeyZ", action: "恢复视图", note: "返回上一视角", category: "视图" },
  ],
};

const DEMO_SOLIDWORKS_EN: Keymap = {
  version: 1,
  app: "SolidWorks",
  layout: "ansi-87",
  bindings: [
    { mods: [], code: "KeyQ", action: "Circle", note: "Center diameter circle", category: "Sketch" },
    { mods: [], code: "KeyW", action: "Cent Rect", note: "Center rectangle", category: "Sketch" },
    { mods: [], code: "KeyE", action: "2-Pt Rect", note: "Two-point rectangle", category: "Sketch" },
    { mods: [], code: "KeyR", action: "Fillet", note: "Round edges or sketch corners", category: "Feature" },
    { mods: [], code: "KeyT", action: "Cent Slot", note: "Centerpoint straight slot", category: "Sketch" },
    { mods: [], code: "KeyS", action: "Measure", note: "Distance & angle tool", category: "Tools" },
    { mods: [], code: "KeyD", action: "Smart Dim", note: "Sketch dimension", category: "Annotate" },
    { mods: [], code: "KeyL", action: "Line", note: "Draw sketch line", category: "Sketch" },
    { mods: [], code: "KeyZ", action: "Edit Sket", note: "Enter sketch edit mode", category: "Sketch" },
    { mods: [], code: "KeyX", action: "Construct", note: "Toggle construction geometry", category: "Sketch" },
    { mods: [], code: "KeyC", action: "New Sket", note: "Create sketch on plane", category: "Sketch" },
    { mods: [], code: "KeyM", action: "Mirror", note: "Mirror entities or features", category: "Feature" },
    { mods: [], code: "Space", action: "Finish", note: "sketch.finish", category: "Sketch" },
    { mods: ["Ctrl"], code: "KeyS", action: "Save", note: "Save current part or assembly", category: "File" },
    { mods: ["Ctrl"], code: "KeyD", action: "Repeat", note: "edit.repeat", category: "Edit" },
    { mods: ["Ctrl"], code: "KeyF", action: "Palette", note: "ui.palette", category: "Navigate" },
    { mods: ["Ctrl"], code: "KeyB", action: "Rebuild", note: "Rebuild feature tree", category: "Feature" },
    { mods: ["Alt"], code: "KeyA", action: "Horz/Vert", note: "Horizontal / vertical constraint", category: "Constraint" },
    { mods: ["Alt"], code: "KeyS", action: "Coincide", note: "Coincident constraint", category: "Constraint" },
    { mods: ["Ctrl", "Shift"], code: "KeyS", action: "Save As", note: "Export STEP or save copy", category: "File" },
    { mods: ["Ctrl", "Shift"], code: "KeyZ", action: "Prev View", note: "Restore previous camera", category: "View" },
  ],
};

const DEMO_VSCODE_ZH: Keymap = {
  version: 1,
  app: "VSCode",
  layout: "ansi-87",
  bindings: [
    { mods: [], code: "F2", action: "重命名符号", note: "跨文件重构重命名", category: "重构" },
    { mods: [], code: "F12", action: "转到定义", note: "跳转到符号定义处", category: "导航" },
    { mods: ["Ctrl"], code: "KeyP", action: "快速打开", note: "按文件名快速跳转", category: "导航" },
    { mods: ["Ctrl"], code: "KeyS", action: "保存文件", note: "", category: "文件" },
    { mods: ["Ctrl"], code: "KeyF", action: "查找", note: "当前文件内查找", category: "搜索" },
    { mods: ["Ctrl"], code: "KeyH", action: "替换", note: "当前文件内替换", category: "搜索" },
    { mods: ["Ctrl"], code: "KeyD", action: "选中下个", note: "多光标选中下一个匹配", category: "编辑" },
    { mods: ["Ctrl"], code: "KeyB", action: "侧边栏", note: "切换主侧边栏显隐", category: "视图" },
    { mods: ["Ctrl"], code: "Slash", action: "行注释", note: "切换当前行注释", category: "编辑" },
    { mods: ["Ctrl"], code: "Backquote", action: "开关终端", note: "切换集成终端面板", category: "视图" },
    { mods: ["Ctrl", "Shift"], code: "KeyP", action: "命令面板", note: "执行全部编辑器命令", category: "导航" },
    { mods: ["Ctrl", "Shift"], code: "KeyF", action: "全局搜索", note: "跨工作区搜索文本", category: "搜索" },
    { mods: ["Ctrl", "Shift"], code: "KeyL", action: "全选匹配", note: "选中所有相同词", category: "编辑" },
    { mods: ["Ctrl", "Shift"], code: "KeyK", action: "删除整行", note: "", category: "编辑" },
    { mods: ["Ctrl", "Shift"], code: "KeyE", action: "资源管理", note: "聚焦文件树面板", category: "视图" },
    { mods: ["Alt"], code: "ArrowUp", action: "上移行", note: "将当前行向上移动", category: "编辑" },
    { mods: ["Alt"], code: "ArrowDown", action: "下移行", note: "将当前行向下移动", category: "编辑" },
    { mods: ["Alt"], code: "KeyZ", action: "自动换行", note: "切换编辑器折行", category: "视图" },
  ],
};

const DEMO_VSCODE_EN: Keymap = {
  version: 1,
  app: "VSCode",
  layout: "ansi-87",
  bindings: [
    { mods: [], code: "F2", action: "Rename", note: "Rename symbol across workspace", category: "Refactor" },
    { mods: [], code: "F12", action: "Go Def", note: "Go to definition", category: "Navigate" },
    { mods: ["Ctrl"], code: "KeyP", action: "QuickOpen", note: "Go to file by name", category: "Navigate" },
    { mods: ["Ctrl"], code: "KeyS", action: "Save", note: "Save active file", category: "File" },
    { mods: ["Ctrl"], code: "KeyF", action: "Find", note: "Find in active file", category: "Search" },
    { mods: ["Ctrl"], code: "KeyH", action: "Replace", note: "Find & replace in file", category: "Search" },
    { mods: ["Ctrl"], code: "KeyD", action: "Next Occ", note: "Add selection to next match", category: "Edit" },
    { mods: ["Ctrl"], code: "KeyB", action: "Sidebar", note: "Toggle primary sidebar", category: "View" },
    { mods: ["Ctrl"], code: "Slash", action: "Comment", note: "Toggle line comment", category: "Edit" },
    { mods: ["Ctrl"], code: "Backquote", action: "Terminal", note: "Toggle integrated terminal", category: "View" },
    { mods: ["Ctrl", "Shift"], code: "KeyP", action: "Palette", note: "Show all commands", category: "Navigate" },
    { mods: ["Ctrl", "Shift"], code: "KeyF", action: "SearchAll", note: "Search across workspace", category: "Search" },
    { mods: ["Ctrl", "Shift"], code: "KeyL", action: "SelectAll", note: "Select all occurrences", category: "Edit" },
    { mods: ["Ctrl", "Shift"], code: "KeyK", action: "Del Line", note: "Delete current line", category: "Edit" },
    { mods: ["Ctrl", "Shift"], code: "KeyE", action: "Explorer", note: "Focus file explorer", category: "View" },
    { mods: ["Alt"], code: "ArrowUp", action: "Move Up", note: "Move line up", category: "Edit" },
    { mods: ["Alt"], code: "ArrowDown", action: "Move Down", note: "Move line down", category: "Edit" },
    { mods: ["Alt"], code: "KeyZ", action: "Word Wrap", note: "Toggle word wrap", category: "View" },
  ],
};

export function getDemoKeymap(appId: DemoAppId, locale: ResolvedLocale): Keymap {
  if (appId === "solidworks") {
    return structuredClone(locale === "en" ? DEMO_SOLIDWORKS_EN : DEMO_SOLIDWORKS_ZH);
  }
  return structuredClone(locale === "en" ? DEMO_VSCODE_EN : DEMO_VSCODE_ZH);
}

/**
 * 纯内存 Web 存储：不向 localStorage 记忆用户改过的快捷键，
 * 每次打开或刷新网站都加载完整干净的默认示例（支持随时导入/导出 JSON）。
 */
export class WebMemoryStorage implements Storage {
  private readonly store = new Map<string, string>();

  constructor(locale: ResolvedLocale = "zh") {
    this.store.set("SolidWorks", serializeKeymap(getDemoKeymap("solidworks", locale)));
    this.store.set("VSCode", serializeKeymap(getDemoKeymap("vscode", locale)));
  }

  async list(): Promise<string[]> {
    return Array.from(this.store.keys()).sort((a, b) =>
      a.localeCompare(b, "zh-Hans-CN"),
    );
  }

  async load(name: string): Promise<Keymap> {
    const raw = this.store.get(name);
    if (raw === undefined) {
      throw new Error(`Keymap "${name}" not found`);
    }
    return parseKeymapJson(raw);
  }

  async save(name: string, data: Keymap): Promise<void> {
    const validated = validateKeymap(data);
    this.store.set(name, serializeKeymap(validated));
  }

  async forceSave(name: string, data: Keymap): Promise<void> {
    await this.save(name, data);
  }

  async rename(oldName: string, newName: string, data: Keymap): Promise<void> {
    const validated = validateKeymap(data);
    this.store.delete(oldName);
    this.store.set(newName, serializeKeymap(validated));
  }

  async remove(name: string): Promise<void> {
    this.store.delete(name);
  }
}

const memoryCustomLayouts = new Map<string, string>();

export async function loadWebCustomLayouts(): Promise<{
  readonly layouts: Record<string, KeyboardLayout>;
  readonly errors: Record<string, string>;
}> {
  const layouts: Record<string, KeyboardLayout> = {};
  const errors: Record<string, string> = {};
  for (const [id, json] of memoryCustomLayouts.entries()) {
    try {
      const parsed = parseCustomLayoutJson(json);
      layouts[parsed.id] = parsed;
    } catch (err) {
      errors[id] = err instanceof Error ? err.message : String(err);
    }
  }
  return { layouts, errors };
}

export async function saveWebCustomLayout(layout: KeyboardLayout): Promise<void> {
  memoryCustomLayouts.set(layout.id, serializeCustomLayout(layout));
}

export function triggerBrowserDownload(
  fileName: string,
  content: BlobPart,
  mimeType: string,
): string {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
  return fileName;
}
