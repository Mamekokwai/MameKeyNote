import { describe, expect, it } from "vitest";
import {
  clampReferenceWindowScale,
  computeReferenceEdgeDockSize,
  computeReferenceEffectiveOpacities,
  computeReferencePhysicalSize,
  computeReferencePillSize,
  computeReferenceViewportDeficit,
  computeReferenceWindowSize,
  computeScaledMinFontSizePx,
  REFERENCE_BOUND_KEYCAP_MIN_EFFECTIVE_OPACITY,
  REFERENCE_EDGE_HALF_PILL_HEIGHT,
  REFERENCE_EDGE_HALF_PILL_HOVER_WIDTH,
  REFERENCE_EDGE_HALF_PILL_PAD_X,
  REFERENCE_EDGE_HALF_PILL_PAD_Y,
  REFERENCE_EDGE_STRIP_HEIGHT,
  REFERENCE_EDGE_STRIP_HOVER_WIDTH,
  REFERENCE_EDGE_STRIP_PAD_X,
  REFERENCE_EDGE_STRIP_PAD_Y,
  REFERENCE_EDGE_STRIP_WIDTH,
  REFERENCE_MIN_READABLE_FONT_PX,
  REFERENCE_PILL_HEIGHT,
  REFERENCE_PILL_MAX_WIDTH,
  REFERENCE_PILL_MIN_WIDTH,
  REFERENCE_PILL_SHADOW_PAD_X,
  REFERENCE_PILL_SHADOW_PAD_Y,
  REFERENCE_READABILITY_WARNING_THRESHOLD,
} from "../src/index.js";

describe("referenceLayout pure sizing helpers", () => {
  it("clamps window scale to 70%..100% in 5% steps", () => {
    expect(clampReferenceWindowScale(100)).toBe(100);
    expect(clampReferenceWindowScale(85)).toBe(85);
    expect(clampReferenceWindowScale(70)).toBe(70);
    expect(clampReferenceWindowScale(50)).toBe(70);
    expect(clampReferenceWindowScale(125)).toBe(100);
    expect(clampReferenceWindowScale(83)).toBe(85);
    expect(clampReferenceWindowScale(Number.NaN)).toBe(100);
  });

  it("computes compact content-driven sizes for 100%, 85%, and 70% scales and collapses cleanly to pill", () => {
    // 15u x 5u @ 54px = 810 x 270
    const s100 = computeReferenceWindowSize({
      keyboardWidthPx: 810,
      keyboardHeightPx: 270,
      scalePercent: 100,
    });
    const s85 = computeReferenceWindowSize({
      keyboardWidthPx: 810,
      keyboardHeightPx: 270,
      scalePercent: 85,
    });
    const s70 = computeReferenceWindowSize({
      keyboardWidthPx: 810,
      keyboardHeightPx: 270,
      scalePercent: 70,
    });

    expect(s100.width).toBe(826);
    expect(s100.height).toBe(314);
    expect(s85.width).toBe(Math.ceil(810 * 0.85) + 16);
    expect(s85.height).toBe(Math.ceil(270 * 0.85) + 44);
    expect(s70.width).toBe(Math.ceil(810 * 0.7) + 16);
    expect(s70.height).toBe(Math.ceil(270 * 0.7) + 44);

    // 70% 面积显著小于 100%
    expect(s70.width * s70.height).toBeLessThan(s100.width * s100.height * 0.6);

    // 折叠胶囊态返回约 28px 高（窗口含 6px 四周透明阴影留白），宽随内容自适应且 <= 180px
    const pillShort = computeReferenceWindowSize({
      keyboardWidthPx: 810,
      keyboardHeightPx: 270,
      scalePercent: 100,
      collapsed: true,
      pillAppName: "微信",
    });
    expect(pillShort.pillHeight).toBe(REFERENCE_PILL_HEIGHT);
    expect(pillShort.pillWidth).toBeGreaterThanOrEqual(REFERENCE_PILL_MIN_WIDTH);
    expect(pillShort.pillWidth).toBeLessThanOrEqual(REFERENCE_PILL_MAX_WIDTH);
    expect(pillShort.width).toBe(
      (pillShort.pillWidth ?? 0) + REFERENCE_PILL_SHADOW_PAD_X * 2,
    );
    expect(pillShort.height).toBe(
      REFERENCE_PILL_HEIGHT + REFERENCE_PILL_SHADOW_PAD_Y * 2,
    );

    const pillLong = computeReferencePillSize({
      appName: "Adobe Premiere Pro 2025 Enterprise",
    });
    expect(pillLong.pillWidth).toBe(REFERENCE_PILL_MAX_WIDTH);
    expect(pillLong.pillHeight).toBe(REFERENCE_PILL_HEIGHT);

    // 贴边样式 A：细条（8px 可视，悬停 14px + 6px 阴影留白 = 20×60）
    const dockedStrip = computeReferenceWindowSize({
      keyboardWidthPx: 810,
      keyboardHeightPx: 270,
      scalePercent: 100,
      edgeDocked: "right",
      edgeDockStyle: "strip",
    });
    expect(dockedStrip.width).toBe(
      REFERENCE_EDGE_STRIP_HOVER_WIDTH + REFERENCE_EDGE_STRIP_PAD_X,
    );
    expect(dockedStrip.height).toBe(
      REFERENCE_EDGE_STRIP_HEIGHT + REFERENCE_EDGE_STRIP_PAD_Y * 2,
    );

    // 贴边样式 B：露出半截胶囊（20px 可视，悬停 28px + 6px 阴影留白 = 34×44）
    const dockedHalfPill = computeReferenceWindowSize({
      keyboardWidthPx: 810,
      keyboardHeightPx: 270,
      scalePercent: 100,
      edgeDocked: "left",
      edgeDockStyle: "half-pill",
    });
    expect(dockedHalfPill.width).toBe(
      REFERENCE_EDGE_HALF_PILL_HOVER_WIDTH + REFERENCE_EDGE_HALF_PILL_PAD_X,
    );
    expect(dockedHalfPill.height).toBe(
      REFERENCE_EDGE_HALF_PILL_HEIGHT + REFERENCE_EDGE_HALF_PILL_PAD_Y * 2,
    );

    const stripMeta = computeReferenceEdgeDockSize("strip");
    expect(stripMeta.visibleWidth).toBe(REFERENCE_EDGE_STRIP_WIDTH);
    expect(stripMeta.hoverWidth).toBe(REFERENCE_EDGE_STRIP_HOVER_WIDTH);
  });

  it("scales logical pill and edge-strip sizes accurately across 100%, 125%, 150%, 175%, and 200% DPI using ceil", () => {
    const pill = computeReferencePillSize({ appName: "VS Code" });
    const strip = computeReferenceEdgeDockSize("strip");
    const halfPill = computeReferenceEdgeDockSize("half-pill");
    for (const dpi of [1, 1.25, 1.5, 1.75, 2]) {
      const phys = computeReferencePhysicalSize(
        pill.windowWidth,
        pill.windowHeight,
        dpi,
      );
      expect(phys.width).toBe(Math.ceil(pill.windowWidth * dpi));
      expect(phys.height).toBe(Math.ceil(pill.windowHeight * dpi));

      const stripPhys = computeReferencePhysicalSize(
        strip.windowWidth,
        strip.windowHeight,
        dpi,
      );
      expect(stripPhys.width).toBe(Math.ceil(strip.windowWidth * dpi));
      expect(stripPhys.height).toBe(Math.ceil(strip.windowHeight * dpi));

      const halfPillPhys = computeReferencePhysicalSize(
        halfPill.windowWidth,
        halfPill.windowHeight,
        dpi,
      );
      expect(halfPillPhys.width).toBe(Math.ceil(halfPill.windowWidth * dpi));
      expect(halfPillPhys.height).toBe(Math.ceil(halfPill.windowHeight * dpi));
    }

    // 视口缺口自愈计算：实测 innerWidth 小于目标宽度时返回准确补偿量，正常或溢出时不误触发
    expect(
      computeReferenceViewportDeficit({
        targetWidth: 826,
        targetHeight: 382,
        actualInnerWidth: 799,
        actualInnerHeight: 380,
      }),
    ).toEqual({ deficitWidth: 27, deficitHeight: 2 });

    expect(
      computeReferenceViewportDeficit({
        targetWidth: 826,
        targetHeight: 382,
        actualInnerWidth: 826,
        actualInnerHeight: 382,
      }),
    ).toEqual({ deficitWidth: 0, deficitHeight: 0 });
  });

  it("accounts for click-through and privacy banners without adding scrollbars", () => {
    const base = computeReferenceWindowSize({
      keyboardWidthPx: 648,
      keyboardHeightPx: 216,
      scalePercent: 100,
    });
    const withBanner = computeReferenceWindowSize({
      keyboardWidthPx: 648,
      keyboardHeightPx: 216,
      scalePercent: 100,
      hasClickThroughBanner: true,
    });
    expect(withBanner.width).toBe(base.width);
    expect(withBanner.height).toBe(base.height + 24);
  });

  it("enforces >= 60% effective opacity floor for bound keycaps while allowing unbound keycaps lower", () => {
    const low = computeReferenceEffectiveOpacities({
      globalOpacity: 50,
      headerOpacity: 0,
      containerOpacity: 0,
      keycapOpacity: 40,
      hovered: false,
    });
    expect(low.rawKeycapEffectivePct).toBe(20);
    expect(low.effectiveUnboundKeycapPct).toBe(20);
    expect(low.effectiveBoundKeycapPct).toBe(
      REFERENCE_BOUND_KEYCAP_MIN_EFFECTIVE_OPACITY,
    );
    expect(low.readabilityRisk).toBe(true);
    expect(low.rawKeycapEffectivePct).toBeLessThan(
      REFERENCE_READABILITY_WARNING_THRESHOLD,
    );

    const high = computeReferenceEffectiveOpacities({
      globalOpacity: 95,
      headerOpacity: 100,
      containerOpacity: 80,
      keycapOpacity: 90,
      hovered: false,
    });
    expect(high.effectiveBoundKeycapPct).toBe(86);
    expect(high.effectiveUnboundKeycapPct).toBe(86);
    expect(high.readabilityRisk).toBe(false);
  });

  it("computes rendered minimum font size at 70% scale and flags < 9px", () => {
    const at70 = computeScaledMinFontSizePx({
      baseActionFontPx: 10,
      baseLabelFontPx: 14,
      scalePercent: 70,
    });
    expect(at70.scaledActionPx).toBe(7);
    expect(at70.scaledLabelPx).toBe(9.8);
    expect(at70.minPx).toBe(7);
    expect(at70.belowNinePx).toBe(true);
    expect(at70.minPx).toBeLessThan(REFERENCE_MIN_READABLE_FONT_PX);

    const at100 = computeScaledMinFontSizePx({
      baseActionFontPx: 10,
      baseLabelFontPx: 14,
      scalePercent: 100,
    });
    expect(at100.minPx).toBe(10);
    expect(at100.belowNinePx).toBe(false);
  });
});
