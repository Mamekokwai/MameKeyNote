import { describe, expect, it } from "vitest";
import {
  ANSI_87_LAYOUT,
  buildLayoutKeyIdIndex,
  collectReachableLayoutLayers,
  ensureLayoutKeyIds,
  findKeyDef,
  formatAccessPathLabel,
  formatLayerSwitchMode,
  formatLayerSwitchState,
  generateDeterministicKeyId,
  parseCustomLayoutJson,
  projectLayoutForLayer,
  renderKeymapSvg,
  resolveBindingInLayout,
  resolveEffectiveLayerKeys,
  resolveLogicalKeyInLayout,
  searchBindings,
  serializeCustomLayout,
  type KeyboardLayout,
  type Keymap,
} from "../src/index.js";

/**
 * 手写 NY43 多层夹具（使用稳定物理键 id，含 TT1 / TT2 / MO2 / LT / 透明穿透 / KC_NO 阻断）。
 */
function createNy43Fixture(): KeyboardLayout {
  return {
    id: "ny43-test",
    name: "NY43",
    width: 12,
    height: 4,
    source: "kle",
    keys: [
      { id: "0,0", matrix: [0, 0], code: "Escape", label: "Esc", x: 0, y: 0, w: 1, h: 1 },
      { id: "0,1", matrix: [0, 1], code: "KeyQ", label: "Q", x: 1, y: 0, w: 1, h: 1 },
      { id: "0,2", matrix: [0, 2], code: "KeyW", label: "W", x: 2, y: 0, w: 1, h: 1 },
      { id: "0,3", matrix: [0, 3], code: "KeyE", label: "E", x: 3, y: 0, w: 1, h: 1 },
      { id: "0,4", matrix: [0, 4], code: "KeyR", label: "R", x: 4, y: 0, w: 1, h: 1 },
      { id: "0,5", matrix: [0, 5], code: "KeyT", label: "T", x: 5, y: 0, w: 1, h: 1 },
      { id: "1,0", matrix: [1, 0], code: "Tab", label: "Tab", x: 0, y: 1, w: 1.25, h: 1 },
      { id: "1,1", matrix: [1, 1], code: "KeyA", label: "A", x: 1.25, y: 1, w: 1, h: 1 },
      { id: "1,2", matrix: [1, 2], code: "KeyS", label: "S", x: 2.25, y: 1, w: 1, h: 1 },
      { id: "2,0", matrix: [2, 0], code: "ShiftLeft", label: "Shift", x: 0, y: 2, w: 1.75, h: 1, isModifier: true, modifier: "Shift" },
      { id: "3,0", matrix: [3, 0], code: "ControlLeft", label: "Ctrl", x: 0, y: 3, w: 1, h: 1, isModifier: true, modifier: "Ctrl" },
      { id: "3,1", matrix: [3, 1], code: "AltLeft", label: "Alt", x: 1, y: 3, w: 1, h: 1, isModifier: true, modifier: "Alt" },
      { id: "3,2", matrix: [3, 2], code: "Space", label: "Space", x: 2, y: 3, w: 2.75, h: 1 },
      { id: "3,3", matrix: [3, 3], code: "TT1", label: "TT1", x: 4.75, y: 3, w: 2.25, h: 1 },
      { id: "3,4", matrix: [3, 4], code: "TT2", label: "TT2", x: 7, y: 3, w: 1, h: 1 },
    ],
    layers: [
      {
        index: 0,
        name: "Base",
        keys: {
          "3,2": { code: "Space", label: "Space", layerSwitch: { kind: "lt", targetLayer: 3 } },
          "3,3": { code: "TT1", label: "TT1", layerSwitch: { kind: "tt", targetLayer: 1 } },
          "3,4": { code: "TT2", label: "TT2", layerSwitch: { kind: "mo", targetLayer: 2 } },
        },
      },
      {
        index: 1,
        name: "L1",
        keys: {
          "0,1": { code: "Digit1", label: "1" },
          "0,2": { code: "Digit2", label: "2" },
          "0,3": { code: "F3", label: "F3" },
          "0,5": { code: "F1", label: "F1" },
          "1,1": { code: "Home", label: "Home" },
          // 在 L1 上放一个去往 L2 的 MO2（测试先 TT1 再 MO2 与直接 MO2 的穿透差异）
          "3,4": { layerSwitch: { kind: "mo", targetLayer: 2 } },
          // Ctrl 透明穿透
          "3,0": { transparent: true },
        },
      },
      {
        index: 2,
        name: "L2",
        keys: {
          // 0,5 在 L2 是透明键：直接 MO2（激活 [0,2]）透出基础层 KeyT；先 TT1 再 MO2（激活 [0,1,2]）透出 L1 的 F1
          "0,5": { transparent: true },
          // 0,3 在 L2 是明确阻断（KC_NO），即使先 TT1 再 MO2 也不能透出 L1 的 F3
          "0,3": { blocked: true },
          // 0,4 在 L2 输出 F12
          "0,4": { code: "F12", label: "F12" },
          // 1,2 在 L2 输出 Home（与 L1 的 1,1 构成多路径）
          "1,2": { code: "Home", label: "Home" },
          // L2 覆盖了 Ctrl 物理位，导致 Ctrl+F12 在 L2 下修饰键不可用
          "3,0": { code: "AudioVolumeMute", label: "Mute" },
          // 放一个指向 L1 的回边用于测试循环保护
          "3,3": { layerSwitch: { kind: "mo", targetLayer: 1 } },
        },
      },
      {
        index: 3,
        name: "L3-LT",
        keys: {
          // 通过 Space 的 LT(3, Space) 到达，输出 PageUp
          "0,1": { code: "PageUp", label: "PgUp" },
          "3,0": { transparent: true },
        },
      },
    ],
  };
}

describe("layoutLayers: stable key ids, path-stack penetration, modifier check, and manual mappings", () => {
  it("keeps findKeyDef unchanged and resolves direct, single-layer, LT, multi-path, missing, and plain layout switch", () => {
    const ny43 = createNy43Fixture();

    // 原有 findKeyDef 行为不变：仅看基础层
    expect(findKeyDef(ny43, "KeyQ")?.code).toBe("KeyQ");
    expect(findKeyDef(ny43, "F1")).toBeUndefined();

    // 基础层直达
    const directQ = resolveLogicalKeyInLayout(ny43, "KeyQ");
    expect(directQ.status).toBe("direct");
    if (directQ.status === "direct") {
      expect(directQ.keyId).toBe("0,1");
    }

    // 单层经由：TT1 + T -> F1
    const resF1 = resolveLogicalKeyInLayout(ny43, "F1");
    expect(resF1.status).toBe("layered");
    if (resF1.status === "layered") {
      expect(resF1.primary.triggers).toHaveLength(1);
      expect(resF1.primary.triggers[0]?.kind).toBe("tt");
      expect(resF1.primary.targetKeyId).toBe("0,5");
      expect(resF1.primary.targetLayer).toBe(1);
      expect(formatAccessPathLabel(resF1.primary)).toBe("TT1+T");
    }

    // LT 路径：按住 Space (LT3) + Q -> PageUp
    const resPgUp = resolveLogicalKeyInLayout(ny43, "PageUp");
    expect(resPgUp.status).toBe("layered");
    if (resPgUp.status === "layered") {
      expect(resPgUp.primary.triggers[0]?.kind).toBe("lt");
      expect(formatAccessPathLabel(resPgUp.primary)).toBe("Space+Q");
    }

    // 多路径（Home 同时在 L1/1,1 与 L2/1,2）：确定性排序（mo 优于 tt，均 1 跳），其余保存在 alternatives
    const resHome = resolveLogicalKeyInLayout(ny43, "Home");
    expect(resHome.status).toBe("layered");
    if (resHome.status === "layered") {
      expect(resHome.primary.triggers[0]?.kind).toBe("mo");
      expect(resHome.primary.targetLayer).toBe(2);
      expect(resHome.alternatives.length).toBeGreaterThanOrEqual(1);
      expect(
        resHome.alternatives.some(
          (p) => p.triggers[0]?.kind === "tt" && p.targetLayer === 1,
        ),
      ).toBe(true);
    }

    // 不存在的键 -> missing
    expect(resolveLogicalKeyInLayout(ny43, "F24")).toEqual({
      status: "missing",
      code: "F24",
    });

    // 切换到普通无层配列（ANSI_87_LAYOUT）：F1 变为直达，无换层路径
    const ansiF1 = resolveLogicalKeyInLayout(ANSI_87_LAYOUT, "F1");
    expect(ansiF1.status).toBe("direct");
    expect(resolveLogicalKeyInLayout(ANSI_87_LAYOUT, "F24").status).toBe("missing");
  });

  it("evaluates transparent penetration strictly within the path's active layer stack (direct MO2 vs TT1->MO2) and respects KC_NO blocking", () => {
    const ny43 = createNy43Fixture();

    // 直接 MO2：激活层集合 [0, 2]，位置 0,5 在 L2 是 transparent -> 穿透到基础层 KeyT（不会穿到未激活的 L1）
    const stackDirectL2 = resolveEffectiveLayerKeys(ny43, [0, 2]);
    const key05DirectL2 = stackDirectL2.find((k) => k.keyId === "0,5");
    expect(key05DirectL2?.code).toBe("KeyT");
    expect(key05DirectL2?.sourceLayer).toBe(0);
    expect(key05DirectL2?.penetrated).toBe(true);

    // 先 TT1 再 MO2：激活层集合 [0, 1, 2]，位置 0,5 在 L2 是 transparent -> 穿透到 L1 的 F1
    const stackL1ThenL2 = resolveEffectiveLayerKeys(ny43, [0, 1, 2]);
    const key05L1L2 = stackL1ThenL2.find((k) => k.keyId === "0,5");
    expect(key05L1L2?.code).toBe("F1");
    expect(key05L1L2?.sourceLayer).toBe(1);
    expect(key05L1L2?.penetrated).toBe(true);

    // 位置 0,3 在 L2 是 blocked (KC_NO)，即使在 [0, 1, 2] 下也阻断，不会穿到 L1 的 F3
    const key03L1L2 = stackL1ThenL2.find((k) => k.keyId === "0,3");
    expect(key03L1L2?.blocked).toBe(true);
    expect(key03L1L2?.code).toBeUndefined();
  });

  it("handles cyclic layer switches safely and ignores DF/OSL in stage 1a", () => {
    const cyclicLayout: KeyboardLayout = {
      id: "cyclic",
      name: "Cyclic",
      width: 4,
      height: 1,
      source: "kle",
      keys: [
        { id: "k1", code: "MO1", label: "MO1", x: 0, y: 0, w: 1, h: 1 },
        { id: "k2", code: "DF2", label: "DF2", x: 1, y: 0, w: 1, h: 1 },
        { id: "k3", code: "OSL3", label: "OSL3", x: 2, y: 0, w: 1, h: 1 },
        { id: "k4", code: "KeyA", label: "A", x: 3, y: 0, w: 1, h: 1 },
      ],
      layers: [
        {
          index: 0,
          keys: {
            k1: { layerSwitch: { kind: "mo", targetLayer: 1 } },
            k2: { layerSwitch: { kind: "df", targetLayer: 2 } },
            k3: { layerSwitch: { kind: "osl", targetLayer: 3 } },
          },
        },
        {
          index: 1,
          keys: {
            k1: { layerSwitch: { kind: "mo", targetLayer: 1 } }, // 自环
            k4: { layerSwitch: { kind: "tg", targetLayer: 4 } },
          },
        },
        {
          index: 2,
          keys: { k4: { code: "F10", label: "F10" } }, // 仅由 DF2 可达 -> 1a 不支持
        },
        {
          index: 3,
          keys: { k4: { code: "F11", label: "F11" } }, // 仅由 OSL3 可达 -> 1a 不支持
        },
        {
          index: 4,
          keys: {
            k1: { layerSwitch: { kind: "mo", targetLayer: 1 } }, // L1 <-> L4 互环
            k4: { code: "F9", label: "F9" },
          },
        },
      ],
    };

    // 循环保护下可正常解析 L1 -> L4 的 F9
    const f9 = resolveLogicalKeyInLayout(cyclicLayout, "F9");
    expect(f9.status).toBe("layered");
    // DF / OSL 在 1a 明确不支持
    expect(resolveLogicalKeyInLayout(cyclicLayout, "F10").status).toBe("missing");
    expect(resolveLogicalKeyInLayout(cyclicLayout, "F11").status).toBe("missing");
  });

  it("detects modifier-unavailable when active layer overwrites Ctrl, and does not falsely flag custom modifiers", () => {
    const ny43 = createNy43Fixture();

    // Ctrl + F1：L1 上 Ctrl 透明穿透可用 -> layered
    const ctrlF1 = resolveBindingInLayout(ny43, "F1", ["Ctrl"]);
    expect(ctrlF1.status).toBe("layered");

    // Ctrl + F12：L2 覆盖了唯一的 Ctrl 为 Mute -> modifier-unavailable（不返回成功路径）
    const ctrlF12 = resolveBindingInLayout(ny43, "F12", ["Ctrl"]);
    expect(ctrlF12.status).toBe("modifier-unavailable");
    if (ctrlF12.status === "modifier-unavailable") {
      expect(ctrlF12.unavailableModifiers).toEqual(["Ctrl"]);
      expect(ctrlF12.blockedPaths.length).toBeGreaterThanOrEqual(1);
    }

    // Ctrl + Home：L2 上 Ctrl 被覆盖不可用，但 L1 上 Ctrl 可用 -> 自动跳过 L2 选用 L1
    const ctrlHome = resolveBindingInLayout(ny43, "Home", ["Ctrl"]);
    expect(ctrlHome.status).toBe("layered");
    if (ctrlHome.status === "layered") {
      expect(ctrlHome.primary.targetLayer).toBe(1);
      expect(ctrlHome.blockedPaths.length).toBeGreaterThanOrEqual(1);
    }

    // 自定义修饰键（非标准 Ctrl/Shift/Alt/Meta，如 Space / CapsLock / CustomMod）不误报 modifier-unavailable
    const customSpaceF1 = resolveBindingInLayout(ny43, "F1", ["Space"]);
    expect(customSpaceF1.status).toBe("layered");
    const customCapsF1 = resolveBindingInLayout(ny43, "F1", ["CapsLock"]);
    expect(customCapsF1.status).toBe("layered");
    const customWithCtrlF1 = resolveBindingInLayout(ny43, "F1", ["Ctrl", "CapsLock"]);
    expect(customWithCtrlF1.status).toBe("layered");
  });

  it("supports manualMappings-only layouts with modifier combos and blocks when trigger or target occupies modifier key", () => {
    const manualOnlyLayout: KeyboardLayout = {
      id: "ny43-manual",
      name: "NY43 Manual",
      width: 5,
      height: 1,
      source: "kle",
      keys: [
        { id: "k_ctrl", code: "ControlLeft", label: "Ctrl", x: 0, y: 0, w: 1, h: 1, isModifier: true, modifier: "Ctrl" },
        { id: "k_t", code: "KeyT", label: "T", x: 1, y: 0, w: 1, h: 1 },
        { id: "k_y", code: "KeyY", label: "Y", x: 2, y: 0, w: 1, h: 1 },
        { id: "k_tt1", code: "TT1", label: "TT1", x: 3, y: 0, w: 1, h: 1 },
      ],
      manualMappings: [
        // 正常：TT1 + T -> F1，不占用 Ctrl
        {
          code: "F1",
          triggers: [{ keyId: "k_tt1", kind: "tt" }],
          targetKeyId: "k_t",
          layerIndex: 1,
        },
        // 换层键占用了 Ctrl 物理位
        {
          code: "F2",
          triggers: [{ keyId: "k_ctrl", kind: "mo" }],
          targetKeyId: "k_y",
          layerIndex: 1,
        },
        // 目标键占用了 Ctrl 物理位
        {
          code: "F3",
          triggers: [{ keyId: "k_tt1", kind: "tt" }],
          targetKeyId: "k_ctrl",
          layerIndex: 1,
        },
      ],
    };

    // Ctrl + F1 正常通过
    const ok = resolveBindingInLayout(manualOnlyLayout, "F1", ["Ctrl"]);
    expect(ok.status).toBe("layered");
    if (ok.status === "layered") {
      expect(ok.primary.source).toBe("manual");
      expect(formatAccessPathLabel(ok.primary)).toBe("TT1+T");
    }

    // 换层键占用 Ctrl 物理位 -> Ctrl + F2 拦截
    const blockedByTrigger = resolveBindingInLayout(manualOnlyLayout, "F2", ["Ctrl"]);
    expect(blockedByTrigger.status).toBe("modifier-unavailable");
    if (blockedByTrigger.status === "modifier-unavailable") {
      expect(blockedByTrigger.unavailableModifiers).toEqual(["Ctrl"]);
    }
    // 不带 Ctrl 时 F2 可用
    expect(resolveLogicalKeyInLayout(manualOnlyLayout, "F2").status).toBe("layered");

    // 目标键占用 Ctrl 物理位 -> Ctrl + F3 拦截
    const blockedByTarget = resolveBindingInLayout(manualOnlyLayout, "F3", ["Ctrl"]);
    expect(blockedByTarget.status).toBe("modifier-unavailable");
    if (blockedByTarget.status === "modifier-unavailable") {
      expect(blockedByTarget.unavailableModifiers).toEqual(["Ctrl"]);
    }
  });

  it("migrates legacy layouts without key ids deterministically and prevents mapping drift when inserting or deleting other keys", () => {
    // 旧配列 JSON：无 id、无 matrix
    const legacyRaw = JSON.stringify({
      version: 1,
      id: "legacy-40",
      name: "Legacy 40",
      width: 4,
      height: 1,
      source: "kle",
      keys: [
        { code: "Escape", label: "Esc", x: 0, y: 0, w: 1, h: 1 },
        { code: "KeyT", label: "T", x: 1, y: 0, w: 1, h: 1 },
        { code: "TT1", label: "TT1", x: 2, y: 0, w: 1, h: 1 },
      ],
    });

    // 1) 读入时按确定性规则生成稳定 id
    const parsed = parseCustomLayoutJson(legacyRaw);
    const idT = generateDeterministicKeyId({ x: 1, y: 0, code: "KeyT" });
    const idTT1 = generateDeterministicKeyId({ x: 2, y: 0, code: "TT1" });
    expect(parsed.keys[1]?.id).toBe(idT);
    expect(parsed.keys[2]?.id).toBe(idTT1);

    // 2) 添加层与手动映射并保存（落盘稳定 id）
    const withLayers: KeyboardLayout = ensureLayoutKeyIds({
      ...parsed,
      layers: [
        {
          index: 1,
          keys: {
            [idT]: { code: "F1", label: "F1" },
          },
        },
      ],
      manualMappings: [
        {
          code: "F2",
          triggers: [{ keyId: idTT1, kind: "tt" }],
          targetKeyId: idT,
          layerIndex: 1,
        },
      ],
    });
    const saved = parseCustomLayoutJson(serializeCustomLayout(withLayers));

    // 3) 在开头插入新键 + 删除原 Esc 键，改变所有后续按键的数组下标
    const mutated: KeyboardLayout = {
      ...saved,
      keys: [
        { code: "KeyX", label: "X", x: 3, y: 0, w: 1, h: 1 },
        { code: "KeyY", label: "Y", x: 4, y: 0, w: 1, h: 1 },
        saved.keys[1]!, // 原下标 1 -> 现下标 2
        saved.keys[2]!, // 原下标 2 -> 现下标 3
      ],
    };

    const idx = buildLayoutKeyIdIndex(mutated);
    expect(idx.byId.get(idT)?.code).toBe("KeyT");
    expect(idx.byId.get(idTT1)?.code).toBe("TT1");

    const f1After = resolveLogicalKeyInLayout(mutated, "F1");
    expect(f1After.status).toBe("layered");
    if (f1After.status === "layered") {
      expect(f1After.primary.targetKeyId).toBe(idT);
      expect(formatAccessPathLabel(f1After.primary)).toBe("TT1+T");
    }

    const f2After = resolveLogicalKeyInLayout(mutated, "F2");
    expect(f2After.status).toBe("layered");
    if (f2After.status === "layered") {
      expect(f2After.primary.targetKeyId).toBe(idT);
    }

    // 换层方式文案检查（含窄键帽 compact 模式）
    expect(formatLayerSwitchMode("mo", "zh")).toBe("按住");
    expect(formatLayerSwitchMode("tt", "zh")).toBe("点按切换 / 按住");
    expect(formatLayerSwitchMode("lt", "en")).toBe("Hold for layer / Tap key");
    expect(formatLayerSwitchState("tg", "zh")).toBe("已切换");
    expect(formatLayerSwitchState("tt", "zh")).toBe("按住 / 已切换");
    expect(formatLayerSwitchState("tt", "en")).toBe("Held / Toggled");
    expect(formatLayerSwitchState("tt", "zh", { compact: true })).toBe("切层中");
    expect(formatLayerSwitchState("tt", "en", { compact: true })).toBe("Layer");
    expect(formatLayerSwitchState("mo", "zh", { compact: true })).toBe("按住切层");
    expect(formatLayerSwitchState("mo", "en", { compact: true })).toBe("Hold");
  });

  it("collects reachable layout layers, projects layer views, matches paths in searchBindings, and exports layer title + path tags in SVG", () => {
    const ny43 = createNy43Fixture();
    const km: Keymap = {
      version: 1,
      app: "SolidCraft",
      layout: ny43.id,
      bindings: [
        { mods: [], code: "KeyQ", action: "圆心直径", note: "", category: "草图" },
        { mods: [], code: "F1", action: "帮助文档", note: "", category: "软件" },
        { mods: ["Ctrl"], code: "F12", action: "导出配置", note: "", category: "软件" },
      ],
    };

    const reachable = collectReachableLayoutLayers(ny43, km.bindings.filter((b) => b.mods.length === 0));
    expect(reachable).toHaveLength(1);
    expect(reachable[0]?.layerIndex).toBe(1);
    expect(reachable[0]?.count).toBe(1);

    // 投影到 L1：0,5 变为 F1，3,3 标记为换层触发键，其余未覆盖键为透明穿透
    const projected = projectLayoutForLayer(ny43, 1);
    expect(projected.triggerKeyStates["3,3"]).toBe("tt");
    expect(projected.layout.keys.find((k) => k.id === "0,5")?.code).toBe("F1");
    expect(projected.transparentKeyIds.has("0,0")).toBe(true);

    // 搜索支持按路径关键词（TT1）匹配并携带 accessPathLabel 与 accessLayerIndex
    const byPath = searchBindings(km, "TT1", ny43);
    expect(byPath).toHaveLength(1);
    expect(byPath[0]?.binding.code).toBe("F1");
    expect(byPath[0]?.matchedFields).toContain("path");
    expect(byPath[0]?.accessPathLabel).toBe("TT1+T");
    expect(byPath[0]?.accessLayerIndex).toBe(1);

    // SVG 导出：基础层标题不带层标识、列表带 ⟨TT1+T⟩；非基础层 L1 标题带「层 1」且键帽重画为 F1
    const baseSvg = renderKeymapSvg({
      keymap: km,
      layout: ny43,
      layers: [[]],
      compactMode: false,
      activeLayoutLayer: 0,
      locale: "zh",
    });
    expect(baseSvg.svg).not.toContain("层 1");
    expect(baseSvg.svg).toContain("⟨TT1+T⟩");

    const l1Svg = renderKeymapSvg({
      keymap: km,
      layout: ny43,
      layers: [[]],
      compactMode: false,
      activeLayoutLayer: 1,
      locale: "zh",
    });
    expect(l1Svg.svg).toContain("层 1");
    expect(l1Svg.svg).toContain("F1");
    expect(l1Svg.svg).toContain("⟨TT1+T⟩");
    // 宽键帽 TT1 (2.25u) 保持完整状态文案，1u 窄换层键 TT2 使用紧凑文案「已激活」
    expect(l1Svg.svg).toContain("按住 / 已切换");

    const l2Svg = renderKeymapSvg({
      keymap: km,
      layout: ny43,
      layers: [[]],
      compactMode: false,
      activeLayoutLayer: 2,
      locale: "zh",
    });
    expect(l2Svg.svg).toContain("按住切层");
  });

  it("unlocks LT trigger when multiple L1 triggers exist and unlocks any trigger key with an explicit L1 output", () => {
    const dualEntryBoard: KeyboardLayout = {
      id: "dual-entry-board",
      name: "Dual Entry",
      width: 3,
      height: 1,
      keys: [
        { id: "0,0", code: "KeyA", label: "A", x: 0, y: 0, w: 1, h: 1 },
        { id: "0,1", code: "MO1", label: "MO(1)", x: 1, y: 0, w: 1, h: 1 },
        { id: "0,2", code: "KeyS", label: "S", x: 2, y: 0, w: 1, h: 1 },
      ],
      layers: [
        {
          index: 0,
          name: "Base",
          keys: {
            "0,0": {
              code: "KeyA",
              label: "A",
              layerSwitch: { kind: "lt", targetLayer: 1 },
            },
            "0,1": {
              code: "MO1",
              label: "MO(1)",
              layerSwitch: { kind: "mo", targetLayer: 1 },
            },
            "0,2": { code: "KeyS", label: "S" },
          },
        },
        {
          index: 1,
          name: "L1",
          keys: {
            "0,0": { transparent: true },
            "0,1": { transparent: true },
            "0,2": { code: "F2", label: "F2" },
          },
        },
      ],
    };

    const projected = projectLayoutForLayer(dualEntryBoard, 1);
    // 多入口下 LT(1, A) 不再锁死，仅 MO(1) 标记为按住切层键
    expect(projected.triggerKeyStates["0,0"]).toBeUndefined();
    expect(projected.triggerKeyStates["0,1"]).toBe("mo");

    // 若 L1 为 MO(1) 所在物理位指定了独立输出，则也解锁为可编辑键
    const overriddenBoard: KeyboardLayout = {
      ...dualEntryBoard,
      layers: [
        dualEntryBoard.layers![0]!,
        {
          index: 1,
          name: "L1",
          keys: {
            "0,0": { transparent: true },
            "0,1": { code: "F1", label: "F1" },
            "0,2": { code: "F2", label: "F2" },
          },
        },
      ],
    };
    const projectedOverridden = projectLayoutForLayer(overriddenBoard, 1);
    expect(projectedOverridden.triggerKeyStates["0,1"]).toBeUndefined();
    expect(projectedOverridden.layout.keys.find((k) => k.id === "0,1")?.code).toBe("F1");
  });

  it("prefers minimal physical key count for combo-key outputs (e.g. L1 MEH(KC_P) 2 keys vs base 4 keys) and supports subset modifiers", () => {
    const comboBoard: KeyboardLayout = {
      id: "combo-board",
      name: "Combo Board",
      width: 6,
      height: 1,
      source: "kle",
      keys: [
        { id: "k_ctrl", code: "ControlLeft", label: "Ctrl", x: 0, y: 0, w: 1, h: 1, isModifier: true, modifier: "Ctrl" },
        { id: "k_shift", code: "ShiftLeft", label: "Shift", x: 1, y: 0, w: 1, h: 1, isModifier: true, modifier: "Shift" },
        { id: "k_alt", code: "AltLeft", label: "Alt", x: 2, y: 0, w: 1, h: 1, isModifier: true, modifier: "Alt" },
        { id: "k_p", code: "KeyP", label: "P", x: 3, y: 0, w: 1, h: 1 },
        { id: "k_x", code: "KeyX", label: "X", x: 4, y: 0, w: 1, h: 1 },
        { id: "k_fn", code: "MO1", label: "Fn", x: 5, y: 0, w: 1, h: 1 },
      ],
      layers: [
        {
          index: 0,
          name: "Base",
          keys: {
            k_ctrl: { code: "ControlLeft", label: "Ctrl" },
            k_shift: { code: "ShiftLeft", label: "Shift" },
            k_alt: { code: "AltLeft", label: "Alt" },
            k_p: { code: "KeyP", label: "P" },
            k_x: { code: "KeyX", label: "X" },
            k_fn: { code: "MO1", label: "Fn", layerSwitch: { kind: "mo", targetLayer: 1 } },
          },
        },
        {
          index: 1,
          name: "L1",
          keys: {
            k_ctrl: { transparent: true },
            k_shift: { transparent: true },
            k_alt: { transparent: true },
            k_p: { code: "KeyP", mods: ["Ctrl", "Shift", "Alt"], label: "Ctrl+Shift+Alt+P" },
            k_x: { code: "KeyX", mods: ["Ctrl"], label: "Ctrl+X" },
            k_fn: { transparent: true },
          },
        },
      ],
    };

    // Ctrl+Shift+Alt+P：L1 MEH(KC_P) 只需 Fn+P (2 键)，优于基础层直按 (4 键)
    const mehRes = resolveBindingInLayout(comboBoard, "KeyP", ["Ctrl", "Shift", "Alt"]);
    expect(mehRes.status).toBe("layered");
    if (mehRes.status === "layered") {
      expect(mehRes.primary.targetLayer).toBe(1);
      expect(mehRes.primary.physicalKeyCount).toBe(2);
      expect(formatAccessPathLabel(mehRes.primary)).toBe("Fn+P");
      expect(mehRes.alternatives.some((p) => p.targetLayer === 0 && p.physicalKeyCount === 4)).toBe(true);
    }

    // Ctrl+Shift+X：基础层直按 3 键 (Ctrl+Shift+X)，L1 LCTL(KC_X) 需 Shift+Fn+X 也是 3 键，按 triggers.length 基础层直按胜出
    const partialRes = resolveBindingInLayout(comboBoard, "KeyX", ["Ctrl", "Shift"]);
    expect(partialRes.status).toBe("direct");

    // 单独 P（无修饰键）：L1 的 MEH(KC_P) 不会误匹配无修饰键绑定，直接走基础层 direct
    const plainP = resolveBindingInLayout(comboBoard, "KeyP", []);
    expect(plainP.status).toBe("direct");

    // 序列化再反序列化自定义配列后，LayerKeyAction 的 mods / unrecognized / rawToken 不得丢失
    const layoutWithMeta: KeyboardLayout = {
      ...comboBoard,
      layers: [
        comboBoard.layers![0]!,
        {
          ...comboBoard.layers![1]!,
          keys: {
            ...comboBoard.layers![1]!.keys,
            k_macro: { unrecognized: true, rawToken: "MACRO(0)", label: "M0" },
          },
        },
      ],
    };
    const roundTripped = parseCustomLayoutJson(serializeCustomLayout(layoutWithMeta));
    const l1 = roundTripped.layers?.find((l) => l.index === 1);
    expect(l1?.keys["k_p"]?.mods).toEqual(["Ctrl", "Shift", "Alt"]);
    expect(l1?.keys["k_x"]?.mods).toEqual(["Ctrl"]);
    expect(l1?.keys["k_macro"]).toEqual({
      unrecognized: true,
      rawToken: "MACRO(0)",
      label: "M0",
    });
  });
});
