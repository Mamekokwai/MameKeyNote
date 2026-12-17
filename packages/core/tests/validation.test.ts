import { describe, expect, it } from "vitest";
import {
  KeymapValidationError,
  parseKeymapJson,
  serializeKeymap,
  validateKeymap,
} from "../src/index.js";

describe("validation", () => {
  it("validates and canonicalizes modifier order", () => {
    const keymap = validateKeymap({
      version: 1,
      app: "SolidWorks",
      layout: "ansi-87",
      bindings: [
        {
          mods: ["Shift", "Ctrl"],
          code: "KeyS",
          action: "另存为",
          note: "",
          category: "文件",
        },
      ],
    });

    expect(keymap.bindings[0]?.mods).toEqual(["Ctrl", "Shift"]);
  });

  it("throws KeymapValidationError on corrupted JSON", () => {
    expect(() => parseKeymapJson("{ invalid json")).toThrow(
      KeymapValidationError,
    );
  });

  it("rejects duplicate mods + code even when modifier order differs", () => {
    expect(() =>
      validateKeymap({
        version: 1,
        app: "Test",
        layout: "ansi-87",
        bindings: [
          {
            mods: ["Ctrl", "Shift"],
            code: "KeyP",
            action: "命令面板",
            note: "",
            category: "",
          },
          {
            mods: ["Shift", "Ctrl"],
            code: "KeyP",
            action: "重复命令",
            note: "",
            category: "",
          },
        ],
      }),
    ).toThrow(KeymapValidationError);
  });

  it("rejects invalid version or unknown modifiers", () => {
    expect(() =>
      validateKeymap({
        version: 2,
        app: "Test",
        layout: "ansi-87",
        bindings: [],
      }),
    ).toThrow(KeymapValidationError);

    expect(() =>
      validateKeymap({
        version: 1,
        app: "Test",
        layout: "ansi-87",
        bindings: [
          {
            mods: ["Command"],
            code: "KeyS",
            action: "保存",
            note: "",
            category: "",
          },
        ],
      }),
    ).toThrow(KeymapValidationError);
  });

  it("round-trips serialized JSON cleanly", () => {
    const raw = serializeKeymap({
      version: 1,
      app: "中文软件",
      layout: "ansi-87",
      bindings: [
        {
          mods: ["Alt", "Ctrl"],
          code: "KeyK",
          action: "插入链接",
          note: "Markdown 快捷操作",
          category: "编辑",
        },
      ],
    });

    const parsed = parseKeymapJson(raw);
    expect(parsed.app).toBe("中文软件");
    expect(parsed.bindings[0]?.mods).toEqual(["Ctrl", "Alt"]);
  });

  it("validates customModifiers and categoryColors cleanly while rejecting invalid hex", () => {
    const validated = validateKeymap({
      version: 1,
      app: "CAD",
      layout: "ansi-87",
      customModifiers: ["Space"],
      categoryColors: { 草图: "#2F5FA7" },
      bindings: [
        {
          mods: ["Space", "Ctrl"],
          code: "KeyL",
          action: "直线",
          note: "",
          category: "草图",
        },
      ],
    });
    expect(validated.customModifiers).toEqual(["Space"]);
    expect(validated.categoryColors).toEqual({ 草图: "#2f5fa7" });
    expect(validated.bindings[0]?.mods).toEqual(["Ctrl", "Space"]);

    expect(() =>
      validateKeymap({
        version: 1,
        app: "CAD",
        layout: "ansi-87",
        categoryColors: { 草图: "not-a-color" },
        bindings: [],
      }),
    ).toThrow(KeymapValidationError);
  });
});
