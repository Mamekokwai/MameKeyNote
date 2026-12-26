import { describe, expect, it } from "vitest";
import {
  formatMouseActionLabel,
  isMouseActionCode,
  MOUSE_ACTION_KEYS,
  renderKeymapSvg,
  searchBindings,
  type Keymap,
} from "../src/index.js";

describe("mouseActions", () => {
  it("recognizes all canonical mouse action codes and formats zh/en labels", () => {
    expect(MOUSE_ACTION_KEYS).toHaveLength(7);
    expect(isMouseActionCode("MouseRight")).toBe(true);
    expect(isMouseActionCode("MouseWheelUp")).toBe(true);
    expect(isMouseActionCode("KeyA")).toBe(false);

    expect(formatMouseActionLabel("MouseRight", "zh")).toBe("鼠标右键");
    expect(formatMouseActionLabel("MouseRight", "zh", true)).toBe("右键");
    expect(formatMouseActionLabel("MouseRight", "en")).toBe("Right Click");
    expect(formatMouseActionLabel("MouseRight", "en", true)).toBe("RMB");
  });

  it("matches mouse bindings in searchBindings via zh/en aliases and code", () => {
    const keymap: Keymap = {
      version: 1,
      app: "Blender",
      layout: "ansi-87",
      bindings: [
        {
          mods: ["Shift"],
          code: "MouseRight",
          action: "设置 3D 游标",
          note: "将游标移动到点击位置",
          category: "视图",
        },
        {
          mods: ["Ctrl"],
          code: "MouseWheelUp",
          action: "放大画布",
          note: "",
          category: "视图",
        },
      ],
    };

    expect(searchBindings(keymap, "右键")).toHaveLength(1);
    expect(searchBindings(keymap, "RMB")).toHaveLength(1);
    expect(searchBindings(keymap, "MouseRight")).toHaveLength(1);
    expect(searchBindings(keymap, "滚轮")).toHaveLength(1);
  });

  it("renders mouse action cards and localized labels in exported SVG", () => {
    const keymap: Keymap = {
      version: 1,
      app: "SolidCraft",
      layout: "ansi-87",
      bindings: [
        {
          mods: ["Shift"],
          code: "MouseRight",
          action: "旋转视角",
          note: "",
          category: "视图",
        },
      ],
    };

    const svgZh = renderKeymapSvg({
      keymap,
      locale: "zh",
      includeList: true,
    }).svg;
    expect(svgZh).toContain("鼠标右键");
    expect(svgZh).toContain("旋转视角");

    const svgEn = renderKeymapSvg({
      keymap,
      locale: "en",
      includeList: false,
    }).svg;
    expect(svgEn).toContain("Right Click");
  });
});
