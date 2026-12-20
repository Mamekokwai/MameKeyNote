import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const CLI_ARGS = process.argv.slice(2);
if (CLI_ARGS.includes("--help") || CLI_ARGS.includes("-h")) {
  console.log(`用法: node scripts/check-style-debt.mjs [--help]

检查 Quiet Pro 视觉红线：禁止 backdrop-filter / 毛玻璃，以及业务样式表中硬编码十六进制色值。`);
  process.exit(0);
}
if (CLI_ARGS.length > 0) {
  console.error(`[check:style-debt] 未知参数：${CLI_ARGS.join(", ")}`);
  process.exit(2);
}

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function walkStyleFiles(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (
      entry.name === "node_modules" ||
      entry.name === "dist" ||
      entry.name === "target" ||
      entry.name === "gen"
    ) {
      continue;
    }
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkStyleFiles(full, out);
    } else if (/\.(?:css|scss|less|tsx)$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

const violations = [];

for (const dirName of ["packages/ui/src", "apps/desktop/src", "apps/obsidian/src"]) {
  for (const full of walkStyleFiles(path.join(ROOT, dirName))) {
    const rel = path.relative(ROOT, full).replace(/\\/g, "/");
    if (rel.endsWith("/tokens.css")) {
      continue;
    }
    const lines = fs.readFileSync(full, "utf8").split(/\r?\n/);
    lines.forEach((lineText, idx) => {
      const line = idx + 1;
      if (
        /backdrop-filter\s*:/i.test(lineText) ||
        /\bbackdrop-blur\b/.test(lineText)
      ) {
        violations.push({
          file: rel,
          line,
          rule: "quiet-pro-no-glass",
          message: "Quiet Pro 规范严禁使用 backdrop-filter / 毛玻璃效果",
        });
      }
      if (/\.(?:css|scss|less)$/.test(rel) && /#[0-9a-fA-F]{3,8}\b/.test(lineText)) {
        violations.push({
          file: rel,
          line,
          rule: "quiet-pro-use-tokens",
          message: "业务样式表严禁硬编码十六进制色值，请使用 --qp-* 语义 Token",
        });
      }
    });
  }
}

if (violations.length > 0) {
  console.error(
    `[check:style-debt] 发现 ${violations.length} 处 Quiet Pro 样式违规：`,
  );
  for (const v of violations) {
    console.error(`  - ${v.file}:${v.line} [${v.rule}] ${v.message}`);
  }
  process.exit(1);
}

console.log("[check:style-debt] OK: Quiet Pro 样式零债务");
