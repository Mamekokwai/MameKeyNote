import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const REPO_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);
const TS_UPDATE_SERVICE = path.join(
  REPO_ROOT,
  "apps/desktop/src/platform/updateService.ts",
);
const RUST_UPDATER = path.join(
  REPO_ROOT,
  "apps/desktop/src-tauri/src/updater.rs",
);

function requireMatch(filePath: string, text: string, re: RegExp, label: string): string {
  const m = text.match(re);
  if (!m || !m[1]) {
    throw new Error(`未能从 ${filePath} 解析到 ${label}（模式 ${re}）`);
  }
  return m[1];
}

function extractQuotedItems(filePath: string, text: string, re: RegExp, label: string): string[] {
  const block = requireMatch(filePath, text, re, label);
  const items = Array.from(block.matchAll(/"([^"]+)"/g), (m) => m[1]);
  if (items.length === 0) {
    throw new Error(`从 ${filePath} 解析到的 ${label} 为空`);
  }
  return items;
}

describe("TS ↔ Rust 桌面更新 IPC 跨语言契约（只读守护）", () => {
  it("进度事件名、Tauri 命令名与阶段枚举两端完全一致", () => {
    const tsText = fs.readFileSync(TS_UPDATE_SERVICE, "utf8");
    const rsText = fs.readFileSync(RUST_UPDATER, "utf8");

    const tsEvent = requireMatch(
      TS_UPDATE_SERVICE,
      tsText,
      /listen<UpdateProgressEvent>\(\s*"([^"]+)"/,
      "listen 事件名",
    );
    const rsEvent = requireMatch(
      RUST_UPDATER,
      rsText,
      /const\s+PROGRESS_EVENT\s*:\s*&str\s*=\s*"([^"]+)"/,
      "PROGRESS_EVENT",
    );
    expect(tsEvent).toBe(rsEvent);

    const tsCmds = Array.from(
      tsText.matchAll(/invoke(?:<[^>]+>)?\(\s*"([^"]+)"/g),
      (m) => m[1],
    );
    const rsCmds = new Set(
      Array.from(
        rsText.matchAll(/#\[tauri::command\]\s*pub\s+async\s+fn\s+([a-zA-Z0-9_]+)/g),
        (m) => m[1],
      ),
    );
    expect(tsCmds.length).toBeGreaterThan(0);
    for (const cmd of tsCmds) {
      expect(rsCmds.has(cmd)).toBe(true);
    }

    const tsPhases = extractQuotedItems(
      TS_UPDATE_SERVICE,
      tsText,
      /const\s+PHASES\s*:\s*readonly\s+UpdateInstallPhase\[\]\s*=\s*\[([\s\S]*?)\];/,
      "TS PHASES",
    );
    const rsPhases = Array.from(
      rsText.matchAll(/emit_progress\(&?app,\s*"([^"]+)"/g),
      (m) => m[1],
    );
    expect(rsPhases.length).toBeGreaterThan(0);
    expect(new Set(rsPhases)).toEqual(new Set(tsPhases));
  });
});
