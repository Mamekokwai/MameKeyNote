import { describe, expect, it } from "vitest";
import {
  createEmptyKeymap,
  duplicateKeymap,
  findBinding,
  getBindingsForLayer,
  removeBinding,
  upsertBinding,
} from "../src/index.js";

describe("keymap operations", () => {
  it("creates, updates, queries by layer, and removes bindings immutably", () => {
    const base = createEmptyKeymap("Blender");
    const step1 = upsertBinding(base, {
      mods: ["Shift", "Ctrl"],
      code: "KeyZ",
      action: "重做",
      note: "",
      category: "编辑",
    });

    expect(base.bindings).toHaveLength(0);
    expect(step1.bindings).toHaveLength(1);
    expect(findBinding(step1, ["Ctrl", "Shift"], "KeyZ")?.action).toBe("重做");
    expect(getBindingsForLayer(step1, ["Ctrl", "Shift"])).toHaveLength(1);
    expect(getBindingsForLayer(step1, ["Ctrl"])).toHaveLength(0);

    const step2 = upsertBinding(step1, {
      mods: ["Ctrl", "Shift"],
      code: "KeyZ",
      action: "重做操作",
      note: "恢复上一步",
      category: "编辑",
    });
    expect(step2.bindings).toHaveLength(1);
    expect(step2.bindings[0]?.action).toBe("重做操作");

    const step3 = removeBinding(step2, ["Shift", "Ctrl"], "KeyZ");
    expect(step3.bindings).toHaveLength(0);

    const copy = duplicateKeymap(step2, "Blender 副本");
    expect(copy.app).toBe("Blender 副本");
    expect(copy.bindings).toEqual(step2.bindings);
    expect(copy.bindings[0]).not.toBe(step2.bindings[0]);
  });
});
