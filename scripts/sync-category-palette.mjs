import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const CLI_ARGS = process.argv.slice(2);
if (CLI_ARGS.includes("--help") || CLI_ARGS.includes("-h")) {
  console.log(`用法: node scripts/sync-category-palette.mjs [--check]

从 packages/ui/src/utils/categoryPalette.ts 同步或校验 packages/ui/src/styles/tokens.css 中的 --qp-cat-0..11 变量。`);
  process.exit(0);
}
const CHECK_ONLY = CLI_ARGS.includes("--check");
const UNKNOWN = CLI_ARGS.filter((a) => a !== "--check");
if (UNKNOWN.length > 0) {
  console.error(`[sync-category-palette] 未知参数：${UNKNOWN.join(", ")}`);
  process.exit(2);
}

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PALETTE_PATH = path.join(ROOT, "packages/ui/src/utils/categoryPalette.ts");
const TOKENS_PATH = path.join(ROOT, "packages/ui/src/styles/tokens.css");

const OBSIDIAN_TOKENS_PATH = path.join(ROOT, "apps/obsidian/src/tokens.css");
const paletteSrc = fs.readFileSync(PALETTE_PATH, "utf8");
const slotRegex =
  /\{\s*index:\s*(\d+),\s*name:\s*"[^"]+",\s*lightFg:\s*"(#[0-9a-fA-F]{6})",\s*lightBg:\s*"(#[0-9a-fA-F]{6})",\s*darkFg:\s*"(#[0-9a-fA-F]{6})",\s*darkBg:\s*"(#[0-9a-fA-F]{6})"\s*\}/g;

const slots = [];
let match;
while ((match = slotRegex.exec(paletteSrc)) !== null) {
  slots.push({
    index: Number(match[1]),
    lightFg: match[2].toLowerCase(),
    lightBg: match[3].toLowerCase(),
    darkFg: match[4].toLowerCase(),
    darkBg: match[5].toLowerCase(),
  });
}

if (slots.length !== 12) {
  console.error(
    `[sync-category-palette] 期望从 categoryPalette.ts 解析 12 个槽位，实际得到 ${slots.length}`,
  );
  process.exit(1);
}

slots.sort((a, b) => a.index - b.index);

const lightLines = slots
  .map(
    (s) =>
      `  --qp-cat-${s.index}-bg: ${s.lightBg};\n  --qp-cat-${s.index}-fg: ${s.lightFg};`,
  )
  .join("\n");

const darkLines = slots
  .map(
    (s) =>
      `  --qp-cat-${s.index}-bg: ${s.darkBg};\n  --qp-cat-${s.index}-fg: ${s.darkFg};`,
  )
  .join("\n");

const tokensSrc = fs.readFileSync(TOKENS_PATH, "utf8");
const lightBlockRe =
  /(\/\* category-palette-light:start \*\/)[\s\S]*?(\/\* category-palette-light:end \*\/)/;
const darkBlockRe =
  /(\/\* category-palette-dark:start \*\/)[\s\S]*?(\/\* category-palette-dark:end \*\/)/;

const legacyLightRe =
  /(\n\s*--qp-cat-0-bg:[^\n]*\n(?:[ \t]*--qp-cat-[0-9]+-(?:bg|fg):[^\n]*\n)*[ \t]*--qp-cat-[0-9]+-fg:[^\n]*)/;
const legacyDarkRe =
  /(\n\s*--qp-cat-0-bg:[^\n]*\n(?:[ \t]*--qp-cat-[0-9]+-(?:bg|fg):[^\n]*\n)*[ \t]*--qp-cat-[0-9]+-fg:[^\n]*)/g;

let nextTokens = tokensSrc;
if (lightBlockRe.test(nextTokens)) {
  nextTokens = nextTokens.replace(
    lightBlockRe,
    `$1\n${lightLines}\n  $2`,
  );
} else if (legacyLightRe.test(nextTokens)) {
  const firstMatch = nextTokens.match(legacyLightRe);
  if (firstMatch) {
    nextTokens = nextTokens.replace(
      firstMatch[0],
      `\n  /* category-palette-light:start */\n${lightLines}\n  /* category-palette-light:end */`,
    );
  }
} else {
  console.error("[sync-category-palette] 未找到浅色 --qp-cat-* 变量段");
  process.exit(1);
}

if (darkBlockRe.test(nextTokens)) {
  nextTokens = nextTokens.replace(
    darkBlockRe,
    `$1\n${darkLines}\n  $2`,
  );
} else {
  const matches = [...nextTokens.matchAll(legacyDarkRe)];
  const last = matches.at(-1);
  if (!last || last.index === undefined) {
    console.error("[sync-category-palette] 未找到深色 --qp-cat-* 变量段");
    process.exit(1);
  }
  nextTokens =
    nextTokens.slice(0, last.index) +
    `\n  /* category-palette-dark:start */\n${darkLines}\n  /* category-palette-dark:end */` +
    nextTokens.slice(last.index + last[0].length);
}

const obsidianLightLines = slots
  .map(
    (s) =>
      `  --qp-cat-${s.index}-bg: ${s.lightBg};\n  --qp-cat-${s.index}-fg: ${s.lightFg};`,
  )
  .join("\n");

const obsidianDarkLines = slots
  .map(
    (s) =>
      `  --qp-cat-${s.index}-bg: ${s.darkBg};\n  --qp-cat-${s.index}-fg: ${s.darkFg};`,
  )
  .join("\n");

const obsidianSrc = fs.readFileSync(OBSIDIAN_TOKENS_PATH, "utf8");
const obsLightRe =
  /(\/\* obsidian-category-palette-light:start \*\/)[\s\S]*?(\/\* obsidian-category-palette-light:end \*\/)/;
const obsDarkRe =
  /(\/\* obsidian-category-palette-dark:start \*\/)[\s\S]*?(\/\* obsidian-category-palette-dark:end \*\/)/;

let nextObsidian = obsidianSrc;
if (obsLightRe.test(nextObsidian)) {
  nextObsidian = nextObsidian.replace(obsLightRe, `$1\n${obsidianLightLines}\n  $2`);
} else {
  nextObsidian = nextObsidian.replace(
    /(\n\s*--mkn-accent:[^\n]*\n)/,
    `\n  /* obsidian-category-palette-light:start */\n${obsidianLightLines}\n  /* obsidian-category-palette-light:end */\n$1`,
  );
}
if (obsDarkRe.test(nextObsidian)) {
  nextObsidian = nextObsidian.replace(obsDarkRe, `$1\n${obsidianDarkLines}\n  $2`);
} else {
  const darkAnchor = "  --mkn-accent: var(--interactive-accent, var(--qp-accent-default));\n  --mkn-on-accent: var(--text-on-accent, var(--qp-text-on-accent));\n  --mkn-accent-soft: color-mix(in srgb, var(--mkn-accent) 18%, var(--qp-bg-panel));";
  const lastIdx = nextObsidian.lastIndexOf(darkAnchor);
  if (lastIdx !== -1) {
    nextObsidian =
      nextObsidian.slice(0, lastIdx) +
      `  /* obsidian-category-palette-dark:start */\n${obsidianDarkLines}\n  /* obsidian-category-palette-dark:end */\n` +
      nextObsidian.slice(lastIdx);
  }
}

if (CHECK_ONLY) {
  if (nextTokens !== tokensSrc || nextObsidian !== obsidianSrc) {
    console.error(
      "[sync-category-palette] tokens.css / apps/obsidian/src/tokens.css 与 categoryPalette.ts 不一致，请运行 node scripts/sync-category-palette.mjs",
    );
    process.exit(1);
  }
  console.log(
    "[sync-category-palette] OK: tokens.css 与 apps/obsidian/src/tokens.css 均与 categoryPalette.ts 12 档一致",
  );
  process.exit(0);
}

if (nextTokens !== tokensSrc) {
  fs.writeFileSync(TOKENS_PATH, nextTokens, "utf8");
  console.log("[sync-category-palette] 已同步更新 tokens.css");
} else {
  console.log("[sync-category-palette] tokens.css 已是最新");
}

if (nextObsidian !== obsidianSrc) {
  fs.writeFileSync(OBSIDIAN_TOKENS_PATH, nextObsidian, "utf8");
  console.log("[sync-category-palette] 已同步更新 apps/obsidian/src/tokens.css");
} else {
  console.log("[sync-category-palette] apps/obsidian/src/tokens.css 已是最新");
}
