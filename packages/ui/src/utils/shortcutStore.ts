import { useSyncExternalStore } from "react";
import {
  APP_BRAND_NAME,
  normalizeModifiers,
  type Binding,
  type Keymap,
  type Modifier,
} from "@mamekeynote/core";

const STORAGE_KEY = "mamekeynote.app-shortcuts.v1";

/** 内置「软件自身」虚拟档案 ID：常驻软件列表顶部、不可删除/重命名，实时穿透映射自本应用快捷键设置。 */
export const BUILTIN_SELF_APP_ID = "__mamekeynote_self__" as const;

export function isBuiltinSelfApp(fileName: string | null | undefined): boolean {
  return fileName === BUILTIN_SELF_APP_ID;
}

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
  /** 键帽简化描述（中文，最多 4 字、不带标点），供内置档案键帽与侧栏「简化描述」使用 */
  readonly short: string;
  /** 键帽简化描述（英文，最多 2 词） */
  readonly shortEn: string;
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
    short: "聚焦搜索",
    shortEn: "Focus Search",
    group: "编辑与文件",
    defaultCombo: "Ctrl+F",
  },
  {
    id: "app.globalSearch",
    label: "打开全局搜索",
    labelEn: "Open global search",
    short: "全局搜索",
    shortEn: "Global Search",
    group: "导航与视图",
    defaultCombo: "Ctrl+K",
  },
  {
    id: "app.newSoftware",
    label: "新建软件档案",
    labelEn: "New software profile",
    short: "新建档案",
    shortEn: "New Profile",
    group: "编辑与文件",
    defaultCombo: "Ctrl+N",
  },
  {
    id: "app.saveNow",
    label: "立即保存当前档案",
    labelEn: "Save current profile now",
    short: "立即保存",
    shortEn: "Save Now",
    group: "编辑与文件",
    defaultCombo: "Ctrl+S",
  },
  {
    id: "app.undo",
    label: "撤销上一步修改",
    labelEn: "Undo last change",
    short: "撤销",
    shortEn: "Undo",
    group: "编辑与文件",
    defaultCombo: "Ctrl+Z",
  },
  {
    id: "app.redo",
    label: "重做上一步修改",
    labelEn: "Redo last change",
    short: "重做",
    shortEn: "Redo",
    group: "编辑与文件",
    defaultCombo: "Ctrl+Y",
  },
  {
    id: "app.deleteBinding",
    label: "删除当前选中按键绑定",
    labelEn: "Delete selected binding",
    short: "删除绑定",
    shortEn: "Delete Binding",
    group: "编辑与文件",
    defaultCombo: null,
  },
  {
    id: "app.clearLayer",
    label: "切回默认层（清空修饰键）",
    labelEn: "Return to Base layer",
    short: "切回默认",
    shortEn: "Base Layer",
    group: "修饰键层",
    defaultCombo: "Alt+0",
  },
  {
    id: "app.toggleCtrl",
    label: "切换 Ctrl 修饰键层",
    labelEn: "Toggle Ctrl layer",
    short: "控制层",
    shortEn: "Ctrl Layer",
    group: "修饰键层",
    defaultCombo: "Alt+1",
  },
  {
    id: "app.toggleShift",
    label: "切换 Shift 修饰键层",
    labelEn: "Toggle Shift layer",
    short: "上档层",
    shortEn: "Shift Layer",
    group: "修饰键层",
    defaultCombo: "Alt+2",
  },
  {
    id: "app.toggleAlt",
    label: "切换 Alt 修饰键层",
    labelEn: "Toggle Alt layer",
    short: "交替层",
    shortEn: "Alt Layer",
    group: "修饰键层",
    defaultCombo: "Alt+3",
  },
  {
    id: "app.toggleMeta",
    label: "切换 Meta 修饰键层",
    labelEn: "Toggle Meta layer",
    short: "元键层",
    shortEn: "Meta Layer",
    group: "修饰键层",
    defaultCombo: "Alt+4",
  },
  {
    id: "app.openWorkbench",
    label: "切换到键盘工作台",
    labelEn: "Open Keyboard Workbench",
    short: "工作台",
    shortEn: "Workbench",
    group: "导航与视图",
    defaultCombo: "Ctrl+1",
  },
  {
    id: "app.openSettings",
    label: "打开设置与主题页",
    labelEn: "Open Settings & Themes",
    short: "设置",
    shortEn: "Settings",
    group: "导航与视图",
    defaultCombo: "Ctrl+,",
  },
  {
    id: "app.toggleTheme",
    label: "切换浅色 / 深色外观",
    labelEn: "Toggle Light / Dark theme",
    short: "切换主题",
    shortEn: "Toggle Theme",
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

const SYMBOL_TO_CODE: Readonly<Record<string, string>> = {
  ",": "Comma",
  ".": "Period",
  "/": "Slash",
  ";": "Semicolon",
  "'": "Quote",
  "[": "BracketLeft",
  "]": "BracketRight",
  "\\": "Backslash",
  "-": "Minus",
  "=": "Equal",
  "`": "Backquote",
  Space: "Space",
  Enter: "Enter",
  Escape: "Escape",
  Backspace: "Backspace",
  Delete: "Delete",
  Tab: "Tab",
  Home: "Home",
  End: "End",
  PageUp: "PageUp",
  PageDown: "PageDown",
  ArrowUp: "ArrowUp",
  ArrowDown: "ArrowDown",
  ArrowLeft: "ArrowLeft",
  ArrowRight: "ArrowRight",
};

/** 将快捷键设置字符串（如 `Ctrl+F`、`Alt+1`、`Ctrl+,`）解析为键位图 `{ mods, code }`。 */
export function parseShortcutComboToBindingKey(
  combo: string,
): { readonly mods: Modifier[]; readonly code: string } | null {
  const parts = combo
    .split("+")
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length === 0) return null;

  const mods: Modifier[] = [];
  let keyToken: string | null = null;
  for (const part of parts) {
    if (part === "Ctrl" || part === "Shift" || part === "Alt" || part === "Meta") {
      mods.push(part);
    } else {
      keyToken = part;
    }
  }
  if (!keyToken) return null;

  let code: string | null = null;
  if (/^[A-Z]$/.test(keyToken)) {
    code = `Key${keyToken}`;
  } else if (/^[0-9]$/.test(keyToken)) {
    code = `Digit${keyToken}`;
  } else if (/^F([1-9]|1[0-2])$/.test(keyToken)) {
    code = keyToken;
  } else if (keyToken in SYMBOL_TO_CODE) {
    code = SYMBOL_TO_CODE[keyToken] ?? null;
  }

  if (!code) return null;
  return { mods: normalizeModifiers(mods), code };
}

/** 将当前应用快捷键设置实时投影为工作台可展示、可搜索、可导出的内置 Keymap。 */
export function buildBuiltinSelfKeymap(
  shortcuts: AppShortcutMap,
  layoutId = "ansi-87",
): Keymap {
  const bindings: Binding[] = [];
  for (const meta of APP_SHORTCUT_ACTIONS) {
    const combo = shortcuts[meta.id];
    if (!combo) continue;
    const parsed = parseShortcutComboToBindingKey(combo);
    if (!parsed) continue;
    bindings.push({
      mods: parsed.mods,
      code: parsed.code,
      action: meta.label,
      category: meta.group,
      note: "",
      i18n: {
        zh: {
          short: meta.short,
        },
        en: {
          action: meta.labelEn,
          short: meta.shortEn,
        },
      },
    });
  }

  const categoryLabels: Record<string, { readonly en: string }> = {};
  for (const group of APP_SHORTCUT_GROUPS) {
    categoryLabels[group] = { en: SHORTCUT_GROUP_LABELS_EN[group] };
  }

  return {
    version: 1,
    app: APP_BRAND_NAME,
    layout: layoutId,
    defaultLocale: "zh",
    categoryLabels,
    bindings,
  };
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
