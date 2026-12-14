import { describe, expect, it } from "vitest";
import { mergeKeymaps, type Keymap } from "../src/index.js";

const BASE: Keymap = {
  version: 1,
  app: "SolidWorks",
  layout: "ansi-87",
  bindings: [
    { mods: ["Ctrl"], code: "KeyS", action: "保存", note: "", category: "文件" },
    { mods: ["Ctrl"], code: "KeyB", action: "重建", note: "", category: "建模" },
    { mods: [], code: "KeyF", action: "整屏显示", note: "", category: "视图" },
  ],
};

describe("mergeKeymaps (3-way merge)", () => {
  it("preserves non-overlapping edits and additions from both desktop and plugin", () => {
    const local: Keymap = {
      ...BASE,
      bindings: [
        { mods: ["Ctrl"], code: "KeyS", action: "快速保存", note: "", category: "文件" },
        BASE.bindings[1]!,
        BASE.bindings[2]!,
      ],
    };
    const remote: Keymap = {
      ...BASE,
      bindings: [
        BASE.bindings[0]!,
        { mods: ["Ctrl"], code: "KeyB", action: "强制重建", note: "来自插件", category: "建模" },
        BASE.bindings[2]!,
        { mods: ["Ctrl"], code: "KeyN", action: "新建", note: "", category: "文件" },
      ],
    };

    const result = mergeKeymaps(BASE, local, remote);
    expect(result.hasConflicts).toBe(false);
    expect(result.merged.bindings).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: "KeyS", action: "快速保存" }),
        expect.objectContaining({ code: "KeyB", action: "强制重建", note: "来自插件" }),
        expect.objectContaining({ code: "KeyF", action: "整屏显示" }),
        expect.objectContaining({ code: "KeyN", action: "新建" }),
      ]),
    );
  });

  it("deletes binding when one side deletes and the other side leaves it unchanged", () => {
    // Local deletes KeyF, remote modifies KeyS
    const local: Keymap = {
      ...BASE,
      bindings: [BASE.bindings[0]!, BASE.bindings[1]!],
    };
    const remote: Keymap = {
      ...BASE,
      bindings: [
        { ...BASE.bindings[0]!, action: "保存文档" },
        BASE.bindings[1]!,
        BASE.bindings[2]!,
      ],
    };

    const res1 = mergeKeymaps(BASE, local, remote);
    expect(res1.hasConflicts).toBe(false);
    expect(res1.merged.bindings.some((b) => b.code === "KeyF")).toBe(false);
    expect(
      res1.merged.bindings.find((b) => b.code === "KeyS")?.action,
    ).toBe("保存文档");

    // Remote deletes KeyB, local leaves KeyB unchanged
    const res2 = mergeKeymaps(BASE, BASE, {
      ...BASE,
      bindings: [BASE.bindings[0]!, BASE.bindings[2]!],
    });
    expect(res2.hasConflicts).toBe(false);
    expect(res2.merged.bindings.some((b) => b.code === "KeyB")).toBe(false);
  });

  it("reports conflict when one side deletes a binding that the other side modified", () => {
    // Local deletes KeyB, remote modifies KeyB -> conflict
    const localDel: Keymap = {
      ...BASE,
      bindings: [BASE.bindings[0]!, BASE.bindings[2]!],
    };
    const remoteMod: Keymap = {
      ...BASE,
      bindings: [
        BASE.bindings[0]!,
        { ...BASE.bindings[1]!, action: "远端修改的重建" },
        BASE.bindings[2]!,
      ],
    };

    const res1 = mergeKeymaps(BASE, localDel, remoteMod);
    expect(res1.hasConflicts).toBe(true);
    expect(res1.conflicts[0]?.kind).toBe("local-delete-remote-modify");

    // Remote deletes KeyB, local modifies KeyB -> conflict
    const res2 = mergeKeymaps(BASE, remoteMod, localDel);
    expect(res2.hasConflicts).toBe(true);
    expect(res2.conflicts[0]?.kind).toBe("remote-delete-local-modify");
  });

  it("reports conflict when both sides modify the same binding differently", () => {
    const local: Keymap = {
      ...BASE,
      bindings: [
        { ...BASE.bindings[0]!, action: "本地保存" },
        BASE.bindings[1]!,
        BASE.bindings[2]!,
      ],
    };
    const remote: Keymap = {
      ...BASE,
      bindings: [
        { ...BASE.bindings[0]!, action: "插件保存" },
        BASE.bindings[1]!,
        BASE.bindings[2]!,
      ],
    };

    const result = mergeKeymaps(BASE, local, remote);
    expect(result.hasConflicts).toBe(true);
    expect(result.conflicts).toHaveLength(1);
    expect(result.conflicts[0]?.kind).toBe("both-modified");
  });
});
