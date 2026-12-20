import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { checkObsidianRelease } from "./check-obsidian-release.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OBSIDIAN_ASSETS = [
  { src: "apps/obsidian/main.js", name: "main.js" },
  { src: "apps/obsidian/manifest.json", name: "manifest.json" },
  { src: "apps/obsidian/styles.css", name: "styles.css" },
];

function printHelp() {
  console.log(`用法: node scripts/pack-obsidian-release.mjs [--help]

执行 pnpm run build:obsidian，将 main.js、manifest.json、styles.css 打包到
dist/obsidian-release/ 并调用 checkObsidianRelease 预检，输出文件体积与 SHA256。`);
}

function sha256File(filePath) {
  const hash = crypto.createHash("sha256");
  hash.update(fs.readFileSync(filePath));
  return hash.digest("hex");
}

function formatSize(bytes) {
  return `${(bytes / 1024).toFixed(2)} kB (${bytes} B)`;
}

function runBuildObsidian() {
  const isWin = process.platform === "win32";
  const res = isWin
    ? spawnSync(
        process.env.ComSpec || "cmd.exe",
        ["/d", "/s", "/c", "pnpm run build:obsidian"],
        { cwd: ROOT, stdio: "inherit" },
      )
    : spawnSync("pnpm", ["run", "build:obsidian"], {
        cwd: ROOT,
        stdio: "inherit",
      });
  if (res.error) {
    throw res.error;
  }
  if (res.status !== 0) {
    throw new Error(`pnpm run build:obsidian 失败，退出码：${res.status}`);
  }
}

export function packObsidianRelease({ rootDir = ROOT } = {}) {
  runBuildObsidian();

  const releaseDir = path.join(rootDir, "dist", "obsidian-release");
  fs.rmSync(releaseDir, { recursive: true, force: true });
  fs.mkdirSync(releaseDir, { recursive: true });

  const entries = [];
  for (const asset of OBSIDIAN_ASSETS) {
    const srcPath = path.join(rootDir, asset.src);
    if (!fs.existsSync(srcPath)) {
      throw new Error(`缺少必需产物文件：${asset.src}`);
    }
    const destPath = path.join(releaseDir, asset.name);
    fs.copyFileSync(srcPath, destPath);
    const stat = fs.statSync(destPath);
    entries.push({
      name: asset.name,
      bytes: stat.size,
      sha256: sha256File(destPath),
    });
  }

  const check = checkObsidianRelease({ rootDir, releaseDir });
  if (check.errors.length > 0) {
    const detail = check.errors.map((e) => `  - ${e}`).join("\n");
    throw new Error(`Obsidian Release 资产预检未通过：\n${detail}`);
  }

  return {
    version: check.version,
    minAppVersion: check.minAppVersion,
    releaseDir,
    entries,
  };
}

function main() {
  const rawArgs = process.argv.slice(2);
  if (rawArgs.includes("--help") || rawArgs.includes("-h")) {
    printHelp();
    return;
  }
  if (rawArgs.length > 0) {
    console.error(`[pack:obsidian] 未知参数：${rawArgs.join(", ")}`);
    printHelp();
    process.exit(2);
  }

  const result = packObsidianRelease();
  const relDir = path.relative(ROOT, result.releaseDir).replace(/\\/g, "/");
  console.log(
    `[pack:obsidian] OK: 版本 ${result.version} (minApp ${result.minAppVersion}) 产物已打包至 ${relDir}/`,
  );
  for (const item of result.entries) {
    console.log(
      `  - ${item.name.padEnd(14)} ${formatSize(item.bytes).padEnd(22)} sha256=${item.sha256}`,
    );
  }
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  try {
    main();
  } catch (error) {
    console.error(
      `[pack:obsidian] 失败：${error instanceof Error ? error.message : String(error)}`,
    );
    process.exit(1);
  }
}
