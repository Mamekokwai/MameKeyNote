import { describe, expect, it } from "vitest";
import {
  applyBindingLocalePatch,
  duplicateKeymap,
  parseKeymapJson,
  serializeKeymap,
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
              zh: { action: "全选", short: "全选" },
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
    const edited = {
      ...parsed,
      bindings: [patchedBinding],
    };
    const serialized = serializeKeymap(edited);
    const reloaded = JSON.parse(serialized) as Record<string, unknown>;
    const reloadedBindings = reloaded.bindings as Array<Record<string, unknown>>;
    const reloadedBinding0 = reloadedBindings[0]!;
    const reloadedI18n = reloadedBinding0.i18n as Record<string, unknown>;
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
    expect(reloadedI18n.ja).toEqual({ action: "すべて選択", short: "全選択" });
    expect(reloadedCatLabels["文件"]?.ja).toBe("ファイル");

    const duplicated = duplicateKeymap(parsed, "BlenderCopy");
    expect((duplicated as unknown as Record<string, unknown>).meta).toEqual({
      source: "store",
      rev: 42,
      nested: { flag: true },
    });
  });

  it("blocks prototype pollution keys (__proto__, constructor, prototype)", () => {
    const malicious =
      '{"version":1,"app":"Test","layout":"ansi-87","bindings":[],"__proto__":{"polluted":true},"constructor":{"polluted":true},"prototype":{"polluted":true}}';
    const parsed = parseKeymapJson(malicious);
    expect(
      Object.prototype.hasOwnProperty.call(parsed, "__proto__"),
    ).toBe(false);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });
});
