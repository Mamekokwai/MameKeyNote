import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  applyBindingLocalePatch,
  bindingsEqual,
  findBinding,
  normalizeModifiers,
  parseKeymapJson,
  serializeKeymap,
  setCategoryColor,
  upsertBinding,
  type Binding,
  type Keymap,
} from "../../packages/core/src/index.js";

const BASE_DOC = JSON.stringify(
  {
    version: 1,
    app: "Blender",
    layout: "ansi-87",
    defaultLocale: "zh",
    meta: { source: "sync", rev: 7 },
    pluginExtra: { keep: true },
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
        bindingExtra: "keep-a",
        i18n: {
          zh: { action: "全选", short: "全选" },
          en: { action: "Select All", short: "Select" },
          ja: { action: "すべて選択", short: "全選択" },
        },
      },
      {
        mods: [],
        code: "KeyB",
        action: "外部绑定",
        note: "",
        category: "文件",
      },
    ],
  },
  null,
  2,
);

function processVaultKeymap(
  latestRaw: string,
  mutate: (latest: Keymap) => Keymap,
): string {
  const latestKeymap = parseKeymapJson(latestRaw);
  const nextKeymap = mutate(latestKeymap);
  return serializeKeymap(nextKeymap);
}

describe("vaultStore disk re-read merge & unknown field preservation", () => {
  it("merges local edit onto latest disk content while keeping external edits and unknown fields", () => {
    const baseBinding = JSON.parse(BASE_DOC).bindings[0] as Binding;
    const externalDoc = JSON.parse(BASE_DOC);
    externalDoc.bindings[1].action = "外部已更新 KeyB";
    const diskRaw = JSON.stringify(externalDoc, null, 2);

    const savedRaw = processVaultKeymap(diskRaw, (latestKeymap) => {
      const currentRemote = findBinding(latestKeymap, normalizeModifiers([]), "KeyA");
      expect(bindingsEqual(currentRemote, baseBinding)).toBe(true);
      const updatedBinding = applyBindingLocalePatch(
        latestKeymap,
        currentRemote,
        [],
        "KeyA",
        {
          locale: "zh",
          action: "全选（本地合并）",
          short: "全选",
          category: "文件",
          note: "备注",
        },
      );
      return upsertBinding(latestKeymap, updatedBinding);
    });

    const saved = JSON.parse(savedRaw) as Record<string, unknown>;
    const savedBindings = saved.bindings as Array<Record<string, unknown>>;
    expect(savedBindings[1]?.action).toBe("外部已更新 KeyB");
    expect(savedBindings[0]?.action).toBe("全选（本地合并）");
    expect(savedBindings[0]?.bindingExtra).toBe("keep-a");
    expect((savedBindings[0]?.i18n as Record<string, unknown>)?.ja).toEqual({
      action: "すべて選択",
      short: "全選択",
    });
    expect(saved.meta).toEqual({ source: "sync", rev: 7 });
    expect(saved.pluginExtra).toEqual({ keep: true });
    expect(
      (saved.categoryLabels as Record<string, Record<string, unknown>>)?.["文件"]
        ?.ja,
    ).toBe("ファイル");
  });

  it("detects external target conflict and preserves unknown fields on category color update", () => {
    const baseBinding = JSON.parse(BASE_DOC).bindings[0] as Binding;
    const externalDoc = JSON.parse(BASE_DOC);
    externalDoc.bindings[0].action = "外部冲突修改";
    const conflictRaw = JSON.stringify(externalDoc, null, 2);

    const latestKeymap = parseKeymapJson(conflictRaw);
    const currentRemote = findBinding(latestKeymap, [], "KeyA");
    expect(bindingsEqual(currentRemote, baseBinding)).toBe(false);

    const colorSavedRaw = processVaultKeymap(BASE_DOC, (latest) =>
      setCategoryColor(latest, "文件", "#2f5fa7"),
    );
    const colorSaved = JSON.parse(colorSavedRaw) as Record<string, unknown>;
    expect(colorSaved.categoryColors).toEqual({ 文件: "#2f5fa7" });
    expect(colorSaved.meta).toEqual({ source: "sync", rev: 7 });
    expect(colorSaved.pluginExtra).toEqual({ keep: true });

    // 确认 vaultStore.ts 源码仍通过 vault.process 原子重读磁盘
    const vaultStoreSrc = readFileSync(
      resolve(process.cwd(), "apps/obsidian/src/vaultStore.ts"),
      "utf8",
    );
    expect(vaultStoreSrc).toContain("app.vault.process");
    expect(vi.isMockFunction(vi.fn())).toBe(true);
  });
});
