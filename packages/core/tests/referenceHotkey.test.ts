import { describe, expect, it } from "vitest";
import {
  DEFAULT_REFERENCE_HOTKEY,
  REFERENCE_HOTKEY_CANDIDATES,
  findHotkeyConflicts,
  formatHotkeyConflictMessage,
  formatKeyboardEventToReferenceHotkey,
  parseHotkeyComboToLayerCode,
  type Keymap,
} from "../src/index.js";

const SAMPLE_VSCODE: Keymap = {
  version: 1,
  app: "VS Code",
  layout: "ansi-87",
  bindings: [
    {
      mods: ["Ctrl", "Shift"],
      code: "KeyK",
      action: "删除行",
      note: "",
      category: "编辑",
    },
    {
      mods: ["Ctrl", "Alt", "Shift"],
      code: "KeyP",
      action: "高级命令",
      note: "",
      category: "通用",
    },
  ],
};

const SAMPLE_BLENDER: Keymap = {
  version: 1,
  app: "Blender",
  layout: "ansi-87",
  bindings: [
    {
      mods: ["Alt", "Shift"],
      code: "KeyK",
      action: "切刀工具",
      note: "",
      category: "建模",
    },
  ],
};

describe("referenceHotkey default, parsing, and conflict detection", () => {
  it("uses an uncommon 3-modifier default hotkey and exposes curated candidates", () => {
    expect(DEFAULT_REFERENCE_HOTKEY).toBe("Ctrl+Alt+Shift+Space");
    expect(REFERENCE_HOTKEY_CANDIDATES.length).toBeGreaterThanOrEqual(3);
    expect(REFERENCE_HOTKEY_CANDIDATES.map((c) => c.combo)).toContain(
      DEFAULT_REFERENCE_HOTKEY,
    );
  });

  it("parses Win/Ctrl/Alt/Shift combinations into normalized layer + DOM key code", () => {
    expect(parseHotkeyComboToLayerCode("Ctrl+Alt+Shift+K")).toEqual({
      mods: ["Ctrl", "Shift", "Alt"],
      code: "KeyK",
    });
    expect(parseHotkeyComboToLayerCode("Win+Alt+Space")).toEqual({
      mods: ["Alt", "Meta"],
      code: "Space",
    });
    expect(parseHotkeyComboToLayerCode("Invalid")).toBeNull();
  });

  it("detects conflicts across current and all imported apps and formats readable warning", () => {
    const conflicts = findHotkeyConflicts(
      "Ctrl+Shift+K",
      [
        { appName: "VS Code", keymap: SAMPLE_VSCODE },
        { appName: "Blender", keymap: SAMPLE_BLENDER },
      ],
      "zh",
    );
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]?.appName).toBe("VS Code");
    expect(conflicts[0]?.action).toBe("删除行");

    const msg = formatHotkeyConflictMessage(conflicts, "zh");
    expect(msg).toContain("VS Code");
    expect(msg).toContain("删除行");

    const noConflict = findHotkeyConflicts(
      DEFAULT_REFERENCE_HOTKEY,
      [
        { appName: "VS Code", keymap: SAMPLE_VSCODE },
        { appName: "Blender", keymap: SAMPLE_BLENDER },
      ],
      "zh",
    );
    expect(noConflict).toEqual([]);
  });

  it("formats keyboard events into normalized Win32-compatible global hotkeys and rejects invalid inputs", () => {
    expect(
      formatKeyboardEventToReferenceHotkey({
        code: "KeyQ",
        ctrlKey: true,
        altKey: true,
        shiftKey: false,
        metaKey: false,
      }),
    ).toEqual({ ok: true, combo: "Ctrl+Alt+Q" });

    expect(
      formatKeyboardEventToReferenceHotkey({
        code: "Backquote",
        ctrlKey: true,
        altKey: false,
        shiftKey: true,
        metaKey: false,
      }),
    ).toEqual({ ok: true, combo: "Ctrl+Shift+`" });

    expect(
      formatKeyboardEventToReferenceHotkey({
        code: "F6",
        ctrlKey: false,
        altKey: true,
        shiftKey: true,
        metaKey: false,
      }),
    ).toEqual({ ok: true, combo: "Alt+Shift+F6" });

    expect(
      formatKeyboardEventToReferenceHotkey({
        code: "ControlLeft",
        ctrlKey: true,
        altKey: false,
        shiftKey: false,
        metaKey: false,
      }),
    ).toEqual({ ok: false, error: "modifier_only" });

    expect(
      formatKeyboardEventToReferenceHotkey({
        code: "KeyK",
        ctrlKey: false,
        altKey: false,
        shiftKey: false,
        metaKey: false,
      }),
    ).toEqual({ ok: false, error: "missing_modifier" });

    expect(
      formatKeyboardEventToReferenceHotkey({
        code: "ArrowUp",
        ctrlKey: true,
        altKey: false,
        shiftKey: false,
        metaKey: false,
      }),
    ).toEqual({ ok: false, error: "unsupported_key" });

    expect(parseHotkeyComboToLayerCode("Ctrl+Shift+`")).toEqual({
      mods: ["Ctrl", "Shift"],
      code: "Backquote",
    });
    expect(parseHotkeyComboToLayerCode("Alt+Shift+/")).toEqual({
      mods: ["Shift", "Alt"],
      code: "Slash",
    });
  });
});
