import { describe, expect, it } from "vitest";
import {
  matchKeymapByProcess,
  normalizeProcessExeName,
  parseKeymapJson,
  serializeKeymap,
  type ProcessMatchCandidate,
} from "../src/index.js";

describe("processMatch & Keymap.matchProcesses", () => {
  it("normalizes executable paths and basenames to lowercase", () => {
    expect(normalizeProcessExeName("C:\\Program Files\\Blender\\Blender.EXE")).toBe("blender.exe");
    expect(normalizeProcessExeName("  Code.exe  ")).toBe("code.exe");
    expect(normalizeProcessExeName("")).toBe("");
  });

  it("enforces deterministic 4-tier priority: locked > custom > builtin > unmatched", () => {
    const candidates: ProcessMatchCandidate[] = [
      { fileName: "Blender", app: "Blender 4.x", lastUsedAt: 100 },
      {
        fileName: "MyCustom3D",
        app: "Custom 3D",
        matchProcesses: ["blender.exe"],
        lastUsedAt: 50,
      },
      { fileName: "VS Code", app: "Visual Studio Code", lastUsedAt: 200 },
    ];

    // 1. Locked overrides everything
    const locked = matchKeymapByProcess("blender.exe", candidates, {
      lockedAppFile: "VS Code",
      previousAppFile: "Blender",
    });
    expect(locked).toEqual({
      matched: true,
      reason: "locked",
      fileName: "VS Code",
      exeName: "blender.exe",
    });

    // 2. Custom matchProcesses beats built-in mapping even with older lastUsedAt
    const custom = matchKeymapByProcess("Blender.EXE", candidates, {
      previousAppFile: "VS Code",
    });
    expect(custom).toEqual({
      matched: true,
      reason: "custom",
      fileName: "MyCustom3D",
      exeName: "blender.exe",
    });

    // 3. Built-in mapping matches VS Code -> code.exe
    const builtin = matchKeymapByProcess("code.exe", candidates);
    expect(builtin).toEqual({
      matched: true,
      reason: "builtin",
      fileName: "VS Code",
      exeName: "code.exe",
    });

    // 4. Unmatched retains previousAppFile and marks matched=false
    const unmatched = matchKeymapByProcess("wechat.exe", candidates, {
      previousAppFile: "VS Code",
    });
    expect(unmatched).toEqual({
      matched: false,
      reason: "unmatched",
      fileName: "VS Code",
      exeName: "wechat.exe",
    });
  });

  it("breaks ties between multiple custom matches by lastUsedAt desc then fileName asc", () => {
    const candidates: ProcessMatchCandidate[] = [
      { fileName: "B-Profile", app: "B", matchProcesses: ["code.exe"], lastUsedAt: 500 },
      { fileName: "A-Profile", app: "A", matchProcesses: ["code.exe"], lastUsedAt: 500 },
      { fileName: "Recent-Profile", app: "R", matchProcesses: ["code.exe"], lastUsedAt: 900 },
    ];
    expect(matchKeymapByProcess("code.exe", candidates).fileName).toBe("Recent-Profile");

    const tied: ProcessMatchCandidate[] = [
      { fileName: "B-Profile", app: "B", matchProcesses: ["code.exe"], lastUsedAt: 500 },
      { fileName: "A-Profile", app: "A", matchProcesses: ["code.exe"], lastUsedAt: 500 },
    ];
    expect(matchKeymapByProcess("code.exe", tied).fileName).toBe("A-Profile");
  });

  it("validates and roundtrips optional matchProcesses on Keymap", () => {
    const raw = JSON.stringify({
      version: 1,
      app: "Demo",
      layout: "ansi-87",
      matchProcesses: ["Code.EXE", "code.exe", "  Cursor.exe "],
      bindings: [],
    });
    const parsed = parseKeymapJson(raw);
    expect(parsed.matchProcesses).toEqual(["code.exe", "cursor.exe"]);
    const reserialized = parseKeymapJson(serializeKeymap(parsed));
    expect(reserialized.matchProcesses).toEqual(["code.exe", "cursor.exe"]);
  });

  it("respects excludePatterns so WeCom does not match Weixin.exe via builtin rules", () => {
    const candidates: ProcessMatchCandidate[] = [
      { fileName: "wecom.json", app: "企业微信" },
      { fileName: "wechat.json", app: "微信" },
    ];
    const res = matchKeymapByProcess("Weixin.exe", candidates);
    expect(res).toEqual({
      matched: true,
      reason: "builtin",
      fileName: "wechat.json",
      exeName: "weixin.exe",
    });

    const wecomRes = matchKeymapByProcess("WXWork.exe", candidates);
    expect(wecomRes).toEqual({
      matched: true,
      reason: "builtin",
      fileName: "wecom.json",
      exeName: "wxwork.exe",
    });
  });
});
