import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  allocateCategorySlots as coreAllocateCategorySlots,
  findCategoryPaletteSlotByHex,
  resolveBindingCategorySurface,
} from "@mamekeynote/core";
import { CATEGORY_PALETTE_12 } from "../src/utils/categoryPalette.js";
import {
  allocateCategorySlots,
  getCategoryColorVars,
} from "../src/utils/categoryColor.js";

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  return [0, 2, 4].map((i) => Number.parseInt(h.slice(i, i + 2), 16)) as [
    number,
    number,
    number,
  ];
}

function srgbToLinear(c: number | undefined): number {
  const s = (c ?? 0) / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

function contrastRatio(hex1: string, hex2: string): number {
  const [r1 = 0, g1 = 0, b1 = 0] = hexToRgb(hex1).map((c) => srgbToLinear(c));
  const [r2 = 0, g2 = 0, b2 = 0] = hexToRgb(hex2).map((c) => srgbToLinear(c));
  const l1 = 0.2126 * r1 + 0.7152 * g1 + 0.0722 * b1;
  const l2 = 0.2126 * r2 + 0.7152 * g2 + 0.0722 * b2;
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function rgbToLab(hex: string): [number, number, number] {
  const [r = 0, g = 0, b = 0] = hexToRgb(hex).map((c) => srgbToLinear(c));
  const x = (r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047;
  const y = r * 0.2127 + g * 0.7152 + b * 0.0722;
  const z = (r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883;
  const f = (t: number) => (t > 0.008856 ? t ** (1 / 3) : 7.787 * t + 16 / 116);
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
}

function ciede2000(hex1: string, hex2: string): number {
  const [L1, a1, b1] = rgbToLab(hex1);
  const [L2, a2, b2] = rgbToLab(hex2);
  const rad = (d: number) => (d * Math.PI) / 180;
  const deg = (r: number) => (r * 180) / Math.PI;
  const C1 = Math.hypot(a1, b1);
  const C2 = Math.hypot(a2, b2);
  const Cb = (C1 + C2) / 2;
  const G = 0.5 * (1 - Math.sqrt(Cb ** 7 / (Cb ** 7 + 25 ** 7)));
  const a1p = (1 + G) * a1;
  const a2p = (1 + G) * a2;
  const C1p = Math.hypot(a1p, b1);
  const C2p = Math.hypot(a2p, b2);
  const h1p = C1p ? (deg(Math.atan2(b1, a1p)) + 360) % 360 : 0;
  const h2p = C2p ? (deg(Math.atan2(b2, a2p)) + 360) % 360 : 0;
  const dLp = L2 - L1;
  const dCp = C2p - C1p;
  let dhp = 0;
  if (C1p * C2p) {
    const d = h2p - h1p;
    dhp = Math.abs(d) <= 180 ? d : d > 180 ? d - 360 : d + 360;
  }
  const dHp = 2 * Math.sqrt(C1p * C2p) * Math.sin(rad(dhp / 2));
  const Lb = (L1 + L2) / 2;
  const Cbp = (C1p + C2p) / 2;
  const hp =
    C1p * C2p && Math.abs(h1p - h2p) > 180
      ? ((h1p + h2p + 360) / 2) % 360
      : (h1p + h2p) / 2;
  const T =
    1 -
    0.17 * Math.cos(rad(hp - 30)) +
    0.24 * Math.cos(rad(2 * hp)) +
    0.32 * Math.cos(rad(3 * hp + 6)) -
    0.2 * Math.cos(rad(4 * hp - 63));
  const RC = 2 * Math.sqrt(Cbp ** 7 / (Cbp ** 7 + 25 ** 7));
  const dl = Lb - 50;
  const SL = 1 + (0.015 * dl * dl) / Math.sqrt(20 + dl * dl);
  const SC = 1 + 0.045 * Cbp;
  const SH = 1 + 0.015 * Cbp * T;
  const RT = -Math.sin(rad(2 * 30 * Math.exp(-(((hp - 275) / 25) ** 2)))) * RC;
  return Math.sqrt(
    (dLp / SL) ** 2 +
      (dCp / SC) ** 2 +
      (dHp / SH) ** 2 +
      RT * (dCp / SC) * (dHp / SH),
  );
}

describe("CATEGORY_PALETTE_12 & allocateCategorySlots", () => {
  it("meets WCAG contrast thresholds for all 12 slots in light and dark modes", () => {
    expect(CATEGORY_PALETTE_12).toHaveLength(12);
    for (const slot of CATEGORY_PALETTE_12) {
      expect(contrastRatio(slot.lightFg, slot.lightBg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(slot.lightFg, "#ffffff")).toBeGreaterThanOrEqual(3.0);
      expect(contrastRatio(slot.darkFg, slot.darkBg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(slot.darkFg, "#1b1e24")).toBeGreaterThanOrEqual(3.0);
    }
  });

  it("ensures all 5 store apps meet intra-app CIEDE2000 >= 10 in light and dark modes", () => {
    const apps: Record<string, readonly string[]> = {
      Blender: ["文件", "编辑", "视图", "变换", "建模", "物体", "选择", "动画"],
      Photoshop: ["文件", "编辑", "视图", "工具", "选区", "图层", "调色"],
      VSCode: ["文件", "编辑", "视图", "重构", "调试", "导航", "搜索", "终端"],
      Obsidian: ["文件", "编辑", "视图", "导航", "搜索", "标签页"],
      "Premiere Pro": [
        "文件",
        "编辑",
        "视图",
        "工具",
        "播放",
        "标记",
        "时间轴",
        "剪辑",
        "效果",
        "项目面板",
      ],
    };

    for (const [appName, cats] of Object.entries(apps)) {
      const slots = allocateCategorySlots(cats, appName);
      expect(Object.keys(slots)).toHaveLength(cats.length);
      for (let i = 0; i < cats.length; i += 1) {
        for (let j = i + 1; j < cats.length; j += 1) {
          const a = CATEGORY_PALETTE_12[slots[cats[i]!]!]!;
          const b = CATEGORY_PALETTE_12[slots[cats[j]!]!]!;
          expect(ciede2000(a.lightFg, b.lightFg)).toBeGreaterThanOrEqual(10);
          expect(ciede2000(a.darkFg, b.darkFg)).toBeGreaterThanOrEqual(10);
        }
      }
    }
  });

  it("is deterministic across repeated calls and never overrides custom categoryColors", () => {
    const cats = ["视图", "文件", "编辑", "调试"];
    const first = allocateCategorySlots(cats, "VSCode");
    const second = allocateCategorySlots(["调试", "编辑", "文件", "视图"], "VSCode");
    expect(second).toEqual(first);

    const custom = { 文件: "#112233" };
    const lightCustom = getCategoryColorVars("文件", custom, "light");
    const darkCustom = getCategoryColorVars("文件", custom, "dark");
    expect(lightCustom.customHex).toBe("#112233");
    expect(darkCustom.customHex).toBe("#112233");
    expect(lightCustom.fgVar).toBe("#112233");
    expect(getCategoryColorVars("文件", undefined, "light").bgVar).toBe(
      "var(--qp-cat-0-bg)",
    );

    // 选中内置 12 档色板预设（如槽位 6 琥珀黄）时，UI 与 SVG 均应直接复用该槽位高对比语义色而非 rgba 降级
    const slot6 = CATEGORY_PALETTE_12[6]!;
    expect(findCategoryPaletteSlotByHex(slot6.lightFg)).toBe(6);
    expect(findCategoryPaletteSlotByHex(slot6.darkFg)).toBe(6);
    const presetVars = getCategoryColorVars("时间轴", { 时间轴: slot6.lightFg }, "light");
    expect(presetVars.slot).toBe(6);
    expect(presetVars.bgVar).toBe("var(--qp-cat-6-bg)");
    expect(presetVars.fgVar).toBe("var(--qp-cat-6-fg)");
    expect(presetVars.customHex).toBeUndefined();

    const presetSvgLight = resolveBindingCategorySurface("时间轴", "light", {
      categoryColors: { 时间轴: slot6.lightFg },
    });
    expect(presetSvgLight?.topBg).toBe(slot6.lightBg.toLowerCase());
    expect(presetSvgLight?.textFg).toBe(slot6.lightFg.toLowerCase());
    const presetSvgDark = resolveBindingCategorySurface("时间轴", "dark", {
      categoryColors: { 时间轴: slot6.lightFg },
    });
    expect(presetSvgDark?.topBg).toBe(slot6.darkBg.toLowerCase());
    expect(presetSvgDark?.textFg).toBe(slot6.darkFg.toLowerCase());
  });

  it("matches tokens.css --qp-cat-0..11 slot-by-slot", () => {
    const tokensPath = path.resolve(
      process.cwd(),
      "packages/ui/src/styles/tokens.css",
    );
    const css = fs.readFileSync(tokensPath, "utf8");
    const lightMatch = css.match(
      /\/\* category-palette-light:start \*\/([\s\S]*?)\/\* category-palette-light:end \*\//,
    );
    const darkMatch = css.match(
      /\/\* category-palette-dark:start \*\/([\s\S]*?)\/\* category-palette-dark:end \*\//,
    );
    expect(lightMatch).not.toBeNull();
    expect(darkMatch).not.toBeNull();

    const parseBlock = (block: string) => {
      const map = new Map<string, string>();
      for (const m of block.matchAll(/(--qp-cat-\d+-(?:bg|fg)):\s*(#[0-9a-fA-F]{6});/g)) {
        map.set(m[1]!, m[2]!.toLowerCase());
      }
      return map;
    };
    const lightMap = parseBlock(lightMatch![1]!);
    const darkMap = parseBlock(darkMatch![1]!);

    for (const slot of CATEGORY_PALETTE_12) {
      expect(lightMap.get(`--qp-cat-${slot.index}-bg`)).toBe(
        slot.lightBg.toLowerCase(),
      );
      expect(lightMap.get(`--qp-cat-${slot.index}-fg`)).toBe(
        slot.lightFg.toLowerCase(),
      );
      expect(darkMap.get(`--qp-cat-${slot.index}-bg`)).toBe(
        slot.darkBg.toLowerCase(),
      );
      expect(darkMap.get(`--qp-cat-${slot.index}-fg`)).toBe(
        slot.darkFg.toLowerCase(),
      );
    }
  });

  it("shares a single allocateCategorySlots implementation with core and keeps UI/SVG slots aligned across 13 categories", () => {
    expect(allocateCategorySlots).toBe(coreAllocateCategorySlots);

    const thirteenCats = Array.from({ length: 13 }, (_, i) => `分类_${i + 1}`);
    const slots = allocateCategorySlots(thirteenCats, "DemoApp");
    expect(Object.keys(slots)).toHaveLength(13);

    for (const cat of thirteenCats) {
      const slot = slots[cat]!;
      expect(slot).toBeGreaterThanOrEqual(0);
      expect(slot).toBeLessThan(12);

      const uiVars = getCategoryColorVars(cat, undefined, "light", slot);
      expect(uiVars.slot).toBe(slot);
      expect(uiVars.bgVar).toBe(`var(--qp-cat-${slot}-bg)`);

      const svgSurface = resolveBindingCategorySurface(cat, "light", {
        slotOverride: slot,
      });
      const expectedPalette = CATEGORY_PALETTE_12[slot]!;
      expect(svgSurface?.topBg).toBe(expectedPalette.lightBg.toLowerCase());
      expect(svgSurface?.textFg).toBe(expectedPalette.lightFg.toLowerCase());
    }
  });
});
