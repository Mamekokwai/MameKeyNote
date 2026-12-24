import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { resolveConfig } from "vitest/node";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CONFIG_PATH = path.join(ROOT, "vitest.config.ts");
/** 测试文件数量下限哨兵，防止测试目录被意外清空仍绿灯通过。 */
const MIN_TEST_FILES = 40;
const TEST_CASE_PATTERN =
  /\b(?:it|test)(?:\.(?:each|concurrent|sequential|fails))?\s*\(/;
const ASSERTION_PATTERN = /\bexpect\s*\(/;

const { vitestConfig } = await resolveConfig({ config: CONFIG_PATH });

if (vitestConfig.passWithNoTests === true) {
  console.error(
    "[check:vitest] vitest.config.ts 不允许开启 passWithNoTests: true（防止空测试集静默通过）",
  );
  process.exit(1);
}

const rawInclude = Array.isArray(vitestConfig.include)
  ? vitestConfig.include
  : [];
if (rawInclude.length === 0) {
  console.error("[check:vitest] vitest.config.ts 的 test.include 列表为空");
  process.exit(1);
}

const patterns = rawInclude.map((p) => String(p).replace(/\\/g, "/"));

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

if (allTests.length < MIN_TEST_FILES) {
  console.error(
    `[check:vitest] 测试文件数异常偏低：当前 ${allTests.length} 个，低于哨兵下限 ${MIN_TEST_FILES}`,
  );
  process.exit(1);
}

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

const emptyOrAssertionless = [];
for (const rel of allTests) {
  const content = fs.readFileSync(path.join(ROOT, rel), "utf8");
  if (!TEST_CASE_PATTERN.test(content) || !ASSERTION_PATTERN.test(content)) {
    emptyOrAssertionless.push(rel);
  }
}

if (emptyOrAssertionless.length > 0) {
  console.error(
    `[check:vitest] 发现 ${emptyOrAssertionless.length} 个缺少测试用例或断言的空测试文件：`,
  );
  for (const rel of emptyOrAssertionless) {
    console.error(`  - ${rel}`);
  }
  process.exit(1);
}

console.log(
  `[check:vitest] OK: 全部 ${allTests.length} 个测试文件均被 vitest.config.ts 覆盖且含有效用例/断言（passWithNoTests=false）`,
);
