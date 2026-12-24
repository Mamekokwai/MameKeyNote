import { describe, expect, it } from "vitest";
import {
  finalizeKleLayoutForSave,
  findOrphanBindings,
  generateInlineCodeBlock,
  parseCodeBlockContent,
  parseCustomLayoutJson,
  parseKleJson,
  renderKeymapSvg,
  resolveKeymapLayout,
  serializeCustomLayout,
  type Keymap,
} from "../src/index.js";

describe("KLE parser, custom layouts, fallback, and inline customLayout", () => {
  it("parses KLE JSON with x/y/w/h, ISO Enter (x2/y2/w2/h2), rotation (r/rx/ry), and decal (d) while ignoring colors/fonts", () => {
    const kleSample = JSON.stringify([
      { name: "ISO Split Mini", author: "tester" },
      [
        { c: "#ff0000", t: "#00ff00", f: 5 },
        "Esc",
        "!\n1",
        "Q",
        { x: 0.25, w: 1.25, h: 2, w2: 1.5, h2: 1, x2: -0.25 },
        "Enter",
      ],
      [
        { d: true },
        "LOGO",
        { w: 1.25 },
        "Ctrl",
        { w: 6.25 },
        "",
        { w: 1.25 },
        "Ctrl",
      ],
      [
        { r: 15, rx: 4, ry: 3, x: 0, y: 0 },
        "A",
        "未知宏键",
      ],
    ]);

    const draft = parseKleJson(kleSample);
    expect(draft.layout.name).toBe("ISO Split Mini");
    expect(draft.layout.source).toBe("kle");

    // Esc, 1, Q, ISO Enter, LOGO(decal), CtrlL, Space, CtrlR, A(rotated), 未知宏键(unmatched)
    expect(draft.keys).toHaveLength(10);

    const isoEnter = draft.keys[3]!;
    expect(isoEnter.keyDef.code).toBe("Enter");
    expect(isoEnter.keyDef.w).toBe(1.25);
    expect(isoEnter.keyDef.h).toBe(2);
    expect(isoEnter.keyDef.x2).toBe(-0.25);
    expect(isoEnter.keyDef.w2).toBe(1.5);
    expect(isoEnter.keyDef.h2).toBe(1);

    const decal = draft.keys[4]!;
    expect(decal.keyDef.d).toBe(true);
    expect(decal.matchStatus).toBe("decal");

    const ctrlL = draft.keys[5]!;
    const space = draft.keys[6]!;
    const ctrlR = draft.keys[7]!;
    expect(ctrlL.keyDef.code).toBe("ControlLeft");
    expect(space.keyDef.code).toBe("Space");
    expect(ctrlR.keyDef.code).toBe("ControlRight");

    const rotA = draft.keys[8]!;
    expect(rotA.keyDef.code).toBe("KeyA");
    expect(rotA.keyDef.r).toBe(15);

    const unknownKey = draft.keys[9]!;
    expect(unknownKey.matchStatus).toBe("unmatched");
    expect(draft.unmatchedIndices).toEqual([9]);

    // Round-trip serialize/parse custom layout JSON
    const serialized = serializeCustomLayout(draft.layout);
    const reparsed = parseCustomLayoutJson(serialized);
    expect(reparsed.id).toBe(draft.layout.id);
    expect(reparsed.keys).toHaveLength(10);

    // SVG export renders rotated keys and ISO secondary rects cleanly in full keyboard mode
    const svgRes = renderKeymapSvg({
      keymap: {
        version: 1,
        app: "Demo",
        layout: reparsed.id,
        bindings: [{ mods: [], code: "KeyA", action: "选择", note: "", category: "" }],
      },
      layout: reparsed,
      compactMode: false,
    });
    expect(svgRes.svg).toContain('transform="rotate(15');
    expect(svgRes.svg).toContain('stroke-dasharray="3 2"');
  });

  it("detects duplicate matched KeyboardEvent.code entries", () => {
    const kleDup = JSON.stringify([["A", "A", "B"]]);
    const draft = parseKleJson(kleDup, "DupTest");
    expect(draft.duplicateCodes["KeyA"]).toEqual([0, 1]);
    expect(draft.keys[0]?.matchStatus).toBe("duplicate");
    expect(draft.keys[1]?.matchStatus).toBe("duplicate");
    expect(draft.keys[2]?.matchStatus).toBe("matched");
  });

  it("falls back to ANSI-87 with explicit warning when custom layout is missing or corrupted without mutating data", () => {
    const missing = resolveKeymapLayout("my-split-60", {});
    expect(missing.isFallback).toBe(true);
    expect(missing.layout.id).toBe("ansi-87");
    expect(missing.fallbackWarning).toContain("找不到自定义配列");

    const corrupted = resolveKeymapLayout(
      "my-split-60",
      {},
      { "my-split-60": "JSON 语法错误" },
    );
    expect(corrupted.isFallback).toBe(true);
    expect(corrupted.fallbackWarning).toContain("JSON 语法错误");
  });

  it("identifies orphan bindings after switching to a smaller custom layout and round-trips inline customLayout", () => {
    const miniDraft = parseKleJson(JSON.stringify([["A", "S"]]), "TwoKey");
    const km: Keymap = {
      version: 1,
      app: "CAD",
      layout: miniDraft.layout.id,
      bindings: [
        { mods: [], code: "KeyA", action: "全选", note: "", category: "" },
        { mods: ["Ctrl"], code: "F12", action: "调试", note: "", category: "" },
      ],
    };

    const orphans = findOrphanBindings(km, miniDraft.layout);
    expect(orphans).toHaveLength(1);
    expect(orphans[0]?.code).toBe("F12");

    const block = generateInlineCodeBlock(km, {
      customLayout: miniDraft.layout,
    });
    const inner = block.replace(/^`+mamehotkey\n/, "").replace(/\n`+$/, "");
    const parsed = parseCodeBlockContent(inner);
    expect(parsed.kind).toBe("inline");
    if (parsed.kind === "inline") {
      expect(parsed.customLayout?.id).toBe(miniDraft.layout.id);
      expect(parsed.customLayout?.keys).toHaveLength(2);
    }
  });

  it("parses KLE JSON5 / unquoted object keys exported from keyboard-layout-editor.com", () => {
    const kleJson5 = `[
      [{c:"#fd6f84",t:"#d9dae0",a:7,f:4},"Esc",{c:"#d9dae0",t:"#fe6274"},"Q","W","E"],
      [{w:1.25},"Tab",{n:true},"A","S","D",{n:true},],
      // comment line
      ['Ctrl','Win','Alt',{w:2.75},""]
    ]`;
    const draft = parseKleJson(kleJson5, "BlenderKLE");
    expect(draft.keys.length).toBeGreaterThanOrEqual(9);
    expect(draft.keys[0]?.keyDef.code).toBe("Escape");
    expect(draft.keys[1]?.keyDef.code).toBe("KeyQ");

    const kleMissingComma = `[
      [{c:"#fdb17b"},'Ctrl',"Win","Alt" {c:"#fd6f84",w:2.75},"",{w:2.25},"Com1","Com2","←","↓","→"]
    ]`;
    const draft2 = parseKleJson(kleMissingComma, "BottomRow");
    expect(draft2.keys.length).toBeGreaterThanOrEqual(8);
  });

  it("parses multi-row KLE Raw Data pasted without outer array brackets", () => {
    const rawDataWithoutOuterBrackets = `[{c:"#fd6f84",t:"#d9dae0",a:7,f:4},"Esc",{c:"#d9dae0",t:"#fe6274"},"Q","W","E","R","T","Y","U","I","O","P",{c:"#fdb17b",t:"#d9dae0"},"del"],
[{w:1.25},"Tab",{c:"#d9dae0",t:"#fe6274"},"A","S","D",{n:true},"F","G","H",{n:true},"J","K","L",{c:"#fd6f84",t:"#d9dae0",w:1.75},"Enter"],
[{c:"#fdb17b",w:1.75},"Shift",{c:"#d9dae0",t:"#fe6274"},"Z","X","C","V","B","N","M",{a:5,w:1.25},"<\\n,",{c:"#fd6f84",t:"#d9dae0",a:7},"↑","Fn"],
[{c:"#fdb17b"},"Ctrl","Win","Alt",{c:"#fd6f84",w:2.75},"",{w:2.25},"Com1","Com2","←","↓","→"]`;
    const draft = parseKleJson(rawDataWithoutOuterBrackets, "Raw40");
    expect(draft.keys).toHaveLength(43);
    expect(draft.keys[0]?.keyDef.code).toBe("Escape");
    expect(draft.keys[11]?.keyDef.code).toBe("Delete");
    expect(draft.keys[12]?.keyDef.code).toBe("Tab");

    const singleRowRawData = `[{w:1.25},"Tab","Q","W"]`;
    const singleDraft = parseKleJson(singleRowRawData, "SingleRow");
    expect(singleDraft.keys).toHaveLength(3);
    expect(singleDraft.keys[0]?.keyDef.code).toBe("Tab");

    // 2.75u 分裂空格自动识别为 Space，未识别键（Fn/Com1/Com2）在保存收口时自动转为空白占位
    const spaceKey = draft.keys.find((k) => k.keyDef.w === 2.75);
    expect(spaceKey?.keyDef.code).toBe("Space");
    expect(spaceKey?.matchStatus).toBe("matched");

    const finalized = finalizeKleLayoutForSave(draft);
    const remainingEmptyCodes = finalized.keys.filter(
      (k) => !k.d && k.code.trim().length === 0,
    );
    expect(remainingEmptyCodes).toHaveLength(0);
    const fnFinal = finalized.keys.find((k) => k.code.startsWith("Decal_"));
    expect(fnFinal?.d).toBe(true);
    expect(fnFinal?.label).toBe("");
  });

  it("supports QMK and ZMK keycodes and treats transparent/none firmware keys as blank slots", () => {
    const qmkZmkSample = JSON.stringify([
      [
        "KC_ESC",
        "KC_A",
        "KC_LCTL",
        "LT(1, KC_ENT)",
        "LCTL_T(KC_BSPC)",
        "KC_P7",
        "KC_TRNS",
        "KC_NO",
      ],
      [
        "&kp Q",
        "&kp N1",
        "&kp LSHFT",
        "&kp SEMI",
        "&lt 1 SPACE",
        "&mt RCTRL DEL",
        "&trans",
        "&none",
      ],
    ]);
    const draft = parseKleJson(qmkZmkSample, "QmkZmk");
    const codes = draft.keys.map((k) => (k.keyDef.d ? "BLANK" : k.keyDef.code));
    expect(codes).toEqual([
      "Escape",
      "KeyA",
      "ControlLeft",
      "Enter",
      "Backspace",
      "Numpad7",
      "BLANK",
      "BLANK",
      "KeyQ",
      "Digit1",
      "ShiftLeft",
      "Semicolon",
      "Space",
      "Delete",
      "BLANK",
      "BLANK",
    ]);
    expect(draft.unmatchedIndices).toHaveLength(0);
    expect(Object.keys(draft.duplicateCodes)).toHaveLength(0);
  });

  it("recognizes Fn, QMK/ZMK layer keys (MO/TG/TO/TT/OSL/&mo), media, and ISO/JIS keys", () => {
    const sample = JSON.stringify([
      ["Fn", "Fn", "FnLock", "MO(1)", "TT2", "TG(2)", "TO1", "OSL(3)", "Lower", "Raise"],
      ["&mo 4", "&tog 5", "&to 6", "&sl 7", "Mute", "Vol+", "Vol-", "Play", "NUBS", "変換"],
    ]);
    const draft = parseKleJson(sample, "FullKeys");
    expect(draft.keys.map((k) => k.keyDef.code)).toEqual([
      "Fn",
      "Fn2",
      "FnLock",
      "MO1",
      "TT2",
      "TG2",
      "TO1",
      "OSL3",
      "Lower",
      "Raise",
      "MO4",
      "TG5",
      "TO6",
      "OSL7",
      "AudioVolumeMute",
      "AudioVolumeUp",
      "AudioVolumeDown",
      "MediaPlayPause",
      "IntlBackslash",
      "Convert",
    ]);
    expect(draft.unmatchedIndices).toHaveLength(0);
    expect(Object.keys(draft.duplicateCodes)).toHaveLength(0);
  });

  it("prioritizes top digit/dot on numpad dual-legends, recognizes literal '*', and preserves bottom primary on main-row keys", () => {
    const numpadSnippet = `
      ["Num Lock","/","*","-",{x:0.25,f:4,w:14,h:5,d:true},"<h5><b>Getting Started</b></h5><p>Intro</p>"],
      [{f:3},"7\\nHome","8\\n↑","9\\nPgUp",{h:2},"+"],
      ["4\\n←","5","6\\n→"],
      ["1\\nEnd","2\\n↓","3\\nPgDn",{h:2},"Enter"],
      [{w:2},"0\\nIns",".\\nDel"]
    `;
    const draft = parseKleJson(numpadSnippet, "NumpadDemo");
    expect(draft.unmatchedIndices).toHaveLength(0);

    const byLegend = new Map(draft.keys.map((k) => [k.rawLegend, k.keyDef]));
    expect(byLegend.get("*")?.code).toBe("NumpadMultiply");
    expect(byLegend.get("*")?.label).toBe("*");
    expect(byLegend.get("7\nHome")?.code).toBe("Digit7");
    expect(byLegend.get("7\nHome")?.label).toBe("7");
    expect(byLegend.get("7\nHome")?.subLabel).toBe("Home");
    expect(byLegend.get("8\n↑")?.code).toBe("Digit8");
    expect(byLegend.get("0\nIns")?.code).toBe("Digit0");
    expect(byLegend.get("0\nIns")?.subLabel).toBe("Ins");
    expect(byLegend.get(".\nDel")?.code).toBe("Period");
    expect(byLegend.get(".\nDel")?.subLabel).toBe("Del");

    const decal = draft.keys.find((k) => k.keyDef.d === true);
    expect(decal).toBeDefined();
    expect(decal?.matchStatus).toBe("decal");

    // 常规主键行双行键帽（如 "*\n8"、"!\n1"、"+\n="）仍保持下行为主字符、上行为副符号
    const mainRow = parseKleJson(JSON.stringify([["!\n1", "*\n8", "+\n="]]), "MainRow");
    expect(mainRow.keys[0]?.keyDef.code).toBe("Digit1");
    expect(mainRow.keys[0]?.keyDef.subLabel).toBe("!");
    expect(mainRow.keys[1]?.keyDef.code).toBe("Digit8");
    expect(mainRow.keys[1]?.keyDef.subLabel).toBe("*");
    expect(mainRow.keys[2]?.keyDef.code).toBe("Equal");
    expect(mainRow.keys[2]?.keyDef.subLabel).toBe("+");
  });

  it("rejects oversized KLE input (>2MB) to protect UI main thread", () => {
    const oversized = `[${'"A",'.repeat(600_000)}"A"]`;
    expect(() => parseKleJson(oversized)).toThrowError(/超过 2 MB 上限/);
  });
});
