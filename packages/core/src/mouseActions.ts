import type { ResolvedLocale } from "./i18n.js";

export type MouseActionCode =
  | "MouseLeft"
  | "MouseRight"
  | "MouseMiddle"
  | "MouseWheelUp"
  | "MouseWheelDown"
  | "MouseBack"
  | "MouseForward";

export interface MouseActionDef {
  readonly code: MouseActionCode;
  readonly labelZh: string;
  readonly shortZh: string;
  readonly labelEn: string;
  readonly shortEn: string;
  readonly searchAliases: readonly string[];
}

export const MOUSE_ACTION_KEYS: readonly MouseActionDef[] = [
  {
    code: "MouseLeft",
    labelZh: "鼠标左键",
    shortZh: "左键",
    labelEn: "Left Click",
    shortEn: "LMB",
    searchAliases: ["鼠标左键", "左键", "left click", "lmb", "mouse left", "mouseleft"],
  },
  {
    code: "MouseRight",
    labelZh: "鼠标右键",
    shortZh: "右键",
    labelEn: "Right Click",
    shortEn: "RMB",
    searchAliases: ["鼠标右键", "右键", "right click", "rmb", "mouse right", "mouseright"],
  },
  {
    code: "MouseMiddle",
    labelZh: "鼠标中键",
    shortZh: "中键",
    labelEn: "Middle Click",
    shortEn: "MMB",
    searchAliases: ["鼠标中键", "中键", "滚轮按下", "middle click", "mmb", "mouse middle", "mousemiddle"],
  },
  {
    code: "MouseWheelUp",
    labelZh: "滚轮向上",
    shortZh: "滚轮↑",
    labelEn: "Wheel Up",
    shortEn: "Whl ↑",
    searchAliases: ["滚轮向上", "滚轮上", "上滚", "wheel up", "scroll up", "mousewheelup"],
  },
  {
    code: "MouseWheelDown",
    labelZh: "滚轮向下",
    shortZh: "滚轮↓",
    labelEn: "Wheel Down",
    shortEn: "Whl ↓",
    searchAliases: ["滚轮向下", "滚轮下", "下滚", "wheel down", "scroll down", "mousewheeldown"],
  },
  {
    code: "MouseBack",
    labelZh: "鼠标侧键 1",
    shortZh: "侧键1",
    labelEn: "Side Back",
    shortEn: "MB4",
    searchAliases: ["鼠标侧键", "侧键1", "侧键后退", "side back", "mb4", "mouse4", "mouseback"],
  },
  {
    code: "MouseForward",
    labelZh: "鼠标侧键 2",
    shortZh: "侧键2",
    labelEn: "Side Forward",
    shortEn: "MB5",
    searchAliases: ["鼠标侧键", "侧键2", "侧键前进", "side forward", "mb5", "mouse5", "mouseforward"],
  },
] as const;

const MOUSE_ACTION_MAP = new Map<string, MouseActionDef>(
  MOUSE_ACTION_KEYS.map((item) => [item.code, item]),
);

export function isMouseActionCode(code: string): code is MouseActionCode {
  return MOUSE_ACTION_MAP.has(code);
}

export function getMouseActionDef(code: string): MouseActionDef | undefined {
  return MOUSE_ACTION_MAP.get(code);
}

export function formatMouseActionLabel(
  code: string,
  locale: ResolvedLocale = "zh",
  short = false,
): string {
  const def = MOUSE_ACTION_MAP.get(code);
  if (!def) return code;
  if (locale === "en") {
    return short ? def.shortEn : def.labelEn;
  }
  return short ? def.shortZh : def.labelZh;
}
