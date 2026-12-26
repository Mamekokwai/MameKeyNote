import { describe, expect, it } from "vitest";
import {
  applyQmkKeymapJsonToLayout,
  applyViaBackupToLayout,
  countLegacyFirmwarePlaceholderKeys,
  formatAccessPathLabel,
  importQmkLayoutPair,
  importViaLayoutPair,
  parseCustomLayoutJson,
  parseFirmwareKeycodeToAction,
  parseQmkInfoJson,
  parseViaDefinitionJson,
  projectLayoutForLayer,
  renderKeymapSvg,
  resolveBindingInLayout,
  resolveEffectiveLayerKeys,
  serializeCustomLayout,
  ViaQmkParseError,
  type KeyboardLayout,
  type Keymap,
} from "../src/index.js";

/**
 * 真实 NY43 VIA 键盘定义夹具（ny43.json）
 */
const NY43_VIA_DEFINITION = {
  name: "Ny-43",
  vendorId: "0xAAAA",
  productId: "0xAADA",
  menus: ["qmk_rgb_matrix"],
  keycodes: ["qmk_lighting"],
  matrix: {
    rows: 4,
    cols: 12,
  },
  layouts: {
    keymap: [
      ["0,0", "0,1", "0,2", "0,3", "0,4", "0,5", "0,6", "0,7", "0,8", "0,9", "0,10", "0,11"],
      [{ w: 1.25 }, "1,0", "1,1", "1,2", "1,3", "1,4", "1,5", "1,6", "1,7", "1,8", "1,9", { w: 1.75 }, "1,10"],
      [{ w: 1.75 }, "2,0", "2,1", "2,2", "2,3", "2,4", "2,5", "2,6", "2,7", { w: 1.25 }, "2,8", "2,9", "2,10"],
      ["3,0", "3,1", "3,2", { w: 2.75 }, "3,3", { w: 2.25 }, "3,5", "3,6", "3,7", "3,8", "3,9"],
    ],
  },
};

/**
 * 真实 NY43 VIA 键位备份夹具（ny_43.layout.json）
 */
const NY43_VIA_BACKUP = {
  name: "Ny-43",
  vendorProductId: 2863311578,
  macros: ["{KC_F24}", "{KC_F13}"],
  layers: [
    [
      "KC_ESC", "KC_Q", "KC_W", "KC_E", "KC_R", "KC_T", "KC_Y", "KC_U", "KC_I", "KC_O", "KC_P", "KC_BSPC",
      "KC_TAB", "KC_A", "KC_S", "KC_D", "KC_F", "KC_G", "KC_H", "KC_J", "KC_K", "KC_L", "KC_ENT", "KC_NO",
      "KC_LSFT", "KC_Z", "KC_X", "KC_C", "KC_V", "KC_B", "KC_N", "KC_M", "KC_COMM", "KC_UP", "KC_DOT", "KC_NO",
      "KC_LCTL", "KC_LGUI", "KC_LALT", "KC_SPC", "KC_NO", "TT(1)", "TT(2)", "KC_LEFT", "KC_DOWN", "KC_RGHT", "KC_NO", "KC_NO",
    ],
    [
      "KC_GRV", "KC_7", "KC_8", "KC_9", "KC_MINS", "KC_F1", "KC_F2", "KC_F3", "KC_F4", "KC_LBRC", "KC_RBRC", "KC_BSPC",
      "KC_CAPS", "KC_4", "KC_5", "KC_6", "KC_EQL", "KC_F5", "KC_F6", "KC_F7", "KC_SCLN", "KC_QUOT", "KC_ENT", "KC_NO",
      "KC_RSFT", "KC_1", "KC_2", "KC_3", "KC_PDOT", "KC_F8", "KC_F9", "KC_F10", "KC_SLSH", "KC_PGUP", "KC_BSLS", "KC_NO",
      "KC_RCTL", "KC_ENT", "KC_0", "KC_SPC", "KC_NO", "TT(1)", "KC_F11", "KC_F12", "KC_PGDN", "KC_DEL", "KC_NO", "KC_NO",
    ],
    [
      "TO(0)", "RM_SPDU", "RM_SPDD", "KC_BRIU", "KC_BRID", "KC_F13", "KC_F14", "KC_F15", "KC_F16", "KC_F17", "KC_F18", "KC_F19",
      "KC_NLCK", "RM_TOGG", "RM_PREV", "RM_NEXT", "RM_HUEU", "RM_HUED", "RM_SATU", "RM_SATD", "RM_VALU", "RM_VALD", "RESET", "KC_NO",
      "KC_TRNS", "KC_PSCR", "KC_CUT", "KC_COPY", "KC_PASTE", "MAGIC_TOGGLE_NKRO", "MACRO(0)", "MACRO(1)", "KC_MPLY", "KC_VOLU", "KC_MUTE", "KC_NO",
      "KC_F20", "KC_F21", "KC_F22", "KC_F23", "KC_NO", "KC_F24", "TT(2)", "KC_MPRV", "KC_VOLD", "KC_MNXT", "KC_NO", "KC_NO",
    ],
  ],
  encoders: [],
};

describe("viaQmk: VIA definition + backup & QMK info.json + keymap.json import (stage 1b-1)", () => {
  it("imports real NY43 VIA pair with matrix alignment, 5 skipped empty slots, VID/PID check, and 1a resolver compatibility", () => {
    const res = importViaLayoutPair(NY43_VIA_DEFINITION, NY43_VIA_BACKUP);
    expect(res.status).toBe("applied");
    expect(res.alignmentMode).toBe("matrix");
    expect(res.layerCount).toBe(3);
    expect(res.skippedEmptySlots).toBe(5);
    expect(res.layout.keys).toHaveLength(43);
    expect(res.layout.viaMeta?.vendorProductId).toBe(2863311578);
    expect(res.layout.viaMeta?.matrix).toEqual({ rows: 4, cols: 12 });

    // 基础层键帽已同步填充，而非满屏 "0,0"
    const key05 = res.layout.keys.find((k) => k.id === "0,5");
    expect(key05?.code).toBe("KeyT");
    expect(key05?.label).toBe("T");
    const key35 = res.layout.keys.find((k) => k.id === "3,5");
    expect(key35?.code).toBe("TT1");
    expect(key35?.label).toBe("TT(1)");

    // 与 1a 解析器联动：F1 经由 TT(1)+T，F13 经由 TT(2)+T；同位 TT(1) 与 TO(0) 不死循环
    const f1 = resolveBindingInLayout(res.layout, "F1", []);
    expect(f1.status).toBe("layered");
    if (f1.status === "layered") {
      expect(f1.primary.targetLayer).toBe(1);
      expect(formatAccessPathLabel(f1.primary)).toBe("TT(1)+T");
    }

    const f13 = resolveBindingInLayout(res.layout, "F13", []);
    expect(f13.status).toBe("layered");
    if (f13.status === "layered") {
      expect(f13.primary.targetLayer).toBe(2);
      expect(formatAccessPathLabel(f13.primary)).toBe("TT(2)+T");
    }

    // 同族左右修饰键替换：L1 中 KC_LCTL -> KC_RCTL、KC_LSFT -> KC_RSFT 均保持可用
    expect(resolveBindingInLayout(res.layout, "F1", ["Ctrl"]).status).toBe("layered");
    expect(resolveBindingInLayout(res.layout, "F1", ["Shift"]).status).toBe("layered");

    // L1 中 KC_LALT 被替换为 KC_0 -> Alt+F1 判定为 modifier-unavailable
    const altF1 = resolveBindingInLayout(res.layout, "F1", ["Alt"]);
    expect(altF1.status).toBe("modifier-unavailable");
    if (altF1.status === "modifier-unavailable") {
      expect(altF1.unavailableModifiers).toEqual(["Alt"]);
    }

    // L2 中 KC_LCTL 被替换为 KC_F20 -> Ctrl+F13 判定为 modifier-unavailable；Shift 透传仍可用
    const ctrlF13 = resolveBindingInLayout(res.layout, "F13", ["Ctrl"]);
    expect(ctrlF13.status).toBe("modifier-unavailable");
    if (ctrlF13.status === "modifier-unavailable") {
      expect(ctrlF13.unavailableModifiers).toEqual(["Ctrl"]);
    }
    expect(resolveBindingInLayout(res.layout, "F13", ["Shift"]).status).toBe("layered");

    // 序列化往返完整保留 viaMeta / matrix / layers
    const roundTripped = parseCustomLayoutJson(serializeCustomLayout(res.layout));
    expect(roundTripped.viaMeta).toEqual(res.layout.viaMeta);
    expect(roundTripped.layers).toHaveLength(3);
  });

  it("gracefully degrades firmware/RGB/macro keys with readable labels and never leaks FW_ prefix in layer view or SVG export", () => {
    const res = importViaLayoutPair(NY43_VIA_DEFINITION, NY43_VIA_BACKUP);
    expect(res.firmwareFallbackCount).toBeGreaterThanOrEqual(15);

    // 核对单键解析（非标准固件/灯效/宏键保留 unrecognized: true 与 rawToken）
    expect(parseFirmwareKeycodeToAction("RM_TOGG").action).toEqual({
      code: "FW_RM_TOGG",
      label: "RGB Tog",
      unrecognized: true,
      rawToken: "RM_TOGG",
    });
    expect(parseFirmwareKeycodeToAction("RESET").action).toEqual({
      code: "FW_RESET",
      label: "Boot",
      unrecognized: true,
      rawToken: "RESET",
    });
    expect(parseFirmwareKeycodeToAction("MAGIC_TOGGLE_NKRO").action).toEqual({
      code: "FW_MAGIC_TOGGLE_NKRO",
      label: "NKRO",
      unrecognized: true,
      rawToken: "MAGIC_TOGGLE_NKRO",
    });
    expect(parseFirmwareKeycodeToAction("MACRO(0)").action).toEqual({
      code: "FW_MACRO_0",
      label: "M0",
      unrecognized: true,
      rawToken: "MACRO(0)",
    });
    expect(parseFirmwareKeycodeToAction("KC_F24").action).toEqual({
      code: "F24",
      label: "F24",
    });

    // 层 2 投影与 SVG 导出绝不露出 FW_ 前缀
    const l2Projected = projectLayoutForLayer(res.layout, 2);
    for (const k of l2Projected.layout.keys) {
      expect(k.label.startsWith("FW_")).toBe(false);
    }
    expect(l2Projected.layout.keys.find((k) => k.id === "1,1")?.label).toBe("RGB Tog");
    expect(l2Projected.layout.keys.find((k) => k.id === "1,10")?.label).toBe("Boot");
    expect(l2Projected.layout.keys.find((k) => k.id === "2,6")?.label).toBe("M0");

    const km: Keymap = {
      version: 1,
      app: "Ny43Demo",
      layout: res.layout.id,
      bindings: [{ mods: [], code: "F13", action: "宏触发", note: "", category: "软件" }],
    };
    const svg = renderKeymapSvg({
      keymap: km,
      layout: res.layout,
      layers: [[]],
      compactMode: false,
      activeLayoutLayer: 2,
      locale: "zh",
    });
    expect(svg.svg).toContain("Boot");
    expect(svg.svg).toContain("NKRO");
    expect(svg.svg).toContain("M0");
    expect(svg.svg).not.toContain("FW_");
  });

  it("enforces paired files for new VIA/QMK layouts and blocks mismatched VID/PID backups", () => {
    expect(() => importViaLayoutPair(NY43_VIA_DEFINITION, "")).toThrowError(ViaQmkParseError);
    expect(() => importViaLayoutPair("", NY43_VIA_BACKUP)).toThrowError(ViaQmkParseError);

    try {
      importViaLayoutPair(NY43_VIA_DEFINITION, {
        ...NY43_VIA_BACKUP,
        vendorProductId: 0x12345678,
      });
      expect.unreachable("should throw VID_PID_MISMATCH");
    } catch (err) {
      expect(err).toBeInstanceOf(ViaQmkParseError);
      expect((err as ViaQmkParseError).code).toBe("VID_PID_MISMATCH");
      expect((err as Error).message).toContain("0xAAAA:0xAADA");
      expect((err as Error).message).toContain("0x1234:0x5678");
    }
  });

  it("re-imports VIA backup onto an existing layout while refreshing layer 0 + layers and preserving geometry, stable ids, viaMeta, and manualMappings", () => {
    const initial = importViaLayoutPair(NY43_VIA_DEFINITION, NY43_VIA_BACKUP);
    const withManual: KeyboardLayout = {
      ...initial.layout,
      manualMappings: [
        {
          code: "Help",
          triggers: [{ keyId: "3,5", kind: "tt" }],
          targetKeyId: "0,1",
          layerIndex: 1,
        },
      ],
    };

    // 用户在 VIA 中将第 0 层 0,1 (Q) 改为 KC_A，将第 1 层 0,5 (F1) 改为 KC_F2
    const modifiedBackup = structuredClone(NY43_VIA_BACKUP);
    modifiedBackup.layers[0]![1] = "KC_A";
    modifiedBackup.layers[1]![5] = "KC_F2";

    const reimported = applyViaBackupToLayout(withManual, modifiedBackup);
    expect(reimported.status).toBe("applied");
    expect(reimported.layout.keys.find((k) => k.id === "0,1")?.code).toBe("KeyA");
    expect(reimported.layout.keys.find((k) => k.id === "0,1")?.x).toBe(1);
    expect(reimported.layout.keys.find((k) => k.id === "3,5")?.code).toBe("TT1");
    expect(reimported.layout.viaMeta).toEqual(withManual.viaMeta);
    expect(reimported.layout.manualMappings).toEqual(withManual.manualMappings);

    const effL1 = resolveEffectiveLayerKeys(reimported.layout, [0, 1]);
    expect(effL1.find((k) => k.keyId === "0,5")?.code).toBe("F2");
  });

  it("never silently aligns matrix-less KLE layouts: requires preview confirmation when counts match and rejects mismatches", () => {
    const parsedDef = parseViaDefinitionJson(NY43_VIA_DEFINITION);
    // 构造无 matrix 坐标的纯 KLE 配列（43 键）
    const pureKle43: KeyboardLayout = {
      ...parsedDef.layout,
      viaMeta: undefined,
      keys: parsedDef.layout.keys.map(({ matrix: _m, ...rest }) => rest),
    };

    // 键数匹配（48 槽剔除 5 个全层 KC_NO 空槽 = 43 键）：未确认前返回 needs-confirmation + 预览
    const preview = applyViaBackupToLayout(pureKle43, NY43_VIA_BACKUP);
    expect(preview.status).toBe("needs-confirmation");
    expect(preview.alignmentMode).toBe("sequential-fallback");
    expect(preview.skippedEmptySlots).toBe(5);
    expect(preview.alignmentPreview).toHaveLength(43);
    expect(preview.alignmentPreview[0]?.nextLabel).toBe("Esc");
    expect(preview.layout.layers).toBeUndefined();

    // 用户确认后正式应用
    const confirmed = applyViaBackupToLayout(pureKle43, NY43_VIA_BACKUP, {
      confirmedAlignment: true,
    });
    expect(confirmed.status).toBe("applied");
    expect(confirmed.layout.layers).toHaveLength(3);

    // 物理键数不符（删掉 1 个键变为 42 键）-> 直接拒绝并提示补充定义文件
    const pureKle42: KeyboardLayout = {
      ...pureKle43,
      keys: pureKle43.keys.slice(0, 42),
    };
    try {
      applyViaBackupToLayout(pureKle42, NY43_VIA_BACKUP, { confirmedAlignment: true });
      expect.unreachable("should throw KEY_COUNT_MISMATCH");
    } catch (err) {
      expect(err).toBeInstanceOf(ViaQmkParseError);
      expect((err as ViaQmkParseError).code).toBe("KEY_COUNT_MISMATCH");
      expect((err as Error).message).toContain("43");
      expect((err as Error).message).toContain("42");
    }
  });

  it("supports VIA layouts.labels optional physical choices by picking choice 0 by default and filtering non-selected keys", () => {
    const defWithOptions = {
      name: "SplitSpace",
      matrix: { rows: 1, cols: 3 },
      layouts: {
        labels: [["Bottom Row", "Full Space", "Split Space"]],
        keymap: [
          [
            { w: 3 }, "0,0\n\n\n0,0",
            { x: -3, w: 1.5 }, "0,0\n\n\n0,1",
            { w: 1.5 }, "0,1\n\n\n0,1",
            "0,2",
          ],
        ],
      },
    };

    const def0 = parseViaDefinitionJson(defWithOptions);
    expect(def0.layoutOptions).toHaveLength(1);
    expect(def0.layout.keys).toHaveLength(2); // 0,0 (Full Space) + 0,2

    const def1 = parseViaDefinitionJson(defWithOptions, { layoutChoices: { 0: 1 } });
    expect(def1.layout.keys).toHaveLength(3); // 0,0 + 0,1 + 0,2
  });

  it("imports QMK info.json + keymap.json strictly by keymap.layout physical key order and rejects mismatched key counts", () => {
    const qmkInfo = {
      keyboard_name: "MiniPad",
      usb: { vid: "0xFEED", pid: "0x0001" },
      layouts: {
        LAYOUT_ansi: {
          layout: [
            { matrix: [0, 0], x: 0, y: 0, w: 1, h: 1 },
            { matrix: [0, 1], x: 1, y: 0, w: 1, h: 1 },
            { matrix: [1, 0], x: 0, y: 1, w: 1, h: 1 },
            { matrix: [1, 1], x: 1, y: 1, w: 1, h: 1 },
          ],
        },
        LAYOUT_split: {
          layout: [
            { matrix: [0, 0], x: 0, y: 0, w: 1, h: 1 },
            { matrix: [0, 1], x: 1, y: 0, w: 1, h: 1 },
            { matrix: [1, 0], x: 0, y: 1, w: 1, h: 1 },
            { matrix: [1, 1], x: 1, y: 1, w: 1, h: 1 },
            { matrix: [1, 2], x: 2, y: 1, w: 1, h: 1 },
          ],
        },
      },
    };
    const qmkKeymap = {
      version: 1,
      keyboard: "minipad",
      keymap: "default",
      layout: "LAYOUT_split",
      layers: [
        ["KC_LCTL", "KC_T", "KC_A", "LT(1, KC_SPC)", "MO(1)"],
        ["KC_TRNS", "KC_F1", "KC_NO", "KC_TRNS", "KC_TRNS"],
      ],
    };

    // 成对缺失检查
    expect(() => importQmkLayoutPair(qmkInfo, "")).toThrowError(ViaQmkParseError);
    expect(() => importQmkLayoutPair("", qmkKeymap)).toThrowError(ViaQmkParseError);

    // 自动按 keymap.layout = "LAYOUT_split" 匹配 5 键布局
    const imported = importQmkLayoutPair(qmkInfo, qmkKeymap);
    expect(imported.status).toBe("applied");
    expect(imported.alignmentMode).toBe("qmk-order");
    expect(imported.layout.keys).toHaveLength(5);
    expect(imported.layout.viaMeta?.qmkLayoutName).toBe("LAYOUT_split");

    const f1 = resolveBindingInLayout(imported.layout, "F1", ["Ctrl"]);
    expect(f1.status).toBe("layered");

    // 键数不符（用 4 键 LAYOUT_ansi 匹配 5 键 keymap）-> 直接拒绝
    const ansiInfo = parseQmkInfoJson(qmkInfo, { layoutName: "LAYOUT_ansi" });
    expect(() => applyQmkKeymapJsonToLayout(ansiInfo.layout, qmkKeymap)).toThrowError(
      ViaQmkParseError,
    );
  });

  it("tolerates duplicate matrix coordinates in VIA definitions by deriving unique stable key ids (e.g. AEK ISO 60 wired parallel keys)", () => {
    const dupDef = JSON.stringify({
      name: "Dup Matrix Board",
      vendorId: "0x1234",
      productId: "0x5678",
      matrix: { rows: 1, cols: 2 },
      layouts: {
        keymap: [["0,0", "0,0"]],
      },
    });
    const backup = JSON.stringify({
      name: "Dup Matrix Board",
      vendorProductId: 0x12345678,
      layers: [["KC_A", "KC_B"]],
    });

    const parsed = parseViaDefinitionJson(dupDef);
    expect(parsed.layout.keys.map((k) => k.id)).toEqual(["0,0", "0,0#2"]);
    expect(parsed.layout.keys[0]?.matrix).toEqual([0, 0]);
    expect(parsed.layout.keys[1]?.matrix).toEqual([0, 0]);

    const applied = importViaLayoutPair(dupDef, backup);
    expect(applied.status).toBe("applied");
    expect(applied.layout.keys).toHaveLength(2);
    expect(applied.layout.keys[0]?.code).toBe("KeyA");
    expect(applied.layout.keys[1]?.code).toBe("KeyA");
  });

  it("parses QMK/ZMK modifier wrappers, nested combos, VIA hex/numeric keycodes, preserves full labels, and marks unknown QK_* unrecognized", () => {
    // 仅使用内联夹具验证组合键解码
    expect(parseFirmwareKeycodeToAction("MEH(KC_P)").action).toEqual({
      code: "KeyP",
      mods: ["Ctrl", "Shift", "Alt"],
      label: "Ctrl+Shift+Alt+P",
      rawToken: "MEH(KC_P)",
    });
    expect(parseFirmwareKeycodeToAction("LCTL(KC_X)").action).toEqual({
      code: "KeyX",
      mods: ["Ctrl"],
      label: "Ctrl+X",
      rawToken: "LCTL(KC_X)",
    });
    expect(parseFirmwareKeycodeToAction("HYPR(KC_Q)").action).toEqual({
      code: "KeyQ",
      mods: ["Ctrl", "Shift", "Alt", "Meta"],
      label: "Ctrl+Shift+Alt+Meta+Q",
      rawToken: "HYPR(KC_Q)",
    });
    expect(parseFirmwareKeycodeToAction("LCTL(LSFT(KC_Z))").action).toEqual({
      code: "KeyZ",
      mods: ["Ctrl", "Shift"],
      label: "Ctrl+Shift+Z",
      rawToken: "LCTL(LSFT(KC_Z))",
    });
    expect(parseFirmwareKeycodeToAction("C_S_A(KC_A)").action).toEqual({
      code: "KeyA",
      mods: ["Ctrl", "Shift", "Alt"],
      label: "Ctrl+Shift+Alt+A",
      rawToken: "C_S_A(KC_A)",
    });
    expect(parseFirmwareKeycodeToAction("&kp LC(LS(Z))").action).toEqual({
      code: "KeyZ",
      mods: ["Ctrl", "Shift"],
      label: "Ctrl+Shift+Z",
      rawToken: "&kp LC(LS(Z))",
    });

    // VIA 16-bit QMK 键码：0x0313 = 787 = Ctrl(0x0100) | Shift(0x0200) | KC_P(0x0013)
    expect(parseFirmwareKeycodeToAction("0x0313").action).toEqual({
      code: "KeyP",
      mods: ["Ctrl", "Shift"],
      label: "Ctrl+Shift+P",
      rawToken: "0x0313",
    });
    expect(parseFirmwareKeycodeToAction("787").action).toEqual({
      code: "KeyP",
      mods: ["Ctrl", "Shift"],
      label: "Ctrl+Shift+P",
      rawToken: "787",
    });

    // 未知 QK_* 与 0x2000+ 区段标为未识别并保留 rawToken，不强行降级成普通键
    const unknownQk = parseFirmwareKeycodeToAction("QK_CUSTOM_SPECIAL_KEY");
    expect(unknownQk.isFirmwareFallback).toBe(true);
    expect(unknownQk.action.unrecognized).toBe(true);
    expect(unknownQk.action.rawToken).toBe("QK_CUSTOM_SPECIAL_KEY");
    expect(unknownQk.action.label).toBe("CUSTOM SPECIAL KEY");

    const unknownNumeric = parseFirmwareKeycodeToAction("0x7701");
    expect(unknownNumeric.isFirmwareFallback).toBe(true);
    expect(unknownNumeric.action.unrecognized).toBe(true);
    expect(unknownNumeric.action.rawToken).toBe("0x7701");
  });

  it("migrates legacy FW_* placeholder keys on VIA backup re-import while preserving stable ids and manualMappings", () => {
    const viaDef = JSON.stringify({
      name: "Legacy-Combo-Board",
      vendorId: "0x1234",
      productId: "0x5678",
      matrix: { rows: 1, cols: 4 },
      layouts: {
        keymap: [["0,0", "0,1", "0,2", "0,3"]],
      },
    });
    const parsedDef = parseViaDefinitionJson(viaDef);
    const legacyLayout: KeyboardLayout = {
      ...parsedDef.layout,
      layers: [
        {
          index: 0,
          name: "Base",
          keys: {
            "0,0": { code: "KeyP", label: "P" },
            "0,1": { code: "KeyX", label: "X" },
            "0,2": { code: "KeyQ", label: "Q" },
            "0,3": { code: "MO1", label: "MO(1)", layerSwitch: { kind: "mo", targetLayer: 1 } },
          },
        },
        {
          index: 1,
          name: "L1",
          keys: {
            "0,0": { code: "FW_MEH_KC_P", label: "MEH(KC P)" },
            "0,1": { code: "FW_LCTL_KC_X", label: "LCTL(KC X)" },
            "0,2": { code: "FW_0X0313", label: "0X0313" },
            "0,3": { transparent: true },
          },
        },
      ],
      manualMappings: [
        {
          code: "F13",
          triggers: [{ keyId: "0,3", kind: "mo" }],
          targetKeyId: "0,2",
          layerIndex: 1,
        },
      ],
    };

    expect(countLegacyFirmwarePlaceholderKeys(legacyLayout)).toBe(3);

    const backup = JSON.stringify({
      name: "Legacy-Combo-Board",
      vendorProductId: 0x12345678,
      layers: [
        ["KC_P", "KC_X", "KC_Q", "MO(1)"],
        ["MEH(KC_P)", "LCTL(KC_X)", 787, "KC_TRNS"],
      ],
    });
    const migrated = applyViaBackupToLayout(legacyLayout, backup);
    expect(migrated.status).toBe("applied");
    expect(countLegacyFirmwarePlaceholderKeys(migrated.layout)).toBe(0);
    expect(migrated.layout.keys.map((k) => k.id)).toEqual(["0,0", "0,1", "0,2", "0,3"]);
    expect(migrated.layout.manualMappings).toEqual(legacyLayout.manualMappings);
    expect(migrated.layout.layers?.[1]?.keys["0,0"]).toEqual({
      code: "KeyP",
      mods: ["Ctrl", "Shift", "Alt"],
      label: "Ctrl+Shift+Alt+P",
      rawToken: "MEH(KC_P)",
    });
    expect(migrated.layout.layers?.[1]?.keys["0,2"]).toEqual({
      code: "KeyP",
      mods: ["Ctrl", "Shift"],
      label: "Ctrl+Shift+P",
      rawToken: "787",
    });
  });
});
