import { describe, expect, it } from "vitest";
import {
  ANSI_87_LAYOUT,
  clampSparseLayerThreshold,
  DEFAULT_SPARSE_LAYER_THRESHOLD,
  renderKeymapSvg,
  resolveLayerDisplayPlan,
  type Binding,
  type KeyboardLayout,
  type Keymap,
} from "../src/index.js";

function makeBinding(code: string, mods: string[] = [], action = code): Binding {
  return { mods, code, action, note: "", category: "测试" };
}

const ANSI_104_WITH_NUMPAD: KeyboardLayout = {
  id: "ansi-104-test",
  name: "ANSI 104 Test",
  source: "kle",
  width: 22.5,
  height: 6.25,
  keys: [
    ...ANSI_87_LAYOUT.keys,
    { code: "NumLock", label: "Num", x: 18.5, y: 1.25, w: 1, h: 1 },
    { code: "Numpad7", label: "7", x: 18.5, y: 2.25, w: 1, h: 1 },
    { code: "Numpad1", label: "1", x: 18.5, y: 4.25, w: 1, h: 1 },
  ],
};

describe("resolveLayerDisplayPlan", () => {
  it("clamps threshold strictly within 1..12 with default 6", () => {
    expect(clampSparseLayerThreshold(undefined)).toBe(DEFAULT_SPARSE_LAYER_THRESHOLD);
    expect(clampSparseLayerThreshold(0)).toBe(1);
    expect(clampSparseLayerThreshold(-5)).toBe(1);
    expect(clampSparseLayerThreshold(6)).toBe(6);
    expect(clampSparseLayerThreshold(12)).toBe(12);
    expect(clampSparseLayerThreshold(99)).toBe(12);
  });

  it("rule 1: fullKeyboard=true always shows all zones and keys regardless of sparse settings", () => {
    const bindings = [makeBinding("KeyS", ["Ctrl"], "保存")];
    const plan = resolveLayerDisplayPlan(ANSI_87_LAYOUT, ["Ctrl"], bindings, {
      fullKeyboard: true,
      sparseLayerCompact: true,
      sparseLayerThreshold: 6,
    });
    expect(plan.mode).toBe("full");
    expect(plan.boundCount).toBe(1);
    expect(plan.visibleKeys).toHaveLength(ANSI_87_LAYOUT.keys.length);
  });

  it("rule 2: enters sparse mode when boundCount < threshold and boundCount === threshold, sorted top-to-bottom then left-to-right", () => {
    // 故意乱序输入：底部 KeyZ、右侧 KeyP、顶部 F8、顶部 F2、中间 KeyA
    const belowBindings = [
      makeBinding("KeyZ", ["Ctrl"], "撤销"),
      makeBinding("KeyP", ["Ctrl"], "快速打开"),
      makeBinding("F8", ["Ctrl"], "下个错误"),
      makeBinding("F2", ["Ctrl"], "重命名"),
      makeBinding("KeyA", ["Ctrl"], "全选"),
    ];
    const belowPlan = resolveLayerDisplayPlan(ANSI_87_LAYOUT, ["Ctrl"], belowBindings, {
      fullKeyboard: false,
      sparseLayerCompact: true,
      sparseLayerThreshold: 6,
    });
    expect(belowPlan.mode).toBe("sparse");
    expect(belowPlan.boundCount).toBe(5);
    expect(belowPlan.sparseItems.map((i) => i.keyDef.code)).toEqual([
      "F2",
      "F8",
      "KeyP",
      "KeyA",
      "KeyZ",
    ]);

    // 恰好等于阈值（6 条）仍进入稀疏模式
    const equalBindings = [
      ...belowBindings,
      makeBinding("KeyS", ["Ctrl"], "保存"),
    ];
    const equalPlan = resolveLayerDisplayPlan(ANSI_87_LAYOUT, ["Ctrl"], equalBindings, {
      fullKeyboard: false,
      sparseLayerCompact: true,
      sparseLayerThreshold: 6,
    });
    expect(equalPlan.mode).toBe("sparse");
    expect(equalPlan.boundCount).toBe(6);
  });

  it("rule 3: falls back to zone mode when boundCount > threshold or when sparseLayerCompact is off", () => {
    const sevenMainBindings = [
      makeBinding("KeyQ", ["Ctrl"]),
      makeBinding("KeyW", ["Ctrl"]),
      makeBinding("KeyE", ["Ctrl"]),
      makeBinding("KeyR", ["Ctrl"]),
      makeBinding("KeyA", ["Ctrl"]),
      makeBinding("KeyS", ["Ctrl"]),
      makeBinding("KeyD", ["Ctrl"]),
    ];
    const overPlan = resolveLayerDisplayPlan(ANSI_87_LAYOUT, ["Ctrl"], sevenMainBindings, {
      fullKeyboard: false,
      sparseLayerCompact: true,
      sparseLayerThreshold: 6,
    });
    expect(overPlan.mode).toBe("zoned");
    expect(overPlan.boundCount).toBe(7);
    expect(overPlan.activeZones).toEqual(["main"]);
    // 隐藏了无绑定的 F 键区和导航/方向键区
    expect(overPlan.visibleKeys.some((k) => k.code === "F2")).toBe(false);
    expect(overPlan.visibleKeys.some((k) => k.code === "Home")).toBe(false);
    expect(overPlan.visibleKeys.some((k) => k.code === "KeyS")).toBe(true);

    // 开关关闭时，即使只有 2 条绑定也不进入稀疏模式，走分区裁剪
    const switchOffPlan = resolveLayerDisplayPlan(
      ANSI_87_LAYOUT,
      ["Ctrl"],
      [makeBinding("KeyS", ["Ctrl"]), makeBinding("ArrowUp", ["Ctrl"])],
      {
        fullKeyboard: false,
        sparseLayerCompact: false,
        sparseLayerThreshold: 6,
      },
    );
    expect(switchOffPlan.mode).toBe("zoned");
    expect([...switchOffPlan.activeZones].sort()).toEqual(["main", "nav"]);
    expect(switchOffPlan.visibleKeys.some((k) => k.code === "F1")).toBe(false);
    expect(switchOffPlan.visibleKeys.some((k) => k.code === "Home")).toBe(true);
  });

  it("handles F-row-only bindings (hides main/nav/numpad when in zoned mode) and numpad zone", () => {
    const fOnlyBindings = [
      makeBinding("F2"),
      makeBinding("F5"),
      makeBinding("F8"),
    ];
    const fZoned = resolveLayerDisplayPlan(ANSI_87_LAYOUT, [], fOnlyBindings, {
      fullKeyboard: false,
      sparseLayerCompact: false,
      sparseLayerThreshold: 6,
    });
    expect(fZoned.mode).toBe("zoned");
    expect(fZoned.activeZones).toEqual(["function"]);
    expect(fZoned.visibleKeys.every((k) => k.y < 1 && k.x < 15.25)).toBe(true);
    expect(fZoned.visibleKeys.some((k) => k.code === "KeyA")).toBe(false);

    // 小键盘区：仅小键盘有绑定时只显示小键盘区
    const numpadZoned = resolveLayerDisplayPlan(
      ANSI_104_WITH_NUMPAD,
      [],
      [makeBinding("Numpad7"), makeBinding("Numpad1")],
      {
        fullKeyboard: false,
        sparseLayerCompact: false,
      },
    );
    expect(numpadZoned.mode).toBe("zoned");
    expect(numpadZoned.activeZones).toEqual(["numpad"]);
    expect(numpadZoned.visibleKeys.map((k) => k.code)).toEqual([
      "NumLock",
      "Numpad7",
      "Numpad1",
    ]);
  });

  it("handles modifier-only / empty layers without counting held modifiers as bindings", () => {
    // 只有修饰键组合（Ctrl+Shift 空层）：boundCount === 0，保持现有主键区展示，不误入稀疏模式
    const modOnlyPlan = resolveLayerDisplayPlan(
      ANSI_87_LAYOUT,
      ["Ctrl", "Shift"],
      [],
      {
        fullKeyboard: false,
        sparseLayerCompact: true,
        sparseLayerThreshold: 6,
      },
    );
    expect(modOnlyPlan.mode).toBe("zoned");
    expect(modOnlyPlan.boundCount).toBe(0);
    expect(modOnlyPlan.activeZones).toEqual(["main"]);
    expect(modOnlyPlan.visibleKeys.some((k) => k.code === "ControlLeft")).toBe(true);

    // 若数据里意外包含修饰键本身的绑定，也不计入本层绑定数
    const heldModExcluded = resolveLayerDisplayPlan(
      ANSI_87_LAYOUT,
      ["Ctrl"],
      [makeBinding("ControlLeft", ["Ctrl"]), makeBinding("KeyS", ["Ctrl"])],
      {
        fullKeyboard: false,
        sparseLayerCompact: true,
        sparseLayerThreshold: 1,
      },
    );
    expect(heldModExcluded.boundCount).toBe(1);
    expect(heldModExcluded.mode).toBe("sparse");
    expect(heldModExcluded.sparseItems.map((i) => i.keyDef.code)).toEqual(["KeyS"]);
  });

  it("renders sparse SVG compactly and respects sparseLayerCompact toggle", () => {
    const km: Keymap = {
      version: 1,
      app: "SparseDemo",
      layout: "ansi-87",
      bindings: [
        makeBinding("F2", ["Ctrl", "Shift"], "重命名"),
        makeBinding("KeyP", ["Ctrl", "Shift"], "命令面板"),
      ],
    };

    const sparseSvg = renderKeymapSvg({
      keymap: km,
      layers: [["Ctrl", "Shift"]],
      compactMode: true,
      sparseLayerCompact: true,
      sparseLayerThreshold: 6,
      includeList: false,
    });
    const zonedSvg = renderKeymapSvg({
      keymap: km,
      layers: [["Ctrl", "Shift"]],
      compactMode: true,
      sparseLayerCompact: false,
      includeList: false,
    });

    // 稀疏模式只渲染修饰键徽章 + 2 个已绑定键，高度显著低于整区键盘
    expect(sparseSvg.height).toBeLessThan(zonedSvg.height);
    expect(sparseSvg.svg).toContain(">Ctrl</text>");
    expect(sparseSvg.svg).toContain(">Shift</text>");
    expect(sparseSvg.svg).toContain(">F2</text>");
    expect(sparseSvg.svg).toContain(">P</text>");
  });
});
