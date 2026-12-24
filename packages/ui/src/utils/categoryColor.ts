import {
  findCategoryPaletteSlotByHex,
  isValidHexColor,
  normalizeHexColor,
} from "@mamekeynote/core";
import {
  ANCHORED_CATEGORY_SLOTS,
  APP_CATEGORY_SLOT_OVERRIDES,
  CATEGORY_COLOR_SWATCHES,
  CATEGORY_PALETTE_12,
  CATEGORY_SLOT_COUNT,
} from "./categoryPalette.js";

export { CATEGORY_COLOR_SWATCHES };

export interface CategoryColorVars {
  readonly bgVar: string;
  readonly fgVar: string;
  readonly slot: number;
  readonly customHex?: string;
  /** 是否为用户在 categoryColors 中显式指定（含 12 档预设与任意自定义色） */
  readonly isExplicit?: boolean;
}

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

/**
 * 为同一软件内的分类集合分配可复现的槽位（0..11）：
 * 1. 按分类 key 稳定排序；
 * 2. 优先读取单软件确定性互换覆盖（APP_CATEGORY_SLOT_OVERRIDES），其次固定锚定槽位（ANCHORED_CATEGORY_SLOTS），最后 FNV-1a 哈希；
 * 3. 分类数 <= 12 时槽位被占用则顺延到下一个空槽；超过 12 时允许复用。
 */
export function allocateCategorySlots(
  categories: readonly string[],
  appName?: string,
): Record<string, number> {
  const normalizedApp = (appName ?? "").trim().toLowerCase();
  const appOverrides =
    APP_CATEGORY_SLOT_OVERRIDES[normalizedApp] ??
    (normalizedApp.includes("premiere")
      ? APP_CATEGORY_SLOT_OVERRIDES["premiere"]
      : undefined);

  const uniqueKeys = Array.from(
    new Set(categories.map((c) => c.trim()).filter((c) => c.length > 0)),
  ).sort((a, b) => a.localeCompare(b, "zh-Hans-CN"));

  const used = new Set<number>();
  const result: Record<string, number> = {};

  for (const key of uniqueKeys) {
    let slot =
      appOverrides?.[key] ??
      ANCHORED_CATEGORY_SLOTS[key] ??
      hashCategoryName(key);
    slot = ((slot % CATEGORY_SLOT_COUNT) + CATEGORY_SLOT_COUNT) % CATEGORY_SLOT_COUNT;

    if (uniqueKeys.length <= CATEGORY_SLOT_COUNT) {
      let guard = 0;
      while (used.has(slot) && guard < CATEGORY_SLOT_COUNT) {
        slot = (slot + 1) % CATEGORY_SLOT_COUNT;
        guard += 1;
      }
    }
    used.add(slot);
    result[key] = slot;
  }

  return result;
}

/**
 * 返回分类对应的语义 CSS 变量（--qp-cat-N-bg / --qp-cat-N-fg），
 * 若用户设置了自定义 categoryColors，则仍保留自定义色值（不覆盖）。
 */
export function getCategoryColorVars(
  category: string,
  categoryColors?: Readonly<Record<string, string>>,
  themeVariant: "light" | "dark" = "light",
  slotOverride?: number,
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
    const matchedSlot = findCategoryPaletteSlotByHex(hex);
    if (matchedSlot >= 0) {
      return {
        bgVar: `var(--qp-cat-${matchedSlot}-bg)`,
        fgVar: `var(--qp-cat-${matchedSlot}-fg)`,
        slot: matchedSlot,
        isExplicit: true,
      };
    }
    const [r, g, b] = hexToRgb(hex);
    if (themeVariant === "dark") {
      return {
        bgVar: `rgba(${r}, ${g}, ${b}, 0.28)`,
        fgVar: lightenForDarkMode(hex),
        slot: -2,
        customHex: hex,
        isExplicit: true,
      };
    }
    return {
      bgVar: `rgba(${r}, ${g}, ${b}, 0.14)`,
      fgVar: hex,
      slot: -2,
      customHex: hex,
      isExplicit: true,
    };
  }

  const slot =
    typeof slotOverride === "number" &&
    slotOverride >= 0 &&
    slotOverride < CATEGORY_SLOT_COUNT
      ? slotOverride
      : (ANCHORED_CATEGORY_SLOTS[trimmed] ?? hashCategoryName(trimmed));

  return {
    bgVar: `var(--qp-cat-${slot}-bg)`,
    fgVar: `var(--qp-cat-${slot}-fg)`,
    slot,
  };
}

export function getCategoryPaletteHex(
  slot: number,
  themeVariant: "light" | "dark" = "light",
): { readonly bg: string; readonly fg: string } {
  const paletteSlot = CATEGORY_PALETTE_12[slot] ?? CATEGORY_PALETTE_12[0]!;
  return themeVariant === "dark"
    ? { bg: paletteSlot.darkBg, fg: paletteSlot.darkFg }
    : { bg: paletteSlot.lightBg, fg: paletteSlot.lightFg };
}
