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

/**
 * 为 7 种鼠标按键生成轻量纯矢量 SVG 片段（14×16 坐标系，无 DOM 依赖，供 SVG 导出与 UI 共享语义）。
 * - MouseLeft / MouseRight：高亮左上或右上按键扇区；
 * - MouseMiddle：高亮中央滚轮；
 * - MouseWheelUp / MouseWheelDown：高亮滚轮并附带向上/向下指示箭头；
 * - MouseBack / MouseForward：高亮左侧下/上侧键。
 */
export function renderMouseActionIconSvg(
  code: string,
  color: string,
  x: number,
  y: number,
  size = 14,
): string {
  if (!isMouseActionCode(code)) return "";
  const scale = size / 16;
  const isSideButton = code === "MouseBack" || code === "MouseForward";
  const isWheelScroll = code === "MouseWheelUp" || code === "MouseWheelDown";
  const parts: string[] = isSideButton
    ? [
        // 侧键专用构图：机身右移留出左侧呼吸间距，同时渲染双侧键参照位，高亮目标侧键
        `<rect x="5" y="1" width="8.2" height="14" rx="4.1" fill="none" stroke="${color}" stroke-width="1.25" />`,
        `<line x1="9.1" y1="1" x2="9.1" y2="6.8" stroke="${color}" stroke-width="1" opacity="0.6" />`,
        `<line x1="5" y1="6.8" x2="13.2" y2="6.8" stroke="${color}" stroke-width="1" opacity="0.5" />`,
      ]
    : isWheelScroll
      ? [
          // 滚轮滚动专用构图：机身左移，右侧独立放置粗体 ↑ / ↓ 箭头，零重叠
          `<rect x="0.8" y="1" width="8.2" height="14" rx="4.1" fill="none" stroke="${color}" stroke-width="1.25" />`,
          `<line x1="4.9" y1="1" x2="4.9" y2="6.8" stroke="${color}" stroke-width="1" opacity="0.55" />`,
          `<line x1="0.8" y1="6.8" x2="9" y2="6.8" stroke="${color}" stroke-width="1" opacity="0.5" />`,
        ]
      : [
          // 鼠标机身外轮廓 + 左右键中线与横分隔线
          `<rect x="2.5" y="1" width="9" height="14" rx="4.5" fill="none" stroke="${color}" stroke-width="1.25" />`,
          `<line x1="7" y1="1" x2="7" y2="7" stroke="${color}" stroke-width="1" opacity="0.65" />`,
          `<line x1="2.5" y1="7" x2="11.5" y2="7" stroke="${color}" stroke-width="1" opacity="0.55" />`,
        ];

  switch (code) {
    case "MouseLeft":
      parts.push(
        `<path d="M7 1.3 H6.8 A4.2 4.2 0 0 0 2.8 5.5 V6.8 H7 Z" fill="${color}" />`,
      );
      break;
    case "MouseRight":
      parts.push(
        `<path d="M7 1.3 H7.2 A4.2 4.2 0 0 1 11.2 5.5 V6.8 H7 Z" fill="${color}" />`,
      );
      break;
    case "MouseMiddle":
      parts.push(
        `<rect x="5.9" y="2.8" width="2.2" height="3.8" rx="1.1" fill="${color}" />`,
      );
      break;
    case "MouseWheelUp":
      parts.push(
        `<rect x="4" y="2.7" width="1.8" height="3.4" rx="0.9" fill="${color}" />`,
        `<line x1="11.7" y1="4.6" x2="11.7" y2="13.4" stroke="${color}" stroke-width="1.6" stroke-linecap="round" />`,
        `<path d="M11.7 1.8 L9.5 5.6 H13.9 Z" fill="${color}" />`,
      );
      break;
    case "MouseWheelDown":
      parts.push(
        `<rect x="4" y="2.7" width="1.8" height="3.4" rx="0.9" fill="${color}" />`,
        `<line x1="11.7" y1="2.6" x2="11.7" y2="11.4" stroke="${color}" stroke-width="1.6" stroke-linecap="round" />`,
        `<path d="M11.7 14.2 L9.5 10.4 H13.9 Z" fill="${color}" />`,
      );
      break;
    case "MouseForward":
      parts.push(
        `<rect x="0.4" y="3" width="3.2" height="4.4" rx="1.4" fill="${color}" />`,
        `<rect x="1.6" y="8.6" width="1.8" height="3.6" rx="0.9" fill="${color}" opacity="0.28" />`,
      );
      break;
    case "MouseBack":
      parts.push(
        `<rect x="1.6" y="3.4" width="1.8" height="3.6" rx="0.9" fill="${color}" opacity="0.28" />`,
        `<rect x="0.4" y="8.2" width="3.2" height="4.4" rx="1.4" fill="${color}" />`,
      );
      break;
  }

  return `<g transform="translate(${x.toFixed(1)}, ${y.toFixed(1)}) scale(${scale.toFixed(4)})">${parts.join("")}</g>`;
}
