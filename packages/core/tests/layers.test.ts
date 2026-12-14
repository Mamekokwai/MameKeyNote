import { describe, expect, it } from "vitest";
import { collectSortedLayers, sortLayers, type Keymap } from "../src/index.js";

describe("layers sorting", () => {
  it("orders layers by base -> single mod -> multi mod, with Ctrl/Shift/Alt/Meta order", () => {
    const sorted = sortLayers([
      ["Alt", "Ctrl"],
      ["Meta"],
      ["Shift", "Ctrl"],
      ["Alt"],
      [],
      ["Shift"],
      ["Ctrl"],
      ["Alt", "Shift"],
      ["Ctrl", "Shift", "Alt"],
    ]);

    expect(sorted).toEqual([
      [],
      ["Ctrl"],
      ["Shift"],
      ["Alt"],
      ["Meta"],
      ["Ctrl", "Shift"],
      ["Ctrl", "Alt"],
      ["Shift", "Alt"],
      ["Ctrl", "Shift", "Alt"],
    ]);
  });

  it("returns a single base layer when keymap has no bindings", () => {
    const empty: Keymap = {
      version: 1,
      app: "Empty",
      layout: "ansi-87",
      bindings: [],
    };
    expect(collectSortedLayers(empty)).toEqual([[]]);
  });
});
