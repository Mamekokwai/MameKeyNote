import { describe, expect, it } from "vitest";
import {
  DEFAULT_LAYER_LIST_VIEW_OPTIONS,
  formatLayerListViewSummary,
  LAYER_LIST_FLAT_GROUP_KEY,
  organizeLayerBindings,
  type Binding,
  type KeyboardLayout,
} from "../src/index.js";

const TEST_LAYOUT: KeyboardLayout = {
  id: "test-multi",
  name: "Test Multi",
  width: 4,
  height: 2,
  keys: [
    // Row 0
    { id: "0,0", code: "KeyQ", label: "Q", x: 0, y: 0, w: 1, h: 1 },
    { id: "0,1", code: "KeyW", label: "W", x: 1, y: 0, w: 1, h: 1 },
    { id: "0,2", code: "KeyE", label: "E", x: 2, y: 0, w: 1, h: 1 },
    // Row 1
    { id: "1,0", code: "KeyA", label: "A", x: 0, y: 1, w: 1, h: 1 },
    { id: "1,1", code: "KeyS", label: "S", x: 1, y: 1, w: 1, h: 1 },
    { id: "1,2", code: "TT1", label: "TT(1)", x: 2, y: 1, w: 1, h: 1 },
  ],
  layers: [
    {
      index: 0,
      name: "Base",
      keys: {
        "0,0": { code: "KeyQ", label: "Q" },
        "0,1": { code: "KeyW", label: "W" },
        "0,2": { code: "KeyE", label: "E" },
        "1,0": { code: "KeyA", label: "A" },
        "1,1": { code: "KeyS", label: "S" },
        "1,2": {
          code: "TT1",
          label: "TT(1)",
          layerSwitch: { kind: "tt", targetLayer: 1 },
        },
      },
    },
    {
      index: 1,
      name: "L1",
      keys: {
        // 换层后按下 (0,1) 物理位输出 F1（位于 Row 0, Col 1，在 KeyQ 与 KeyE 之间）
        "0,1": { code: "F1", label: "F1" },
      },
    },
  ],
};

const SAMPLE_BINDINGS: readonly Binding[] = [
  { mods: [], code: "KeyS", action: "缩放", note: "", category: "视图" },
  { mods: [], code: "F1", action: "帮助", note: "", category: "工具" },
  { mods: [], code: "KeyQ", action: "波纹前剪", note: "", category: "剪辑" },
  { mods: [], code: "KeyA", action: "对齐", note: "", category: "工具" },
  { mods: [], code: "KeyE", action: "旋转", note: "", category: "视图" },
  // 缺失物理键 -> 归入「需要处理」组，始终置顶且不参与排序
  { mods: [], code: "End", action: "跳至结尾", note: "", category: "导航" },
  { mods: [], code: "Home", action: "跳至开头", note: "", category: "导航" },
];

describe("layerListSort pure helpers", () => {
  it("preserves default behavior (groupByCategory + order + asc) and pins needs-attention items without sorting them", () => {
    const res = organizeLayerBindings({
      bindings: SAMPLE_BINDINGS,
      layout: TEST_LAYOUT,
      activeMods: [],
      options: DEFAULT_LAYER_LIST_VIEW_OPTIONS,
      locale: "zh",
    });

    // 需要处理组置顶且保持原顺序（End 在 Home 之前）
    expect(res.orphanItems.map((i) => i.binding.code)).toEqual(["End", "Home"]);
    // 按分类分组
    expect(res.groups.map((g) => g.key)).toEqual(["视图", "工具", "剪辑"]);
    expect(res.groups[0]!.items.map((i) => i.binding.code)).toEqual(["KeyS", "KeyE"]);
    expect(res.groups[1]!.items.map((i) => i.binding.code)).toEqual(["F1", "KeyA"]);
  });

  it("sorts by keyboard position (top-to-bottom, left-to-right on default layout) including layered bindings at their actual physical key", () => {
    // 不分组 + 键盘位置正序：Row0: KeyQ(0,0) -> F1 via L1(0,1) -> KeyE(0,2); Row1: KeyA(1,0) -> KeyS(1,1)
    const asc = organizeLayerBindings({
      bindings: SAMPLE_BINDINGS,
      layout: TEST_LAYOUT,
      activeMods: [],
      options: { groupByCategory: false, sortBy: "position", direction: "asc" },
      locale: "zh",
    });
    expect(asc.groups).toHaveLength(1);
    expect(asc.groups[0]!.key).toBe(LAYER_LIST_FLAT_GROUP_KEY);
    expect(asc.orderedNormalBindings.map((b) => b.code)).toEqual([
      "KeyQ",
      "F1",
      "KeyE",
      "KeyA",
      "KeyS",
    ]);
    // 需要处理组仍置顶且保持原序
    expect(asc.orphanItems.map((i) => i.binding.code)).toEqual(["End", "Home"]);

    // 键盘位置倒序
    const desc = organizeLayerBindings({
      bindings: SAMPLE_BINDINGS,
      layout: TEST_LAYOUT,
      activeMods: [],
      options: { groupByCategory: false, sortBy: "position", direction: "desc" },
      locale: "zh",
    });
    expect(desc.orderedNormalBindings.map((b) => b.code)).toEqual([
      "KeyS",
      "KeyA",
      "KeyE",
      "F1",
      "KeyQ",
    ]);
    expect(desc.orphanItems.map((i) => i.binding.code)).toEqual(["End", "Home"]);
  });

  it("sorts by key label A-Z and by action name (Chinese pinyin & English) in both directions", () => {
    const byKeyAsc = organizeLayerBindings({
      bindings: SAMPLE_BINDINGS,
      layout: TEST_LAYOUT,
      activeMods: [],
      options: { groupByCategory: false, sortBy: "key", direction: "asc" },
      locale: "zh",
    });
    expect(byKeyAsc.orderedNormalBindings.map((b) => b.code)).toEqual([
      "KeyA",
      "KeyE",
      "F1",
      "KeyQ",
      "KeyS",
    ]);

    const byKeyDesc = organizeLayerBindings({
      bindings: SAMPLE_BINDINGS,
      layout: TEST_LAYOUT,
      activeMods: [],
      options: { groupByCategory: false, sortBy: "key", direction: "desc" },
      locale: "zh",
    });
    expect(byKeyDesc.orderedNormalBindings.map((b) => b.code)).toEqual([
      "KeyS",
      "KeyQ",
      "F1",
      "KeyE",
      "KeyA",
    ]);

    // 中文拼音正序：帮助(bang) < 波纹前剪(bo) < 对齐(dui) < 缩放(suo) < 旋转(xuan)
    const byActionZh = organizeLayerBindings({
      bindings: SAMPLE_BINDINGS,
      layout: TEST_LAYOUT,
      activeMods: [],
      options: { groupByCategory: false, sortBy: "action", direction: "asc" },
      locale: "zh",
    });
    expect(byActionZh.orderedNormalBindings.map((b) => b.action)).toEqual([
      "帮助",
      "波纹前剪",
      "对齐",
      "缩放",
      "旋转",
    ]);

    const byActionZhDesc = organizeLayerBindings({
      bindings: SAMPLE_BINDINGS,
      layout: TEST_LAYOUT,
      activeMods: [],
      options: { groupByCategory: false, sortBy: "action", direction: "desc" },
      locale: "zh",
    });
    expect(byActionZhDesc.orderedNormalBindings.map((b) => b.action)).toEqual([
      "旋转",
      "缩放",
      "对齐",
      "波纹前剪",
      "帮助",
    ]);

    // 添加顺序倒序
    const byOrderDesc = organizeLayerBindings({
      bindings: SAMPLE_BINDINGS,
      layout: TEST_LAYOUT,
      activeMods: [],
      options: { groupByCategory: false, sortBy: "order", direction: "desc" },
      locale: "zh",
    });
    expect(byOrderDesc.orderedNormalBindings.map((b) => b.code)).toEqual([
      "KeyE",
      "KeyA",
      "KeyQ",
      "F1",
      "KeyS",
    ]);
  });

  it("combines cleanly with category filter and search matchedCodes, and formats bilingual summary", () => {
    const filtered = organizeLayerBindings({
      bindings: SAMPLE_BINDINGS,
      layout: TEST_LAYOUT,
      activeMods: [],
      options: { groupByCategory: true, sortBy: "key", direction: "asc" },
      locale: "zh",
      selectedCategories: ["工具"],
    });
    expect(filtered.groups.map((g) => g.key)).toEqual(["工具"]);
    expect(filtered.groups[0]!.items.map((i) => i.binding.code)).toEqual([
      "KeyA",
      "F1",
    ]);

    const searched = organizeLayerBindings({
      bindings: SAMPLE_BINDINGS,
      layout: TEST_LAYOUT,
      activeMods: [],
      options: { groupByCategory: false, sortBy: "position", direction: "asc" },
      onlyMatchedCodes: new Set(["KeyS", "F1", "KeyQ"]),
    });
    expect(searched.orderedNormalBindings.map((b) => b.code)).toEqual([
      "KeyQ",
      "F1",
      "KeyS",
    ]);

    expect(
      formatLayerListViewSummary(
        { groupByCategory: true, sortBy: "position", direction: "desc" },
        "zh",
      ),
    ).toBe("分组：分类 · 排序：键盘位置 ↓");
    expect(
      formatLayerListViewSummary(
        { groupByCategory: false, sortBy: "key", direction: "asc" },
        "en",
      ),
    ).toBe("Group: None · Sort: Key A–Z ↑");
  });
});
