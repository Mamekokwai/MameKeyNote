import { describe, expect, it } from "vitest";
import { searchBindings, type Keymap } from "../src/index.js";

const SAMPLE_KEYMAP: Keymap = {
  version: 1,
  app: "VSCode",
  layout: "ansi-87",
  bindings: [
    {
      mods: ["Ctrl"],
      code: "KeyS",
      action: "保存文件",
      note: "写入磁盘",
      category: "文件",
    },
    {
      mods: ["Ctrl", "Shift"],
      code: "KeyP",
      action: "命令面板",
      note: "Command Palette",
      category: "导航",
    },
    {
      mods: [],
      code: "KeyS",
      action: "快捷栏",
      note: "",
      category: "常用",
    },
  ],
};

describe("searchBindings", () => {
  it("returns empty array for blank query", () => {
    expect(searchBindings(SAMPLE_KEYMAP, "   ")).toEqual([]);
  });

  it("matches across layers and reports each match layer clearly", () => {
    const matches = searchBindings(SAMPLE_KEYMAP, "KeyS");
    expect(matches).toHaveLength(2);
    expect(matches.map((m) => m.layerLabel)).toEqual(["Ctrl", "默认层"]);
  });

  it("matches action, note, category, and key label case-insensitively", () => {
    const byNote = searchBindings(SAMPLE_KEYMAP, "palette");
    expect(byNote).toHaveLength(1);
    expect(byNote[0]?.binding.code).toBe("KeyP");
    expect(byNote[0]?.layerLabel).toBe("Ctrl + Shift");
    expect(byNote[0]?.matchedFields).toContain("note");

    const byCategory = searchBindings(SAMPLE_KEYMAP, "文件");
    expect(byCategory).toHaveLength(1);
    expect(byCategory[0]?.binding.action).toBe("保存文件");
  });

  it("filters search targets independently by description, category, and key scopes", () => {
    // Only key scope: "KeyS" matches 2, "保存" matches 0, "导航" matches 0
    expect(
      searchBindings(SAMPLE_KEYMAP, "KeyS", undefined, {
        scopes: { description: false, category: false, key: true },
      }),
    ).toHaveLength(2);
    expect(
      searchBindings(SAMPLE_KEYMAP, "保存", undefined, {
        scopes: { description: false, category: false, key: true },
      }),
    ).toHaveLength(0);

    // Only category scope: "导航" matches 1, "KeyP" matches 0
    expect(
      searchBindings(SAMPLE_KEYMAP, "导航", undefined, {
        scopes: { description: false, category: true, key: false },
      }),
    ).toHaveLength(1);
    expect(
      searchBindings(SAMPLE_KEYMAP, "KeyP", undefined, {
        scopes: { description: false, category: true, key: false },
      }),
    ).toHaveLength(0);

    // Only description scope: "palette" matches 1, "常用" matches 0
    expect(
      searchBindings(SAMPLE_KEYMAP, "palette", undefined, {
        scopes: { description: true, category: false, key: false },
      }),
    ).toHaveLength(1);
    expect(
      searchBindings(SAMPLE_KEYMAP, "常用", undefined, {
        scopes: { description: true, category: false, key: false },
      }),
    ).toHaveLength(0);

    // All off returns empty
    expect(
      searchBindings(SAMPLE_KEYMAP, "KeyS", undefined, {
        scopes: { description: false, category: false, key: false },
      }),
    ).toEqual([]);
  });

  it("isolates active locale text (excludes English descriptions in zh mode) and supports Chinese pinyin prefix/full/initial matching", () => {
    const bilingualKeymap: Keymap = {
      version: 1,
      app: "Premiere Pro",
      layout: "ansi-87",
      defaultLocale: "zh",
      categoryLabels: {
        工具: { zh: "工具", en: "Tools" },
      },
      bindings: [
        {
          mods: [],
          code: "KeyR",
          action: "比率拉伸",
          note: "按比例调整片段速度",
          category: "工具",
          i18n: {
            zh: { short: "比率拉伸" },
            en: { action: "Rate Stretch", short: "Stretch", note: "Adjust clip speed" },
          },
        },
        {
          mods: [],
          code: "KeyC",
          action: "剃刀工具",
          note: "",
          category: "工具",
          i18n: {
            zh: { short: "剃刀" },
            en: { action: "Razor Tool", short: "Razor" },
          },
        },
      ],
    };

    // 中文模式下，搜英文 "Stretch" / "Razor" / "Tools" 必须被剔除，不产生误命中
    expect(
      searchBindings(bilingualKeymap, "Stretch", undefined, {
        locale: "zh",
        scopes: { description: true, category: true, key: false },
      }),
    ).toHaveLength(0);
    expect(
      searchBindings(bilingualKeymap, "Tools", undefined, {
        locale: "zh",
        scopes: { description: true, category: true, key: false },
      }),
    ).toHaveLength(0);

    // 中文模式下，支持拼音首字母、全拼与混合前缀：
    // 「比率」支持 b / bl / bi / bil / bilv / bilu / blls，「比例」支持 bili
    for (const q of ["b", "bl", "bi", "bil", "bilv", "bilu", "bili", "blls", "lashen", "ls"]) {
      const hits = searchBindings(bilingualKeymap, q, undefined, {
        locale: "zh",
        scopes: { description: true, category: false, key: false },
      });
      expect(hits.map((h) => h.binding.code), `query "${q}" should match KeyR`).toContain("KeyR");
    }

    // 分类拼音搜索：gj / gongju 命中「工具」
    expect(
      searchBindings(bilingualKeymap, "gongju", undefined, {
        locale: "zh",
        scopes: { description: false, category: true, key: false },
      }),
    ).toHaveLength(2);

    // 英文模式下，搜英文 "Stretch" 命中，搜中文拼音 "blls" 不命中
    expect(
      searchBindings(bilingualKeymap, "Stretch", undefined, {
        locale: "en",
        scopes: { description: true, category: false, key: false },
      }),
    ).toHaveLength(1);
    expect(
      searchBindings(bilingualKeymap, "blls", undefined, {
        locale: "en",
        scopes: { description: true, category: false, key: false },
      }),
    ).toHaveLength(0);
  });
});
