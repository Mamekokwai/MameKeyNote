import { describe, expect, it } from "vitest";
import {
  computeKeycapTypography,
  createKeyboardTypographyPolicy,
  estimateTextVisualWidthUnits,
} from "../src/keycapTypography.js";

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
});
