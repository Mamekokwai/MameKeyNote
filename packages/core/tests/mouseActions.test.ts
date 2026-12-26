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
    // 默认开启 showMouseIcons：应包含鼠标 SVG 图标路径，且紧凑模式下仅鼠标层不绘制空键盘主体
    expect(svgZh).toContain("M7 1.3 H7.2 A4.2 4.2 0 0 1 11.2 5.5 V6.8 H7 Z");
    expect(svgZh).not.toContain(">Space<");

    const svgEnText = renderKeymapSvg({
      keymap,
      locale: "en",
      includeList: false,
      showMouseIcons: false,
    }).svg;
    expect(svgEnText).toContain("Right Click");
  });
});
