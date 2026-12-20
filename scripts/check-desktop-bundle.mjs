import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseStrictYaml } from "./sync-ssot.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function printHelp() {
  console.log(`用法: node scripts/check-desktop-bundle.mjs [--help]

从 config/ssot.yaml 读取当前 version 与 desktopInstaller.windowsFileName，
核验 apps/desktop/src-tauri/target/release/bundle/nsis/<windowsFileName> 存在、
修改时间晚于当前 HEAD 提交时间，并计算 64 位小写 SHA256 与 SSOT 比对。`);
}

function sha256File(filePath) {
  const hash = crypto.createHash("sha256");
  hash.update(fs.readFileSync(filePath));
  return hash.digest("hex");
}

function getHeadCommitTimestampMs(rootDir) {
  const out = execFileSync("git", ["log", "-1", "--format=%ct"], {
    cwd: rootDir,
    encoding: "utf8",
  }).trim();
  const sec = Number.parseInt(out, 10);
  if (!Number.isFinite(sec)) {
    throw new Error(`无法解析 HEAD 提交时间戳：${out}`);
  }
  return sec * 1000;
}

export function checkDesktopBundle({ rootDir = ROOT } = {}) {
  const yamlPath = path.join(rootDir, "config", "ssot.yaml");
  const ssot = parseStrictYaml(fs.readFileSync(yamlPath, "utf8"));
  const version = ssot.version;
  const fileName = ssot.desktopInstaller?.windowsFileName;
  const expectedSha256 = (ssot.desktopInstaller?.sha256 ?? "").toLowerCase();

  if (!fileName) {
    throw new Error("config/ssot.yaml 缺少 desktopInstaller.windowsFileName");
  }

  const bundlePath = path.join(
    rootDir,
    "apps",
    "desktop",
    "src-tauri",
    "target",
    "release",
    "bundle",
    "nsis",
    fileName,
  );

  if (!fs.existsSync(bundlePath)) {
    throw new Error(
      `未找到桌面端安装包：${path.relative(rootDir, bundlePath).replace(/\\/g, "/")}（请先运行 pnpm run build:desktop）`,
    );
  }

  const stat = fs.statSync(bundlePath);
  const headMs = getHeadCommitTimestampMs(rootDir);
  if (stat.mtimeMs < headMs) {
    throw new Error(
      `安装包修改时间（${new Date(stat.mtimeMs).toISOString()}）早于当前 HEAD 提交时间（${new Date(headMs).toISOString()}），疑似旧包，请重新运行 pnpm run build:desktop`,
    );
  }

  const actualSha256 = sha256File(bundlePath);
  const shaMatched = expectedSha256 !== "" && expectedSha256 === actualSha256;

  return {
    version,
    fileName,
    bundlePath,
    bytes: stat.size,
    mtimeIso: new Date(stat.mtimeMs).toISOString(),
    headIso: new Date(headMs).toISOString(),
    expectedSha256,
    actualSha256,
    shaMatched,
  };
}

function main() {
  const rawArgs = process.argv.slice(2);
  if (rawArgs.includes("--help") || rawArgs.includes("-h")) {
    printHelp();
    return;
  }
  if (rawArgs.length > 0) {
    console.error(`[check:desktop:bundle] 未知参数：${rawArgs.join(", ")}`);
    printHelp();
    process.exit(2);
  }

  const res = checkDesktopBundle();
  const relPath = path.relative(ROOT, res.bundlePath).replace(/\\/g, "/");
  console.log(`[check:desktop:bundle] 安装包：${relPath}`);
  console.log(
    `[check:desktop:bundle] 大小：${(res.bytes / (1024 * 1024)).toFixed(2)} MiB (${res.bytes} B)`,
  );
  console.log(
    `[check:desktop:bundle] 时间校验通过：mtime=${res.mtimeIso} >= HEAD=${res.headIso}`,
  );
  console.log(`[check:desktop:bundle] 实际 SHA256：${res.actualSha256}`);
  console.log("");
  console.log("# 回填 config/ssot.yaml -> desktopInstaller.sha256:");
  console.log(`  sha256: "${res.actualSha256}"`);
  console.log("");
  console.log(`# 服务端 ${res.fileName}.sha256 清单内容:`);
  console.log(`${res.actualSha256}  ${res.fileName}`);
  console.log("");

  if (!res.expectedSha256) {
    console.error(
      "[check:desktop:bundle] config/ssot.yaml 中 desktopInstaller.sha256 为空，请按上方内容回填后执行 pnpm run sync:ssot 与 pnpm run check:ssot:release。",
    );
    process.exit(1);
  }
  if (!res.shaMatched) {
    console.error(
      `[check:desktop:bundle] SHA256 不一致：ssot.yaml=${res.expectedSha256} != 实际=${res.actualSha256}`,
    );
    process.exit(1);
  }

  console.log(
    `[check:desktop:bundle] OK: 版本 ${res.version} 安装包时效与 SHA256 均与 config/ssot.yaml 一致`,
  );
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  try {
    main();
  } catch (error) {
    console.error(
      `[check:desktop:bundle] 失败：${error instanceof Error ? error.message : String(error)}`,
    );
    process.exit(1);
  }
}
