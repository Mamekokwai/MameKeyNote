import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const DEFAULT_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const SCAN_DIRS = ["packages", "apps"];
const ESLINT_DIRECTIVE_RE =
  /(?:\/\/|\/\*)\s*eslint-disable(?:-next-line|-line)?\b([^\n]*)/;
const TS_DIRECTIVE_RE =
  /\/\/\s*@(?:ts-expect-error|ts-ignore|ts-nocheck)\b([^\n]*)/;

const OBSIDIAN_SOURCE_DIR = "apps/obsidian/src";
const OBSIDIAN_REDLINE_RULES = [
  {
    id: "no-raw-html-dom",
    pattern: /\b(?:innerHTML|outerHTML|insertAdjacentHTML)\b/,
    message: "禁止使用 innerHTML / outerHTML / insertAdjacentHTML，请改用安全 DOM API",
  },
  {
    id: "no-document-create-element",
    pattern: /\bdocument\.createElement\s*\(/,
    message: "禁止直接调用 document.createElement，请使用 Obsidian createEl / createDiv API",
  },
  {
    id: "no-manual-heading-create-el",
    pattern: /\bcreateEl\s*\(\s*["'`]h[1-6]["'`]/i,
    message: "禁止手写 createEl(\"h1\"~\"h6\")，请改用 Setting.setHeading() 或 Modal.setTitle()",
  },
  {
    id: "no-console-log",
    pattern: /\bconsole\.log\s*\(/,
    message: "禁止残留 console.log 调试输出",
  },
  {
    id: "no-vault-adapter",
    pattern: /\bvault\.adapter\b/,
    message: "禁止直接使用 vault.adapter 底层文件接口，请使用 Vault / FileManager 高层 API",
  },
];

/**
 * 去除 TS/TSX 源码中的单行与块级注释，保留换行符以维持精确行号，避免注释内说明文本触发误报。
 */
function stripCommentsPreserveLines(source) {
  let out = "";
  let i = 0;
  let state = "code"; // code | single | double | template | lineComment | blockComment
  while (i < source.length) {
    const ch = source[i];
    const next = source[i + 1];
    if (state === "code") {
      if (ch === "/" && next === "/") {
        state = "lineComment";
        out += "  ";
        i += 2;
        continue;
      }
      if (ch === "/" && next === "*") {
        state = "blockComment";
        out += "  ";
        i += 2;
        continue;
      }
      if (ch === "'") state = "single";
      else if (ch === '"') state = "double";
      else if (ch === "`") state = "template";
      out += ch;
      i += 1;
      continue;
    }
    if (state === "lineComment") {
      if (ch === "\n") {
        state = "code";
        out += "\n";
      } else {
        out += " ";
      }
      i += 1;
      continue;
    }
    if (state === "blockComment") {
      if (ch === "*" && next === "/") {
        state = "code";
        out += "  ";
        i += 2;
        continue;
      }
      out += ch === "\n" ? "\n" : " ";
      i += 1;
      continue;
    }
    if (state === "single" || state === "double") {
      if (ch === "\\") {
        out += ch + (next ?? "");
        i += 2;
        continue;
      }
      if ((state === "single" && ch === "'") || (state === "double" && ch === '"')) {
        state = "code";
      }
      out += ch;
      i += 1;
      continue;
    }
    if (state === "template") {
      if (ch === "\\") {
        out += ch + (next ?? "");
        i += 2;
        continue;
      }
      if (ch === "`") {
        state = "code";
      }
      out += ch;
      i += 1;
    }
  }
  return out;
}

export function scanObsidianSourceViolations(source, relPath) {
  const errors = [];
  const cleaned = stripCommentsPreserveLines(source);
  const lines = cleaned.split(/\r?\n/);
  lines.forEach((line, idx) => {
    for (const rule of OBSIDIAN_REDLINE_RULES) {
      if (rule.pattern.test(line)) {
        errors.push(`${relPath}:${idx + 1} [${rule.id}]: ${rule.message}`);
      }
    }
  });
  return errors;
}

function walkTsFiles(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (
      entry.name === "node_modules" ||
      entry.name === "dist" ||
      entry.name === "target" ||
      entry.name === ".git"
    ) {
      continue;
    }
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkTsFiles(full, out);
    else if (/\.(?:ts|tsx|mts|cts)$/.test(entry.name)) out.push(full);
  }
  return out;
}

/**
 * 校验单行 directive 注释是否带合法说明（对齐 Obsidian eslint-comments/require-description）：
 * - eslint-disable* 必须在同行以 `-- <非空说明>` 结尾；
 * - @ts-expect-error / @ts-ignore / @ts-nocheck 必须在同行附带非空说明文本。
 */
export function hasValidDirectiveDescription(line) {
  const eslintMatch = line.match(ESLINT_DIRECTIVE_RE);
  if (eslintMatch) {
    const tail = eslintMatch[1].replace(/\*\/\s*$/, "");
    const dashIdx = tail.indexOf("--");
    return dashIdx >= 0 && tail.slice(dashIdx + 2).trim().length > 0;
  }
  const tsMatch = line.match(TS_DIRECTIVE_RE);
  if (tsMatch) {
    const tail = tsMatch[1].replace(/^[\s:;-]+/, "").trim();
    return tail.length > 0;
  }
  return true;
}

export function checkObsidianRelease({
  rootDir = DEFAULT_ROOT,
  releaseDir = null,
} = {}) {
  const errors = [];

  const rootManifest = JSON.parse(
    fs.readFileSync(path.join(rootDir, "manifest.json"), "utf8"),
  );
  const obsidianManifest = JSON.parse(
    fs.readFileSync(path.join(rootDir, "apps/obsidian/manifest.json"), "utf8"),
  );
  const versions = JSON.parse(
    fs.readFileSync(path.join(rootDir, "versions.json"), "utf8"),
  );

  if (rootManifest.version !== obsidianManifest.version) {
    errors.push(
      `manifest.json (${rootManifest.version}) 与 apps/obsidian/manifest.json (${obsidianManifest.version}) 版本不一致`,
    );
  }
  if (rootManifest.minAppVersion !== obsidianManifest.minAppVersion) {
    errors.push(
      `minAppVersion 不一致：${rootManifest.minAppVersion} vs ${obsidianManifest.minAppVersion}`,
    );
  }
  if (versions[rootManifest.version] !== rootManifest.minAppVersion) {
    errors.push(
      `versions.json["${rootManifest.version}"]=${versions[rootManifest.version] ?? "missing"} != ${rootManifest.minAppVersion}`,
    );
  }
  if (rootManifest.isDesktopOnly) {
    errors.push("Obsidian 插件配置 isDesktopOnly 应为 false");
  }

  const NAVIGATOR_OS_RE = /\bnavigator\.(?:platform|userAgent|appVersion)\b/;
  for (const dir of SCAN_DIRS) {
    for (const full of walkTsFiles(path.join(rootDir, dir))) {
      const rel = path.relative(rootDir, full).replace(/\\/g, "/");
      const lines = fs.readFileSync(full, "utf8").split(/\r?\n/);
      lines.forEach((line, idx) => {
        if (NAVIGATOR_OS_RE.test(line)) {
          errors.push(
            `${rel}:${idx + 1}: 禁止通过 navigator.platform / userAgent 检测操作系统（会触发 Obsidian 审核 obsidianmd/platform Error）`,
          );
        }
        if (!ESLINT_DIRECTIVE_RE.test(line) && !TS_DIRECTIVE_RE.test(line)) {
          return;
        }
        if (!hasValidDirectiveDescription(line)) {
          errors.push(
            `${rel}:${idx + 1}: 缺少同行说明的 directive 注释（eslint-disable 须带 \`-- 说明\`）`,
          );
        }
      });
    }
  }

  for (const full of walkTsFiles(path.join(rootDir, OBSIDIAN_SOURCE_DIR))) {
    const rel = path.relative(rootDir, full).replace(/\\/g, "/");
    const content = fs.readFileSync(full, "utf8");
    errors.push(...scanObsidianSourceViolations(content, rel));
  }

  if (releaseDir) {
    const allowed = new Set(["main.js", "manifest.json", "styles.css"]);
    const actual = fs.existsSync(releaseDir) ? fs.readdirSync(releaseDir) : [];
    const extra = actual.filter((f) => !allowed.has(f));
    const missing = ["main.js", "manifest.json"].filter(
      (f) => !actual.includes(f),
    );
    if (missing.length > 0) {
      errors.push(`Release 缺少必需插件文件: ${missing.join(", ")}`);
    }
    if (extra.length > 0) {
      errors.push(`Release 包含非 Obsidian 插件资产: ${extra.join(", ")}`);
    }
  }

  return {
    version: rootManifest.version,
    minAppVersion: rootManifest.minAppVersion,
    errors,
  };
}

function printHelp() {
  console.log(`用法: node scripts/check-obsidian-release.mjs [--release-dir <dir>] [--help]

选项:
  --release-dir <dir>  校验指定目录仅包含 Obsidian 插件资产（main.js / manifest.json / styles.css）
  -h, --help           显示帮助信息`);
}

function main() {
  const rawArgs = process.argv.slice(2);
  let releaseDir = null;
  for (let i = 0; i < rawArgs.length; i += 1) {
    const arg = rawArgs[i];
    if (arg === "--help" || arg === "-h") {
      printHelp();
      return;
    }
    if (arg === "--release-dir") {
      const next = rawArgs[i + 1];
      if (!next || next.startsWith("-")) {
        console.error("[check:obsidian] --release-dir 缺少目录路径参数");
        printHelp();
        process.exit(2);
      }
      releaseDir = next;
      i += 1;
      continue;
    }
    console.error(`[check:obsidian] 未知参数：${arg}`);
    printHelp();
    process.exit(2);
  }

  const res = checkObsidianRelease({ releaseDir });
  if (res.errors.length > 0) {
    console.error(`[check:obsidian] 发现 ${res.errors.length} 项问题：`);
    for (const err of res.errors) console.error(`  - ${err}`);
    process.exit(1);
  }
  console.log(
    `[check:obsidian] OK: manifest ${res.version} (minApp ${res.minAppVersion}) 与指令注释检查通过`,
  );
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  main();
}
