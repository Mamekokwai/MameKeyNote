import { useEffect, useMemo, useState, type CSSProperties, type MouseEvent } from "react";
import type { StoreCategory } from "@mamekeynote/core";
import {
  buildOnlineIconCandidates,
  resolveBrandTileIcon,
  resolveBuiltinAppIconPath,
} from "../utils/storeAppIcons.js";

export type StoreAppIconStyle =
  | "tinted"
  | "circle"
  | "keycap"
  | "ring"
  | "bare";

export const STORE_APP_ICON_STYLES: readonly StoreAppIconStyle[] = [
  "tinted",
  "circle",
  "keycap",
  "ring",
  "bare",
];

const STORE_ICON_STYLE_KEY = "mamekeynote.store.icon-style.v1";

export function loadStoreAppIconStyle(): StoreAppIconStyle {
  if (typeof localStorage === "undefined") return "tinted";
  try {
    const raw = localStorage.getItem(STORE_ICON_STYLE_KEY);
    if (
      raw === "tinted" ||
      raw === "circle" ||
      raw === "keycap" ||
      raw === "ring" ||
      raw === "bare"
    ) {
      return raw;
    }
  } catch {
    // ignore storage errors
  }
  return "tinted";
}

export function saveStoreAppIconStyle(style: StoreAppIconStyle): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(STORE_ICON_STYLE_KEY, style);
  } catch {
    // ignore storage errors
  }
}

export function nextStoreAppIconStyle(
  current: StoreAppIconStyle,
): StoreAppIconStyle {
  const idx = STORE_APP_ICON_STYLES.indexOf(current);
  return STORE_APP_ICON_STYLES[(idx + 1) % STORE_APP_ICON_STYLES.length]!;
}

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

const CJK_CHAR_RE = /[\u3400-\u9fff\uf900-\ufaff\u3040-\u30ff\uac00-\ud7af]/;

function deriveFallbackMonogram(id: string, name: string): string {
  const mapped = APP_MONOGRAMS[id];
  if (mapped) return mapped;
  const trimmed = name.trim();
  if (!trimmed) return "?";
  // 中文等全角宽字符在 18px~28px 小方块中放 2 个字容易换行穿模，仅取首字
  const firstChar = Array.from(trimmed)[0] ?? "?";
  if (CJK_CHAR_RE.test(firstChar)) {
    return firstChar;
  }
  const words = trimmed.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return `${words[0]![0] ?? ""}${words[1]![0] ?? ""}`.toUpperCase();
  }
  return trimmed.slice(0, 2).toUpperCase() || "?";
}

function resolveVisualStyle(
  slot: number,
  iconStyle: StoreAppIconStyle,
  radiusPx: number,
): CSSProperties {
  const squareRadius = `${radiusPx}px`;
  switch (iconStyle) {
    case "circle":
      return {
        borderRadius: "9999px",
        backgroundColor: `var(--qp-cat-${slot}-fg)`,
        color: "var(--qp-bg-panel)",
        border: "1px solid transparent",
      };
    case "keycap":
      return {
        borderRadius: squareRadius,
        backgroundColor: "var(--qp-bg-control)",
        color: `var(--qp-cat-${slot}-fg)`,
        border: "1px solid var(--qp-border-strong)",
        boxShadow:
          "inset 0 -3px 0 var(--qp-border-default), 0 1px 0 var(--qp-border-subtle)",
        paddingBottom: "2px",
      };
    case "ring":
      return {
        borderRadius: "9999px",
        backgroundColor: "transparent",
        color: `var(--qp-cat-${slot}-fg)`,
        border: `1.5px solid var(--qp-cat-${slot}-fg)`,
        boxShadow: `inset 0 0 0 2px var(--qp-bg-panel), inset 0 0 0 3px var(--qp-cat-${slot}-bg)`,
      };
    case "bare":
      return {
        borderRadius: squareRadius,
        backgroundColor: "transparent",
        color: `var(--qp-cat-${slot}-fg)`,
        border: "1px solid transparent",
      };
    case "tinted":
    default:
      return {
        borderRadius: squareRadius,
        backgroundColor: `var(--qp-cat-${slot}-bg)`,
        color: `var(--qp-cat-${slot}-fg)`,
        border: "1px solid var(--qp-border-subtle)",
      };
  }
}

export interface StoreAppIconProps {
  readonly id: string;
  readonly name: string;
  readonly category: StoreCategory;
  /** 可选：官网地址，用于非 Obsidian 端在线 Favicon 回退 */
  readonly homepage?: string;
  /** 可选：是否允许在线多源回退（默认关闭，仅桌面/Web 显式开启以保持 Obsidian 零外链） */
  readonly allowOnlineFallback?: boolean;
  /** sm: 28px (列表/分栏左栏), md: 36px (卡片), lg: 40px (预览头部) */
  readonly size?: "sm" | "md" | "lg";
  readonly iconStyle?: StoreAppIconStyle;
  readonly onCycleStyle?: () => void;
  readonly cycleTooltip?: string;
}

/**
 * 统一尺寸软件图标（28px / 36px / 40px 固定占位不改变大小）：
 * 支持点击循环切换 5 种风格（柔和方 / 实心圆 / 机械键帽 / 双环线框 / 纯裸标），随主题自动适配。
 */
export function StoreAppIcon({
  id,
  name,
  category,
  homepage,
  allowOnlineFallback = false,
  size = "md",
  iconStyle = "tinted",
  onCycleStyle,
  cycleTooltip,
}: StoreAppIconProps) {
  const slot = CATEGORY_COLOR_SLOT[category] ?? 0;
  const brandTile = resolveBrandTileIcon(id, name);
  const svgPath = brandTile ? undefined : resolveBuiltinAppIconPath(id, name);
  const onlineCandidates = useMemo(
    () =>
      !brandTile && !svgPath && allowOnlineFallback
        ? buildOnlineIconCandidates(id, name, homepage)
        : [],
    [allowOnlineFallback, brandTile, homepage, id, name, svgPath],
  );
  const [onlineIdx, setOnlineIdx] = useState(0);
  useEffect(() => {
    setOnlineIdx(0);
  }, [id, name, homepage]);
  const onlineUrl = onlineCandidates[onlineIdx];

  const dimPx = size === "lg" ? 40 : size === "md" ? 36 : 28;
  const radiusPx = size === "lg" ? 10 : size === "md" ? 9 : 7;
  const bareBoost = iconStyle === "bare" ? 3 : 0;
  const iconPx = (size === "lg" ? 20 : size === "md" ? 18 : 15) + bareBoost;
  const fontSizePx =
    (size === "lg" ? 14 : size === "md" ? 12 : 11) +
    (iconStyle === "bare" ? 1 : 0);

  const boxStyle: CSSProperties = {
    width: `${dimPx}px`,
    height: `${dimPx}px`,
    fontSize: `${fontSizePx}px`,
    lineHeight: 1,
    overflow: "hidden",
    whiteSpace: "nowrap",
    ...resolveVisualStyle(slot, iconStyle, radiusPx),
  };

  const content = brandTile ? (
    <svg
      width={iconPx + 4}
      height={iconPx + 4}
      viewBox="0 0 24 24"
      focusable="false"
      aria-hidden="true"
    >
      <rect
        x="1"
        y="1"
        width="22"
        height="22"
        rx="5"
        fill={brandTile.bg}
        stroke={brandTile.border}
        strokeWidth="1.5"
      />
      <text
        x="12"
        y="12.5"
        textAnchor="middle"
        dominantBaseline="central"
        fill={brandTile.fg}
        fontSize={brandTile.code.length >= 3 ? "8.5" : "11"}
        fontWeight="700"
        fontFamily="system-ui, -apple-system, sans-serif"
      >
        {brandTile.code}
      </text>
    </svg>
  ) : svgPath ? (
    <svg
      width={iconPx}
      height={iconPx}
      viewBox="0 0 24 24"
      fill="currentColor"
      focusable="false"
    >
      <path d={svgPath} />
    </svg>
  ) : onlineUrl ? (
    <img
      src={onlineUrl}
      alt=""
      width={iconPx}
      height={iconPx}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setOnlineIdx((prev) => prev + 1)}
      style={{ width: `${iconPx}px`, height: `${iconPx}px`, objectFit: "contain" }}
    />
  ) : (
    <span className="truncate">{deriveFallbackMonogram(id, name)}</span>
  );

  if (onCycleStyle) {
    const handleClick = (e: MouseEvent<HTMLSpanElement>) => {
      e.preventDefault();
      e.stopPropagation();
      onCycleStyle();
    };
    return (
      <span
        role="button"
        tabIndex={0}
        title={cycleTooltip}
        aria-label={cycleTooltip}
        data-icon-style={iconStyle}
        onClick={handleClick}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            e.stopPropagation();
            onCycleStyle();
          }
        }}
        className="qp-store-app-icon inline-flex shrink-0 cursor-pointer items-center justify-center font-bold tracking-tight transition-all select-none"
        style={boxStyle}
      >
        {content}
      </span>
    );
  }

  return (
    <span
      aria-hidden="true"
      data-icon-style={iconStyle}
      className="qp-store-app-icon inline-flex shrink-0 items-center justify-center font-bold tracking-tight transition-all select-none"
      style={boxStyle}
    >
      {content}
    </span>
  );
}
