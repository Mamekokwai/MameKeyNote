import type { CSSProperties } from "react";
import type { StoreCategory } from "@mamekeynote/core";
import { STORE_APP_ICON_PATHS } from "../utils/storeAppIcons.js";

const CATEGORY_COLOR_SLOT: Readonly<Record<StoreCategory, number>> = {
  video: 4,
  design: 2,
  "3d-cad": 1,
  dev: 0,
  notes: 5,
  office: 3,
  audio: 10,
  other: 7,
};

const APP_MONOGRAMS: Readonly<Record<string, string>> = {
  "substance-3d-painter": "Sp",
  zbrush: "ZB",
  "ableton-live": "AL",
  "adobe-audition": "Au",
  "fl-studio": "FL",
  musescore: "MS",
  "pro-tools": "PT",
  reaper: "RP",
  "studio-one": "S1",
  "affinity-designer": "AD",
  "affinity-photo": "AP",
  "affinity-publisher": "AF",
  canva: "Cv",
  "capture-one": "C1",
  "clip-studio-paint": "CS",
  illustrator: "Ai",
  indesign: "Id",
  "lightroom-classic": "Lr",
  photoshop: "Ps",
  "visual-studio": "VS",
  vscode: "VS",
  "windows-terminal": ">_",
  "feishu-docs": "飞",
  onenote: "N",
  xmind: "XM",
  yuque: "语",
  excel: "Xl",
  keynote: "Kn",
  numbers: "Nb",
  powerpoint: "Pp",
  word: "W",
  "wps-office": "W",
  slack: "Sl",
  "windows-11": "W11",
  "after-effects": "Ae",
  capcut: "CC",
  nuke: "Nk",
  potplayer: "PP",
  "premiere-pro-2022": "Pr",
};

function deriveFallbackMonogram(id: string, name: string): string {
  const mapped = APP_MONOGRAMS[id];
  if (mapped) return mapped;
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return `${words[0]![0] ?? ""}${words[1]![0] ?? ""}`.toUpperCase();
  }
  return name.trim().slice(0, 2).toUpperCase() || "?";
}

export interface StoreAppIconProps {
  readonly id: string;
  readonly name: string;
  readonly category: StoreCategory;
  /** sm: 28px (列表/分栏左栏), md: 36px (卡片), lg: 40px (预览头部) */
  readonly size?: "sm" | "md" | "lg";
}

/**
 * 统一尺寸圆角方块软件图标：
 * 分类淡底 + 深色图标，随浅色/深色主题自动切换，字母头像与品牌矢量图标保持一致视觉重量。
 */
export function StoreAppIcon({
  id,
  name,
  category,
  size = "md",
}: StoreAppIconProps) {
  const slot = CATEGORY_COLOR_SLOT[category] ?? 0;
  const svgPath = STORE_APP_ICON_PATHS[id];

  const dimPx = size === "lg" ? 40 : size === "md" ? 36 : 28;
  const radiusPx = size === "lg" ? 10 : size === "md" ? 9 : 7;
  const iconPx = size === "lg" ? 20 : size === "md" ? 18 : 15;
  const fontSizePx = size === "lg" ? 14 : size === "md" ? 12 : 11;

  const boxStyle: CSSProperties = {
    width: `${dimPx}px`,
    height: `${dimPx}px`,
    borderRadius: `${radiusPx}px`,
    backgroundColor: `var(--qp-cat-${slot}-bg)`,
    color: `var(--qp-cat-${slot}-fg)`,
    border: "1px solid var(--qp-border-subtle)",
    fontSize: `${fontSizePx}px`,
    lineHeight: 1,
  };

  return (
    <span
      aria-hidden="true"
      className="qp-store-app-icon inline-flex shrink-0 items-center justify-center font-bold tracking-tight select-none"
      style={boxStyle}
    >
      {svgPath ? (
        <svg
          width={iconPx}
          height={iconPx}
          viewBox="0 0 24 24"
          fill="currentColor"
          focusable="false"
        >
          <path d={svgPath} />
        </svg>
      ) : (
        <span>{deriveFallbackMonogram(id, name)}</span>
      )}
    </span>
  );
}
