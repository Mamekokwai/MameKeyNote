import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  ANSI_87_LAYOUT,
  findBinding,
  findKeyDef,
  KeymapValidationError,
  mergeStoreKeymap,
  parseKeymapJson,
  parseStoreKeymapJson,
  resolveStoreKeymapForPlatform,
  stripStoreMetaForLocalImport,
  type Keymap,
} from "../src/index.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PREMIERE_RAW = fs.readFileSync(
  path.join(HERE, "fixtures", "premiere-pro-2022.store.json"),
  "utf8",
);

describe("storeSchema & Stage 0 compatibility verification", () => {
  it("parses Premiere Pro 2022 store JSON with parseStoreKeymapJson and strips meta on local import conversion", () => {
    const storeDoc = parseStoreKeymapJson(PREMIERE_RAW);
    const pureKeymap = stripStoreMetaForLocalImport(storeDoc);
    expect(pureKeymap.version).toBe(1);
    expect(pureKeymap.app).toBe("Premiere Pro 2022");
    expect(pureKeymap.layout).toBe("ansi-87");
    expect(pureKeymap.bindings.length).toBeGreaterThanOrEqual(70);
    // 导入本地后保持 100% 纯净 Keymap，绝不残留顶层 meta
    expect("meta" in (pureKeymap as unknown as Record<string, unknown>)).toBe(false);
    // 原 storeDoc 契约不变，仍保留 meta
    expect(storeDoc.meta.id).toBe("premiere-pro-2022");

    // 验证全部键码均存在于内置 ANSI-87 配列，杜绝悬空键码
    for (const binding of pureKeymap.bindings) {
      expect(
        findKeyDef(ANSI_87_LAYOUT, binding.code),
        `Key code ${binding.code} must exist in ANSI-87 layout`,
      ).toBeDefined();
    }
  });

  it("validates store meta strictly and rejects invalid macEquivalents entries", () => {
    const doc = parseStoreKeymapJson(PREMIERE_RAW);
    expect(doc.meta.id).toBe("premiere-pro-2022");
    expect(doc.meta.category).toBe("video");
    expect(doc.meta.license).toBe("CC-BY-4.0");
    expect(doc.meta.presetType).toBe("official_default");

    const parsed = JSON.parse(PREMIERE_RAW) as Record<string, unknown>;
    const badMeta = {
      ...(parsed.meta as Record<string, unknown>),
      macEquivalents: ["Ctrl::NonExistentKey"],
    };
    expect(() =>
      parseStoreKeymapJson(JSON.stringify({ ...parsed, meta: badMeta })),
    ).toThrow(KeymapValidationError);

    const nonCtrlMeta = {
      ...(parsed.meta as Record<string, unknown>),
      macEquivalents: ["::KeyC"],
    };
    expect(() =>
      parseStoreKeymapJson(JSON.stringify({ ...parsed, meta: nonCtrlMeta })),
    ).toThrow(KeymapValidationError);
  });

  it("only maps whitelisted macEquivalents Ctrl -> Meta and preserves non-equivalent Ctrl combos", () => {
    const doc = parseStoreKeymapJson(PREMIERE_RAW);

    const winMap = resolveStoreKeymapForPlatform(doc.keymap, doc.meta, "win");
    expect(findBinding(winMap, ["Ctrl"], "KeyS")?.action).toBe("保存项目");
    expect(findBinding(winMap, ["Ctrl", "Shift"], "Space")?.action).toBe("入点播至出点");

    const macMap = resolveStoreKeymapForPlatform(doc.keymap, doc.meta, "mac");
    // 白名单内：Ctrl + S 映射为 Meta + S，Ctrl + Shift + K 映射为 Shift + Meta + K
    expect(findBinding(macMap, ["Meta"], "KeyS")?.action).toBe("保存项目");
    expect(findBinding(macMap, ["Ctrl"], "KeyS")).toBeUndefined();
    expect(findBinding(macMap, ["Shift", "Meta"], "KeyK")?.action).toBe("全轨道切分");

    // 未在白名单内：Ctrl + Shift + Space 保留原始组合，不被无条件替换为 Cmd
    expect(findBinding(macMap, ["Ctrl", "Shift"], "Space")?.action).toBe("入点播至出点");
    expect(findBinding(macMap, ["Shift", "Meta"], "Space")).toBeUndefined();
  });

  it("smart-merges store keymap into local keymap while preserving user customizations and keeping Keymap pure", () => {
    const doc = parseStoreKeymapJson(PREMIERE_RAW);
    const localCustomized: Keymap = {
      version: 1,
      app: "Premiere Pro 2022",
      layout: "ansi-87",
      categoryColors: { 工具: "#111111" },
      bindings: [
        {
          mods: [],
          code: "KeyC",
          action: "我的自定义切刀",
          note: "用户自己改过的备注",
          category: "工具",
        },
        {
          mods: ["Ctrl"],
          code: "KeyS",
          action: "保存项目",
          note: "Save",
          category: "文件",
        },
      ],
    };

    const result = mergeStoreKeymap(localCustomized, doc.keymap);
    expect(result.skippedCount).toBe(2);
    expect(result.addedCount).toBe(doc.keymap.bindings.length - 2);
    // 同键不同动作记录为差异冲突，但保留用户本地版本
    expect(result.conflicts).toHaveLength(1);
    expect(result.conflicts[0]!.id).toBe("::KeyC");
    expect(findBinding(result.merged, [], "KeyC")?.action).toBe("我的自定义切刀");
    // 缺失键位成功补充
    expect(findBinding(result.merged, ["Ctrl"], "KeyK")?.action).toBe("添加编辑点");
    // 本地分类色不被商店覆盖，缺失分类色由商店补齐
    expect(result.merged.categoryColors?.["工具"]).toBe("#111111");
    expect(result.merged.categoryColors?.["剪辑"]).toBe("#d97706");
    expect("meta" in (result.merged as unknown as Record<string, unknown>)).toBe(false);
  });
});
