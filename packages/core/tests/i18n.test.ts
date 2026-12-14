import { describe, expect, it } from "vitest";
import {
  formatLayerLabel,
  renderKeymapSvg,
  resolveLocale,
  type Keymap,
} from "../src/index.js";

const SAMPLE_KEYMAP: Keymap = {
  version: 1,
  app: "VSCode",
  layout: "ansi-87",
  bindings: [
    { mods: [], code: "KeyF", action: "Find", note: "", category: "Edit" },
    { mods: ["Ctrl"], code: "KeyS", action: "Save", note: "", category: "File" },
  ],
};

describe("core i18n", () => {
  it("resolves explicit and auto locales", () => {
    expect(resolveLocale("zh", "en-US")).toBe("zh");
    expect(resolveLocale("en", "zh-CN")).toBe("en");
    expect(resolveLocale("auto", "zh-CN")).toBe("zh");
    expect(resolveLocale("auto", "zh-TW")).toBe("zh");
    expect(resolveLocale("auto", "en-US")).toBe("en");
    expect(resolveLocale("auto", "ja-JP")).toBe("en");
  });

  it("formats layer labels and SVG export copy in zh and en", () => {
    expect(formatLayerLabel([], "zh")).toBe("默认层");
    expect(formatLayerLabel([], "en")).toBe("Base");
    expect(formatLayerLabel(["Ctrl", "Shift"], "en")).toBe("Ctrl + Shift");

    const enSvg = renderKeymapSvg({
      keymap: SAMPLE_KEYMAP,
      locale: "en",
    });
    expect(enSvg.svg).toContain("2 shortcuts · 2 layers");
    expect(enSvg.svg).toContain("Base · 1");
    expect(enSvg.svg).toContain("Ctrl · 1");
  });
});
