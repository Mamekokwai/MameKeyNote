import { describe, expect, it } from "vitest";
import {
  formatLayerLabel,
  formatLayerShortcut,
  formatShortcut,
  getBindingId,
  getLayerKey,
  normalizeModifiers,
} from "../src/index.js";

describe("modifiers", () => {
  it("normalizes and deduplicates modifiers in canonical Ctrl/Shift/Alt/Meta order", () => {
    expect(normalizeModifiers(["Meta", "Alt", "Shift", "Ctrl"])).toEqual([
      "Ctrl",
      "Shift",
      "Alt",
      "Meta",
    ]);
    expect(normalizeModifiers(["Alt", "Ctrl", "Alt"])).toEqual(["Ctrl", "Alt"]);
    expect(normalizeModifiers([])).toEqual([]);
  });

  it("generates stable layer keys and binding ids regardless of input order", () => {
    expect(getLayerKey(["Shift", "Ctrl"])).toBe("Ctrl+Shift");
    expect(getBindingId(["Shift", "Ctrl"], "KeyP")).toBe("Ctrl+Shift::KeyP");
    expect(getBindingId([], "KeyS")).toBe("::KeyS");
  });

  it("formats layer labels and shortcuts for display", () => {
    expect(formatLayerLabel([])).toBe("默认层");
    expect(formatLayerLabel(["Alt", "Ctrl"])).toBe("Ctrl + Alt");
    expect(formatShortcut([], "S")).toBe("S");
    expect(formatShortcut(["Shift", "Ctrl"], "P")).toBe("Ctrl + Shift + P");
  });

  it("omits modifier prefix in modifier layers when omitModifierPrefix is enabled", () => {
    expect(formatLayerShortcut([], "A", true)).toBe("A");
    expect(formatLayerShortcut(["Ctrl"], "D", true)).toBe("+ D");
    expect(formatLayerShortcut(["Alt", "Ctrl"], "A", true)).toBe("+ A");
    expect(formatLayerShortcut(["Alt", "Ctrl"], "A", false)).toBe(
      "Ctrl + Alt + A",
    );
  });
});
