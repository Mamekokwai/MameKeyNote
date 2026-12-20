import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const CLI_ARGS = process.argv.slice(2);
if (CLI_ARGS.includes("--help") || CLI_ARGS.includes("-h")) {
  console.log(`用法: node scripts/check-arch.mjs [--help]

检查 packages/core、packages/ui、apps/desktop、apps/obsidian 之间的架构边界与单一实现命名规范。`);
  process.exit(0);
}
if (CLI_ARGS.length > 0) {
  console.error(`[check:arch] 未知参数：${CLI_ARGS.join(", ")}`);
  process.exit(2);
}

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function walkFiles(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (
      entry.name === "node_modules" ||
      entry.name === "dist" ||
      entry.name === "target" ||
      entry.name === "gen" ||
      entry.name === ".git"
    ) {
      continue;
    }
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkFiles(full, out);
    } else if (/\.(?:ts|tsx|mts|cts)$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

const violations = [];

function addViolation(file, line, rule, message) {
  violations.push({ file: file.replace(/\\/g, "/"), line, rule, message });
}

for (const dirName of ["packages", "apps"]) {
  for (const full of walkFiles(path.join(ROOT, dirName))) {
    const rel = path.relative(ROOT, full).replace(/\\/g, "/");
    const baseName = path.basename(rel);
    const content = fs.readFileSync(full, "utf8");
    const lines = content.split(/\r?\n/);

    // 1. 单一当前实现命名规范：禁止 V2 / Legacy 文件名
    if (/(?:V2|Legacy)\.(?:ts|tsx)$/.test(baseName)) {
      addViolation(
        rel,
        1,
        "single-current-name",
        `禁止按新旧版本命名文件：${baseName}`,
      );
    }

    lines.forEach((lineText, idx) => {
      const line = idx + 1;

      // 2. packages/core 严禁依赖 React、Tauri 或 DOM
      if (rel.startsWith("packages/core/src/")) {
        if (/from\s+['"](?:react|react-dom|@tauri-apps\/)/.test(lineText)) {
          addViolation(
            rel,
            line,
            "core-pure-ts",
            "packages/core 严禁依赖 React 或 Tauri API",
          );
        }
        if (/\b(?:window|document)\s*\./.test(lineText)) {
          addViolation(
            rel,
            line,
            "core-no-dom",
            "packages/core 严禁直接访问 window / document DOM API",
          );
        }
      }

      // 3. packages/ui 严禁引入 @tauri-apps/*
      if (rel.startsWith("packages/ui/")) {
        if (/from\s+['"]@tauri-apps\//.test(lineText)) {
          addViolation(
            rel,
            line,
            "ui-no-tauri",
            "packages/ui 严禁 import 任何 @tauri-apps/* API（需保持 Obsidian 复用能力）",
          );
        }
      }

      // 4. apps/desktop 仅允许 platform/ 层引入 @tauri-apps/*
      if (
        rel.startsWith("apps/desktop/src/") &&
        !rel.startsWith("apps/desktop/src/platform/")
      ) {
        if (/from\s+['"]@tauri-apps\//.test(lineText)) {
          addViolation(
            rel,
            line,
            "desktop-platform-boundary",
            "apps/desktop 仅允许在 src/platform/ 内调用 @tauri-apps/* API",
          );
        }
      }

      // 5. apps/obsidian 严禁依赖 Tauri 或 Node 专有模块（确保移动端兼容）
      if (rel.startsWith("apps/obsidian/src/")) {
        if (/from\s+['"]@tauri-apps\//.test(lineText)) {
          addViolation(
            rel,
            line,
            "obsidian-no-tauri",
            "apps/obsidian 严禁引入 @tauri-apps/* API",
          );
        }
        if (/from\s+['"](?:node:|fs|path|os|child_process)['"]/.test(lineText)) {
          addViolation(
            rel,
            line,
            "obsidian-no-node",
            "apps/obsidian 严禁引入 Node 专有模块，以支持 Obsidian 移动端",
          );
        }
      }

      // 5. 禁止导出 V2 / Legacy 符号
      if (/export\s+(?:function|const|class|type|interface)\s+\w*(?:V2|Legacy)\b/.test(lineText)) {
        addViolation(
          rel,
          line,
          "single-current-name",
          "禁止导出带 V2 / Legacy 后缀的符号",
        );
      }
    });
  }
}

if (violations.length > 0) {
  console.error(`[check:arch] 发现 ${violations.length} 处架构边界违规：`);
  for (const v of violations) {
    console.error(`  - ${v.file}:${v.line} [${v.rule}] ${v.message}`);
  }
  process.exit(1);
}

console.log("[check:arch] OK: 架构边界与命名规范检查通过");
