import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const DEFAULT_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);

const KEY_RE = /^[A-Za-z_][A-Za-z0-9_-]*$/;
const ANNOTATION_KEYWORDS = new Set([
  "$schema",
  "$comment",
  "title",
  "description",
]);
const SUPPORTED_KEYWORDS = new Set([
  ...ANNOTATION_KEYWORDS,
  "type",
  "required",
  "properties",
  "additionalProperties",
  "minimum",
  "maximum",
  "minLength",
  "maxLength",
  "pattern",
  "const",
  "enum",
]);

function stripYamlComment(text) {
  let quote = null;
  let escaped = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quote === '"') {
      if (escaped) {
        escaped = false;
      } else if (ch === "\\") {
        escaped = true;
      } else if (ch === '"') {
        quote = null;
      }
    } else if (quote === "'") {
      if (ch === "'") {
        quote = null;
      }
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (ch === "#") {
      return text.slice(0, i);
    }
  }
  return text;
}

function parseYamlScalar(raw, lineNo) {
  const s = raw.trim();
  if (s === "") {
    throw new Error(`第 ${lineNo} 行：标量值不能为空`);
  }
  if (s.startsWith('"')) {
    try {
      const parsed = JSON.parse(s);
      if (typeof parsed !== "string") {
        throw new Error(`第 ${lineNo} 行：双引号字符串语法错误`);
      }
      return parsed;
    } catch {
      throw new Error(`第 ${lineNo} 行：双引号字符串语法错误：${s}`);
    }
  }
  if (s.startsWith("'")) {
    if (s.length < 2 || !s.endsWith("'")) {
      throw new Error(`第 ${lineNo} 行：单引号字符串未闭合：${s}`);
    }
    return s.slice(1, -1).replace(/''/g, "'");
  }
  if (s === "true") return true;
  if (s === "false") return false;
  if (/^-?\d+$/.test(s)) return Number.parseInt(s, 10);
  if (/^-?\d+\.\d+$/.test(s)) return Number.parseFloat(s);
  if (/^[{[\]}]/.test(s)) {
    throw new Error(`第 ${lineNo} 行：不支持的行内集合语法：${s}`);
  }
  return s;
}

/**
 * 零依赖严格 YAML 子集解析器：
 * 支持 2 空格缩进嵌套映射、# 注释、字符串/整数/布尔标量；
 * 拒绝 Tab 缩进、重复键与非法缩进。
 */
export function parseStrictYaml(text) {
  const rawLines = text.replace(/\r\n/g, "\n").split("\n");
  const lines = [];
  for (let idx = 0; idx < rawLines.length; idx += 1) {
    const lineNo = idx + 1;
    const rawLine = rawLines[idx];
    const stripped = stripYamlComment(rawLine);
    if (stripped.trim() === "") continue;
    const indentMatch = stripped.match(/^([ \t]*)/);
    const leading = indentMatch ? indentMatch[1] : "";
    if (leading.includes("\t")) {
      throw new Error(`第 ${lineNo} 行：禁止使用 Tab 缩进`);
    }
    lines.push({
      indent: leading.length,
      content: stripped.slice(leading.length).trimEnd(),
      lineNo,
    });
  }
  if (lines.length === 0) {
    throw new Error("YAML 内容为空");
  }
  if (lines[0].indent !== 0) {
    throw new Error(`第 ${lines[0].lineNo} 行：顶层不能缩进`);
  }

  function parseMap(startIndex, expectedIndent) {
    const obj = {};
    let idx = startIndex;
    while (idx < lines.length) {
      const { indent, content, lineNo } = lines[idx];
      if (indent < expectedIndent) break;
      if (indent > expectedIndent) {
        throw new Error(`第 ${lineNo} 行：缩进层级非法（期望 ${expectedIndent} 空格，实际 ${indent}）`);
      }
      if (content.startsWith("-")) {
        throw new Error(`第 ${lineNo} 行：本配置不支持列表语法`);
      }
      const colon = content.indexOf(":");
      if (colon <= 0) {
        throw new Error(`第 ${lineNo} 行：缺少键值对分隔符 ':'`);
      }
      const key = content.slice(0, colon).trim();
      if (!KEY_RE.test(key)) {
        throw new Error(`第 ${lineNo} 行：非法键名 '${key}'`);
      }
      if (Object.prototype.hasOwnProperty.call(obj, key)) {
        throw new Error(`第 ${lineNo} 行：重复键 '${key}'`);
      }
      const rest = content.slice(colon + 1).trim();
      if (rest !== "") {
        obj[key] = parseYamlScalar(rest, lineNo);
        idx += 1;
      } else {
        if (idx + 1 >= lines.length || lines[idx + 1].indent <= expectedIndent) {
          throw new Error(`第 ${lineNo} 行：字段 '${key}' 缺少嵌套映射`);
        }
        const childIndent = lines[idx + 1].indent;
        if (childIndent !== expectedIndent + 2) {
          throw new Error(`第 ${lines[idx + 1].lineNo} 行：嵌套映射必须缩进 2 个空格`);
        }
        const child = parseMap(idx + 1, childIndent);
        obj[key] = child.value;
        idx = child.nextIndex;
      }
    }
    return { value: obj, nextIndex: idx };
  }

  const parsed = parseMap(0, 0);
  if (parsed.nextIndex !== lines.length) {
    throw new Error(`第 ${lines[parsed.nextIndex].lineNo} 行：存在未解析的尾部内容`);
  }
  return parsed.value;
}

function checkJsonType(value, expectedType) {
  switch (expectedType) {
    case "object":
      return value !== null && typeof value === "object" && !Array.isArray(value);
    case "string":
      return typeof value === "string";
    case "integer":
      return typeof value === "number" && Number.isInteger(value);
    case "number":
      return typeof value === "number" && Number.isFinite(value);
    case "boolean":
      return typeof value === "boolean";
    default:
      return false;
  }
}

export function validateSchema(value, schema, fieldPath = "$") {
  if (!schema || typeof schema !== "object" || Array.isArray(schema)) {
    throw new Error(`${fieldPath}: Schema 节点必须是对象`);
  }
  for (const kw of Object.keys(schema)) {
    if (!SUPPORTED_KEYWORDS.has(kw)) {
      throw new Error(`${fieldPath}: Schema 包含未实现关键字 '${kw}'`);
    }
  }
  if (schema.type !== undefined && !checkJsonType(value, schema.type)) {
    throw new Error(
      `${fieldPath}: 类型错误，期望 ${schema.type}，实际 ${Array.isArray(value) ? "array" : typeof value}`,
    );
  }
  if ("const" in schema && value !== schema.const) {
    throw new Error(`${fieldPath}: 必须等于 ${JSON.stringify(schema.const)}，实际 ${JSON.stringify(value)}`);
  }
  if ("enum" in schema && !schema.enum.includes(value)) {
    throw new Error(`${fieldPath}: 值 ${JSON.stringify(value)} 不在允许枚举中`);
  }
  if (typeof value === "number") {
    if ("minimum" in schema && value < schema.minimum) {
      throw new Error(`${fieldPath}: 值 ${value} 小于下限 ${schema.minimum}`);
    }
    if ("maximum" in schema && value > schema.maximum) {
      throw new Error(`${fieldPath}: 值 ${value} 大于上限 ${schema.maximum}`);
    }
  }
  if (typeof value === "string") {
    if ("minLength" in schema && value.length < schema.minLength) {
      throw new Error(`${fieldPath}: 长度不能小于 ${schema.minLength}`);
    }
    if ("maxLength" in schema && value.length > schema.maxLength) {
      throw new Error(`${fieldPath}: 长度不能大于 ${schema.maxLength}`);
    }
    if ("pattern" in schema && !new RegExp(schema.pattern).test(value)) {
      throw new Error(`${fieldPath}: 值 ${JSON.stringify(value)} 不匹配正则 ${schema.pattern}`);
    }
  }
  if (checkJsonType(value, "object")) {
    const required = schema.required ?? [];
    for (const key of required) {
      if (!Object.prototype.hasOwnProperty.call(value, key)) {
        throw new Error(`${fieldPath}: 缺少必填字段 '${key}'`);
      }
    }
    const props = schema.properties ?? {};
    for (const [k, v] of Object.entries(value)) {
      if (Object.prototype.hasOwnProperty.call(props, k)) {
        validateSchema(v, props[k], `${fieldPath}.${k}`);
      } else if (schema.additionalProperties === false) {
        throw new Error(`${fieldPath}: 存在未声明的额外字段 '${k}'`);
      }
    }
  }
}

export function validateSemantics(ssot, { release = false } = {}) {
  const expectedFile = ssot.desktopInstaller.filePattern.replace(
    "{version}",
    ssot.version,
  );
  if (ssot.desktopInstaller.version !== ssot.version) {
    throw new Error(
      `语义校验失败：desktopInstaller.version (${ssot.desktopInstaller.version}) != version (${ssot.version})`,
    );
  }
  if (ssot.desktopInstaller.windowsFileName !== expectedFile) {
    throw new Error(
      `语义校验失败：desktopInstaller.windowsFileName (${ssot.desktopInstaller.windowsFileName}) != 模板推导值 (${expectedFile})`,
    );
  }
  for (const field of [
    "macosArmFileName",
    "macosIntelFileName",
    "linuxAppImageFileName",
    "linuxDebFileName",
  ]) {
    const val = ssot.desktopInstaller[field];
    if (typeof val === "string" && val.length > 0 && !val.includes(ssot.version)) {
      throw new Error(
        `语义校验失败：desktopInstaller.${field} (${val}) 必须包含当前版本号 (${ssot.version})`,
      );
    }
  }
  if (!ssot.repository.url.endsWith(`/${ssot.repository.owner}/${ssot.repository.repo}`)) {
    throw new Error(
      `语义校验失败：repository.url (${ssot.repository.url}) 与 owner/repo (${ssot.repository.owner}/${ssot.repository.repo}) 不一致`,
    );
  }
  if (!ssot.website.officialDownloadBaseUrl.startsWith(ssot.website.url)) {
    throw new Error(
      `语义校验失败：website.officialDownloadBaseUrl (${ssot.website.officialDownloadBaseUrl}) 必须位于 website.url (${ssot.website.url}) 下`,
    );
  }
  if (!ssot.store.repositoryUrl.endsWith(`/${ssot.store.owner}/${ssot.store.repo}`)) {
    throw new Error(
      `语义校验失败：store.repositoryUrl (${ssot.store.repositoryUrl}) 与 store owner/repo (${ssot.store.owner}/${ssot.store.repo}) 不一致`,
    );
  }
  if (!ssot.store.domesticMirrorBaseUrl.startsWith(ssot.website.url)) {
    throw new Error(
      `语义校验失败：store.domesticMirrorBaseUrl (${ssot.store.domesticMirrorBaseUrl}) 必须位于 website.url (${ssot.website.url}) 下`,
    );
  }
  if (release && ssot.desktopInstaller.sha256 === "") {
    throw new Error(
      "发版模式校验失败（--release）：desktopInstaller.sha256 不能为空，请回填 64 位 SHA256 后重试",
    );
  }
}

export function renderTsMeta(ssot) {
  const repoSlug = `${ssot.repository.owner}/${ssot.repository.repo}`;
  const storeRepoSlug = `${ssot.store.owner}/${ssot.store.repo}`;
  return [
    "// AUTO-GENERATED FROM config/ssot.yaml — DO NOT EDIT MANUALLY.",
    "// 修改元数据请编辑 config/ssot.yaml，然后运行 `pnpm run sync:ssot`。",
    "",
    `export const APP_VERSION = ${JSON.stringify(ssot.version)} as const;`,
    `export const APP_MIN_OBSIDIAN_VERSION = ${JSON.stringify(ssot.minAppVersion)} as const;`,
    `export const APP_BRAND_NAME = ${JSON.stringify(ssot.brand.name)} as const;`,
    `export const APP_SUBTITLE = ${JSON.stringify(ssot.brand.subtitle)} as const;`,
    "",
    `export const PROJECT_REPO_SLUG = ${JSON.stringify(repoSlug)} as const;`,
    `export const PROJECT_REPOSITORY_URL = ${JSON.stringify(ssot.repository.url)} as const;`,
    `export const PROJECT_ISSUES_URL = ${JSON.stringify(ssot.repository.issuesUrl)} as const;`,
    `export const OBSIDIAN_COMMUNITY_URL = ${JSON.stringify(ssot.obsidian.communityUrl)} as const;`,
    `export const KOFI_SUPPORT_URL = ${JSON.stringify(ssot.support.kofiUrl)} as const;`,
    "",
    `export const COMMUNITY_QQ_GROUP_NUMBER = ${JSON.stringify(ssot.community.qqGroupNumber)} as const;`,
    `export const COMMUNITY_QQ_GROUP_URL = ${JSON.stringify(ssot.community.qqGroupUrl)} as const;`,
    `export const COMMUNITY_QQ_QR_LIGHT_URL = ${JSON.stringify(ssot.community.qqQrLightUrl)} as const;`,
    `export const COMMUNITY_QQ_QR_DARK_URL = ${JSON.stringify(ssot.community.qqQrDarkUrl)} as const;`,
    `export const COMMUNITY_DISCORD_INVITE_URL = ${JSON.stringify(ssot.community.discordInviteUrl)} as const;`,
    `export const COMMUNITY_DISCORD_QR_LIGHT_URL = ${JSON.stringify(ssot.community.discordQrLightUrl)} as const;`,
    `export const COMMUNITY_DISCORD_QR_DARK_URL = ${JSON.stringify(ssot.community.discordQrDarkUrl)} as const;`,
    "",
    `export const WEBSITE_DOMAIN = ${JSON.stringify(ssot.website.domain)} as const;`,
    `export const WEBSITE_URL = ${JSON.stringify(ssot.website.url)} as const;`,
    `export const OFFICIAL_DOWNLOAD_BASE_URL = ${JSON.stringify(ssot.website.officialDownloadBaseUrl)} as const;`,
    "",
    `export const STORE_REPO_SLUG = ${JSON.stringify(storeRepoSlug)} as const;`,
    `export const STORE_REPOSITORY_URL = ${JSON.stringify(ssot.store.repositoryUrl)} as const;`,
    `export const STORE_DOMESTIC_MIRROR_BASE_URL = ${JSON.stringify(ssot.store.domesticMirrorBaseUrl)} as const;`,
    `export const STORE_JSDELIVR_BASE_URL = ${JSON.stringify(ssot.store.jsdelivrBaseUrl)} as const;`,
    `export const STORE_GITHUB_RAW_BASE_URL = ${JSON.stringify(ssot.store.githubRawBaseUrl)} as const;`,
    "",
    "export const DESKTOP_INSTALLER = {",
    `  version: ${JSON.stringify(ssot.desktopInstaller.version)},`,
    `  windowsFileName: ${JSON.stringify(ssot.desktopInstaller.windowsFileName)},`,
    `  sha256: ${JSON.stringify(ssot.desktopInstaller.sha256)},`,
    `  macosArmFileName: ${JSON.stringify(ssot.desktopInstaller.macosArmFileName ?? `MameKeyNote_${ssot.desktopInstaller.version}_aarch64.dmg`)},`,
    `  macosArmSha256: ${JSON.stringify(ssot.desktopInstaller.macosArmSha256 ?? "")},`,
    `  macosIntelFileName: ${JSON.stringify(ssot.desktopInstaller.macosIntelFileName ?? `MameKeyNote_${ssot.desktopInstaller.version}_x64.dmg`)},`,
    `  macosIntelSha256: ${JSON.stringify(ssot.desktopInstaller.macosIntelSha256 ?? "")},`,
    `  linuxAppImageFileName: ${JSON.stringify(ssot.desktopInstaller.linuxAppImageFileName ?? `MameKeyNote_${ssot.desktopInstaller.version}_amd64.AppImage`)},`,
    `  linuxAppImageSha256: ${JSON.stringify(ssot.desktopInstaller.linuxAppImageSha256 ?? "")},`,
    `  linuxDebFileName: ${JSON.stringify(ssot.desktopInstaller.linuxDebFileName ?? `MameKeyNote_${ssot.desktopInstaller.version}_amd64.deb`)},`,
    `  linuxDebSha256: ${JSON.stringify(ssot.desktopInstaller.linuxDebSha256 ?? "")},`,
    "} as const;",
    "",
  ].join("\n");
}

export function renderRustMeta(ssot) {
  const userAgent = `${ssot.repository.userAgentPrefix}/${ssot.version}`;
  return [
    "// AUTO-GENERATED FROM config/ssot.yaml — DO NOT EDIT MANUALLY.",
    "// 修改元数据请编辑 config/ssot.yaml，然后运行 `pnpm run sync:ssot`。",
    "",
    `pub const UPDATER_USER_AGENT: &str = ${JSON.stringify(userAgent)};`,
    "",
  ].join("\n");
}

export function buildManifestObject(ssot) {
  return {
    id: ssot.obsidian.id,
    name: ssot.obsidian.name,
    version: ssot.version,
    minAppVersion: ssot.minAppVersion,
    description: ssot.obsidian.description,
    author: ssot.repository.owner,
    authorUrl: ssot.repository.authorUrl,
    fundingUrl: ssot.support.fundingUrl,
    isDesktopOnly: ssot.obsidian.isDesktopOnly,
  };
}

function readUtf8Normalized(filePath) {
  return fs.readFileSync(filePath, "utf8").replace(/\r\n/g, "\n");
}

function atomicWriteUtf8(filePath, content) {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const tmp = path.join(dir, `.${path.basename(filePath)}.${process.pid}.tmp`);
  try {
    fs.writeFileSync(tmp, content, "utf8");
    fs.renameSync(tmp, filePath);
  } catch (err) {
    if (fs.existsSync(tmp)) {
      try {
        fs.unlinkSync(tmp);
      } catch {
        // ignore cleanup error
      }
    }
    throw err;
  }
}

function replaceCargoPackageVersion(raw, targetVersion) {
  const lines = raw.split("\n");
  let inPackage = false;
  let replaced = false;
  for (let i = 0; i < lines.length; i += 1) {
    const trimmed = lines[i].trim();
    if (trimmed.startsWith("[")) {
      inPackage = trimmed === "[package]";
      continue;
    }
    if (inPackage && /^version\s*=\s*"[^"]+"/.test(trimmed)) {
      lines[i] = lines[i].replace(/version\s*=\s*"[^"]+"/, `version = "${targetVersion}"`);
      replaced = true;
      break;
    }
  }
  if (!replaced) {
    throw new Error("未在 Cargo.toml 的 [package] 段找到 version 字段");
  }
  return lines.join("\n");
}

export function readCargoLockPackageVersion(raw, packageName) {
  const lines = raw.split("\n");
  let inPackage = false;
  let currentName = null;
  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed === "[[package]]") {
      inPackage = true;
      currentName = null;
      continue;
    }
    if (trimmed.startsWith("[")) {
      inPackage = false;
      currentName = null;
      continue;
    }
    if (!inPackage) continue;
    const nameMatch = trimmed.match(/^name\s*=\s*"([^"]+)"/);
    if (nameMatch) {
      currentName = nameMatch[1];
      continue;
    }
    const verMatch = trimmed.match(/^version\s*=\s*"([^"]+)"/);
    if (verMatch && currentName === packageName) {
      return verMatch[1];
    }
  }
  return null;
}

/**
 * 计划并执行（或仅校验）全部 SSOT 派生产物。
 * 全量在内存中构建完成并通过校验后，才执行原子替换写入。
 */
export function syncSsot({
  rootDir = DEFAULT_ROOT,
  checkOnly = false,
  release = false,
} = {}) {
  const ssotPath = path.join(rootDir, "config", "ssot.yaml");
  const schemaPath = path.join(rootDir, "config", "ssot.schema.json");

  if (!fs.existsSync(ssotPath)) {
    throw new Error(`缺少权威源：${ssotPath}`);
  }
  if (!fs.existsSync(schemaPath)) {
    throw new Error(`缺少契约 Schema：${schemaPath}`);
  }

  const ssot = parseStrictYaml(fs.readFileSync(ssotPath, "utf8"));
  const schema = JSON.parse(fs.readFileSync(schemaPath, "utf8"));
  validateSchema(ssot, schema);
  validateSemantics(ssot, { release });

  const plannedWrites = [];
  const drifts = [];

  function planFile(relPath, expectedContent, reason) {
    const full = path.join(rootDir, relPath);
    const actual = fs.existsSync(full) ? readUtf8Normalized(full) : null;
    if (actual !== expectedContent) {
      drifts.push({ relPath, reason });
      plannedWrites.push({ full, expectedContent });
    }
  }

  // 1) 只读生成源码模块（TS + Rust）
  planFile(
    "packages/core/src/generated/appMeta.ts",
    renderTsMeta(ssot),
    "TS 生成模块与 config/ssot.yaml 不一致",
  );
  planFile(
    "apps/desktop/src-tauri/src/generated_meta.rs",
    renderRustMeta(ssot),
    "Rust 生成模块与 config/ssot.yaml 不一致",
  );

  // 2) 6 个 package.json 版本号
  const pkgPaths = [
    "package.json",
    "apps/desktop/package.json",
    "apps/obsidian/package.json",
    "apps/web/package.json",
    "packages/core/package.json",
    "packages/ui/package.json",
  ];
  for (const rel of pkgPaths) {
    const full = path.join(rootDir, rel);
    const data = JSON.parse(readUtf8Normalized(full));
    if (data.version !== ssot.version) {
      const oldVer = data.version;
      data.version = ssot.version;
      planFile(rel, JSON.stringify(data, null, 2) + "\n", `version=${oldVer} != ${ssot.version}`);
    }
  }

  // 3) Obsidian 双 manifest.json
  const manifestText = JSON.stringify(buildManifestObject(ssot), null, 2) + "\n";
  for (const rel of ["manifest.json", "apps/obsidian/manifest.json"]) {
    planFile(rel, manifestText, "manifest 字段与 config/ssot.yaml 不一致");
  }

  // 4) versions.json 当前版本映射
  const versionsRel = "versions.json";
  const versionsObj = JSON.parse(readUtf8Normalized(path.join(rootDir, versionsRel)));
  if (versionsObj[ssot.version] !== ssot.minAppVersion) {
    const oldMin = versionsObj[ssot.version] ?? "missing";
    versionsObj[ssot.version] = ssot.minAppVersion;
    planFile(
      versionsRel,
      JSON.stringify(versionsObj, null, 2) + "\n",
      `versions["${ssot.version}"]=${oldMin} != ${ssot.minAppVersion}`,
    );
  }

  // 5) tauri.conf.json
  const tauriRel = "apps/desktop/src-tauri/tauri.conf.json";
  const tauriObj = JSON.parse(readUtf8Normalized(path.join(rootDir, tauriRel)));
  if (tauriObj.version !== ssot.version) {
    const oldVer = tauriObj.version;
    tauriObj.version = ssot.version;
    planFile(tauriRel, JSON.stringify(tauriObj, null, 2) + "\n", `version=${oldVer} != ${ssot.version}`);
  }

  // 6) Cargo.toml [package].version
  const cargoRel = "apps/desktop/src-tauri/Cargo.toml";
  const cargoRaw = readUtf8Normalized(path.join(rootDir, cargoRel));
  const cargoExpected = replaceCargoPackageVersion(cargoRaw, ssot.version);
  planFile(cargoRel, cargoExpected, `Cargo.toml [package].version != ${ssot.version}`);

  // 7) 发版模式（--release）下强校验 Cargo.lock 中的桌面端包版本（只读校验，由 cargo build 更新）
  if (release) {
    const lockRel = "apps/desktop/src-tauri/Cargo.lock";
    const lockFull = path.join(rootDir, lockRel);
    if (!fs.existsSync(lockFull)) {
      drifts.push({ relPath: lockRel, reason: "发版模式缺少 Cargo.lock" });
    } else {
      const lockVer = readCargoLockPackageVersion(
        readUtf8Normalized(lockFull),
        "mamekeynote-desktop",
      );
      if (lockVer !== ssot.version) {
        drifts.push({
          relPath: lockRel,
          reason: `Cargo.lock mamekeynote-desktop version=${lockVer ?? "missing"} != ${ssot.version}（请运行构建同步 Cargo.lock）`,
        });
      }
    }
  }

  if (checkOnly) {
    return { ssot, drifts, written: 0 };
  }

  for (const item of plannedWrites) {
    atomicWriteUtf8(item.full, item.expectedContent);
  }
  return { ssot, drifts, written: plannedWrites.length };
}

function printHelp() {
  console.log(`用法: node scripts/sync-ssot.mjs [--check] [--release] [--help]

选项:
  --check     仅校验 config/ssot.yaml 与各派生产物是否一致（只读，有漂移退出码 1）
  --release   发版级强校验（校验 desktopInstaller.sha256 非空与 Cargo.lock 版本同步）
  -h, --help  显示帮助信息`);
}

function main() {
  const rawArgs = process.argv.slice(2);
  const allowed = new Set(["--check", "--release", "--help", "-h"]);
  const unknown = rawArgs.filter((arg) => !allowed.has(arg));
  if (unknown.length > 0) {
    console.error(`[sync:ssot] 未知参数：${unknown.join(", ")}`);
    printHelp();
    process.exit(2);
  }
  const args = new Set(rawArgs);
  if (args.has("--help") || args.has("-h")) {
    printHelp();
    return;
  }
  const checkOnly = args.has("--check");
  const release = args.has("--release");

  try {
    const result = syncSsot({ checkOnly, release });
    if (checkOnly) {
      if (result.drifts.length > 0) {
        console.error(`[check:ssot] 发现 ${result.drifts.length} 处漂移：`);
        for (const d of result.drifts) {
          console.error(`  - ${d.relPath}: ${d.reason}`);
        }
        console.error("请运行 `pnpm run sync:ssot` 同步派生产物。");
        process.exit(1);
      }
      console.log(
        `[check:ssot] OK: 版本 ${result.ssot.version} (minApp ${result.ssot.minAppVersion}${release ? ", release" : ""}) 契约与全链路一致`,
      );
      return;
    }

    console.log(
      `[sync:ssot] 已同步 ${result.written} 个文件（目标版本 ${result.ssot.version}）`,
    );
  } catch (err) {
    console.error(`[sync:ssot] 错误：${err instanceof Error ? err.message : String(err)}`);
    process.exit(2);
  }
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  main();
}
