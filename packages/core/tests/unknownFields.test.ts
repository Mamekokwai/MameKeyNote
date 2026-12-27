import { describe, expect, it } from "vitest";
import {
  applyBindingLocalePatch,
  duplicateKeymap,
  generateInlineCodeBlock,
  mergeKeymaps,
  parseCodeBlockContent,
  KeymapValidationError,
  KleParseError,
  parseCustomLayoutJson,
  parseKeymapJson,
  serializeCustomLayout,
  serializeKeymap,
  setCategoryLabel,
  upsertBinding,
  type Binding,
} from "../src/index.js";

describe("unknown field preservation in core keymap round-trip", () => {
  it("preserves unknown top-level fields (including meta), binding extra fields, i18n ja, and categoryLabels extra locale across read-edit-save-read", () => {
    const rawJson = JSON.stringify(
      {
        version: 1,
        app: "Blender",
        layout: "ansi-87",
        defaultLocale: "zh",
        meta: { source: "store", rev: 42, nested: { flag: true } },
        customTopExtra: { keep: "yes" },
        categoryLabels: {
          文件: { zh: "文件", en: "File", ja: "ファイル" },
        },
        bindings: [
          {
            mods: [],
            code: "KeyA",
            action: "全选",
            note: "备注",
            category: "文件",
            i18n: {
              zh: { action: "全选", short: "全选", customHint: "zh-extra" },
              en: { action: "Select All", short: "Select" },
              ja: { action: "すべて選択", short: "全選択" },
            },
            bindingExtra: "keep-binding-extra",
          },
        ],
      },
      null,
      2,
    );

    const parsed = parseKeymapJson(rawJson);
    const baseBinding = parsed.bindings[0] as Binding | undefined;
    const patchedBinding = applyBindingLocalePatch(
      parsed,
      baseBinding,
      [],
      "KeyA",
      {
        locale: "zh",
        action: "全选已更新",
        short: "全选",
        note: "备注",
        category: "文件",
      },
    );
    const withBinding = upsertBinding(parsed, patchedBinding);
    // 即使清空 zh/en 分类译名，ja 仍应保留
    const edited = setCategoryLabel(
      setCategoryLabel(withBinding, "文件", "zh", ""),
      "文件",
      "en",
      "",
    );
    const serialized = serializeKeymap(edited);
    const reloaded = JSON.parse(serialized) as Record<string, unknown>;
    const reloadedBindings = reloaded.bindings as Array<Record<string, unknown>>;
    const reloadedBinding0 = reloadedBindings[0]!;
    const reloadedI18n = reloadedBinding0.i18n as Record<string, Record<string, unknown>>;
    const reloadedCatLabels = reloaded.categoryLabels as Record<
      string,
      Record<string, unknown>
    >;

    expect(reloaded.meta).toEqual({
      source: "store",
      rev: 42,
      nested: { flag: true },
    });
    expect(reloaded.customTopExtra).toEqual({ keep: "yes" });
    expect(reloadedBinding0.bindingExtra).toBe("keep-binding-extra");
    expect(reloadedI18n.zh?.customHint).toBe("zh-extra");
    expect(reloadedI18n.ja).toEqual({ action: "すべて選択", short: "全選択" });
    expect(reloadedCatLabels["文件"]?.ja).toBe("ファイル");

    const duplicated = duplicateKeymap(parsed, "BlenderCopy");
    expect((duplicated as unknown as Record<string, unknown>).meta).toEqual({
      source: "store",
      rev: 42,
      nested: { flag: true },
    });
    expect(
      (duplicated.bindings[0] as unknown as Record<string, unknown>).bindingExtra,
    ).toBe("keep-binding-extra");
  });

  it("preserves unknown top-level and per-key fields in custom layout files and inline codeblocks across read-edit-save-compare", () => {
    const rawLayoutJson = JSON.stringify(
      {
        version: 1,
        id: "ny43-extra",
        name: "NY43",
        width: 2,
        height: 1,
        source: "kle",
        meta: { vendor: "NY", rev: "v2" },
        futureLayers: [{ index: 1, keys: { r0c0: { code: "F1" } } }],
        keys: [
          {
            code: "KeyQ",
            label: "Q",
            x: 0,
            y: 0,
            w: 1,
            h: 1,
            matrix: [0, 0],
            keyExtra: { tactile: true },
          },
          {
            code: "TT1",
            label: "TT1",
            x: 1,
            y: 0,
            w: 1,
            h: 1,
            matrix: [0, 1],
          },
        ],
      },
      null,
      2,
    );

    // 读 -> 改 -> 存 -> 对比（配列文件）
    const parsedLayout = parseCustomLayoutJson(rawLayoutJson);
    const editedLayout = {
      ...parsedLayout,
      name: "NY43 Renamed",
      keys: parsedLayout.keys.map((k, idx) =>
        idx === 0 ? { ...k, label: "Q1" } : k,
      ),
    };
    const savedLayoutJson = serializeCustomLayout(editedLayout);
    const reloadedLayoutObj = JSON.parse(savedLayoutJson) as Record<
      string,
      unknown
    >;
    const reloadedKeys = reloadedLayoutObj.keys as Array<Record<string, unknown>>;

    expect(reloadedLayoutObj.name).toBe("NY43 Renamed");
    expect(reloadedLayoutObj.meta).toEqual({ vendor: "NY", rev: "v2" });
    expect(reloadedLayoutObj.futureLayers).toEqual([
      { index: 1, keys: { r0c0: { code: "F1" } } },
    ]);
    expect(reloadedKeys[0]?.label).toBe("Q1");
    expect(reloadedKeys[0]?.matrix).toEqual([0, 0]);
    expect(reloadedKeys[0]?.keyExtra).toEqual({ tactile: true });
    expect(reloadedKeys[1]?.matrix).toEqual([0, 1]);

    // 内嵌代码块往返保留 keymap 与 customLayout 双方未知字段
    const km = parseKeymapJson(
      JSON.stringify({
        version: 1,
        app: "SolidCraft",
        layout: "ny43-extra",
        meta: { pack: "custom" },
        bindings: [
          {
            mods: [],
            code: "KeyQ",
            action: "圆心直径",
            note: "",
            category: "草图",
            extFlag: 123,
          },
        ],
      }),
    );
    const block = generateInlineCodeBlock(km, {
      customLayout: parseCustomLayoutJson(savedLayoutJson),
    });
    const inner = block.replace(/^`+mamehotkey\n/, "").replace(/\n`+$/, "");
    const parsedBlock = parseCodeBlockContent(inner);
    expect(parsedBlock.kind).toBe("inline");
    if (parsedBlock.kind === "inline") {
      expect(
        (parsedBlock.keymap as unknown as Record<string, unknown>).meta,
      ).toEqual({ pack: "custom" });
      expect(
        (parsedBlock.keymap.bindings[0] as unknown as Record<string, unknown>)
          .extFlag,
      ).toBe(123);
      expect(
        (parsedBlock.customLayout as unknown as Record<string, unknown>)?.meta,
      ).toEqual({ vendor: "NY", rev: "v2" });
      expect(
        (parsedBlock.customLayout as unknown as Record<string, unknown>)
          ?.futureLayers,
      ).toEqual([{ index: 1, keys: { r0c0: { code: "F1" } } }]);
      expect(
        (
          parsedBlock.customLayout?.keys[0] as unknown as Record<
            string,
            unknown
          >
        )?.matrix,
      ).toEqual([0, 0]);
    }
  });

  it("blocks prototype pollution keys (__proto__, constructor, prototype) in keymap and custom layout", () => {
    const malicious =
      '{"version":1,"app":"Test","layout":"ansi-87","bindings":[],"__proto__":{"polluted":true},"constructor":{"polluted":true},"prototype":{"polluted":true}}';
    const parsed = parseKeymapJson(malicious);
    expect(
      Object.prototype.hasOwnProperty.call(parsed, "__proto__"),
    ).toBe(false);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();

    const maliciousLayout =
      '{"version":1,"id":"safe","name":"Safe","width":1,"height":1,"keys":[{"code":"KeyA","label":"A","x":0,"y":0,"w":1,"h":1,"__proto__":{"polluted":true}}],"__proto__":{"polluted":true},"constructor":{"polluted":true}}';
    const parsedLayout = parseCustomLayoutJson(maliciousLayout);
    expect(
      Object.prototype.hasOwnProperty.call(parsedLayout, "__proto__"),
    ).toBe(false);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it("preserves unknown top-level, binding, i18n, and categoryLabels fields across three-way mergeKeymaps", () => {
    const base = parseKeymapJson(
      JSON.stringify({
        version: 1,
        app: "Blender",
        layout: "ansi-87",
        meta: { rev: 1 },
        categoryLabels: { 文件: { zh: "文件", ja: "ファイル" } },
        bindings: [
          {
            mods: [],
            code: "KeyA",
            action: "全选",
            note: "",
            category: "文件",
            i18n: { zh: { action: "全选" }, ja: { action: "すべて選択" } },
            bindingExtra: "keep-me",
          },
        ],
      }),
    );
    const local = parseKeymapJson(
      JSON.stringify({
        ...base,
        localTopTag: "local-only",
        bindings: [
          ...base.bindings,
          {
            mods: [],
            code: "KeyB",
            action: "框选",
            note: "",
            category: "文件",
            localFlag: true,
          },
        ],
      }),
    );
    const remote = parseKeymapJson(
      JSON.stringify({
        ...base,
        remoteTopTag: "remote-only",
        bindings: [
          ...base.bindings,
          {
            mods: [],
            code: "KeyC",
            action: "刷选",
            note: "",
            category: "文件",
            remoteFlag: true,
          },
        ],
      }),
    );

    const res = mergeKeymaps(base, local, remote);
    expect(res.hasConflicts).toBe(false);
    const mergedRec = res.merged as unknown as Record<string, unknown>;
    expect(mergedRec.meta).toEqual({ rev: 1 });
    expect(mergedRec.localTopTag).toBe("local-only");
    expect(mergedRec.remoteTopTag).toBe("remote-only");
    expect(
      (res.merged.categoryLabels?.["文件"] as Record<string, unknown>)?.ja,
    ).toBe("ファイル");
    const bA = res.merged.bindings.find((b) => b.code === "KeyA") as unknown as Record<
      string,
      unknown
    >;
    const bB = res.merged.bindings.find((b) => b.code === "KeyB") as unknown as Record<
      string,
      unknown
    >;
    const bC = res.merged.bindings.find((b) => b.code === "KeyC") as unknown as Record<
      string,
      unknown
    >;
    expect(bA.bindingExtra).toBe("keep-me");
    expect((bA.i18n as Record<string, unknown>).ja).toEqual({ action: "すべて選択" });
    expect(bB.localFlag).toBe(true);
    expect(bC.remoteFlag).toBe(true);
  });

  it("blocks __proto__/constructor/prototype keys in categoryLabels and categoryColors to prevent local prototype pollution", () => {
    const raw =
      '{"version":1,"app":"Demo","layout":"ansi-87","categoryColors":{"__proto__":"#112233","constructor":"#445566","文件":"#1d4f91"},"categoryLabels":{"__proto__":{"zh":"POLLUTED"},"constructor":{"zh":"BAD"},"prototype":{"en":"BAD"},"文件":{"zh":"文件","en":"File"}},"bindings":[]}';
    const parsed = parseKeymapJson(raw);

    expect(parsed.categoryColors).toEqual({ 文件: "#1d4f91" });
    expect(parsed.categoryLabels).toBeDefined();
    expect(Object.getPrototypeOf(parsed.categoryLabels)).toBe(Object.prototype);
    expect((parsed.categoryLabels as Record<string, unknown>)["zh"]).toBeUndefined();
    expect(Object.keys(parsed.categoryLabels!)).toEqual(["文件"]);
  });

  it("rejects excessively deep unknown fields with KeymapValidationError / KleParseError instead of RangeError", () => {
    const open = "[".repeat(2500);
    const close = "]".repeat(2500);
    const deepKeymapRaw = `{"version":1,"app":"Deep","layout":"ansi-87","__deep__":${open}1${close},"bindings":[]}`;
    expect(() => parseKeymapJson(deepKeymapRaw)).toThrowError(KeymapValidationError);

    const deepLayoutRaw = `{"id":"deep-1","name":"Deep","width":1,"height":1,"keys":[{"code":"KeyA","label":"A","x":0,"y":0,"w":1,"h":1}],"extraDeep":${open}1${close}}`;
    expect(() => parseCustomLayoutJson(deepLayoutRaw)).toThrowError(KleParseError);
  });
});
