#!/usr/bin/env node
/**
 * MameKeyNote 一键自动化发版脚本（严格遵守 SSOT 与 Obsidian 防下架铁律）。
 *
 * 用法：
 *   pnpm run release -- --patch           # 补丁号 +1（如 0.3.9 -> 0.3.10）并全流程发布
 *   pnpm run release -- 0.3.10            # 指定精确无 v 前缀版本号
 *   pnpm run release -- --patch --dry-run # 仅预览版本号与流程，不做任何写入/部署/推送
 *
 * 完整流水线：
 *   1. 校验工作区（仅查已跟踪文件，不影响未跟踪草稿）、版本号与 Tag 唯一性
 *   2. 更新 config/ssot.yaml -> pnpm run sync:ssot
 *   3. 构建桌面端安装包（NSIS/MSI）与便携版（ZIP），并生成安装包 .sha256
 *   4. 回填 SHA-256 至 config/ssot.yaml -> sync:ssot -> 发版三道门禁 + 构建官网
 *   5. 上传安装包/便携版及校验清单至官网 downloads/，原子发布官网静态站点
 *   6. 精准提交 15 个 SSOT/Cargo.lock 文件（触发 pre-commit 全量门禁）并打无 v 前缀 Tag
 *   7. 推送分支与 Tag 触发 .github/workflows/release.yml（仅发布 Obsidian 三件套）
 *   8. 等待 GitHub Release 就绪、核验附件仅含三件套，并自动补全完整 Release Notes
 */
import crypto from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseStrictYaml } from "./sync-ssot.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SSOT_PATH = path.join(ROOT, "config", "ssot.yaml");
const SEMVER_RE = /^(\d+)\.(\d+)\.(\d+)$/;

const RELEASE_TRACKED_FILES = [
  "apps/desktop/package.json",
  "apps/desktop/src-tauri/Cargo.lock",
  "apps/desktop/src-tauri/Cargo.toml",
  "apps/desktop/src-tauri/src/generated_meta.rs",
  "apps/desktop/src-tauri/tauri.conf.json",
  "apps/obsidian/manifest.json",
  "apps/obsidian/package.json",
  "apps/web/package.json",
  "config/ssot.yaml",
  "manifest.json",
  "package.json",
  "packages/core/package.json",
  "packages/core/src/generated/appMeta.ts",
  "packages/ui/package.json",
  "versions.json",
];

function printHelp() {
  console.log(`用法:
  pnpm run release -- <X.Y.Z | --patch | --minor | --major> [选项]

选项:
  --patch                补丁版本 +1（如 0.3.9 -> 0.3.10）
  --minor                次版本 +1（如 0.3.9 -> 0.4.0）
  --major                主版本 +1（如 0.3.9 -> 1.0.0）
  --dry-run              仅预览目标版本与执行计划，不修改文件/不部署/不推送
  --skip-deploy          跳过上传安装包与官网至服务器
  --skip-push            跳过 git push 与 GitHub Release Notes 更新（仅本地发版）
  --skip-wait            推送后不轮询等待 GitHub Release，不自动执行 gh release edit
  --notes-file <path>    使用自定义更新摘要 Markdown（默认根据 git log 自动汇总）
  --extra-artifacts-dir <dir> 可选：macOS/Linux 构建产物目录（默认自动扫描 dist/cross-desktop）
  --remote <remote>      指定 git push 目标（默认 git@github.com:<owner>/<repo>.git）
  --server <user@host>   指定官网部署服务器（默认 MKN_DEPLOY_HOST 或 admin@47.99.106.152）
  --git-name <name>      可选：单次提交的 Git user.name（不改全局配置）
  --git-email <email>    可选：单次提交的 Git user.email（不改全局配置）
  -h, --help             显示本帮助信息`);
}

function parseArgs(argv) {
  const opts = {
    versionArg: null,
    bump: null,
    dryRun: false,
    skipDeploy: false,
    skipPush: false,
    skipWait: false,
    notesFile: null,
    extraArtifactsDir: null,
    remote: null,
    server: process.env.MKN_DEPLOY_HOST || "admin@47.99.106.152",
    gitName: null,
    gitEmail: null,
    help: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--") continue;
    if (arg === "-h" || arg === "--help") {
      opts.help = true;
    } else if (arg === "--patch" || arg === "--minor" || arg === "--major") {
      opts.bump = arg.slice(2);
    } else if (arg === "--dry-run") {
      opts.dryRun = true;
    } else if (arg === "--skip-deploy") {
      opts.skipDeploy = true;
    } else if (arg === "--skip-push") {
      opts.skipPush = true;
    } else if (arg === "--skip-wait") {
      opts.skipWait = true;
    } else if (arg === "--notes-file" && argv[i + 1]) {
      opts.notesFile = argv[++i];
    } else if (arg === "--extra-artifacts-dir" && argv[i + 1]) {
      opts.extraArtifactsDir = argv[++i];
    } else if (arg === "--remote" && argv[i + 1]) {
      opts.remote = argv[++i];
    } else if (arg === "--server" && argv[i + 1]) {
      opts.server = argv[++i];
    } else if (arg === "--git-name" && argv[i + 1]) {
      opts.gitName = argv[++i];
    } else if (arg === "--git-email" && argv[i + 1]) {
      opts.gitEmail = argv[++i];
    } else if (!arg.startsWith("-") && !opts.versionArg) {
      opts.versionArg = arg;
    } else {
      throw new Error(`未知或缺少值的参数：${arg}`);
    }
  }
  return opts;
}

function compareSemver(a, b) {
  const pa = a.split(".").map((n) => Number.parseInt(n, 10));
  const pb = b.split(".").map((n) => Number.parseInt(n, 10));
  for (let i = 0; i < 3; i += 1) {
    if (pa[i] !== pb[i]) return pa[i] - pb[i];
  }
  return 0;
}

function bumpSemver(current, kind) {
  const m = current.match(SEMVER_RE);
  if (!m) throw new Error(`当前 SSOT 版本号非法：${current}`);
  let [major, minor, patch] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (kind === "major") {
    major += 1;
    minor = 0;
    patch = 0;
  } else if (kind === "minor") {
    minor += 1;
    patch = 0;
  } else {
    patch += 1;
  }
  return `${major}.${minor}.${patch}`;
}

function step(title) {
  console.log(`\n==================== [release] ${title} ====================`);
}

function runCmd(cmd, args, { cwd = ROOT, capture = false } = {}) {
  if (capture) {
    return execFileSync(cmd, args, {
      cwd,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    }).trim();
  }
  const res = spawnSync(cmd, args, {
    cwd,
    stdio: "inherit",
    shell: process.platform === "win32" && (cmd === "pnpm" || cmd === "gh"),
  });
  if (res.error) throw res.error;
  if (res.status !== 0) {
    throw new Error(`命令执行失败（exit ${res.status}）：${cmd} ${args.join(" ")}`);
  }
  return "";
}

function runPnpm(args) {
  const bin = process.platform === "win32" ? "pnpm.cmd" : "pnpm";
  const res = spawnSync(bin, args, {
    cwd: ROOT,
    stdio: "inherit",
    shell: process.platform === "win32",
  });
  if (res.error) throw res.error;
  if (res.status !== 0) {
    throw new Error(`pnpm 失败（exit ${res.status}）：pnpm ${args.join(" ")}`);
  }
}

function sha256File(filePath) {
  const hash = crypto.createHash("sha256");
  hash.update(fs.readFileSync(filePath));
  return hash.digest("hex");
}

function updateSsotYaml(version, sha256, extraShas = {}) {
  const raw = fs.readFileSync(SSOT_PATH, "utf8");
  const fileName = `MameKeyNote_${version}_x64-setup.exe`;
  const macArmName = `MameKeyNote_${version}_aarch64.dmg`;
  const macIntelName = `MameKeyNote_${version}_x64.dmg`;
  const linuxAppImageName = `MameKeyNote_${version}_amd64.AppImage`;
  const linuxDebName = `MameKeyNote_${version}_amd64.deb`;

  let next = raw.replace(
    /^version:\s*"[^"]*"/m,
    `version: "${version}"`,
  );
  next = next.replace(
    /(desktopInstaller:[\s\S]*?^\s*version:\s*)"[^"]*"/m,
    `$1"${version}"`,
  );
  next = next.replace(
    /(desktopInstaller:[\s\S]*?^\s*windowsFileName:\s*)"[^"]*"/m,
    `$1"${fileName}"`,
  );
  next = next.replace(
    /(desktopInstaller:[\s\S]*?^\s*sha256:\s*)"[^"]*"/m,
    `$1"${sha256}"`,
  );
  next = next.replace(
    /(desktopInstaller:[\s\S]*?^\s*macosArmFileName:\s*)"[^"]*"/m,
    `$1"${macArmName}"`,
  );
  next = next.replace(
    /(desktopInstaller:[\s\S]*?^\s*macosArmSha256:\s*)"[^"]*"/m,
    `$1"${extraShas.macosArmSha256 ?? ""}"`,
  );
  next = next.replace(
    /(desktopInstaller:[\s\S]*?^\s*macosIntelFileName:\s*)"[^"]*"/m,
    `$1"${macIntelName}"`,
  );
  next = next.replace(
    /(desktopInstaller:[\s\S]*?^\s*macosIntelSha256:\s*)"[^"]*"/m,
    `$1"${extraShas.macosIntelSha256 ?? ""}"`,
  );
  next = next.replace(
    /(desktopInstaller:[\s\S]*?^\s*linuxAppImageFileName:\s*)"[^"]*"/m,
    `$1"${linuxAppImageName}"`,
  );
  next = next.replace(
    /(desktopInstaller:[\s\S]*?^\s*linuxAppImageSha256:\s*)"[^"]*"/m,
    `$1"${extraShas.linuxAppImageSha256 ?? ""}"`,
  );
  next = next.replace(
    /(desktopInstaller:[\s\S]*?^\s*linuxDebFileName:\s*)"[^"]*"/m,
    `$1"${linuxDebName}"`,
  );
  next = next.replace(
    /(desktopInstaller:[\s\S]*?^\s*linuxDebSha256:\s*)"[^"]*"/m,
    `$1"${extraShas.linuxDebSha256 ?? ""}"`,
  );
  if (next === raw) {
    throw new Error("更新 config/ssot.yaml 未产生任何变更，请检查文件格式");
  }
  fs.writeFileSync(SSOT_PATH, next, "utf8");
}

function discoverExtraDesktopArtifacts(dir, version) {
  if (!dir || !fs.existsSync(dir)) return [];
  const specs = [
    {
      shaKey: "macosArmSha256",
      platformKey: "macosArm",
      label: "macOS Apple Silicon (M 系列 · DMG)",
      fileName: `MameKeyNote_${version}_aarch64.dmg`,
    },
    {
      shaKey: "macosIntelSha256",
      platformKey: "macosIntel",
      label: "macOS Intel (x64 · DMG)",
      fileName: `MameKeyNote_${version}_x64.dmg`,
    },
    {
      shaKey: "linuxAppImageSha256",
      platformKey: "linuxAppImage",
      label: "Linux AppImage (x86_64)",
      fileName: `MameKeyNote_${version}_amd64.AppImage`,
    },
    {
      shaKey: "linuxDebSha256",
      platformKey: "linuxDeb",
      label: "Linux Debian / Ubuntu (DEB)",
      fileName: `MameKeyNote_${version}_amd64.deb`,
    },
  ];
  const found = [];
  for (const spec of specs) {
    const filePath = path.join(dir, spec.fileName);
    if (!fs.existsSync(filePath)) continue;
    const sha256 = sha256File(filePath);
    const shaPath = `${filePath}.sha256`;
    fs.writeFileSync(shaPath, `${sha256}  ${spec.fileName}\n`, "utf8");
    const sizeMiB = (fs.statSync(filePath).size / (1024 * 1024)).toFixed(2);
    found.push({
      ...spec,
      filePath,
      shaPath,
      sha256,
      sizeMiB,
    });
  }
  return found;
}

function buildAutoChangelogSection(prevVersion) {
  let subjects = [];
  try {
    const range = prevVersion ? `${prevVersion}..HEAD` : "-n 10";
    const args = prevVersion
      ? ["log", range, "--pretty=format:%s", "--no-merges"]
      : ["log", "-n", "10", "--pretty=format:%s", "--no-merges"];
    const out = runCmd("git", args, { capture: true });
    subjects = out
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter((s) => s && !/^chore\(release\):/i.test(s));
  } catch {
    subjects = [];
  }

  const feats = [];
  const others = [];
  for (const s of subjects) {
    if (/^feat(\([^)]+\))?:/i.test(s)) {
      feats.push(`- ${s.replace(/^feat(\([^)]+\))?:\s*/i, "")}`);
    } else {
      others.push(`- ${s.replace(/^[a-z]+(\([^)]+\))?:\s*/i, "")}`);
    }
  }

  const lines = ["## 更新内容", ""];
  if (feats.length > 0) {
    lines.push("### 新功能", ...feats, "");
  }
  if (others.length > 0) {
    lines.push("### 优化与修复", ...others, "");
  }
  if (feats.length === 0 && others.length === 0) {
    lines.push("- 常规体验优化与稳定性修复。", "");
  }
  return lines.join("\n");
}

function generateReleaseNotes({
  ssot,
  prevVersion,
  version,
  setupPath,
  setupSha,
  portablePath,
  portableSha,
  extraArtifacts = [],
  customNotesFile,
}) {
  const siteUrl = `${ssot.website.url.replace(/\/$/, "")}/`;
  const dlBase = ssot.website.officialDownloadBaseUrl.replace(/\/$/, "");
  const setupName = path.basename(setupPath);
  const portableName = path.basename(portablePath);
  const setupMiB = (fs.statSync(setupPath).size / (1024 * 1024)).toFixed(2);
  const portableMiB = (fs.statSync(portablePath).size / (1024 * 1024)).toFixed(2);

  const changelogBody = customNotesFile
    ? fs.readFileSync(path.resolve(ROOT, customNotesFile), "utf8").trim()
    : buildAutoChangelogSection(prevVersion).trim();

  const extraLinks = extraArtifacts.map(
    (a) => `- **${a.label}（${a.sizeMiB} MiB）**：${dlBase}/${a.fileName}`,
  );
  const extraShaRows = extraArtifacts.map(
    (a) => `| \`${a.fileName}\` | \`${a.sha256}\` |`,
  );

  return [
    "## 下载与安装",
    "",
    `- **官网主页**：${siteUrl}`,
    `- **Windows 安装包（NSIS，x64，${setupMiB} MiB）**：${dlBase}/${setupName}`,
    `- **Windows 便携免安装版（ZIP，x64，${portableMiB} MiB）**：${dlBase}/${portableName}`,
    ...extraLinks,
    `- **Obsidian 社区插件市场**：${ssot.obsidian.communityUrl}`,
    "",
    "> 说明：为符合 Obsidian 社区插件审核规范，本 GitHub Release 附件**仅包含** Obsidian 插件三件套（`main.js`、`manifest.json`、`styles.css`）。Windows / macOS / Linux 桌面端安装包统一由官网稳定源分发。",
    "",
    "### SHA-256 校验值",
    "",
    "| 文件 | SHA-256 |",
    "| --- | --- |",
    `| \`${setupName}\` | \`${setupSha}\` |`,
    `| \`${portableName}\` | \`${portableSha}\` |`,
    ...extraShaRows,
    "",
    "核对命令示例：",
    "",
    "```powershell",
    `Get-FileHash .\\${setupName} -Algorithm SHA256`,
    `Get-FileHash .\\${portableName} -Algorithm SHA256`,
    "```",
    "",
    "```sh",
    `sha256sum ${[setupName, portableName, ...extraArtifacts.map((a) => a.fileName)].join(" ")}`,
    "```",
    "",
    changelogBody,
    "",
    `**Full Changelog**: ${ssot.repository.url}/compare/${prevVersion}...${version}`,
    "",
  ].join("\n");
}

function deployToServer({
  server,
  version,
  setupPath,
  setupShaPath,
  portablePath,
  portableShaPath,
  extraArtifacts = [],
  latestManifest,
}) {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  const ts = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  const tarName = `mkn-site-${ts}.tar.gz`;
  const tmpTar = path.join(os.tmpdir(), tarName);
  const tmpLatestJson = path.join(os.tmpdir(), `mkn-latest-${ts}.json`);
  const webDist = path.join(ROOT, "apps", "web", "dist");

  if (!fs.existsSync(path.join(webDist, "index.html"))) {
    throw new Error(`未找到官网构建产物：${webDist}`);
  }

  fs.writeFileSync(
    tmpLatestJson,
    `${JSON.stringify(latestManifest, null, 2)}\n`,
    "utf8",
  );
  runCmd("tar", ["-czf", tmpTar, "-C", webDist, "."]);
  const allDownloadPaths = [
    setupPath,
    setupShaPath,
    portablePath,
    portableShaPath,
    ...extraArtifacts.flatMap((a) => [a.filePath, a.shaPath]),
  ];
  const allDownloadNames = allDownloadPaths.map((p) => path.basename(p));
  const allShaNames = [
    path.basename(setupShaPath),
    path.basename(portableShaPath),
    ...extraArtifacts.map((a) => path.basename(a.shaPath)),
  ];
  const quotedTmpFiles = allDownloadNames.map((n) => `"/tmp/${n}"`).join(" ");
  const quotedDestFiles = allDownloadNames
    .map((n) => `"/var/www/mamekeynote/downloads/${n}"`)
    .join(" ");
  const quotedShaNames = allShaNames.map((n) => `"${n}"`).join(" ");

  try {
    runCmd("scp", [
      "-o",
      "BatchMode=yes",
      "-o",
      "ConnectTimeout=15",
      ...allDownloadPaths,
      tmpLatestJson,
      tmpTar,
      `${server}:/tmp/`,
    ]);

    const latestJsonTmpName = path.basename(tmpLatestJson);

    const remoteScript = [
      "set -e",
      `sudo mv ${quotedTmpFiles} /var/www/mamekeynote/downloads/`,
      `sudo mv "/tmp/${latestJsonTmpName}" /var/www/mamekeynote/downloads/latest.json`,
      `sudo chown root:root ${quotedDestFiles} /var/www/mamekeynote/downloads/latest.json`,
      `sudo chmod 644 ${quotedDestFiles} /var/www/mamekeynote/downloads/latest.json`,
      "cd /var/www/mamekeynote/downloads",
      `sha256sum -c ${quotedShaNames}`,
      `REL_DIR="/var/www/mamekeynote/releases/${ts}"`,
      'sudo mkdir -p "$REL_DIR"',
      `sudo tar -xzf "/tmp/${tarName}" -C "$REL_DIR"`,
      'sudo chown -R root:root "$REL_DIR"',
      'sudo chmod -R a+rX,go-w "$REL_DIR"',
      'sudo ln -sfn "$REL_DIR" /var/www/mamekeynote/current',
      `sudo rm -f "/tmp/${tarName}"`,
      'echo "CURRENT=$(readlink -f /var/www/mamekeynote/current)"',
      `grep -o '${version.replace(/\./g, "\\.")}' /var/www/mamekeynote/current/index.html | head -n 3`,
      "",
    ].join("\n");

    const b64 = Buffer.from(remoteScript, "utf8").toString("base64");
    runCmd("ssh", [
      "-o",
      "BatchMode=yes",
      "-o",
      "ConnectTimeout=15",
      server,
      `echo ${b64} | base64 -d | bash -s`,
    ]);
  } finally {
    fs.rmSync(tmpTar, { force: true });
    fs.rmSync(tmpLatestJson, { force: true });
  }
}

function sleepMs(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

function waitForReleaseAndEditNotes(version, notesContent) {
  const maxAttempts = 30;
  let releaseJson = null;

  for (let i = 1; i <= maxAttempts; i += 1) {
    try {
      const raw = runCmd(
        "gh",
        ["release", "view", version, "--json", "tagName,url,assets,publishedAt"],
        { capture: true },
      );
      const parsed = JSON.parse(raw);
      const assetNames = (parsed.assets ?? []).map((a) => a.name).sort();
      if (assetNames.length === 3) {
        releaseJson = parsed;
        break;
      }
      console.log(`[release] 等待 GitHub Release ${version} 附件就绪 (${i}/${maxAttempts})...`);
    } catch {
      console.log(`[release] 等待 GitHub Release ${version} 创建 (${i}/${maxAttempts})...`);
    }
    sleepMs(10_000);
  }

  if (!releaseJson) {
    throw new Error(
      `等待 GitHub Release ${version} 超时，请前往 GitHub Actions 查看 release.yml 后手动执行 gh release edit`,
    );
  }

  const assetNames = (releaseJson.assets ?? []).map((a) => a.name).sort();
  const expected = ["main.js", "manifest.json", "styles.css"];
  if (JSON.stringify(assetNames) !== JSON.stringify(expected)) {
    throw new Error(
      `[红线告警] GitHub Release ${version} 附件异常：${assetNames.join(", ")}（仅允许 ${expected.join(", ")}）`,
    );
  }
  console.log(`[release] 已核验 GitHub Release ${version} 仅含 Obsidian 三件套。`);

  const tmpNotes = path.join(os.tmpdir(), `mkn-release-notes-${version}.md`);
  fs.writeFileSync(tmpNotes, notesContent, "utf8");
  try {
    runCmd("gh", ["release", "edit", version, "--notes-file", tmpNotes]);
    console.log(`[release] 已补全 GitHub Release ${version} 说明正文：${releaseJson.url}`);
  } finally {
    fs.rmSync(tmpNotes, { force: true });
  }
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help || (!opts.versionArg && !opts.bump)) {
    printHelp();
    process.exit(opts.help ? 0 : 2);
  }
  if (opts.versionArg && opts.bump) {
    throw new Error("不能同时指定精确版本号与 --patch/--minor/--major");
  }

  const ssot = parseStrictYaml(fs.readFileSync(SSOT_PATH, "utf8"));
  const prevVersion = ssot.version;
  const targetVersion = opts.versionArg
    ? opts.versionArg.trim()
    : bumpSemver(prevVersion, opts.bump);

  if (!SEMVER_RE.test(targetVersion)) {
    throw new Error(
      `目标版本号 "${targetVersion}" 必须为无 v 前缀的精确语义化版本 (X.Y.Z)`,
    );
  }
  if (compareSemver(targetVersion, prevVersion) <= 0) {
    throw new Error(
      `目标版本号 ${targetVersion} 必须严格大于当前版本 ${prevVersion}`,
    );
  }

  const branch = runCmd("git", ["rev-parse", "--abbrev-ref", "HEAD"], { capture: true });
  const pushRemote =
    opts.remote || `git@github.com:${ssot.repository.owner}/${ssot.repository.repo}.git`;

  // 仅检查已跟踪文件，不阻断用户本地未跟踪文件
  const trackedDirty = runCmd(
    "git",
    ["status", "--porcelain", "--untracked-files=no"],
    { capture: true },
  );
  if (trackedDirty) {
    throw new Error(
      `工作区存在未提交的已跟踪改动，请先提交或清理后再发版：\n${trackedDirty}`,
    );
  }

  const existingTag = runCmd("git", ["tag", "--list", targetVersion], { capture: true });
  if (existingTag === targetVersion) {
    throw new Error(`本地已存在 Tag "${targetVersion}"`);
  }

  console.log(`[release] 当前版本：${prevVersion} -> 目标版本：${targetVersion}`);
  console.log(`[release] 分支：${branch} | 推送远端：${pushRemote}`);
  console.log(
    `[release] 部署官网：${opts.skipDeploy ? "跳过" : opts.server} | 推送远端：${opts.skipPush ? "跳过" : "启用"} | 补全 Release Notes：${opts.skipPush || opts.skipWait ? "跳过" : "启用"}`,
  );

  if (opts.dryRun) {
    console.log("\n[release] --dry-run 预览完成，未执行任何修改。");
    return;
  }

  // 1. 升版 SSOT 并同步
  step(`1/7 更新 SSOT 至 ${targetVersion}`);
  updateSsotYaml(targetVersion, "");
  runPnpm(["run", "sync:ssot"]);

  // 2. 构建桌面端安装包与便携版
  step(`2/7 构建桌面端 ${targetVersion} 安装包与便携版`);
  runPnpm(["run", "build:desktop"]);
  runPnpm(["run", "pack:portable"]);

  const setupName = `MameKeyNote_${targetVersion}_x64-setup.exe`;
  const setupPath = path.join(
    ROOT,
    "apps",
    "desktop",
    "src-tauri",
    "target",
    "release",
    "bundle",
    "nsis",
    setupName,
  );
  const setupShaPath = `${setupPath}.sha256`;
  const portableName = `MameKeyNote_${targetVersion}_x64-portable.zip`;
  const portablePath = path.join(
    ROOT,
    "apps",
    "desktop",
    "src-tauri",
    "target",
    "release",
    "bundle",
    "portable",
    portableName,
  );
  const portableShaPath = `${portablePath}.sha256`;

  if (!fs.existsSync(setupPath)) throw new Error(`未找到安装包：${setupPath}`);
  if (!fs.existsSync(portablePath)) throw new Error(`未找到便携版：${portablePath}`);

  const setupSha = sha256File(setupPath);
  const portableSha = sha256File(portablePath);
  fs.writeFileSync(setupShaPath, `${setupSha}  ${setupName}\n`, "utf8");
  fs.writeFileSync(portableShaPath, `${portableSha}  ${portableName}\n`, "utf8");

  const extraDir = opts.extraArtifactsDir
    ? path.resolve(ROOT, opts.extraArtifactsDir)
    : path.join(ROOT, "dist", "cross-desktop");
  const extraArtifacts = discoverExtraDesktopArtifacts(extraDir, targetVersion);
  const extraShas = Object.fromEntries(
    extraArtifacts.map((a) => [a.shaKey, a.sha256]),
  );
  if (extraArtifacts.length > 0) {
    console.log(
      `[release] 检测到 ${extraArtifacts.length} 个 macOS/Linux 产物：${extraArtifacts.map((a) => a.fileName).join(", ")}`,
    );
  }

  // 3. 回填 SHA-256 并运行发版门禁 + 构建官网
  step(`3/7 回填 SHA-256 并通过发版门禁、打包 Obsidian 与官网`);
  updateSsotYaml(targetVersion, setupSha, extraShas);
  runPnpm(["run", "sync:ssot"]);
  runPnpm(["run", "check:desktop:bundle"]);
  runPnpm(["run", "check:ssot:release"]);
  runPnpm(["run", "pack:obsidian"]);
  runPnpm(["run", "build:site"]);

  // 提前构建 Release Notes 与官网 latest.json 清单（在生成 release commit 前收集业务提交摘要）
  const refreshedSsot = parseStrictYaml(fs.readFileSync(SSOT_PATH, "utf8"));
  const releaseNotes = generateReleaseNotes({
    ssot: refreshedSsot,
    prevVersion,
    version: targetVersion,
    setupPath,
    setupSha,
    portablePath,
    portableSha,
    extraArtifacts,
    customNotesFile: opts.notesFile,
  });
  const dlBase = refreshedSsot.website.officialDownloadBaseUrl.replace(/\/$/, "");
  const platformsManifest = Object.fromEntries(
    extraArtifacts.map((a) => [
      a.platformKey,
      {
        fileName: a.fileName,
        downloadUrl: `${dlBase}/${a.fileName}`,
        sha256: a.sha256,
      },
    ]),
  );
  const latestManifest = {
    schemaVersion: 1,
    version: targetVersion,
    publishedAt: new Date().toISOString(),
    installerFileName: setupName,
    downloadUrl: `${dlBase}/${setupName}`,
    sha256: setupSha,
    portableFileName: portableName,
    portableUrl: `${dlBase}/${portableName}`,
    portableSha256: portableSha,
    platforms: platformsManifest,
    fallbackUrl: `${refreshedSsot.repository.url}/releases/tag/${targetVersion}`,
    releaseNotes,
  };

  // 4. 部署到官网服务器
  if (!opts.skipDeploy) {
    step(`4/7 部署安装包、便携版、latest.json 与官网至 ${opts.server}`);
    deployToServer({
      server: opts.server,
      version: targetVersion,
      setupPath,
      setupShaPath,
      portablePath,
      portableShaPath,
      extraArtifacts,
      latestManifest,
    });
  } else {
    step("4/7 已跳过官网部署（--skip-deploy）");
  }

  // 5. 精准暂存 15 个发布文件、提交并打 Tag
  step(`5/7 提交发布版本 ${targetVersion} 并打无 v 前缀 Tag`);
  runCmd("git", ["add", "--", ...RELEASE_TRACKED_FILES]);
  const commitArgs = [];
  if (opts.gitName) commitArgs.push("-c", `user.name=${opts.gitName}`);
  if (opts.gitEmail) commitArgs.push("-c", `user.email=${opts.gitEmail}`);
  commitArgs.push(
    "commit",
    "-m",
    `chore(release): 发布 ${targetVersion} 并回填桌面安装包 SHA-256`,
  );
  runCmd("git", commitArgs);
  runCmd("git", ["tag", "-a", targetVersion, "-m", `Release ${targetVersion}`]);

  // 6. 推送分支与 Tag
  if (!opts.skipPush) {
    step(`6/7 推送 ${branch} 与 Tag ${targetVersion} 至远端`);
    runCmd("git", ["push", pushRemote, branch]);
    runCmd("git", ["push", pushRemote, targetVersion]);
  } else {
    step("6/7 已跳过远端推送（--skip-push）");
  }

  // 7. 等待 GitHub Release 并补全说明正文
  if (!opts.skipPush && !opts.skipWait) {
    step(`7/7 等待 GitHub Release ${targetVersion} 并补全说明正文`);
    waitForReleaseAndEditNotes(targetVersion, releaseNotes);
  } else {
    step("7/7 已跳过等待 Release 与自动补全正文");
  }

  console.log(`\n[release] 全部完成！版本 ${targetVersion} 已发布。`);
  console.log(`  - 安装包 SHA-256：${setupSha}`);
  console.log(`  - 便携版 SHA-256：${portableSha}`);
  console.log(
    `  - 请在发布后确认 Obsidian 社区页 (${refreshedSsot.obsidian.communityUrl}) Review 状态为 Completed。`,
  );
}

try {
  main();
} catch (err) {
  console.error(`\n[release] 失败：${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
}
