import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CONFIG_PATH = path.join(ROOT, "vitest.config.ts");

const configSrc = fs.readFileSync(CONFIG_PATH, "utf8");
const includeMatch = configSrc.match(/include:\s*\[([\s\S]*?)\]/);
if (!includeMatch) {
  console.error("[check:vitest] 无法从 vitest.config.ts 解析 include 列表");
  process.exit(1);
}

const patterns = [...includeMatch[1].matchAll(/["'`]([^"'`]+)["'`]/g)].map((m) =>
  m[1].replace(/\\/g, "/"),
);

function globToRegex(pattern) {
  const escaped = pattern
    .replace(/[.+^${}()|[\]\\]/g, "\\$&")
    .replace(/\/\*\*\//g, "/(?:.+/)?")
    .replace(/\*\*/g, ".*")
    .replace(/\*/g, "[^/]*");
  return new RegExp(`^${escaped}$`);
}

const matchers = patterns.map(globToRegex);

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (["node_modules", "dist", "target", ".git"].includes(entry.name)) {
      continue;
    }
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full, out);
    } else if (/\.test\.tsx?$/.test(entry.name)) {
      out.push(path.relative(ROOT, full).replace(/\\/g, "/"));
    }
  }
  return out;
}

const allTests = ["packages", "scripts", "apps"].flatMap((d) =>
  walk(path.join(ROOT, d)),
);
const uncovered = allTests.filter(
  (rel) => !matchers.some((rx) => rx.test(rel)),
);

if (uncovered.length > 0) {
  console.error(
    `[check:vitest] 发现 ${uncovered.length} 个未被 vitest.config.ts include 匹配的测试文件：`,
  );
  for (const rel of uncovered) {
    console.error(`  - ${rel}`);
  }
  process.exit(1);
}

console.log(
  `[check:vitest] OK: 全部 ${allTests.length} 个测试文件均被 vitest.config.ts 覆盖`,
);
