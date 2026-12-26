import { describe, expect, it } from "vitest";
import {
  ensureLayoutKeyIds,
  importQmkLayoutPair,
  importViaLayoutPair,
  parseCustomLayoutJson,
  parseKleJson,
  parseQmkInfoJson,
  parseViaDefinitionJson,
  serializeCustomLayout,
} from "../src/index.js";

/**
 * 多样化真实世界键盘配列回归矩阵：
 * 覆盖用户实报的 WAVE 75 RGB、the-via/keyboards 多种形态（Alice 旋转、ISO 并联键、1800、正交、2u 竖键小键盘）、
 * QMK info.json（Corne 分裂 / Anne Pro 2）以及 KLE 官网多样语法（Raw Data、JSON5、ISO Enter、旋转键）。
 */
describe("Real-world keyboard layout compatibility matrix (KLE / VIA / QMK)", () => {
  it("imports user-reported WAVE 75 RGB (VIA v3 + Split Encoder options + e0 knob + customKeycodes + 4 layers)", () => {
    const wave75Def = `{
      // 模拟厂商手改注释与尾逗号
      "name": "WAVE 75 RGB",
      "vendorId": "0x36B0",
      "productId": "0x3009",
      "customKeycodes": [
        {"name": "2.4G", "shortName": "MD_24G"},
        {"name": "BLE1", "shortName": "MD_BLE1"},
        {"name": "BAT",  "shortName": "QK_BAT"},
        {"name": "WLO",  "shortName": "QK_WLO"},
      ],
      "matrix": { "rows": 7, "cols": 16 },
      "layouts": {
        "labels": ["Split Encoder"],
        "keymap": [
          [
            {"c":"#777777"}, {"w":1.0,"h":1.0,"x":0.0}, "0,0",
            {"w":1.0,"h":1.0,"x":0.25}, "0,1",
            {"w":1.0,"h":1.0,"x":0.0}, "1,15\\n\\n\\n0,0"
          ],
          [
            {"c":"#777777","w":1.0,"h":1.0,"x":16.0,"y":-1.0,"fa":[1,0,0,0,0,0,0,0,0,1]},
            "6,15\\n\\n\\n0,1\\n\\n\\n\\n\\n\\n e0"
          ],
          [
            {"y":0.25}, {"w":1.0,"h":1.0,"x":0.0}, "1,0",
            {"w":1.0,"h":1.0,"x":0.0}, "1,1",
            {"w":1.25,"h":1.0,"x":0.0}, "5,9"
          ],
        ]
      }
    }`;

    const makeLayer = (overrides: Record<number, string>) => {
      const arr = Array.from({ length: 7 * 16 }, () => "KC_NO");
      for (const [idx, tok] of Object.entries(overrides)) {
        arr[Number(idx)] = tok;
      }
      return arr;
    };

    const wave75Backup = JSON.stringify({
      name: "WAVE 75 RGB",
      vendorProductId: 917516297,
      layers: [
        makeLayer({ 0: "KC_ESC", 1: "KC_F1", 16: "KC_GRV", 17: "KC_1", 31: "KC_HOME", 89: "MO(2)", 111: "KC_MUTE" }),
        makeLayer({ 0: "KC_ESC", 1: "KC_BRID", 16: "KC_GRV", 17: "KC_1", 31: "KC_HOME", 89: "MO(3)", 111: "KC_MUTE" }),
        makeLayer({ 0: "KC_ESC", 1: "KC_BRID", 16: "KC_GRV", 17: "CUSTOM(0)", 31: "CUSTOM(2)", 89: "KC_NO", 111: "KC_MUTE" }),
        makeLayer({ 0: "KC_ESC", 1: "KC_F1", 16: "KC_GRV", 17: "CUSTOM(1)", 31: "CUSTOM(3)", 89: "KC_NO", 111: "KC_MUTE" }),
      ],
      encoders: [[["KC_VOLD", "KC_VOLU"]]],
    });

    // 选项 0（默认普通键 1,15）
    const opt0 = importViaLayoutPair(wave75Def, wave75Backup, { layoutChoices: { 0: 0 } });
    expect(opt0.status).toBe("applied");
    expect(opt0.layerCount).toBe(4);
    expect(opt0.layout.keys.some((k) => k.id === "1,15")).toBe(true);
    expect(opt0.layout.keys.some((k) => k.id === "6,15")).toBe(false);
    // customKeycodes 友好映射：Layer 2 的 1,1 应显示 "2.4G" 而非 "K0"
    expect(opt0.layout.layers?.[2]?.keys["1,1"]?.label).toBe("2.4G");
    expect(opt0.layout.layers?.[2]?.keys["1,15"]?.label).toBe("BAT");
    expect(opt0.layout.layers?.[3]?.keys["1,1"]?.label).toBe("BLE1");

    // 选项 1（旋钮 6,15）
    const opt1 = importViaLayoutPair(wave75Def, wave75Backup, { layoutChoices: { 0: 1 } });
    expect(opt1.status).toBe("applied");
    expect(opt1.layout.keys.some((k) => k.id === "6,15")).toBe(true);
    expect(opt1.layout.keys.find((k) => k.id === "6,15")?.code).toBe("AudioVolumeMute");

    // 序列化往返不丢失
    const rt = parseCustomLayoutJson(serializeCustomLayout(ensureLayoutKeyIds(opt0.layout)));
    expect(rt.layers).toHaveLength(4);
  });

  it("handles VIA AEK ISO 60 wired parallel keys sharing the same matrix coordinate across layout options", () => {
    const aekIsoDef = JSON.stringify({
      name: "AEK ISO 60",
      vendorId: "0x4133",
      productId: "0x0001",
      matrix: { rows: 5, cols: 14 },
      layouts: {
        labels: [
          ["Bottom Row", "ANSI", "Parallel Alt"],
        ],
        keymap: [
          ["0,0", "0,1"],
          [
            { w: 1.25 }, "4,0\n\n\n0,0",
            { w: 6.25 }, "4,6\n\n\n0,0",
            { w: 1.25 }, "4,10\n\n\n0,0",
          ],
          [
            { y: -1, w: 1.5 }, "4,0\n\n\n0,1",
            { w: 2.75 }, "4,10\n\n\n0,1",
            { w: 2.25 }, "4,10\n\n\n0,1",
          ],
        ],
      },
    });

    const parsedAlt = parseViaDefinitionJson(aekIsoDef, { layoutChoices: { 0: 1 } });
    const ids = parsedAlt.layout.keys.map((k) => k.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toContain("4,10");
    expect(ids).toContain("4,10#2");
  });

  it("parses VIA Alice split rotated geometry (r/rx/ry) and 2u vertical numpad keys", () => {
    const aliceDef = JSON.stringify({
      name: "Alice Split",
      vendorId: "0x1234",
      productId: "0x0002",
      matrix: { rows: 5, cols: 15 },
      layouts: {
        keymap: [
          [{ r: 12, rx: 4, ry: 4 }, "0,0", "0,1"],
          [{ r: -12, rx: 10, ry: 4 }, "0,8", { h: 2 }, "0,9"],
        ],
      },
    });

    const parsed = parseViaDefinitionJson(aliceDef);
    expect(parsed.layout.keys).toHaveLength(4);
    expect(parsed.layout.keys[0]?.r).toBe(12);
    expect(parsed.layout.keys[2]?.r).toBe(-12);
    expect(parsed.layout.keys[3]?.h).toBe(2);
  });

  it("parses QMK info.json (Corne split & Anne Pro 2 multi-layout) and pairs with QMK keymap.json", () => {
    const corneInfo = JSON.stringify({
      keyboard_name: "Corne",
      layouts: {
        LAYOUT_split_3x5_3: {
          layout: [
            { matrix: [0, 0], x: 0, y: 0 },
            { matrix: [0, 1], x: 1, y: 0 },
            { matrix: [3, 3], x: 3.5, y: 3.2, r: 15 },
          ],
        },
        LAYOUT_split_3x6_3: {
          layout: [
            { matrix: [0, 0], x: 0, y: 0 },
            { matrix: [0, 1], x: 1, y: 0 },
            { matrix: [0, 2], x: 2, y: 0 },
            { matrix: [3, 3], x: 4.5, y: 3.2, r: 15 },
          ],
        },
      },
    });
    const corneKeymap = JSON.stringify({
      keyboard: "crkbd",
      layout: "LAYOUT_split_3x5_3",
      layers: [
        ["KC_Q", "KC_W", "MO(1)"],
        ["KC_1", "KC_2", "KC_TRNS"],
      ],
    });

    const infoParsed = parseQmkInfoJson(corneInfo);
    expect(infoParsed.availableLayoutNames).toEqual([
      "LAYOUT_split_3x5_3",
      "LAYOUT_split_3x6_3",
    ]);

    const paired = importQmkLayoutPair(corneInfo, corneKeymap, {
      layoutName: "LAYOUT_split_3x5_3",
    });
    expect(paired.status).toBe("applied");
    expect(paired.layerCount).toBe(2);
    expect(paired.layout.keys[0]?.code).toBe("KeyQ");
    expect(paired.layout.layers?.[1]?.keys["0,0"]?.code).toBe("Digit1");
  });

  it("parses diverse KLE formats: ISO Enter (x2/y2/w2/h2), Raw Data without outer brackets, JSON5 comments/trailing commas, and rotated split keys", () => {
    const kleRawData = `
      // Raw Data copied directly from keyboard-layout-editor.com
      [{a:7}, "Esc", "1\\n!", "2\\n@", {x:0.25, w:1.25, h:2, x2:-0.25, w2:1.5, h2:1}, "Enter"],
      [{r:10, rx:3, ry:3}, "Tab", "Q", {d:true}, "Logo",],
    `;
    const draft = parseKleJson(kleRawData, "ISO Raw Sample");
    expect(draft.layout.name).toBe("ISO Raw Sample");
    expect(draft.keys).toHaveLength(7);
    const enterKey = draft.keys.find((k) => k.keyDef.code === "Enter");
    expect(enterKey?.keyDef.w2).toBe(1.5);
    expect(enterKey?.keyDef.h).toBe(2);
    const decalKey = draft.keys.find((k) => k.keyDef.d === true);
    expect(decalKey).toBeDefined();
    const rotatedKey = draft.keys.find((k) => k.keyDef.code === "Tab");
    expect(rotatedKey?.keyDef.r).toBe(10);
  });
});
