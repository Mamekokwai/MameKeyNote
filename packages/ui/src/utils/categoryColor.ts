import { isValidHexColor, normalizeHexColor } from "@mamekeynote/core";

const CATEGORY_SLOT_COUNT = 6;

/** 精选高可读分类色板（适用于深浅双模式与纯净导图） */
export const CATEGORY_COLOR_SWATCHES: readonly string[] = [
  "#2f5fa7",
  "#0f766e",
  "#15803d",
  "#b45309",
  "#be123c",
  "#7c3aed",
  "#0369a1",
  "#c2410c",
  "#4338ca",
  "#475569",
];

export interface CategoryColorVars {
  readonly bgVar: string;
  readonly fgVar: string;
  readonly slot: number;
  readonly customHex?: string;
}

/**
 * 按分类名稳定分配 6 组 Quiet Pro 语义分类色变量（--qp-cat-0..5）。
 * 常见中文分类优先锚定到与设计稿一致的色槽，其余自由填写分类通过 FNV-1a 哈希稳定映射。
 */
const ANCHORED_CATEGORIES: Record<string, number> = {
  文件: 0,
  编辑: 1,
  视图: 2,
  建模: 3,
  草图: 3,
  调试: 4,
  导航: 5,
  终端: 5,
};

function hashCategoryName(name: string): number {
  let hash = 2166136261;
  for (let i = 0; i < name.length; i += 1) {
    hash ^= name.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) % CATEGORY_SLOT_COUNT;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.slice(1);
  return [
    Number.parseInt(clean.slice(0, 2), 16),
    Number.parseInt(clean.slice(2, 4), 16),
    Number.parseInt(clean.slice(4, 6), 16),
  ];
}

function lightenForDarkMode(hex: string): string {
  const [r, g, b] = hexToRgb(hex);
  const mix = (c: number) => Math.round(c + (255 - c) * 0.42);
  const toHex = (n: number) => n.toString(16).padStart(2, "0");
  return `#${toHex(mix(r))}${toHex(mix(g))}${toHex(mix(b))}`;
}

export function getCategoryColorVars(
  category: string,
  categoryColors?: Readonly<Record<string, string>>,
  themeVariant: "light" | "dark" = "light",
): CategoryColorVars {
  const trimmed = category.trim();
  if (!trimmed) {
    return {
      bgVar: "var(--qp-accent-muted)",
      fgVar: "var(--qp-accent-default)",
      slot: -1,
    };
  }
  const rawCustom = categoryColors?.[trimmed];
  if (rawCustom && isValidHexColor(rawCustom)) {
    const hex = normalizeHexColor(rawCustom);
    const [r, g, b] = hexToRgb(hex);
    if (themeVariant === "dark") {
      return {
        bgVar: `rgba(${r}, ${g}, ${b}, 0.28)`,
        fgVar: lightenForDarkMode(hex),
        slot: -2,
        customHex: hex,
      };
    }
    return {
      bgVar: `rgba(${r}, ${g}, ${b}, 0.14)`,
      fgVar: hex,
      slot: -2,
      customHex: hex,
    };
  }
  const slot = ANCHORED_CATEGORIES[trimmed] ?? hashCategoryName(trimmed);
  return {
    bgVar: `var(--qp-cat-${slot}-bg)`,
    fgVar: `var(--qp-cat-${slot}-fg)`,
    slot,
  };
}
