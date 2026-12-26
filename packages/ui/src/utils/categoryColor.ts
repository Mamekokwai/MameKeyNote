import {
  allocateCategorySlots,
  findCategoryPaletteSlotByHex,
  hashCategoryName,
  isValidHexColor,
  normalizeHexColor,
  resolveBindingCategorySurface,
} from "@mamekeynote/core";
import {
  ANCHORED_CATEGORY_SLOTS,
  CATEGORY_COLOR_SWATCHES,
  CATEGORY_PALETTE_12,
  CATEGORY_SLOT_COUNT,
} from "./categoryPalette.js";

export { allocateCategorySlots, CATEGORY_COLOR_SWATCHES };

export interface CategoryColorVars {
  readonly bgVar: string;
  readonly fgVar: string;
  readonly borderVar?: string;
  readonly slot: number;
  readonly customHex?: string;
  /** 是否为用户在 categoryColors 中显式指定（含 12 档预设与任意自定义色） */
  readonly isExplicit?: boolean;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.slice(1);
  return [
    Number.parseInt(clean.slice(0, 2), 16),
    Number.parseInt(clean.slice(2, 4), 16),
    Number.parseInt(clean.slice(4, 6), 16),
  ];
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
    const surface = resolveBindingCategorySurface(trimmed, themeVariant, {
      categoryColors,
    });
    const [r, g, b] = hexToRgb(hex);
    if (themeVariant === "dark") {
      return {
        bgVar: `rgba(${r}, ${g}, ${b}, 0.28)`,
        fgVar: surface?.textFg ?? hex,
        borderVar: surface?.border,
        slot: -2,
        customHex: hex,
        isExplicit: true,
      };
    }
    return {
      bgVar: `rgba(${r}, ${g}, ${b}, 0.14)`,
      fgVar: surface?.textFg ?? hex,
      borderVar: surface?.border,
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
