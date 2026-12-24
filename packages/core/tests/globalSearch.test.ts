import { describe, expect, it, vi } from "vitest";
import {
  GlobalSearchIndex,
  isPinyinMatchingSupported,
  matchFuzzyText,
  scoreFuzzyText,
  searchGlobalApps,
  searchGlobalBindings,
  searchGlobalTextItems,
  type GlobalSearchTextItem,
  type Keymap,
  type Storage,
} from "../src/index.js";

function keymap(app: string, action: string): Keymap {
  return {
    version: 1,
    app,
    layout: "ansi-87",
    bindings: [
      {
        mods: ["Ctrl"],
        code: "KeyS",
        action,
        note: "",
        category: "文件",
      },
    ],
  };
}

function memoryStorage(files: Record<string, Keymap | Error>): Storage {
  return {
    async list() {
      return Object.keys(files);
    },
    async load(name: string) {
      const value = files[name];
      if (!value) throw new Error(`missing: ${name}`);
      if (value instanceof Error) throw value;
      return structuredClone(value);
    },
    async save() {},
  };
}

describe("globalSearch fuzzy matching", () => {
  it("忽略大小写与空白，并按 精确 > 前缀 > 子串 > 子序列 排序", () => {
    const matches = matchFuzzyText("Command Palette", [
      "Open Command Palette Here",
      "Command Palette Extended",
      "Command Palette",
      "C-o-m-m-a-n-d P-a-l-e-t-t-e",
    ]);
    expect(matches[0]?.text).toBe("Command Palette");
    expect(matches[0]?.kind).toBe("exact");
    expect(matches[1]?.text).toBe("Command Palette Extended");
    expect(matches[1]?.kind).toBe("prefix");
    expect(matches[2]?.text).toBe("Open Command Palette Here");
    expect(matches[2]?.kind).toBe("substring");
    expect(matches[3]?.kind).toBe("subsequence");
    for (const match of matches) expect(match.score).toBeGreaterThan(0);
  });

  it("拼音首字母可用时命中中文，不可用时静默降级而不抛错", () => {
    const supported = isPinyinMatchingSupported();
    expect(() => scoreFuzzyText("gj", "工具")).not.toThrow();
    const matches = matchFuzzyText("gj", ["工具", "完全无关"]);
    if (supported) {
      expect(matches[0]?.text).toBe("工具");
      expect(matches[0]?.kind).toBe("pinyin");
    } else {
      expect(matches).toHaveLength(0);
    }
  });
});

describe("GlobalSearchIndex", () => {
  it("惰性构建并合并并发 in-flight Promise，损坏文件只计数", async () => {
    const loadSpy = vi.fn(async (name: string) => {
      if (name === "Broken") throw new Error("corrupted");
      return keymap(name, "保存");
    });
    const storage: Storage = {
      async list() {
        return ["VSCode", "Broken"];
      },
      load: loadSpy,
      async save() {},
    };
    const index = new GlobalSearchIndex(storage);
    expect(index.isBuilt).toBe(false);
    await Promise.all([index.ensureBuilt(), index.ensureBuilt()]);
    expect(loadSpy).toHaveBeenCalledTimes(2);
    expect(index.isBuilt).toBe(true);
    expect(index.corruptedCount).toBe(1);
    expect(index.apps.map((entry) => entry.fileName)).toEqual(["VSCode"]);
  });

  it("增量 upsert / rename / remove 与 invalidate 后重建", async () => {
    const index = new GlobalSearchIndex(
      memoryStorage({ VSCode: keymap("VSCode", "保存") }),
    );
    await index.ensureBuilt();
    index.upsertApp("Blender", keymap("Blender", "挤出"));
    expect(index.apps).toHaveLength(2);

    index.renameApp("Blender", "Blender 2026");
    expect(index.apps.some((entry) => entry.fileName === "Blender 2026")).toBe(true);
    expect(index.apps.some((entry) => entry.fileName === "Blender")).toBe(false);

    index.removeApp("VSCode");
    expect(index.apps).toHaveLength(1);

    index.markCorrupted("Blender 2026");
    expect(index.corruptedCount).toBe(1);
    expect(index.apps).toHaveLength(0);

    index.invalidate();
    expect(index.isBuilt).toBe(false);
    expect(index.corruptedCount).toBe(0);
    await index.ensureBuilt();
    expect(index.apps.map((entry) => entry.fileName)).toEqual(["VSCode"]);
  });

  it("绑定搜索返回软件/层/按键/操作名，软件与文本目录可复用", async () => {
    const index = new GlobalSearchIndex(
      memoryStorage({
        VSCode: keymap("VSCode", "Save File"),
        SolidWorks: keymap("SolidWorks", "Save Part"),
      }),
    );
    const bindings = await searchGlobalBindings(index, "  SAVE  ");
    expect(bindings).toHaveLength(2);
    expect(bindings[0]).toMatchObject({
      type: "bindings",
      appName: expect.any(String),
      layerLabel: "Ctrl",
      code: "KeyS",
      keyLabel: "S",
    });
    expect(bindings[0]!.score).toBeGreaterThan(0);

    expect((await searchGlobalApps(index, "vscode"))[0]?.fileName).toBe("VSCode");

    const items: GlobalSearchTextItem[] = [
      {
        id: "appearance.theme",
        group: "settings",
        title: "外观模式",
        titleEn: "Appearance",
        keywords: ["theme", "深色"],
      },
    ];
    const settings = searchGlobalTextItems("theme", items, "en");
    expect(settings[0]?.id).toBe("appearance.theme");
  });

  it("keeps 300-binding global search fast (<200ms) for both Chinese and pinyin queries", async () => {
    const modCombos: readonly (readonly ("Ctrl" | "Shift" | "Alt" | "Meta")[])[] = [
      [],
      ["Ctrl"],
      ["Shift"],
      ["Alt"],
      ["Meta"],
      ["Ctrl", "Shift"],
      ["Ctrl", "Alt"],
      ["Ctrl", "Meta"],
      ["Shift", "Alt"],
      ["Shift", "Meta"],
      ["Alt", "Meta"],
      ["Ctrl", "Shift", "Alt"],
    ];
    const bindings = Array.from({ length: 300 }, (_, i) => ({
      mods: [...modCombos[Math.floor(i / 26)]!],
      code: `Key${String.fromCharCode(65 + (i % 26))}`,
      action: i === 299 ? "保存文件另存为" : `测试操作项目编号${i}`,
      note: `说明备注条目${i}`,
      category: i % 2 === 0 ? "文件" : "编辑",
    }));
    const index = new GlobalSearchIndex(
      memoryStorage({
        BigApp: {
          version: 1,
          app: "BigApp",
          layout: "ansi-87",
          bindings,
        },
      }),
    );
    await index.ensureBuilt();
    expect(index.corruptedCount).toBe(0);

    const t0 = performance.now();
    const zhHits = await searchGlobalBindings(index, "保存", undefined, "zh");
    const pyHits = await searchGlobalBindings(index, "bcwj", undefined, "zh");
    const elapsed = performance.now() - t0;

    expect(zhHits.length).toBeGreaterThanOrEqual(1);
    expect(zhHits[0]?.action).toBe("保存文件另存为");
    if (isPinyinMatchingSupported()) {
      expect(pyHits.length).toBeGreaterThanOrEqual(1);
      expect(pyHits[0]?.action).toBe("保存文件另存为");
    }
    expect(elapsed).toBeLessThan(200);
  });
});
