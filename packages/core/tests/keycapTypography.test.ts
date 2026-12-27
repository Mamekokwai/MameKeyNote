import { describe, expect, it } from "vitest";
import {
  computeKeycapTypography,
  createKeyboardTypographyPolicy,
  estimateTextVisualWidthUnits,
  fitKeycapActionText,
} from "../src/keycapTypography.js";
import { renderKeymapSvg } from "../src/exportSvg.js";
import { DEFAULT_KEYCAP_GRID_CONFIG } from "../src/keycapGrid.js";
import type { Keymap } from "../src/types.js";

describe("keycapTypography (per-keycap adaptive sizing)", () => {
  const defaultPolicy = createKeyboardTypographyPolicy({
    baseKeyFontSize: 14,
    baseActionFontSize: 13,
    baseListFontSize: 12,
    adaptive: true,
    minKeyFontSize: 7,
    minActionFontSize: 7,
  });

  it("preserves base font size on wide keys like Space when room is abundant", () => {
    const spaceRes = computeKeycapTypography({
      keyWidthPx: 260,
      keyHeightPx: 54,
      label: "Space",
      actionLines: ["完成草图"],
      policy: defaultPolicy,
    });
    expect(spaceRes.keyFontSize).toBe(14);
    expect(spaceRes.actionFontSize).toBe(13);
  });

  it("shrinks narrow 1u keycap with 2-line Chinese text to avoid overlapping the key label", () => {
    const narrow1u = computeKeycapTypography({
      keyWidthPx: 42,
      keyHeightPx: 42,
      label: "Q",
      actionLines: ["快速", "蒙版"],
      policy: defaultPolicy,
    });
    // Vertical budget: label + 2px gap + 2 * action * 1.12 <= innerH (36px)
    expect(narrow1u.keyFontSize).toBeLessThan(14);
    expect(narrow1u.actionFontSize).toBeLessThan(13);
    const totalVertical =
      narrow1u.keyFontSize * 1.12 +
      2 +
      2 * narrow1u.actionFontSize * narrow1u.lineHeight;
    expect(totalVertical).toBeLessThanOrEqual(42 - 6 + 1);
  });

  it("shrinks only the crowded key while keeping sibling wide Ctrl key larger", () => {
    const crowdedKey = computeKeycapTypography({
      keyWidthPx: 34,
      keyHeightPx: 34,
      label: "PrtSc",
      actionLines: ["屏幕", "截图"],
      policy: defaultPolicy,
    });
    const wideCtrl = computeKeycapTypography({
      keyWidthPx: 52,
      keyHeightPx: 34,
      label: "Ctrl",
      actionLines: [],
      policy: defaultPolicy,
    });
    expect(wideCtrl.keyFontSize).toBeGreaterThan(crowdedKey.keyFontSize);
  });

  it("respects adaptive: false (original size mode) without shrinking", () => {
    const fixedPolicy = createKeyboardTypographyPolicy({
      baseKeyFontSize: 14,
      baseActionFontSize: 12,
      adaptive: false,
    });
    const res = computeKeycapTypography({
      keyWidthPx: 32,
      keyHeightPx: 32,
      label: "Tab",
      actionLines: ["显隐", "面板"],
      policy: fixedPolicy,
    });
    expect(res.keyFontSize).toBe(14);
    expect(res.actionFontSize).toBe(12);
  });

  it("estimates CJK wider than ASCII characters", () => {
    expect(estimateTextVisualWidthUnits("快速")).toBeGreaterThan(
      estimateTextVisualWidthUnits("ab"),
    );
  });
  it("wraps English 1u keycap phrases by word to max 2 lines and shrinks font before ellipsis (Mark Out / Track Fwd / Shuttle L)", () => {
    for (const phrase of ["Mark Out", "Track Fwd", "Shuttle L", "Shuttle R"]) {
      const res = fitKeycapActionText({
        initialLines: [phrase],
        initialTwoLine: false,
        maxWidthPx: 42,
        baseFontSizePx: 11,
        minFontSizePx: 8,
        fontFamily: "sans-serif",
      });
      expect(res.twoLine).toBe(true);
      expect(res.lines).toHaveLength(2);
      expect(res.truncated).toBe(false);
      expect(res.fontSizePx).toBeGreaterThanOrEqual(8);
      expect(res.fontSizePx).toBeLessThanOrEqual(11);
      expect(res.lines.join(" ")).toBe(phrase);
    }

    const tooLong = fitKeycapActionText({
      initialLines: ["Supercalifragilistic"],
      initialTwoLine: false,
      maxWidthPx: 40,
      baseFontSizePx: 11,
      minFontSizePx: 8,
      fontFamily: "sans-serif",
    });
    expect(tooLong.fontSizePx).toBe(8);
    expect(tooLong.truncated).toBe(true);
    expect(tooLong.lines[0]?.endsWith(".")).toBe(true);
  });

  it("keeps 4-char Chinese, existing 2-line Chinese, sparse wide keycap, and 2.25u/Space wide keycaps unchanged, and matches renderKeymapSvg output", () => {
    // 1) 中文四字（2+2）保持不变
    const zh4 = fitKeycapActionText({
      initialLines: ["启动", "调试"],
      initialTwoLine: true,
      maxWidthPx: 46,
      baseFontSizePx: 11,
      minFontSizePx: 8,
      fontFamily: "sans-serif",
    });
    expect(zh4).toEqual({ lines: ["启动", "调试"], twoLine: true, fontSizePx: 11, truncated: false });

    // 2) 已有两行中文保持不变
    const zh2 = fitKeycapActionText({
      initialLines: ["波纹", "前剪"],
      initialTwoLine: true,
      maxWidthPx: 46,
      baseFontSizePx: 11,
      minFontSizePx: 8,
      fontFamily: "sans-serif",
    });
    expect(zh2).toEqual({ lines: ["波纹", "前剪"], twoLine: true, fontSizePx: 11, truncated: false });

    // 3) 2.25u / Space 宽键帽与稀疏层宽键帽（宽度充裕）不折行、不缩字号
    const wideKey = fitKeycapActionText({
      initialLines: ["Play / Stop"],
      initialTwoLine: false,
      maxWidthPx: 114,
      baseFontSizePx: 11,
      minFontSizePx: 8,
      fontFamily: "sans-serif",
    });
    expect(wideKey).toEqual({ lines: ["Play / Stop"], twoLine: false, fontSizePx: 11, truncated: false });

    // 4) 7 个英文样例在 1u 键帽（UI 与 exportSvg 同逻辑）对照
    const km: Keymap = {
      version: 1,
      app: "Premiere",
      layout: "ansi-87",
      bindings: [
        { mods: [], code: "KeyO", action: "Mark Out", note: "", category: "编辑" },
        { mods: [], code: "KeyA", action: "Track Fw.", note: "", category: "编辑" },
        { mods: [], code: "KeyJ", action: "Shuttle L", note: "", category: "播放" },
        { mods: [], code: "KeyL", action: "Shuttle R", note: "", category: "播放" },
        { mods: [], code: "KeyI", action: "Go to In", note: "", category: "标记" },
        { mods: [], code: "KeyM", action: "Col / Merge", note: "", category: "物体" },
        { mods: [], code: "KeyS", action: "Supercalifragilistic", note: "", category: "测试" },
        { mods: [], code: "Space", action: "Play / Stop", note: "", category: "播放" },
      ],
    };
    const enSvg = renderKeymapSvg({
      keymap: km,
      locale: "en",
      fourCharMode: false,
      includeList: false,
      keycapGrid: DEFAULT_KEYCAP_GRID_CONFIG,
    }).svg;
    expect(enSvg).toContain(">Mark<");
    expect(enSvg).toContain(">Out<");
    expect(enSvg).toContain(">Track<");
    expect(enSvg).toContain(">Fw.<");
    expect(enSvg).toContain(">Shuttle<");
    expect(enSvg).toContain(">L<");
    expect(enSvg).toContain(">R<");
    expect(enSvg).toContain(">Play / Stop<");
    expect(enSvg).toContain(".<");
  });
});
