import { describe, expect, it } from "vitest";
import { ANSI_87_LAYOUT, getLayout, listLayouts } from "../src/index.js";

describe("layouts", () => {
  it("provides ANSI 87-key layout with exact 87 unique KeyboardEvent codes", () => {
    expect(ANSI_87_LAYOUT.keys).toHaveLength(87);
    const codes = new Set(ANSI_87_LAYOUT.keys.map((k) => k.code));
    expect(codes.size).toBe(87);
  });

  it("includes KLE-compatible geometry fields (x, y, w, h) within layout bounds", () => {
    for (const key of ANSI_87_LAYOUT.keys) {
      expect(key.x).toBeGreaterThanOrEqual(0);
      expect(key.y).toBeGreaterThanOrEqual(0);
      expect(key.w).toBeGreaterThan(0);
      expect(key.h).toBeGreaterThan(0);
      expect(key.x + key.w).toBeLessThanOrEqual(ANSI_87_LAYOUT.width);
      expect(key.y + key.h).toBeLessThanOrEqual(ANSI_87_LAYOUT.height);
    }
  });

  it("registers ansi-87 in builtin layout registry", () => {
    expect(getLayout("ansi-87")).toBe(ANSI_87_LAYOUT);
    expect(listLayouts().map((l) => l.id)).toContain("ansi-87");
  });
});
