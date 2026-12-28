import { getBindingId, normalizeModifiers } from "./modifiers.js";
import { normalizeContentHash } from "./sha256.js";
import {
  KeymapValidationError,
  type Binding,
  type Keymap,
  type Modifier,
} from "./types.js";
import { validateKeymap } from "./validation.js";

export const STORE_SCHEMA_VERSION = "1.0" as const;

export const STORE_CATEGORIES = [
  "video",
  "design",
  "3d-cad",
  "dev",
  "notes",
  "office",
  "audio",
  "other",
] as const;

export type StoreCategory = (typeof STORE_CATEGORIES)[number];

export const STORE_PLATFORMS = ["win", "mac", "linux"] as const;
export type StorePlatform = (typeof STORE_PLATFORMS)[number];
export type StoreBasePlatform = "win" | "mac";

export const STORE_PRESET_TYPES = [
  "official_default",
  "community_recommended",
  "personal",
] as const;
export type StorePresetType = (typeof STORE_PRESET_TYPES)[number];

export const STORE_SOURCE_TYPES = [
  "official_docs",
  "community_tested",
  "independent_research",
] as const;
export type StoreSourceType = (typeof STORE_SOURCE_TYPES)[number];

export const STORE_MAINTAINER_TYPES = [
  "maintainer",
  "community",
  "personal",
] as const;
export type StoreMaintainerType = (typeof STORE_MAINTAINER_TYPES)[number];

export interface StoreKeymapMeta {
  readonly schemaVersion: typeof STORE_SCHEMA_VERSION;
  readonly id: string;
  readonly appId: string;
  readonly appVersion: string;
  readonly name: string;
  readonly nameEn: string;
  readonly category: StoreCategory;
  /** 可选：跨领域多分类标签（与主分类合并展示和筛选，兼容旧版客户端） */
  readonly categoryTags?: readonly StoreCategory[];
  /** 可选：软件官方主页 HTTPS 链接，便于未安装该软件的用户前往了解或下载 */
  readonly homepage?: string;
  /** 可选：该软件对应的前台进程可执行文件名列表（如 ["Weixin.exe", "WeChat.exe"]），用于桌面端动态自动切表 */
  readonly matchProcesses?: readonly string[];
  readonly aliases: readonly string[];
  readonly tags?: readonly string[];
  readonly tagsEn?: readonly string[];
  readonly platforms: readonly StorePlatform[];
  readonly basePlatform: StoreBasePlatform;
  /**
   * 仅明确核验为 macOS Command 等价操作的绑定 ID 白名单（如 `Ctrl::KeyS`）。
   * 绝不无条件把所有 Ctrl 替换为 Meta/Cmd，未列入白名单的组合保留原样。
   */
  readonly macEquivalents?: readonly string[];
  readonly presetType: StorePresetType;
  readonly sourceType: StoreSourceType;
  readonly maintainerType: StoreMaintainerType;
  readonly sourceNote: string;
  readonly sourceNoteEn?: string;
  readonly author: string;
  readonly revision: number;
  readonly updatedAt: string;
  readonly keyboardLayoutNote?: string;
  readonly license: "CC-BY-4.0";
}

export interface StoreKeymapDocument {
  /** 100% 纯净的运行时 Keymap，不含 meta，可直接交给渲染、练习引擎与本地存储 */
  readonly keymap: Keymap;
  readonly meta: StoreKeymapMeta;
}

export interface StoreIndexEntry {
  readonly id: string;
  readonly app: string;
  readonly appId: string;
  readonly appVersion: string;
  readonly name: string;
  readonly nameEn: string;
  readonly category: StoreCategory;
  /** 可选：跨领域多分类标签（与主分类合并展示和筛选，兼容旧版客户端） */
  readonly categoryTags?: readonly StoreCategory[];
  /** 可选：软件官方主页 HTTPS 链接，便于未安装该软件的用户前往了解或下载 */
  readonly homepage?: string;
  /** 可选：该软件对应的前台进程可执行文件名列表（如 ["Weixin.exe", "WeChat.exe"]），用于桌面端动态自动切表 */
  readonly matchProcesses?: readonly string[];
  readonly aliases: readonly string[];
  readonly tags: readonly string[];
  readonly tagsEn?: readonly string[];
  readonly platforms: readonly StorePlatform[];
  readonly basePlatform: StoreBasePlatform;
  readonly presetType: StorePresetType;
  readonly sourceType: StoreSourceType;
  readonly maintainerType: StoreMaintainerType;
  readonly sourceNote: string;
  readonly sourceNoteEn?: string;
  readonly author: string;
  readonly layout: string;
  readonly entryCount: number;
  readonly layerCount: number;
  readonly categories: readonly string[];
  readonly categoriesEn?: readonly string[];
  readonly revision: number;
  readonly updatedAt: string;
  readonly contentHash: string;
  readonly path: string;
  readonly license: "CC-BY-4.0";
}

export interface StoreIndex {
  readonly schemaVersion: typeof STORE_SCHEMA_VERSION;
  readonly generatedAt: string;
  readonly keymaps: readonly StoreIndexEntry[];
}

const KEBAB_ID_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const ISO_DATETIME_RE =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** 返回商店条目去重后的全部领域分类标签（主分类排在首位）。 */
export function getStoreEntryCategoryTags(entry: {
  readonly category: StoreCategory;
  readonly categoryTags?: readonly StoreCategory[];
}): readonly StoreCategory[] {
  const result: StoreCategory[] = [entry.category];
  if (entry.categoryTags) {
    for (const tag of entry.categoryTags) {
      if (!result.includes(tag)) {
        result.push(tag);
      }
    }
  }
  return result;
}

function readOptionalCategoryTags(
  raw: unknown,
  fieldName: string,
  issues: string[],
): StoreCategory[] {
  if (raw === undefined) return [];
  if (!Array.isArray(raw)) {
    issues.push(`${fieldName} 必须为分类标签数组`);
    return [];
  }
  const seen = new Set<StoreCategory>();
  const result: StoreCategory[] = [];
  raw.forEach((item, idx) => {
    if (!isInEnum(item, STORE_CATEGORIES)) {
      issues.push(`${fieldName}[${idx}] 不在允许的分类范围内：${String(item)}`);
    } else if (!seen.has(item)) {
      seen.add(item);
      result.push(item);
    }
  });
  return result;
}

function readOptionalHttpsUrl(
  raw: unknown,
  fieldName: string,
  issues: string[],
): string | undefined {
  if (raw === undefined || raw === "") return undefined;
  if (typeof raw !== "string") {
    issues.push(`${fieldName} 必须为 HTTPS 网址字符串`);
    return undefined;
  }
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" || !parsed.hostname) {
      issues.push(`${fieldName} 仅允许合法的 https:// 官方网址`);
      return undefined;
    }
    return trimmed;
  } catch {
    issues.push(`${fieldName} 不是合法的 URL：${trimmed}`);
    return undefined;
  }
}

function readOptionalMatchProcesses(
  rawObj: Record<string, unknown>,
  prefix: string,
  issues: string[],
): string[] {
  const candidates: unknown[] = [];
  const direct: unknown = rawObj["matchProcesses"];
  if (direct !== undefined) {
    if (!Array.isArray(direct)) {
      issues.push(`${prefix}.matchProcesses 必须为字符串数组`);
      return [];
    }
    for (const item of direct as readonly unknown[]) {
      candidates.push(item);
    }
  }
  const matchObj = rawObj["match"];
  if (isRecord(matchObj)) {
    const nested: unknown = matchObj["processNames"] ?? matchObj["process_names"];
    if (nested !== undefined) {
      if (!Array.isArray(nested)) {
        issues.push(`${prefix}.match.processNames 必须为字符串数组`);
        return [];
      }
      for (const item of nested as readonly unknown[]) {
        candidates.push(item);
      }
    }
  }
  const seen = new Set<string>();
  const result: string[] = [];
  candidates.forEach((item, idx) => {
    if (typeof item !== "string" || item.trim().length === 0) {
      issues.push(`${prefix}.matchProcesses[${idx}] 必须为非空进程名字符串`);
      return;
    }
    const trimmed = item.trim();
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(trimmed);
    }
  });
  return result;
}

function isInEnum<T extends string>(
  value: unknown,
  allowed: readonly T[],
): value is T {
  return typeof value === "string" && (allowed as readonly string[]).includes(value);
}

function readStringArray(
  value: unknown,
  fieldName: string,
  issues: string[],
  required: boolean,
): string[] {
  if (value === undefined) {
    if (required) issues.push(`${fieldName} 必须为字符串数组`);
    return [];
  }
  if (!Array.isArray(value)) {
    issues.push(`${fieldName} 必须为字符串数组`);
    return [];
  }
  const out: string[] = [];
  const seen = new Set<string>();
  value.forEach((item, idx) => {
    if (typeof item !== "string" || item.trim().length === 0) {
      issues.push(`${fieldName}[${idx}] 必须为非空字符串`);
      return;
    }
    const trimmed = item.trim();
    if (!seen.has(trimmed)) {
      seen.add(trimmed);
      out.push(trimmed);
    }
  });
  return out;
}

/**
 * 校验商店单文件 JSON（标准 Keymap + 顶层 meta）：
 * 1. 先复用 validateKeymap 保证正文 100% 兼容现有运行时引擎；
 * 2. 严格校验 meta 字段与 macEquivalents 白名单；
 * 3. 返回剥离 meta 的纯净 Keymap + 规范化 meta。
 */
export function validateStoreKeymapFile(input: unknown): StoreKeymapDocument {
  if (!isRecord(input)) {
    throw new KeymapValidationError("商店键位文件格式损坏：根节点必须是 JSON 对象", [
      "root must be an object",
    ]);
  }

  const keymap = validateKeymap(input);
  const issues: string[] = [];

  if (keymap.bindings.length === 0) {
    issues.push("商店键位文件至少包含 1 条有效绑定");
  }

  const rawMeta = input["meta"];
  if (!isRecord(rawMeta)) {
    throw new KeymapValidationError("商店键位文件缺少顶层 meta 元数据对象", [
      "meta must be an object",
    ]);
  }

  if (rawMeta["schemaVersion"] !== STORE_SCHEMA_VERSION) {
    issues.push(`meta.schemaVersion 必须为 "${STORE_SCHEMA_VERSION}"`);
  }

  const id = typeof rawMeta["id"] === "string" ? rawMeta["id"].trim() : "";
  if (!KEBAB_ID_RE.test(id)) {
    issues.push("meta.id 必须为 kebab-case 小写字母数字短横线标识");
  }

  const appId =
    typeof rawMeta["appId"] === "string" ? rawMeta["appId"].trim() : "";
  if (!KEBAB_ID_RE.test(appId)) {
    issues.push("meta.appId 必须为 kebab-case 小写字母数字短横线标识");
  }

  const appVersion =
    typeof rawMeta["appVersion"] === "string"
      ? rawMeta["appVersion"].trim()
      : "";
  if (!appVersion) {
    issues.push("meta.appVersion 必须为非空字符串");
  }

  const name = typeof rawMeta["name"] === "string" ? rawMeta["name"].trim() : "";
  if (!name) {
    issues.push("meta.name 必须为非空字符串");
  }

  const nameEn =
    typeof rawMeta["nameEn"] === "string" ? rawMeta["nameEn"].trim() : "";
  if (!nameEn) {
    issues.push("meta.nameEn 必须为非空字符串");
  }

  const category = rawMeta["category"];
  if (!isInEnum(category, STORE_CATEGORIES)) {
    issues.push(`meta.category 不在允许范围内：${String(category)}`);
  }
  const categoryTags = readOptionalCategoryTags(
    rawMeta["categoryTags"],
    "meta.categoryTags",
    issues,
  );
  const homepage = readOptionalHttpsUrl(
    rawMeta["homepage"],
    "meta.homepage",
    issues,
  );

  const aliases = readStringArray(rawMeta["aliases"], "meta.aliases", issues, true);
  const matchProcesses = readOptionalMatchProcesses(rawMeta, "meta", issues);
  const tags = readStringArray(rawMeta["tags"], "meta.tags", issues, false);
  const tagsEn = readStringArray(rawMeta["tagsEn"], "meta.tagsEn", issues, false);

  const rawPlatforms = rawMeta["platforms"];
  const platforms: StorePlatform[] = [];
  if (!Array.isArray(rawPlatforms) || rawPlatforms.length === 0) {
    issues.push("meta.platforms 必须为非空平台数组");
  } else {
    const seen = new Set<StorePlatform>();
    rawPlatforms.forEach((p, idx) => {
      if (!isInEnum(p, STORE_PLATFORMS)) {
        issues.push(`meta.platforms[${idx}] 无效平台：${String(p)}`);
      } else if (!seen.has(p)) {
        seen.add(p);
        platforms.push(p);
      }
    });
  }

  const basePlatform = rawMeta["basePlatform"];
  if (basePlatform !== "win" && basePlatform !== "mac") {
    issues.push(`meta.basePlatform 必须为 "win" 或 "mac"`);
  }

  const bindingMap = new Map<string, Binding>();
  for (const b of keymap.bindings) {
    bindingMap.set(getBindingId(b.mods, b.code), b);
  }

  const macEquivalents = readStringArray(
    rawMeta["macEquivalents"],
    "meta.macEquivalents",
    issues,
    false,
  );
  for (const eqId of macEquivalents) {
    const matched = bindingMap.get(eqId);
    if (!matched) {
      issues.push(`meta.macEquivalents 包含不存在的绑定 ID：${eqId}`);
    } else if (!matched.mods.includes("Ctrl")) {
      issues.push(`meta.macEquivalents 仅允许标记含 Ctrl 的跨平台等价绑定：${eqId}`);
    }
  }

  const presetType = rawMeta["presetType"];
  if (!isInEnum(presetType, STORE_PRESET_TYPES)) {
    issues.push(`meta.presetType 无效：${String(presetType)}`);
  }

  const sourceType = rawMeta["sourceType"];
  if (!isInEnum(sourceType, STORE_SOURCE_TYPES)) {
    issues.push(`meta.sourceType 无效：${String(sourceType)}`);
  }

  const maintainerType = rawMeta["maintainerType"];
  if (!isInEnum(maintainerType, STORE_MAINTAINER_TYPES)) {
    issues.push(`meta.maintainerType 无效：${String(maintainerType)}`);
  }

  const sourceNote =
    typeof rawMeta["sourceNote"] === "string"
      ? rawMeta["sourceNote"].trim()
      : "";
  if (!sourceNote) {
    issues.push("meta.sourceNote 必须为非空字符串");
  }
  const sourceNoteEn =
    typeof rawMeta["sourceNoteEn"] === "string" &&
    rawMeta["sourceNoteEn"].trim().length > 0
      ? rawMeta["sourceNoteEn"].trim()
      : undefined;

  const author =
    typeof rawMeta["author"] === "string" ? rawMeta["author"].trim() : "";
  if (!author) {
    issues.push("meta.author 必须为非空字符串");
  }

  const revision = rawMeta["revision"];
  if (typeof revision !== "number" || !Number.isInteger(revision) || revision < 1) {
    issues.push("meta.revision 必须为 >= 1 的整数");
  }

  const updatedAt =
    typeof rawMeta["updatedAt"] === "string" ? rawMeta["updatedAt"].trim() : "";
  if (!ISO_DATETIME_RE.test(updatedAt) || Number.isNaN(Date.parse(updatedAt))) {
    issues.push("meta.updatedAt 必须为合法 ISO8601 时间字符串");
  }

  if (rawMeta["license"] !== "CC-BY-4.0") {
    issues.push('meta.license 必须为 "CC-BY-4.0"');
  }

  const keyboardLayoutNote =
    typeof rawMeta["keyboardLayoutNote"] === "string" &&
    rawMeta["keyboardLayoutNote"].trim().length > 0
      ? rawMeta["keyboardLayoutNote"].trim()
      : undefined;

  if (issues.length > 0) {
    throw new KeymapValidationError(
      `商店键位文件校验失败（共 ${issues.length} 处错误）：${issues[0]}`,
      issues,
    );
  }

  const meta: StoreKeymapMeta = {
    schemaVersion: STORE_SCHEMA_VERSION,
    id,
    appId,
    appVersion,
    name,
    nameEn,
    category: category as StoreCategory,
    ...(categoryTags.length > 0 ? { categoryTags } : {}),
    ...(homepage ? { homepage } : {}),
    ...(matchProcesses.length > 0 ? { matchProcesses } : {}),
    aliases,
    ...(tags.length > 0 ? { tags } : {}),
    ...(tagsEn.length > 0 ? { tagsEn } : {}),
    platforms,
    basePlatform: basePlatform as StoreBasePlatform,
    ...(macEquivalents.length > 0 ? { macEquivalents } : {}),
    presetType: presetType as StorePresetType,
    sourceType: sourceType as StoreSourceType,
    maintainerType: maintainerType as StoreMaintainerType,
    sourceNote,
    ...(sourceNoteEn ? { sourceNoteEn } : {}),
    author,
    revision: revision as number,
    updatedAt,
    ...(keyboardLayoutNote ? { keyboardLayoutNote } : {}),
    license: "CC-BY-4.0",
  };

  return { keymap, meta };
}

export function parseStoreKeymapJson(rawJson: string): StoreKeymapDocument {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new KeymapValidationError(`JSON 解析失败：${detail}`, [detail]);
  }
  const doc = validateStoreKeymapFile(parsed);
  return doc;
}

/**
 * 将商店文档转换为纯本地 Keymap，显式剥离顶层 meta，不修改 storeDoc 本身。
 */
export function stripStoreMetaForLocalImport(
  storeDoc: StoreKeymapDocument,
): Keymap {
  const { meta: _ignored, keymap, ...rest } = storeDoc as StoreKeymapDocument & {
    meta?: unknown;
    keymap?: Keymap & { meta?: unknown };
  };
  const source = keymap && typeof keymap === "object" ? keymap : rest;
  const { meta: _innerMeta, ...cleanKeymap } = source as Keymap & {
    meta?: unknown;
  };
  return cleanKeymap as Keymap;
}

/**
 * 安全的跨平台快捷键映射：
 * - 绝不无条件将全部 Ctrl 替换为 Meta/Cmd；
 * - 仅对 meta.macEquivalents 白名单中明确核验为等价操作的条目在 macOS 下将 Ctrl 映射为 Meta；
 * - 若映射目标键位已被其他绑定占用，则保留原组合以防覆盖冲突。
 */
export function resolveStoreKeymapForPlatform(
  keymap: Keymap,
  meta: StoreKeymapMeta,
  targetPlatform: StoreBasePlatform,
): Keymap {
  if (
    targetPlatform === meta.basePlatform ||
    meta.basePlatform !== "win" ||
    targetPlatform !== "mac" ||
    !meta.macEquivalents ||
    meta.macEquivalents.length === 0
  ) {
    return keymap;
  }

  const eqSet = new Set(meta.macEquivalents);
  const occupied = new Set<string>(
    keymap.bindings.map((b) => getBindingId(b.mods, b.code)),
  );

  const mappedBindings: Binding[] = keymap.bindings.map((binding) => {
    const origId = getBindingId(binding.mods, binding.code);
    if (!eqSet.has(origId) || !binding.mods.includes("Ctrl")) {
      return binding;
    }
    const nextMods: Modifier[] = normalizeModifiers(
      binding.mods.map((m) => (m === "Ctrl" ? "Meta" : m)),
    );
    const nextId = getBindingId(nextMods, binding.code);
    if (nextId !== origId && occupied.has(nextId)) {
      return binding;
    }
    occupied.delete(origId);
    occupied.add(nextId);
    return {
      ...binding,
      mods: nextMods,
    };
  });

  return {
    ...keymap,
    bindings: mappedBindings,
  };
}

const SAFE_STORE_PATH_RE = /^[a-z0-9][a-z0-9/_-]*\.json$/i;

function isSafeStoreRelativePath(relPath: string): boolean {
  if (!SAFE_STORE_PATH_RE.test(relPath)) return false;
  if (
    relPath.includes("..") ||
    relPath.startsWith("/") ||
    relPath.includes("\\")
  ) {
    return false;
  }
  return true;
}

/**
 * 校验商店索引文件 index.json：
 * 严格检查 schemaVersion、generatedAt、每条键位包的元数据、contentHash 格式及相对路径安全性。
 */
export function validateStoreIndex(input: unknown): StoreIndex {
  if (!isRecord(input)) {
    throw new KeymapValidationError("商店索引格式损坏：根节点必须是 JSON 对象", [
      "index root must be an object",
    ]);
  }

  const issues: string[] = [];

  if (input["schemaVersion"] !== STORE_SCHEMA_VERSION) {
    issues.push(`index.schemaVersion 必须为 "${STORE_SCHEMA_VERSION}"`);
  }

  const generatedAt =
    typeof input["generatedAt"] === "string" ? input["generatedAt"].trim() : "";
  if (
    !ISO_DATETIME_RE.test(generatedAt) ||
    Number.isNaN(Date.parse(generatedAt))
  ) {
    issues.push("index.generatedAt 必须为合法 ISO8601 时间字符串");
  }

  const rawKeymaps = input["keymaps"];
  const keymaps: StoreIndexEntry[] = [];
  const seenIds = new Set<string>();

  if (!Array.isArray(rawKeymaps)) {
    issues.push("index.keymaps 必须为数组");
  } else {
    rawKeymaps.forEach((raw, idx) => {
      const prefix = `keymaps[${idx}]`;
      if (!isRecord(raw)) {
        issues.push(`${prefix} 必须为对象`);
        return;
      }

      const id = typeof raw["id"] === "string" ? raw["id"].trim() : "";
      if (!KEBAB_ID_RE.test(id)) {
        issues.push(`${prefix}.id 必须为 kebab-case`);
      } else if (seenIds.has(id)) {
        issues.push(`${prefix}.id 重复：${id}`);
      } else {
        seenIds.add(id);
      }

      const app = typeof raw["app"] === "string" ? raw["app"].trim() : "";
      if (!app) issues.push(`${prefix}.app 必须为非空字符串`);

      const appId = typeof raw["appId"] === "string" ? raw["appId"].trim() : "";
      if (!KEBAB_ID_RE.test(appId)) {
        issues.push(`${prefix}.appId 必须为 kebab-case`);
      }

      const appVersion =
        typeof raw["appVersion"] === "string" ? raw["appVersion"].trim() : "";
      if (!appVersion) issues.push(`${prefix}.appVersion 必须为非空字符串`);

      const name = typeof raw["name"] === "string" ? raw["name"].trim() : "";
      if (!name) issues.push(`${prefix}.name 必须为非空字符串`);

      const nameEn =
        typeof raw["nameEn"] === "string" ? raw["nameEn"].trim() : "";
      if (!nameEn) issues.push(`${prefix}.nameEn 必须为非空字符串`);

      const category = raw["category"];
      if (!isInEnum(category, STORE_CATEGORIES)) {
        issues.push(`${prefix}.category 无效：${String(category)}`);
      }
      const categoryTags = readOptionalCategoryTags(
        raw["categoryTags"],
        `${prefix}.categoryTags`,
        issues,
      );
      const homepage = readOptionalHttpsUrl(
        raw["homepage"],
        `${prefix}.homepage`,
        issues,
      );
      const matchProcesses = readOptionalMatchProcesses(raw, prefix, issues);

      const aliases = readStringArray(
        raw["aliases"],
        `${prefix}.aliases`,
        issues,
        true,
      );
      const tags = readStringArray(raw["tags"], `${prefix}.tags`, issues, false);
      const tagsEn = readStringArray(raw["tagsEn"], `${prefix}.tagsEn`, issues, false);

      const rawPlatforms = raw["platforms"];
      const platforms: StorePlatform[] = [];
      if (!Array.isArray(rawPlatforms) || rawPlatforms.length === 0) {
        issues.push(`${prefix}.platforms 必须为非空数组`);
      } else {
        const seenPlat = new Set<StorePlatform>();
        rawPlatforms.forEach((p, pIdx) => {
          if (!isInEnum(p, STORE_PLATFORMS)) {
            issues.push(`${prefix}.platforms[${pIdx}] 无效：${String(p)}`);
          } else if (!seenPlat.has(p)) {
            seenPlat.add(p);
            platforms.push(p);
          }
        });
      }

      const basePlatform = raw["basePlatform"];
      if (basePlatform !== "win" && basePlatform !== "mac") {
        issues.push(`${prefix}.basePlatform 必须为 "win" 或 "mac"`);
      }

      const presetType = raw["presetType"];
      if (!isInEnum(presetType, STORE_PRESET_TYPES)) {
        issues.push(`${prefix}.presetType 无效：${String(presetType)}`);
      }

      const sourceType = raw["sourceType"];
      if (!isInEnum(sourceType, STORE_SOURCE_TYPES)) {
        issues.push(`${prefix}.sourceType 无效：${String(sourceType)}`);
      }

      const maintainerType = raw["maintainerType"];
      if (!isInEnum(maintainerType, STORE_MAINTAINER_TYPES)) {
        issues.push(`${prefix}.maintainerType 无效：${String(maintainerType)}`);
      }

      const sourceNote =
        typeof raw["sourceNote"] === "string" ? raw["sourceNote"].trim() : "";
      if (!sourceNote) issues.push(`${prefix}.sourceNote 必须为非空字符串`);
      const sourceNoteEn =
        typeof raw["sourceNoteEn"] === "string" &&
        raw["sourceNoteEn"].trim().length > 0
          ? raw["sourceNoteEn"].trim()
          : undefined;

      const author =
        typeof raw["author"] === "string" ? raw["author"].trim() : "";
      if (!author) issues.push(`${prefix}.author 必须为非空字符串`);

      const layout =
        typeof raw["layout"] === "string" ? raw["layout"].trim() : "";
      if (!layout) issues.push(`${prefix}.layout 必须为非空字符串`);

      const entryCount = raw["entryCount"];
      if (
        typeof entryCount !== "number" ||
        !Number.isInteger(entryCount) ||
        entryCount < 1
      ) {
        issues.push(`${prefix}.entryCount 必须为 >= 1 的整数`);
      }

      const layerCount = raw["layerCount"];
      if (
        typeof layerCount !== "number" ||
        !Number.isInteger(layerCount) ||
        layerCount < 1
      ) {
        issues.push(`${prefix}.layerCount 必须为 >= 1 的整数`);
      }

      const categories = readStringArray(
        raw["categories"],
        `${prefix}.categories`,
        issues,
        false,
      );
      const categoriesEn = readStringArray(
        raw["categoriesEn"],
        `${prefix}.categoriesEn`,
        issues,
        false,
      );

      const revision = raw["revision"];
      if (
        typeof revision !== "number" ||
        !Number.isInteger(revision) ||
        revision < 1
      ) {
        issues.push(`${prefix}.revision 必须为 >= 1 的整数`);
      }

      const updatedAt =
        typeof raw["updatedAt"] === "string" ? raw["updatedAt"].trim() : "";
      if (
        !ISO_DATETIME_RE.test(updatedAt) ||
        Number.isNaN(Date.parse(updatedAt))
      ) {
        issues.push(`${prefix}.updatedAt 必须为合法 ISO8601 时间字符串`);
      }

      const rawHash =
        typeof raw["contentHash"] === "string" ? raw["contentHash"].trim() : "";
      const normalizedHash = normalizeContentHash(rawHash);
      if (!normalizedHash) {
        issues.push(`${prefix}.contentHash 必须为 sha256:<64位十六进制>`);
      }

      const relPath =
        typeof raw["path"] === "string" ? raw["path"].trim() : "";
      if (!isSafeStoreRelativePath(relPath)) {
        issues.push(`${prefix}.path 非法或不安全：${relPath}`);
      }

      if (raw["license"] !== "CC-BY-4.0") {
        issues.push(`${prefix}.license 必须为 "CC-BY-4.0"`);
      }

      keymaps.push({
        id,
        app,
        appId,
        appVersion,
        name,
        nameEn,
        category: category as StoreCategory,
        ...(categoryTags.length > 0 ? { categoryTags } : {}),
        ...(homepage ? { homepage } : {}),
        ...(matchProcesses.length > 0 ? { matchProcesses } : {}),
        aliases,
        tags,
        ...(tagsEn.length > 0 ? { tagsEn } : {}),
        platforms,
        basePlatform: basePlatform as StoreBasePlatform,
        presetType: presetType as StorePresetType,
        sourceType: sourceType as StoreSourceType,
        maintainerType: maintainerType as StoreMaintainerType,
        sourceNote,
        ...(sourceNoteEn ? { sourceNoteEn } : {}),
        author,
        layout,
        entryCount: entryCount as number,
        layerCount: layerCount as number,
        categories,
        ...(categoriesEn.length > 0 ? { categoriesEn } : {}),
        revision: revision as number,
        updatedAt,
        contentHash: normalizedHash ?? rawHash,
        path: relPath,
        license: "CC-BY-4.0",
      });
    });
  }

  if (issues.length > 0) {
    throw new KeymapValidationError(
      `商店索引校验失败（共 ${issues.length} 处错误）：${issues[0]}`,
      issues,
    );
  }

  return {
    schemaVersion: STORE_SCHEMA_VERSION,
    generatedAt,
    keymaps,
  };
}

export function parseStoreIndexJson(rawJson: string): StoreIndex {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new KeymapValidationError(`商店索引 JSON 解析失败：${detail}`, [
      detail,
    ]);
  }
  return validateStoreIndex(parsed);
}
