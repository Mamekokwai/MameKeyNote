import { describe, expect, it } from "vitest";
import {
  boxesOverlap,
  canDeleteKeycapGridBox,
  COMMON_KEYCAP_WIDTH_PRESETS,
  DEFAULT_KEYCAP_GRID_CONFIG,
  formatWidthRuleKey,
  KEYBOARD_SCALE_UNIT_PX,
  normalizeKeycapGridConfig,
  resolveEffectiveGridBoxes,
  resolveKeyboardUnitPx,
  resolveWidthRuleForKey,
  validateCustomKeyWidthU,
  validateKeycapWidthRule,
  type KeycapGridConfig,
  type KeycapWidthRule,
} from "../src/index.js";

describe("keycapGrid (fixed 1u base + N×N equal grid)", () => {
  it("resolves keyboard unit px presets with medium default", () => {
    expect(KEYBOARD_SCALE_UNIT_PX).toEqual({ small: 44, medium: 54, large: 64 });
    expect(resolveKeyboardUnitPx()).toBe(54);
    expect(resolveKeyboardUnitPx("small")).toBe(44);
    expect(resolveKeyboardUnitPx("medium")).toBe(54);
    expect(resolveKeyboardUnitPx("large")).toBe(64);
  });

  it("formats width rule keys", () => {
    expect(formatWidthRuleKey(2)).toBe("2");
    expect(formatWidthRuleKey(1.25)).toBe("1.25");
    expect(formatWidthRuleKey(6.25)).toBe("6.25");
    expect(COMMON_KEYCAP_WIDTH_PRESETS).toContain(6.25);
  });

  it("validates custom key width U (step, range, reserved 1u, duplicate)", () => {
    expect(validateCustomKeyWidthU(1.25)).toEqual({ ok: true, key: "1.25" });
    expect(validateCustomKeyWidthU(2)).toEqual({ ok: true, key: "2" });
    expect(validateCustomKeyWidthU(10)).toEqual({ ok: true, key: "10" });

    expect(validateCustomKeyWidthU(1)).toEqual({ ok: false, reason: "reserved-1u" });
    expect(validateCustomKeyWidthU(0.5)).toEqual({ ok: false, reason: "too-small" });
    expect(validateCustomKeyWidthU(10.25)).toEqual({ ok: false, reason: "too-large" });
    expect(validateCustomKeyWidthU(1.3)).toEqual({ ok: false, reason: "invalid-step" });
    expect(validateCustomKeyWidthU(1.25, ["1.25"])).toEqual({
      ok: false,
      reason: "duplicate",
    });
  });

  it("detects overlapping boxes", () => {
    const a = { col: 0, row: 0, colSpan: 2, rowSpan: 1 };
    const b = { col: 1, row: 0, colSpan: 1, rowSpan: 1 };
    const c = { col: 2, row: 0, colSpan: 1, rowSpan: 1 };
    expect(boxesOverlap(a, b)).toBe(true);
    expect(boxesOverlap(a, c)).toBe(false);
  });

  it("validates the default 3×3 rule as ok", () => {
    const res = validateKeycapWidthRule(DEFAULT_KEYCAP_GRID_CONFIG.base1u);
    expect(res.ok).toBe(true);
    expect(res.errors).toEqual([]);
  });

  it("rejects out-of-bounds, overlapping, and missing-kind rules", () => {
    const outOfBounds: KeycapWidthRule = {
      widthU: 1,
      cols: 3,
      rows: 3,
      boxes: [
        {
          id: "label",
          kind: "label",
          col: 2,
          row: 0,
          colSpan: 2,
          rowSpan: 1,
          hAlign: "left",
          vAlign: "top",
        },
        {
          id: "action",
          kind: "action",
          col: 0,
          row: 1,
          colSpan: 3,
          rowSpan: 2,
          hAlign: "center",
          vAlign: "middle",
        },
      ],
    };
    expect(validateKeycapWidthRule(outOfBounds).ok).toBe(false);

    const overlapping: KeycapWidthRule = {
      widthU: 1,
      cols: 3,
      rows: 3,
      boxes: [
        {
          id: "label",
          kind: "label",
          col: 0,
          row: 0,
          colSpan: 2,
          rowSpan: 1,
          hAlign: "left",
          vAlign: "top",
        },
        {
          id: "label2",
          kind: "label",
          col: 1,
          row: 0,
          colSpan: 1,
          rowSpan: 1,
          hAlign: "left",
          vAlign: "top",
        },
        {
          id: "action",
          kind: "action",
          col: 0,
          row: 1,
          colSpan: 3,
          rowSpan: 2,
          hAlign: "center",
          vAlign: "middle",
        },
      ],
    };
    const overlapRes = validateKeycapWidthRule(overlapping);
    expect(overlapRes.ok).toBe(false);
    expect(overlapRes.errors.some((e) => e.includes("重叠"))).toBe(true);

    const noAction: KeycapWidthRule = {
      widthU: 1,
      cols: 3,
      rows: 3,
      boxes: [
        {
          id: "label",
          kind: "label",
          col: 0,
          row: 0,
          colSpan: 1,
          rowSpan: 1,
          hAlign: "left",
          vAlign: "top",
        },
      ],
    };
    expect(validateKeycapWidthRule(noAction).ok).toBe(false);
  });

  it("enforces last-label / last-action protection on box deletion", () => {
    const rule = DEFAULT_KEYCAP_GRID_CONFIG.base1u;
    expect(canDeleteKeycapGridBox(rule, "symbol-default")).toEqual({
      allowed: true,
    });
    expect(canDeleteKeycapGridBox(rule, "label-default")).toEqual({
      allowed: false,
      reason: "last-label",
    });
    expect(canDeleteKeycapGridBox(rule, "action-default")).toEqual({
      allowed: false,
      reason: "last-action",
    });
    expect(canDeleteKeycapGridBox(rule, "missing")).toEqual({
      allowed: false,
      reason: "not-found",
    });
  });

  it("resolves overrides by width key and falls back to base1u", () => {
    const override: KeycapWidthRule = {
      widthU: 2,
      cols: 4,
      rows: 3,
      boxes: [
        {
          id: "label",
          kind: "label",
          col: 0,
          row: 0,
          colSpan: 1,
          rowSpan: 1,
          hAlign: "left",
          vAlign: "top",
        },
        {
          id: "action",
          kind: "action",
          col: 0,
          row: 1,
          colSpan: 4,
          rowSpan: 2,
          hAlign: "center",
          vAlign: "middle",
        },
      ],
    };
    const config: KeycapGridConfig = {
      ...DEFAULT_KEYCAP_GRID_CONFIG,
      overrides: { "2": override },
    };
    expect(resolveWidthRuleForKey(config, 2)).toBe(override);
    expect(resolveWidthRuleForKey(config, 1)).toBe(config.base1u);
    expect(resolveWidthRuleForKey(config, 1.5)).toBe(config.base1u);
  });

  it("extends a label across free columns when no symbol is active (PrtSc)", () => {
    const boxes = resolveEffectiveGridBoxes(DEFAULT_KEYCAP_GRID_CONFIG.base1u, {
      hasSymbol: false,
      hasAction: true,
    });
    const label = boxes.find((b) => b.kind === "label")!;
    expect(label).toBeDefined();
    // 无副符号：label 吞并整行 3 列
    expect(label.colSpan).toBe(3);
    expect(label.widthPct).toBeCloseTo(100);
    // symbol 空框被过滤
    expect(boxes.some((b) => b.kind === "symbol")).toBe(false);
  });

  it("stops label extension at an active symbol (1 key with !)", () => {
    const boxes = resolveEffectiveGridBoxes(DEFAULT_KEYCAP_GRID_CONFIG.base1u, {
      hasSymbol: true,
      hasAction: true,
    });
    const label = boxes.find((b) => b.kind === "label")!;
    const symbol = boxes.find((b) => b.kind === "symbol")!;
    expect(label.colSpan).toBe(2);
    expect(label.col).toBe(0);
    expect(symbol.col).toBe(2);
    expect(symbol.widthPct).toBeCloseTo(100 / 3);
  });

  it("filters action box when no action is active", () => {
    const boxes = resolveEffectiveGridBoxes(DEFAULT_KEYCAP_GRID_CONFIG.base1u, {
      hasSymbol: true,
      hasAction: false,
    });
    expect(boxes.some((b) => b.kind === "action")).toBe(false);
  });

  it("normalizes invalid raw configs to the default", () => {
    expect(normalizeKeycapGridConfig(null)).toBe(DEFAULT_KEYCAP_GRID_CONFIG);
    expect(normalizeKeycapGridConfig("x")).toBe(DEFAULT_KEYCAP_GRID_CONFIG);
    expect(normalizeKeycapGridConfig({})).toBe(DEFAULT_KEYCAP_GRID_CONFIG);
    expect(
      normalizeKeycapGridConfig({
        base1u: { widthU: 1, cols: 3, rows: 3, boxes: [] },
      }),
    ).toBe(DEFAULT_KEYCAP_GRID_CONFIG);
  });

  it("normalizes a valid custom config and keeps valid overrides", () => {
    const custom: KeycapWidthRule = {
      widthU: 2,
      cols: 4,
      rows: 3,
      boxes: [
        {
          id: "label",
          kind: "label",
          col: 0,
          row: 0,
          colSpan: 1,
          rowSpan: 1,
          hAlign: "left",
          vAlign: "top",
        },
        {
          id: "action",
          kind: "action",
          col: 0,
          row: 1,
          colSpan: 4,
          rowSpan: 2,
          hAlign: "center",
          vAlign: "middle",
        },
      ],
    };
    const normalized = normalizeKeycapGridConfig({
      base1u: DEFAULT_KEYCAP_GRID_CONFIG.base1u,
      overrides: { "2": custom },
    });
    expect(normalized.overrides["2"]).toEqual(custom);
  });
});
