import {
  parseCustomLayoutJson,
  parseKeymapJson,
  serializeCustomLayout,
  serializeKeymap,
  validateKeymap,
  type KeyboardLayout,
  type Keymap,
  type Storage,
} from "@mamekeynote/core";

const STORAGE_KEY = "mamekeynote.web.keymaps.v1";
const LAYOUTS_KEY = "mamekeynote.web.layouts.v1";

export const DEMO_SOLIDWORKS: Keymap = {
  version: 1,
  app: "SolidWorks",
  layout: "ansi-87",
  bindings: [
    { mods: [], code: "KeyL", action: "直线", note: "绘制草图直线", category: "草图" },
    { mods: [], code: "KeyS", action: "快捷栏", note: "弹出上下文工具栏", category: "视图" },
    { mods: [], code: "KeyF", action: "整屏显示", note: "自适应缩放全部模型", category: "视图" },
    { mods: [], code: "Space", action: "视图定向", note: "打开视图魔方", category: "视图" },
    { mods: ["Ctrl"], code: "KeyS", action: "保存", note: "保存当前零件或装配体", category: "文件" },
    { mods: ["Ctrl"], code: "KeyZ", action: "撤销", note: "", category: "编辑" },
    { mods: ["Ctrl"], code: "KeyB", action: "重建模型", note: "重新计算特征树", category: "特征" },
    { mods: ["Ctrl", "Shift"], code: "KeyS", action: "另存为", note: "导出或另存副本", category: "文件" },
    { mods: ["Ctrl", "Shift"], code: "KeyZ", action: "恢复视图", note: "返回上一视角", category: "视图" },
  ],
};

export const DEMO_VSCODE: Keymap = {
  version: 1,
  app: "VSCode",
  layout: "ansi-87",
  bindings: [
    { mods: ["Ctrl"], code: "KeyP", action: "快速打开", note: "按文件名跳转", category: "导航" },
    { mods: ["Ctrl"], code: "KeyS", action: "保存文件", note: "", category: "文件" },
    { mods: ["Ctrl"], code: "KeyF", action: "查找", note: "当前文件内搜索", category: "搜索" },
    { mods: ["Ctrl"], code: "Backquote", action: "开关终端", note: "集成终端面板", category: "视图" },
    { mods: ["Ctrl", "Shift"], code: "KeyP", action: "命令面板", note: "执行全部编辑器命令", category: "导航" },
    { mods: ["Ctrl", "Shift"], code: "KeyF", action: "全局搜索", note: "跨工作区搜索文本", category: "搜索" },
    { mods: ["Alt"], code: "ArrowUp", action: "上移行", note: "将当前行向上移动", category: "编辑" },
    { mods: ["Alt"], code: "ArrowDown", action: "下移行", note: "将当前行向下移动", category: "编辑" },
  ],
};

function readRawMap(): Record<string, string> {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seeded: Record<string, string> = {
        SolidWorks: serializeKeymap(DEMO_SOLIDWORKS),
        VSCode: serializeKeymap(DEMO_VSCODE),
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(seeded));
      return seeded;
    }
    return JSON.parse(raw) as Record<string, string>;
  } catch {
    return {
      SolidWorks: serializeKeymap(DEMO_SOLIDWORKS),
      VSCode: serializeKeymap(DEMO_VSCODE),
    };
  }
}

function writeRawMap(map: Record<string, string>): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}

export class WebLocalStorage implements Storage {
  async list(): Promise<string[]> {
    return Object.keys(readRawMap()).sort((a, b) =>
      a.localeCompare(b, "zh-Hans-CN"),
    );
  }

  async load(name: string): Promise<Keymap> {
    const raw = readRawMap()[name];
    if (raw === undefined) {
      throw new Error(`Keymap "${name}" not found in browser storage`);
    }
    return parseKeymapJson(raw);
  }

  async save(name: string, data: Keymap): Promise<void> {
    const validated = validateKeymap(data);
    const map = readRawMap();
    map[name] = serializeKeymap(validated);
    writeRawMap(map);
  }

  async forceSave(name: string, data: Keymap): Promise<void> {
    await this.save(name, data);
  }

  async rename(oldName: string, newName: string, data: Keymap): Promise<void> {
    const validated = validateKeymap(data);
    const map = readRawMap();
    delete map[oldName];
    map[newName] = serializeKeymap(validated);
    writeRawMap(map);
  }

  async remove(name: string): Promise<void> {
    const map = readRawMap();
    delete map[name];
    writeRawMap(map);
  }
}

export async function loadWebCustomLayouts(): Promise<{
  readonly layouts: Record<string, KeyboardLayout>;
  readonly errors: Record<string, string>;
}> {
  const layouts: Record<string, KeyboardLayout> = {};
  const errors: Record<string, string> = {};
  try {
    const raw = window.localStorage.getItem(LAYOUTS_KEY);
    if (!raw) return { layouts, errors };
    const map = JSON.parse(raw) as Record<string, string>;
    for (const [id, json] of Object.entries(map)) {
      try {
        const parsed = parseCustomLayoutJson(json);
        layouts[parsed.id] = parsed;
      } catch (err) {
        errors[id] = err instanceof Error ? err.message : String(err);
      }
    }
  } catch {
    // ignore
  }
  return { layouts, errors };
}

export async function saveWebCustomLayout(layout: KeyboardLayout): Promise<void> {
  try {
    const raw = window.localStorage.getItem(LAYOUTS_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, string>) : {};
    map[layout.id] = serializeCustomLayout(layout);
    window.localStorage.setItem(LAYOUTS_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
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
