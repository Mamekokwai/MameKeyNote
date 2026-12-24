import { describe, expect, it } from "vitest";
import {
  resolveUniqueFileName,
  sanitizeAppFileName,
  validateNewAppName,
} from "../src/index.js";

describe("filename & app name handling", () => {
  it("preserves Chinese names and normal spaces", () => {
    expect(sanitizeAppFileName("剪映专业版")).toBe("剪映专业版");
    expect(sanitizeAppFileName("  SolidWorks 装配体  ")).toBe(
      "SolidWorks 装配体",
    );
  });

  it("sanitizes illegal filesystem characters, trailing dots, and Windows reserved names", () => {
    expect(sanitizeAppFileName('CAD/CAM:Pro*?"<>|')).toBe("CAD_CAM_Pro_");
    expect(sanitizeAppFileName("Blender...")).toBe("Blender");
    expect(sanitizeAppFileName("CON")).toBe("_CON");
    expect(sanitizeAppFileName("nul")).toBe("_nul");
    expect(sanitizeAppFileName("CON.txt")).toBe("_CON.txt");
    expect(sanitizeAppFileName("aux.json")).toBe("_aux.json");
    expect(sanitizeAppFileName("com1.bak")).toBe("_com1.bak");
  });

  it("rejects empty, purely illegal, or case-insensitively duplicate names", () => {
    expect(validateNewAppName("   ", []).ok).toBe(false);
    expect(validateNewAppName("///:::***", []).ok).toBe(false);

    const dup = validateNewAppName("vscode", ["VSCode", "剪映"]);
    expect(dup.ok).toBe(false);

    const chineseDup = validateNewAppName("剪映", ["VSCode", "剪映"]);
    expect(chineseDup.ok).toBe(false);

    const okResult = validateNewAppName("剪映专业版", ["VSCode", "剪映"]);
    expect(okResult).toEqual({
      ok: true,
      appName: "剪映专业版",
      fileName: "剪映专业版",
    });
  });

  it("resolves unique file names with numeric suffix when needed", () => {
    expect(resolveUniqueFileName("剪映", ["剪映", "剪映 (2)"])).toBe("剪映 (3)");
    expect(resolveUniqueFileName("vscode", ["VSCode"])).toBe("vscode (2)");
  });
});
