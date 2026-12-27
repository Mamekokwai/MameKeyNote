#!/usr/bin/env node
/**
 * 打包 Windows 绿色便携压缩包（MameKeyNote_<version>_x64-portable.zip）。
 * - 从 config/ssot.yaml 读取唯一权威版本号；
 * - 打包 apps/desktop/src-tauri/target/release/mamekeynote-desktop.exe 为 MameKeyNote.exe，
 *   并在同级附带 Data/README.txt（使程序解压后自动进入便携模式）；
 * - 输出 .zip 与对应 .sha256 到 apps/desktop/src-tauri/target/release/bundle/portable/。
 * - 注意：绿色压缩包仅用于官网 downloads/ 分发，严禁上传至 GitHub Releases。
 */
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SSOT_PATH = path.join(REPO_ROOT, "config", "ssot.yaml");

const args = process.argv.slice(2);
if (args.includes("--help") || args.includes("-h")) {
  console.log("Usage: node scripts/pack-portable-zip.mjs");
  console.log("Packages MameKeyNote_<version>_x64-portable.zip with Data/ portable folder.");
  process.exit(0);
}
if (args.length > 0) {
  console.error(`[pack:portable] Unknown argument(s): ${args.join(", ")}`);
  process.exit(2);
}

function readVersionFromSsot() {
  const raw = fs.readFileSync(SSOT_PATH, "utf8");
  const m = raw.match(/^\s*version:\s*"([^"]+)"/m);
  if (!m || !m[1]) {
    throw new Error("无法从 config/ssot.yaml 解析 version");
  }
  return m[1].trim();
}

const version = readVersionFromSsot();
const releaseExe = path.join(
  REPO_ROOT,
  "apps",
  "desktop",
  "src-tauri",
  "target",
  "release",
  "mamekeynote-desktop.exe",
);
if (!fs.existsSync(releaseExe)) {
  console.error(
    `[pack:portable] 未找到 Release 可执行文件：${releaseExe}\n请先运行 pnpm run build:desktop 或 pnpm --filter @mamekeynote/desktop tauri build --no-bundle`,
  );
  process.exit(1);
}

const outDir = path.join(
  REPO_ROOT,
  "apps",
  "desktop",
  "src-tauri",
  "target",
  "release",
  "bundle",
  "portable",
);
fs.mkdirSync(outDir, { recursive: true });

const zipFileName = `MameKeyNote_${version}_x64-portable.zip`;
const zipOutPath = path.join(outDir, zipFileName);
const shaOutPath = `${zipOutPath}.sha256`;

const stageRoot = fs.mkdtempSync(path.join(os.tmpdir(), "mkn-portable-pack-"));
const stageAppDir = path.join(stageRoot, `MameKeyNote_${version}_x64-portable`);
const stageDataDir = path.join(stageAppDir, "Data");
fs.mkdirSync(stageDataDir, { recursive: true });

fs.copyFileSync(releaseExe, path.join(stageAppDir, "MameKeyNote.exe"));
fs.writeFileSync(
  path.join(stageDataDir, "README.txt"),
  [
    "MameKeyNote Portable Mode / 便携模式说明",
    "==========================================",
    "",
    "保留此 Data 文件夹时，MameKeyNote 会自动以「便携模式」运行：",
    "- Data/keymaps/  ：存放所有快捷键 JSON、自定义配列与历史快照",
    "- Data/settings.json ：桌面端配置",
    "- Data/webview2/ ：界面主题、字号缩放、搜索偏好与商店缓存",
    "",
    "升级时只需用新版压缩包中的 MameKeyNote.exe 覆盖旧文件，保留 Data 文件夹即可。",
    "若删除此 Data 文件夹，程序将恢复使用系统默认应用数据目录。",
    "",
    "Keep this Data folder next to MameKeyNote.exe to store all keymaps, settings,",
    "and UI state portably. Delete it to use the default system data directory.",
    "",
  ].join("\n"),
  "utf8",
);

if (fs.existsSync(zipOutPath)) {
  fs.rmSync(zipOutPath, { force: true });
}

if (process.platform === "win32") {
  execFileSync(
    "powershell",
    [
      "-NoProfile",
      "-Command",
      `Compress-Archive -Path '${stageAppDir}' -DestinationPath '${zipOutPath}' -Force`,
    ],
    { stdio: "inherit" },
  );
} else {
  execFileSync("zip", ["-rq", zipOutPath, path.basename(stageAppDir)], {
    cwd: stageRoot,
    stdio: "inherit",
  });
}

fs.rmSync(stageRoot, { recursive: true, force: true });

const bytes = fs.readFileSync(zipOutPath);
const sha256 = crypto.createHash("sha256").update(bytes).digest("hex");
fs.writeFileSync(shaOutPath, `${sha256}  ${zipFileName}\n`, "utf8");

console.log(
  `[pack:portable] OK: ${zipOutPath} (${(bytes.length / (1024 * 1024)).toFixed(2)} MiB)`,
);
console.log(`[pack:portable] SHA256: ${sha256}`);
