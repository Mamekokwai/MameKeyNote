import { useSyncExternalStore } from "react";

const STORAGE_KEY = "mamekeynote.app-shortcuts.v1";

export type AppShortcutActionId =
  | "app.search"
  | "app.globalSearch"
  | "app.newSoftware"
  | "app.saveNow"
  | "app.deleteBinding"
  | "app.clearLayer"
  | "app.toggleCtrl"
  | "app.toggleShift"
  | "app.toggleAlt"
  | "app.toggleMeta"
  | "app.openWorkbench"
  | "app.openSettings"
  | "app.toggleTheme"
  | "app.undo"
  | "app.redo";

export type ShortcutGroup = "导航与视图" | "修饰键层" | "编辑与文件";

export interface AppShortcutActionMeta {
  readonly id: AppShortcutActionId;
  readonly label: string;
  readonly labelEn: string;
  readonly group: ShortcutGroup;
  readonly defaultCombo: string | null;
}

export const SHORTCUT_GROUP_LABELS_EN: Record<ShortcutGroup, string> = {
  编辑与文件: "Editing & Files",
  修饰键层: "Modifier Layers",
  导航与视图: "Navigation & View",
};

export const APP_SHORTCUT_GROUPS: readonly ShortcutGroup[] = [
  "编辑与文件",
  "修饰键层",
  "导航与视图",
];

export const APP_SHORTCUT_ACTIONS: readonly AppShortcutActionMeta[] = [
  {
    id: "app.search",
    label: "聚焦快捷键搜索",
    labelEn: "Focus shortcut search",
    group: "编辑与文件",
    defaultCombo: "Ctrl+F",
  },
  {
    id: "app.globalSearch",
    label: "打开全局搜索",
    labelEn: "Open global search",
    group: "导航与视图",
    defaultCombo: "Ctrl+K",
  },
  {
    id: "app.newSoftware",
    label: "新建软件档案",
    labelEn: "New software profile",
    group: "编辑与文件",
    defaultCombo: "Ctrl+N",
  },
  {
    id: "app.saveNow",
    label: "立即保存当前档案",
    labelEn: "Save current profile now",
    group: "编辑与文件",
    defaultCombo: "Ctrl+S",
  },
  {
    id: "app.undo",
    label: "撤销上一步修改",
    labelEn: "Undo last change",
    group: "编辑与文件",
    defaultCombo: "Ctrl+Z",
  },
  {
    id: "app.redo",
    label: "重做上一步修改",
    labelEn: "Redo last change",
    group: "编辑与文件",
    defaultCombo: "Ctrl+Y",
  },
  {
    id: "app.deleteBinding",
    label: "删除当前选中按键绑定",
    labelEn: "Delete selected binding",
    group: "编辑与文件",
    defaultCombo: null,
  },
  {
    id: "app.clearLayer",
    label: "切回默认层（清空修饰键）",
    labelEn: "Return to Default layer",
    group: "修饰键层",
    defaultCombo: "Alt+0",
  },
  {
    id: "app.toggleCtrl",
    label: "切换 Ctrl 修饰键层",
    labelEn: "Toggle Ctrl layer",
    group: "修饰键层",
    defaultCombo: "Alt+1",
  },
  {
    id: "app.toggleShift",
    label: "切换 Shift 修饰键层",
    labelEn: "Toggle Shift layer",
    group: "修饰键层",
    defaultCombo: "Alt+2",
  },
  {
    id: "app.toggleAlt",
    label: "切换 Alt 修饰键层",
    labelEn: "Toggle Alt layer",
    group: "修饰键层",
    defaultCombo: "Alt+3",
  },
  {
    id: "app.toggleMeta",
    label: "切换 Meta 修饰键层",
    labelEn: "Toggle Meta layer",
    group: "修饰键层",
    defaultCombo: "Alt+4",
  },
  {
    id: "app.openWorkbench",
    label: "切换到键盘工作台",
    labelEn: "Open Keyboard Workbench",
    group: "导航与视图",
    defaultCombo: "Ctrl+1",
  },
  {
    id: "app.openSettings",
    label: "打开设置与主题页",
    labelEn: "Open Settings & Themes",
    group: "导航与视图",
    defaultCombo: "Ctrl+,",
  },
  {
    id: "app.toggleTheme",
    label: "切换浅色 / 深色外观",
    labelEn: "Toggle Light / Dark theme",
    group: "导航与视图",
    defaultCombo: null,
  },
];

export type AppShortcutMap = Record<AppShortcutActionId, string | null>;

function buildDefaultMap(): AppShortcutMap {
  const out = {} as AppShortcutMap;
  for (const meta of APP_SHORTCUT_ACTIONS) {
    out[meta.id] = meta.defaultCombo;
  }
  return out;
}

function loadFromStorage(): AppShortcutMap {
  const defaults = buildDefaultMap();
  if (typeof localStorage === "undefined") return defaults;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const merged: AppShortcutMap = { ...defaults };
    for (const meta of APP_SHORTCUT_ACTIONS) {
      if (meta.id in parsed) {
        const val = parsed[meta.id];
        merged[meta.id] =
          typeof val === "string" && val.trim() ? val.trim() : null;
      }
    }
    return merged;
  } catch {
    return defaults;
  }
}

let currentMap: AppShortcutMap = loadFromStorage();
const listeners = new Set<() => void>();

function notify(): void {
  for (const listener of listeners) listener();
}

function persist(): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(currentMap));
  } catch {
    // Ignore storage quota errors
  }
}

export function getShortcutMap(): AppShortcutMap {
  return currentMap;
}

export function getShortcut(id: AppShortcutActionId): string | null {
  return currentMap[id] ?? null;
}

export function setShortcut(
  id: AppShortcutActionId,
  combo: string | null,
): void {
  const normalized = combo && combo.trim() ? combo.trim() : null;
  const next: AppShortcutMap = { ...currentMap };
  if (normalized) {
    for (const key of Object.keys(next) as AppShortcutActionId[]) {
      if (key !== id && next[key] === normalized) {
        next[key] = null;
      }
    }
  }
  next[id] = normalized;
  currentMap = next;
  persist();
  notify();
}

export function resetAllShortcuts(): void {
  currentMap = buildDefaultMap();
  persist();
  notify();
}

export function subscribeShortcuts(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useShortcuts(): AppShortcutMap {
  return useSyncExternalStore(
    subscribeShortcuts,
    getShortcutMap,
    getShortcutMap,
  );
}

function normalizeEventKey(rawKey: string): string | null {
  if (
    rawKey === "Control" ||
    rawKey === "Shift" ||
    rawKey === "Alt" ||
    rawKey === "Meta" ||
    rawKey === "Dead" ||
    rawKey === "Process"
  ) {
    return null;
  }
  if (rawKey === " ") return "Space";
  if (rawKey === "+") return "=";
  if (rawKey.length === 1) return rawKey.toUpperCase();
  return rawKey;
}

export function eventToShortcutCombo(e: KeyboardEvent): string | null {
  const key = normalizeEventKey(e.key);
  if (!key) return null;
  const parts: string[] = [];
  if (e.ctrlKey || e.metaKey) parts.push("Ctrl");
  if (e.shiftKey) parts.push("Shift");
  if (e.altKey) parts.push("Alt");
  parts.push(key);
  return parts.join("+");
}

export function matchesShortcut(
  e: KeyboardEvent,
  combo: string | null,
): boolean {
  if (!combo) return false;
  const pressed = eventToShortcutCombo(e);
  if (!pressed) return false;
  return pressed.toLowerCase() === combo.toLowerCase();
}
