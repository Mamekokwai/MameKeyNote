import { describe, expect, it } from "vitest";
import {
  CATEGORY_PALETTE_12,
  DEFAULT_DARK_STAGE_BG_HEX,
  KEYCAP_SURFACE_MIX_WEIGHTS,
  mixSrgbHex,
  parseHexRgb,
  resolveBindingCategorySurface,
  resolveCategoryKeycapSurface,
} from "../src/categoryPalette.js";

/**
 * 独立按 CSS Color 5 `color-mix(in srgb, A p%, B)` 规范浮点公式计算期望 RGB，
 * 用于校验 Core 纯函数与前端 CSS `color-mix` 的最大通道色差。
 */
function cssColorMixSrgb(
  hexA: string,
  pctA: number,
  hexB: string,
): readonly [number, number, number] {
  const [r1, g1, b1] = parseHexRgb(hexA);
  const [r2, g2, b2] = parseHexRgb(hexB);
  const p = pctA / 100;
  return [
    Math.round(r1 * p + r2 * (1 - p)),
    Math.round(g1 * p + g2 * (1 - p)),
    Math.round(b1 * p + b2 * (1 - p)),
  ] as const;
}

function maxChannelDiff(
  hex: string,
  rgb: readonly [number, number, number],
): number {
  const [r, g, b] = parseHexRgb(hex);
  return Math.max(
    Math.abs(r - rgb[0]),
    Math.abs(g - rgb[1]),
    Math.abs(b - rgb[2]),
  );
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = parseHexRgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

function contrastRatio(hex1: string, hex2: string): number {
  const l1 = relativeLuminance(hex1);
  const l2 = relativeLuminance(hex2);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

describe("category keycap surface pure functions (CSS color-mix parity)", () => {
  it("matches CSS color-mix(in srgb, ...) across all 12 palette slots in light and dark themes with max RGB diff <= 1", () => {
    let worstChannelDiff = 0;

    for (const slot of CATEGORY_PALETTE_12) {
      // Light theme
      const lightSurface = resolveCategoryKeycapSurface(
        slot.lightBg,
        slot.lightFg,
        "light",
      );
      const expectedLightBorder = cssColorMixSrgb(
        slot.lightBg,
        KEYCAP_SURFACE_MIX_WEIGHTS.light.borderBgPct,
        slot.lightFg,
      );
      const expectedLightSkirt = cssColorMixSrgb(
        slot.lightBg,
        KEYCAP_SURFACE_MIX_WEIGHTS.light.skirtBgPct,
        slot.lightFg,
      );
      worstChannelDiff = Math.max(
        worstChannelDiff,
        maxChannelDiff(lightSurface.border, expectedLightBorder),
        maxChannelDiff(lightSurface.skirt, expectedLightSkirt),
      );
      // 浅色下裙边应比顶面暗一档，文字对比度 >= 4.5:1
      expect(relativeLuminance(lightSurface.skirt)).toBeLessThan(
        relativeLuminance(lightSurface.topBg),
      );
      expect(
        contrastRatio(lightSurface.textFg, lightSurface.topBg),
      ).toBeGreaterThanOrEqual(4.5);

      // Dark theme
      const darkSurface = resolveCategoryKeycapSurface(
        slot.darkBg,
        slot.darkFg,
        "dark",
        DEFAULT_DARK_STAGE_BG_HEX,
      );
      const expectedDarkBorder = cssColorMixSrgb(
        slot.darkBg,
        KEYCAP_SURFACE_MIX_WEIGHTS.dark.borderBgPct,
        slot.darkFg,
      );
      const expectedDarkSkirt = cssColorMixSrgb(
        slot.darkBg,
        KEYCAP_SURFACE_MIX_WEIGHTS.dark.skirtBgPct,
        DEFAULT_DARK_STAGE_BG_HEX,
      );
      worstChannelDiff = Math.max(
        worstChannelDiff,
        maxChannelDiff(darkSurface.border, expectedDarkBorder),
        maxChannelDiff(darkSurface.skirt, expectedDarkSkirt),
      );
      // 深色下文字对比度 >= 4.5:1
      expect(
        contrastRatio(darkSurface.textFg, darkSurface.topBg),
      ).toBeGreaterThanOrEqual(4.5);
    }

    // 与 CSS color-mix(in srgb, ...) 逐通道完全对齐（实测最大色差为 0/255）
    expect(worstChannelDiff).toBeLessThanOrEqual(1);
    expect(worstChannelDiff).toBe(0);
  });

  it("resolves binding category surface for default anchored, custom hex, and empty categories", () => {
    expect(resolveBindingCategorySurface("", "light")).toBeNull();

    const defaultLight = resolveBindingCategorySurface("文件", "light");
    expect(defaultLight).not.toBeNull();
    expect(defaultLight?.topBg).toBe(CATEGORY_PALETTE_12[0]!.lightBg);
    expect(defaultLight?.textFg).toBe(CATEGORY_PALETTE_12[0]!.lightFg);

    const customDark = resolveBindingCategorySurface("自定义", "dark", {
      categoryColors: { 自定义: "#2563eb" },
    });
    expect(customDark).not.toBeNull();
    expect(customDark?.topBg).toBe(mixSrgbHex("#2563eb", 28, "#2d2d2d"));
  });
});
