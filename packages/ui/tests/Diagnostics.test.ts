import { describe, expect, it } from "vitest";
import {
  buildDiagnosticsReport,
  parseRuntimeVersionFromUa,
  sanitizeLocalPath,
} from "../src/utils/diagnostics.js";
import { DEFAULT_DEVICE_SETTINGS } from "../src/utils/deviceSettings.js";

describe("diagnostics utility and path sanitization", () => {
  it("sanitizes Windows, macOS, Linux, and UNC user paths without leaking usernames", () => {
    expect(
      sanitizeLocalPath(
        "C:\\Users\\ZeroThrax\\AppData\\Roaming\\MameKeyNote\\keymaps",
        "<用户>",
      ),
    ).toBe("C:\\Users\\<用户>\\AppData\\Roaming\\MameKeyNote\\keymaps");

    expect(
      sanitizeLocalPath("D:/Users/Alice/Documents/Vault", "<user>"),
    ).toBe("D:/Users/<user>/Documents/Vault");

    expect(
      sanitizeLocalPath("/Users/bob/Library/Application Support/MameKeyNote"),
    ).toBe("/Users/<user>/Library/Application Support/MameKeyNote");

    expect(sanitizeLocalPath("/home/charlie/.config/mamekeynote")).toBe(
      "/home/<user>/.config/mamekeynote",
    );

    expect(
      sanitizeLocalPath("\\\\DESKTOP-1\\Users\\SecretUser\\Notes\\a.json"),
    ).toBe("\\\\DESKTOP-1\\Users\\<user>\\Notes\\a.json");
  });

  it("extracts WebView2 / Edge and Chromium versions cleanly", () => {
    expect(
      parseRuntimeVersionFromUa(
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36 Edg/131.0.2903.70",
      ),
    ).toBe("WebView2 / Edge 131.0.2903.70");

    expect(
      parseRuntimeVersionFromUa(
        "Mozilla/5.0 Chrome/130.0.6723.58 Safari/537.36",
      ),
    ).toBe("Chromium 130.0.6723.58");
  });

  it("builds a sanitized diagnostics report with max 20 recent errors and zero leaked usernames", () => {
    const errors = Array.from({ length: 25 }, (_, idx) =>
      `Error #${idx + 1} reading C:\\Users\\PrivateName\\AppData\\file-${idx + 1}.json`,
    );

    const report = buildDiagnosticsReport({
      appVersion: "0.3.5",
      osInfo: "Windows 11",
      runtimeInfo: "WebView2 / Edge 131.0.2903.70",
      isPortable: false,
      isCustomDataDir: true,
      dataDir: "C:\\Users\\PrivateName\\OneDrive\\Keymaps",
      deviceSettings: DEFAULT_DEVICE_SETTINGS,
      recentErrors: errors,
      locale: "zh",
    });

    expect(report).toContain("v0.3.5");
    expect(report).toContain("WebView2 / Edge 131.0.2903.70");
    expect(report).toContain("自定义目录");
    expect(report).toContain("C:\\Users\\<用户>\\OneDrive\\Keymaps");
    expect(report).not.toContain("PrivateName");
    expect(report).toContain("最近错误日志（20 条）");
    expect(report).not.toContain("Error #1 ");
    expect(report).toContain("Error #6 ");
    expect(report).toContain("Error #25 ");
  });
});
