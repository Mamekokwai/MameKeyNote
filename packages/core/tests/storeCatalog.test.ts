import { describe, expect, it } from "vitest";
import {
  countStoreCategories,
  extractRepresentativeShortcutsFromKeymap,
  filterAndSortStoreEntries,
  formatStorePlatformsShort,
  getStoreEntryRepresentativeShortcuts,
  groupStoreEntriesByCategory,
  pickFeaturedStoreEntries,
  type Keymap,
  type StoreIndexEntry,
} from "../src/index.js";

function makeEntry(
  overrides: Partial<StoreIndexEntry> & { id: string; app: string; name: string },
): StoreIndexEntry {
  return {
    appId: overrides.id,
    appVersion: "1.0",
    nameEn: overrides.name,
    category: "dev",
    aliases: [],
    tags: [],
    platforms: ["win", "mac"],
    basePlatform: "win",
    presetType: "official_default",
    sourceType: "official_docs",
    maintainerType: "maintainer",
    sourceNote: "官方默认键位",
    author: "Mamekokwai",
    layout: "ansi-87",
    entryCount: 40,
    layerCount: 3,
    categories: ["编辑", "视图"],
    revision: 1,
    updatedAt: "2026-12-26T00:00:00Z",
    contentHash:
      "sha256:0000000000000000000000000000000000000000000000000000000000000000",
    path: `keymaps/dev/${overrides.id}.json`,
    license: "CC-BY-4.0",
    ...overrides,
  };
}

const SAMPLE_ENTRIES: readonly StoreIndexEntry[] = [
  makeEntry({
    id: "premiere-pro-2022",
    app: "Premiere Pro 2022",
    name: "Premiere Pro 2022 默认键位",
    nameEn: "Premiere Pro 2022 Default",
    category: "video",
    aliases: ["PR", "Premiere"],
    tags: ["视频剪辑", "时间轴"],
    tagsEn: ["Video", "Timeline"],
    entryCount: 77,
  }),
  makeEntry({
    id: "blender-4",
    app: "Blender 4.x",
    name: "Blender 4.x 默认键位",
    nameEn: "Blender 4.x Default",
    category: "3d-cad",
    aliases: ["Blender"],
    tags: ["3D建模", "渲染"],
    entryCount: 61,
  }),
  makeEntry({
    id: "vscode",
    app: "Visual Studio Code",
    name: "Visual Studio Code 默认键位",
    nameEn: "VS Code Default",
    category: "dev",
    aliases: ["VSCode", "VS"],
    tags: ["代码编辑器", "IDE"],
    entryCount: 59,
  }),
  makeEntry({
    id: "figma",
    app: "Figma",
    name: "Figma 默认键位",
    nameEn: "Figma Default",
    category: "design",
    aliases: ["UI"],
    tags: ["界面设计", "原型"],
    entryCount: 45,
  }),
  makeEntry({
    id: "davinci-resolve",
    app: "DaVinci Resolve 19",
    name: "DaVinci Resolve 19 默认键位",
    nameEn: "DaVinci Resolve 19 Default",
    category: "video",
    aliases: ["DR", "达芬奇"],
    tags: ["调色", "剪辑"],
    entryCount: 48,
  }),
  makeEntry({
    id: "after-effects",
    app: "After Effects 2024",
    name: "After Effects 2024 默认键位",
    nameEn: "After Effects 2024 Default",
    category: "video",
    aliases: ["AE"],
    tags: ["动效", "合成"],
    entryCount: 48,
  }),
];

describe("storeCatalog pure helpers", () => {
  it("filters by single category and clears cleanly back to all", () => {
    const videoOnly = filterAndSortStoreEntries(SAMPLE_ENTRIES, {
      category: "video",
    });
    expect(videoOnly.map((e) => e.id)).toEqual([
      "premiere-pro-2022",
      "davinci-resolve",
      "after-effects",
    ]);

    const cleared = filterAndSortStoreEntries(SAMPLE_ENTRIES, {
      category: "all",
    });
    expect(cleared).toHaveLength(SAMPLE_ENTRIES.length);
  });

  it("searches across name, alias, category label, and tags and updates category counts", () => {
    // 别名命中
    const byAlias = filterAndSortStoreEntries(SAMPLE_ENTRIES, { query: "达芬奇" });
    expect(byAlias.map((e) => e.id)).toEqual(["davinci-resolve"]);

    // 标签命中
    const byTag = filterAndSortStoreEntries(SAMPLE_ENTRIES, { query: "时间轴" });
    expect(byTag.map((e) => e.id)).toEqual(["premiere-pro-2022"]);

    // 分类中文名命中
    const byCategoryLabel = filterAndSortStoreEntries(SAMPLE_ENTRIES, {
      query: "视频剪辑",
    });
    expect(byCategoryLabel.map((e) => e.id)).toEqual([
      "premiere-pro-2022",
      "davinci-resolve",
      "after-effects",
    ]);

    // 搜索 + 分类组合
    const combined = filterAndSortStoreEntries(SAMPLE_ENTRIES, {
      query: "2024",
      category: "video",
    });
    expect(combined.map((e) => e.id)).toEqual(["after-effects"]);

    // 动态分类计数随搜索词更新
    const counts = countStoreCategories(SAMPLE_ENTRIES, { query: "202" });
    expect(counts.all).toBe(2);
    expect(counts.video).toBe(2);
    expect(counts.dev).toBe(0);
  });

  it("sorts imported apps first while preserving relative order and supports import status filter", () => {
    const existingApps = ["Figma", "Blender 4.x"];
    const sorted = filterAndSortStoreEntries(
      SAMPLE_ENTRIES,
      { category: "all" },
      existingApps,
    );
    // 原顺序中 blender-4 在 figma 之前，导入组内保持相对顺序
    expect(sorted.map((e) => e.id)).toEqual([
      "blender-4",
      "figma",
      "premiere-pro-2022",
      "vscode",
      "davinci-resolve",
      "after-effects",
    ]);

    const importedOnly = filterAndSortStoreEntries(
      SAMPLE_ENTRIES,
      { importStatus: "imported" },
      existingApps,
    );
    expect(importedOnly.map((e) => e.id)).toEqual(["blender-4", "figma"]);

    const unimportedOnly = filterAndSortStoreEntries(
      SAMPLE_ENTRIES,
      { importStatus: "unimported" },
      existingApps,
    );
    expect(unimportedOnly.map((e) => e.id)).toEqual([
      "premiere-pro-2022",
      "vscode",
      "davinci-resolve",
      "after-effects",
    ]);
  });

  it("returns empty array when no entries match", () => {
    const empty = filterAndSortStoreEntries(SAMPLE_ENTRIES, {
      query: "nonexistent-software-xyz",
    });
    expect(empty).toEqual([]);
  });

  it("picks featured store entries with imported apps prioritized and groups by category", () => {
    const featured = pickFeaturedStoreEntries(
      SAMPLE_ENTRIES,
      ["Figma"],
      4,
    );
    expect(featured).toHaveLength(4);
    expect(featured[0]!.id).toBe("figma");

    const groups = groupStoreEntriesByCategory(SAMPLE_ENTRIES, 2);
    const videoGroup = groups.find((g) => g.category === "video");
    expect(videoGroup).toBeDefined();
    expect(videoGroup!.totalCount).toBe(3);
    expect(videoGroup!.entries).toHaveLength(2);
  });

  it("extracts 3 representative shortcuts from loaded keymap or curated fallback", () => {
    const km: Keymap = {
      version: 1,
      app: "Test App",
      layout: "ansi-87",
      bindings: [
        { mods: ["Ctrl", "Shift"], code: "KeyK", action: "一个非常长的复杂命令名字", note: "", category: "通用" },
        { mods: [], code: "KeyV", action: "选择", note: "", category: "工具" },
        { mods: [], code: "KeyC", action: "剃刀", note: "", category: "工具" },
        { mods: ["Ctrl"], code: "KeyS", action: "保存", note: "", category: "文件" },
        { mods: [], code: "Space", action: "播放停止", note: "", category: "播放" },
      ],
    };

    const chips = extractRepresentativeShortcutsFromKeymap(km, 3, "zh");
    expect(chips).toHaveLength(3);
    expect(chips.map((c) => c.keys)).toEqual(["V", "C", "Space"]);

    const curated = getStoreEntryRepresentativeShortcuts(
      SAMPLE_ENTRIES[1]!,
      null,
      "zh",
    );
    expect(curated.map((c) => c.keys)).toEqual(["G", "R", "S"]);

    const unknownEntry = makeEntry({
      id: "brand-new-app",
      app: "Brand New",
      name: "Brand New",
      categories: ["编辑", "导出", "导航", "调试"],
    });
    const fallback = getStoreEntryRepresentativeShortcuts(
      unknownEntry,
      null,
      "zh",
    );
    expect(fallback).toHaveLength(3);
    expect(fallback[0]!.label).toBe("编辑");

    expect(formatStorePlatformsShort(["win", "mac"])).toBe("Win / Mac");
  });
});
