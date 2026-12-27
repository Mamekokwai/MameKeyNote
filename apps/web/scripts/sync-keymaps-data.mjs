#!/usr/bin/env node
/**
 * 构建期可复现 Keymap 数据同步与三级搜索索引生成器（P1）。
 *
 * 数据源优先级：
 * 1. 本地仓库 dist/（环境变量 MAMEKEYNOTE_KEYMAPS_DIR 或同级 ../MameKeyNote-Keymaps/dist）
 * 2. config/ssot.yaml 声明的国内镜像（store.domesticMirrorBaseUrl）
 * 3. config/ssot.yaml 声明的 GitHub Raw（store.githubRawBaseUrl，可用 MAMEKEYNOTE_KEYMAPS_REF 固定提交/Tag）
 *
 * 工程约束：
 * - 逐文件校验 SHA-256（对照 index.json 中的 contentHash）与基础结构；
 * - 任一环节校验失败直接以非零退出码中止，严禁生成空网站；
 * - 原子落盘：先写临时目录，全部校验通过后整体替换目标目录；
 * - 绝不向 public/keymaps/ 写入路由，保持 /keymaps/ 镜像路径完全隔离。
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_ROOT = path.resolve(__dirname, "..");
const REPO_ROOT = path.resolve(WEB_ROOT, "../..");
const OUT_DIR = path.join(WEB_ROOT, "src/data/keymaps");
const TMP_DIR = path.join(WEB_ROOT, "src/data/.keymaps-sync.tmp");
const PUBLIC_INDEX_PATH = path.join(WEB_ROOT, "public/search-index.json");
const SSOT_PATH = path.join(REPO_ROOT, "config/ssot.yaml");

const VALID_CATEGORIES = new Set([
  "video",
  "design",
  "3d-cad",
  "dev",
  "notes",
  "office",
  "audio",
  "other",
]);

function readSsotStoreUrls() {
  const raw = fs.readFileSync(SSOT_PATH, "utf8");
  const pick = (key) => {
    const m = raw.match(new RegExp(`^\\s*${key}:\\s*"([^"]+)"`, "m"));
    return m ? m[1].trim() : "";
  };
  let githubRawBaseUrl = pick("githubRawBaseUrl");
  const pinnedRef = process.env.MAMEKEYNOTE_KEYMAPS_REF?.trim();
  if (pinnedRef && githubRawBaseUrl.includes("/main/dist")) {
    githubRawBaseUrl = githubRawBaseUrl.replace("/main/dist", `/${pinnedRef}/dist`);
  }
  return {
    domesticMirrorBaseUrl: pick("domesticMirrorBaseUrl"),
    githubRawBaseUrl,
    pinnedRef: pinnedRef || "main",
  };
}

function sha256Hex(bufferOrString) {
  return crypto.createHash("sha256").update(bufferOrString).digest("hex");
}

function normalizeCodeLabel(code) {
  if (!code) return "";
  if (code.startsWith("Key") && code.length === 4) return code.slice(3).toLowerCase();
  if (code.startsWith("Digit") && code.length === 6) return code.slice(5);
  if (code.startsWith("Numpad")) return `num${code.slice(6).toLowerCase()}`;
  const map = {
    Space: "space",
    Enter: "enter",
    Escape: "esc",
    Tab: "tab",
    Backspace: "backspace",
    Delete: "delete",
    ArrowUp: "up",
    ArrowDown: "down",
    ArrowLeft: "left",
    ArrowRight: "right",
    BracketLeft: "[",
    BracketRight: "]",
    Backslash: "\\",
    Semicolon: ";",
    Quote: "'",
    Comma: ",",
    Period: ".",
    Slash: "/",
    Minus: "-",
    Equal: "=",
    Backquote: "`",
  };
  return map[code] ?? code.toLowerCase();
}

function normalizeComboKey(mods, code) {
  const order = ["Ctrl", "Shift", "Alt", "Meta"];
  const std = order
    .filter((m) => mods.includes(m))
    .map((m) => m.toLowerCase());
  const custom = mods
    .filter((m) => !order.includes(m))
    .map((m) => normalizeCodeLabel(m))
    .sort();
  return [...std, ...custom, normalizeCodeLabel(code)].filter(Boolean).join("+");
}

function validateIndexPayload(index) {
  if (!index || typeof index !== "object") {
    throw new Error("index.json 必须为 JSON 对象");
  }
  if (!Array.isArray(index.keymaps) || index.keymaps.length === 0) {
    throw new Error("index.json 中 keymaps 为空，拒绝生成空网站");
  }
  for (const item of index.keymaps) {
    if (!item || typeof item.id !== "string" || !item.id.trim()) {
      throw new Error("存在缺少 meta.id 的索引条目");
    }
    if (!VALID_CATEGORIES.has(item.category)) {
      throw new Error(`非法分类 ${item.category}（${item.id}）`);
    }
    if (typeof item.path !== "string" || !item.path.endsWith(".json")) {
      throw new Error(`非法文件路径 ${item.path}（${item.id}）`);
    }
  }
}

function validateKeymapDoc(doc, expectedEntry) {
  if (!doc || typeof doc !== "object") {
    throw new Error(`${expectedEntry.id}: 文档必须为 JSON 对象`);
  }
  if (!doc.meta || doc.meta.id !== expectedEntry.id) {
    throw new Error(`${expectedEntry.id}: meta.id 与索引不一致`);
  }
  if (!Array.isArray(doc.bindings) || doc.bindings.length === 0) {
    throw new Error(`${expectedEntry.id}: bindings 为空`);
  }
}

async function fetchTextWithTimeout(url, timeoutMs = 12000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} (${url})`);
    }
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

async function loadFromLocal(dir) {
  const indexPath = path.join(dir, "index.json");
  if (!fs.existsSync(indexPath)) return null;
  const indexRaw = fs.readFileSync(indexPath, "utf8");
  const index = JSON.parse(indexRaw);
  validateIndexPayload(index);

  const docs = new Map();
  for (const entry of index.keymaps) {
    const docPath = path.join(dir, entry.path);
    if (!fs.existsSync(docPath)) {
      throw new Error(`本地数据源缺失文件: ${docPath}`);
    }
    const raw = fs.readFileSync(docPath, "utf8");
    verifyHash(raw, entry);
    const parsed = JSON.parse(raw);
    validateKeymapDoc(parsed, entry);
    docs.set(entry.id, { raw, parsed });
  }
  return {
    source: `local:${path.resolve(dir)}`,
    indexRaw,
    index,
    docs,
  };
}

async function loadFromRemote(baseUrl, label) {
  if (!baseUrl) return null;
  const cleanBase = baseUrl.replace(/\/+$/, "");
  const indexRaw = await fetchTextWithTimeout(`${cleanBase}/index.json`);
  const index = JSON.parse(indexRaw);
  validateIndexPayload(index);

  const docs = new Map();
  const CONCURRENCY = 8;
  const queue = [...index.keymaps];

  async function worker() {
    while (queue.length > 0) {
      const entry = queue.shift();
      const url = `${cleanBase}/${entry.path.replace(/^\/+/, "")}`;
      const raw = await fetchTextWithTimeout(url);
      verifyHash(raw, entry);
      const parsed = JSON.parse(raw);
      validateKeymapDoc(parsed, entry);
      docs.set(entry.id, { raw, parsed });
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
  return {
    source: `${label}:${cleanBase}`,
    indexRaw,
    index,
    docs,
  };
}

function verifyHash(rawText, entry) {
  if (!entry.contentHash || typeof entry.contentHash !== "string") return;
  const expected = entry.contentHash.replace(/^sha256:/i, "").toLowerCase();
  const actual = sha256Hex(Buffer.from(rawText, "utf8")).toLowerCase();
  if (actual !== expected) {
    throw new Error(
      `SHA-256 校验失败（${entry.id}）：期望 ${expected.slice(0, 12)}…，实际 ${actual.slice(0, 12)}…`,
    );
  }
}

function buildSearchIndex(index, docs) {
  const apps = [];
  const actions = [];
  const combos = {};

  for (const entry of index.keymaps) {
    apps.push({
      id: entry.id,
      app: entry.app,
      appId: entry.appId,
      appVersion: entry.appVersion,
      name: entry.name,
      nameEn: entry.nameEn,
      category: entry.category,
      categoryTags: entry.categoryTags ?? [entry.category],
      aliases: entry.aliases ?? [],
      tags: entry.tags ?? [],
      tagsEn: entry.tagsEn ?? [],
      platforms: entry.platforms ?? [],
      basePlatform: entry.basePlatform,
      entryCount: entry.entryCount,
      homepage: entry.homepage ?? "",
    });

    const doc = docs.get(entry.id)?.parsed;
    if (!doc) continue;
    const macSet = new Set(doc.meta?.macEquivalents ?? []);
    const catLabels = doc.categoryLabels ?? {};

    for (const binding of doc.bindings) {
      const actionIdx = actions.length;
      const actionZh = binding.i18n?.zh?.action || binding.action || "";
      const actionEn = binding.i18n?.en?.action || binding.action || "";
      const shortZh = binding.i18n?.zh?.short || "";
      const shortEn = binding.i18n?.en?.short || "";
      const noteZh = binding.i18n?.zh?.note || binding.note || "";
      const noteEn = binding.i18n?.en?.note || binding.note || "";
      const catZh = catLabels[binding.category]?.zh || binding.category || "";
      const catEn = catLabels[binding.category]?.en || binding.category || "";
      const bindingKey = `${(binding.mods ?? []).join("+")}::${binding.code}`;
      const macEq = macSet.has(bindingKey);

      actions.push({
        a: entry.id,
        m: binding.mods ?? [],
        c: binding.code,
        az: actionZh,
        ae: actionEn,
        sz: shortZh,
        se: shortEn,
        nz: noteZh,
        ne: noteEn,
        cz: catZh,
        ce: catEn,
        me: macEq ? 1 : 0,
      });

      const comboKey = normalizeComboKey(binding.mods ?? [], binding.code);
      if (comboKey) {
        if (!combos[comboKey]) combos[comboKey] = [];
        combos[comboKey].push(actionIdx);
      }
      if (macEq && (binding.mods ?? []).includes("Ctrl")) {
        const macMods = (binding.mods ?? []).map((m) => (m === "Ctrl" ? "Meta" : m));
        const macComboKey = normalizeComboKey(macMods, binding.code);
        if (macComboKey && macComboKey !== comboKey) {
          if (!combos[macComboKey]) combos[macComboKey] = [];
          combos[macComboKey].push(actionIdx);
        }
      }
    }
  }

  return {
    schemaVersion: "1.0",
    generatedAt: index.generatedAt,
    appCount: apps.length,
    actionCount: actions.length,
    apps,
    actions,
    combos,
  };
}

async function main() {
  const ssot = readSsotStoreUrls();
  const candidates = [];

  if (process.env.MAMEKEYNOTE_KEYMAPS_DIR) {
    candidates.push({
      label: "env-local",
      run: () => loadFromLocal(process.env.MAMEKEYNOTE_KEYMAPS_DIR),
    });
  } else {
    const siblingDist = path.resolve(REPO_ROOT, "../MameKeyNote-Keymaps/dist");
    candidates.push({
      label: "sibling-local",
      run: () => loadFromLocal(siblingDist),
    });
  }

  if (ssot.domesticMirrorBaseUrl) {
    candidates.push({
      label: "domestic-mirror",
      run: () => loadFromRemote(ssot.domesticMirrorBaseUrl, "domestic-mirror"),
    });
  }

  if (ssot.githubRawBaseUrl) {
    candidates.push({
      label: "github-raw",
      run: () => loadFromRemote(ssot.githubRawBaseUrl, "github-raw"),
    });
  }

  let loaded = null;
  const errors = [];

  for (const candidate of candidates) {
    try {
      const result = await candidate.run();
      if (result) {
        loaded = result;
        break;
      }
    } catch (err) {
      errors.push(`${candidate.label}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  if (!loaded) {
    console.error("[sync-keymaps] 所有数据源均同步失败，拒绝构建空网站：");
    for (const e of errors) console.error(`  - ${e}`);
    process.exit(1);
  }

  // 原子落盘：先写临时目录，全部完成后替换
  fs.rmSync(TMP_DIR, { recursive: true, force: true });
  const tmpDocsDir = path.join(TMP_DIR, "docs");
  fs.mkdirSync(tmpDocsDir, { recursive: true });

  fs.writeFileSync(path.join(TMP_DIR, "index.json"), loaded.indexRaw, "utf8");
  for (const [id, { raw }] of loaded.docs.entries()) {
    fs.writeFileSync(path.join(tmpDocsDir, `${id}.json`), raw, "utf8");
  }

  const searchIndex = buildSearchIndex(loaded.index, loaded.docs);
  const manifest = {
    source: loaded.source,
    pinnedRef: ssot.pinnedRef,
    generatedAt: loaded.index.generatedAt,
    count: loaded.index.keymaps.length,
    actionCount: searchIndex.actionCount,
    indexSha256: sha256Hex(Buffer.from(loaded.indexRaw, "utf8")),
  };
  fs.writeFileSync(
    path.join(TMP_DIR, "manifest.json"),
    `${JSON.stringify(manifest, null, 2)}\n`,
    "utf8",
  );

  // 替换目标目录（Windows 下若开发服务器持有目录句柄，降级为原地覆写避免 EPERM）
  try {
    fs.rmSync(OUT_DIR, { recursive: true, force: true });
    fs.renameSync(TMP_DIR, OUT_DIR);
  } catch (err) {
    if (err && (err.code === "EPERM" || err.code === "EBUSY" || err.code === "EXDEV")) {
      fs.mkdirSync(OUT_DIR, { recursive: true });
      fs.cpSync(TMP_DIR, OUT_DIR, { recursive: true, force: true });
      fs.rmSync(TMP_DIR, { recursive: true, force: true });
    } else {
      throw err;
    }
  }

  // 原子写入 public/search-index.json
  const tmpPublicIndex = `${PUBLIC_INDEX_PATH}.tmp`;
  fs.mkdirSync(path.dirname(PUBLIC_INDEX_PATH), { recursive: true });
  fs.writeFileSync(tmpPublicIndex, JSON.stringify(searchIndex), "utf8");
  fs.renameSync(tmpPublicIndex, PUBLIC_INDEX_PATH);

  console.log(
    `[sync-keymaps] OK: ${manifest.count} apps, ${manifest.actionCount} shortcuts synced from ${manifest.source} (sha256:${manifest.indexSha256.slice(0, 12)}…)`,
  );
}

main().catch((err) => {
  console.error("[sync-keymaps] Fatal error:", err);
  process.exit(1);
});
