import {
  collectBindingSearchTexts,
  resolveBindingFullAction,
  resolveBindingNote,
  resolveCategoryLabel,
} from "./bindingText.js";
import { formatLayerLabel, getLayerKey } from "./modifiers.js";
import { formatMouseActionLabel, getMouseActionDef } from "./mouseActions.js";
import { getLayout } from "./layouts/index.js";
import type { ResolvedLocale } from "./i18n.js";
import type {
  KeyboardLayout,
  Keymap,
  Modifier,
  Storage,
} from "./types.js";
import { validateKeymap } from "./validation.js";

/** 全局搜索的 5 组固定目录顺序。 */
export const GLOBAL_SEARCH_GROUPS = [
  "bindings",
  "apps",
  "settings",
  "commands",
  "pages",
] as const;

export type GlobalSearchGroup = (typeof GLOBAL_SEARCH_GROUPS)[number];

export type FuzzyMatchKind =
  | "exact"
  | "prefix"
  | "substring"
  | "subsequence"
  | "pinyin"
  | "none";

export interface FuzzyTextScore {
  readonly score: number;
  readonly kind: FuzzyMatchKind;
}

export interface FuzzyTextMatch {
  readonly text: string;
  readonly score: number;
  readonly kind: FuzzyMatchKind;
}

const WHITESPACE_RE = /\s+/g;
const CJK_RE = /[\u3400-\u9fff]/;

function normalizeText(value: string): string {
  return value.toLocaleLowerCase().replace(WHITESPACE_RE, "");
}

function normalizeQuery(value: string): string {
  return normalizeText(value);
}

/** 子序列匹配的最小跨度，跨度越小得分越高。 */
function subsequenceSpan(query: string, text: string): number | null {
  let qi = 0;
  let first = -1;
  let last = -1;
  for (let ti = 0; ti < text.length && qi < query.length; ti += 1) {
    if (text[ti] === query[qi]) {
      if (first < 0) first = ti;
      last = ti;
      qi += 1;
    }
  }
  return qi === query.length ? last - first + 1 : null;
}

/**
 * 标准汉字拼音边界锚点：每个首字母取该声母开头的常用字。
 * 用 zh-Hans-CN-u-co-pinyin 排序比较目标字落在哪个锚点区间，零依赖推导首字母。
 */
const PINYIN_ANCHORS = [
  "啊", "八", "擦", "搭", "蛾", "发", "噶", "哈", "击", "喀", "垃", "妈", "拿",
  "哦", "啪", "期", "然", "撒", "塌", "挖", "西", "压", "匝",
] as const;

/** 与锚点一一对应的声母（跳过 i / u / v，不是连续字母表）。 */
const PINYIN_LETTERS = [
  "a", "b", "c", "d", "e", "f", "g", "h", "j", "k", "l", "m",
  "n", "o", "p", "q", "r", "s", "t", "w", "x", "y", "z",
] as const;

interface PinyinSupport {
  readonly compare: (a: string, b: string) => number;
  readonly anchors: readonly string[];
}

let cachedPinyinSupport: PinyinSupport | null | undefined;
/** 单字拼音首字母缓存：同一汉字在进程生命周期内仅比较一次，避免搜索热路径重复触发 ICU Collator。 */
const cachedChineseInitials = new Map<string, string | null>();

/** 运行时探测拼音排序能力；优先复用单一 Intl.Collator 实例，不支持时静默返回 null。 */
function getPinyinSupport(): PinyinSupport | null {
  if (cachedPinyinSupport !== undefined) return cachedPinyinSupport;
  try {
    let compare: (a: string, b: string) => number;
    if (typeof Intl !== "undefined" && typeof Intl.Collator === "function") {
      const collator = new Intl.Collator("zh-Hans-CN-u-co-pinyin", {
        sensitivity: "base",
      });
      compare = collator.compare.bind(collator);
    } else if (typeof String.prototype.localeCompare === "function") {
      compare = (a: string, b: string) =>
        a.localeCompare(b, "zh-Hans-CN-u-co-pinyin", { sensitivity: "base" });
    } else {
      cachedPinyinSupport = null;
      return cachedPinyinSupport;
    }
    const anchors: readonly string[] = PINYIN_ANCHORS;
    let supported = true;
    for (let i = 1; i < anchors.length; i += 1) {
      if (compare(anchors[i - 1]!, anchors[i]!) >= 0) {
        supported = false;
        break;
      }
    }
    // "中"(zhong) 应排在 "匝"(za) 之后，确认排序确实按拼音而非码点。
    if (supported && compare("中", anchors[anchors.length - 1]!) <= 0) {
      supported = false;
    }
    cachedPinyinSupport = supported ? { compare, anchors } : null;
  } catch {
    cachedPinyinSupport = null;
  }
  return cachedPinyinSupport;
}

/** 供测试与 UI 判断拼音首字母能力是否可用。 */
export function isPinyinMatchingSupported(): boolean {
  return getPinyinSupport() !== null;
}

function chineseInitial(char: string, support: PinyinSupport): string | null {
  const cached = cachedChineseInitials.get(char);
  if (cached !== undefined) {
    return cached;
  }
  let low = 0;
  let high = support.anchors.length - 1;
  let initial = -1;
  while (low <= high) {
    const mid = (low + high) >>> 1;
    if (support.compare(char, support.anchors[mid]!) >= 0) {
      initial = mid;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }
  const resolved = initial >= 0 ? PINYIN_LETTERS[initial]! : null;
  cachedChineseInitials.set(char, resolved);
  return resolved;
}

/** 将中文文本转成拼音首字母串；不支持时返回 null。 */
export function toPinyinInitials(text: string): string | null {
  const support = getPinyinSupport();
  if (!support) return null;
  let out = "";
  for (const char of normalizeText(text)) {
    if (CJK_RE.test(char)) {
      const initial = chineseInitial(char, support);
      out += initial ?? char;
    } else {
      out += char;
    }
  }
  return out;
}

function scoreForQuery(query: string, text: string): FuzzyTextScore {
  if (!query) return { score: 0, kind: "none" };
  if (text === query) return { score: 1000, kind: "exact" };
  if (text.startsWith(query)) {
    return { score: 800 - Math.min(text.length, 100) * 0.1, kind: "prefix" };
  }
  const index = text.indexOf(query);
  if (index >= 0) {
    return {
      score:
        600 -
        Math.min(index, 100) * 0.5 -
        Math.min(text.length, 100) * 0.05,
      kind: "substring",
    };
  }
  const span = subsequenceSpan(query, text);
  if (span !== null) {
    return { score: 400 - Math.min(span, 100) * 0.5, kind: "subsequence" };
  }
  return { score: 0, kind: "none" };
}

/** 单个候选的模糊得分：字面匹配优先，其次拼音首字母，最后为 0。 */
export function scoreFuzzyText(query: string, candidate: string): FuzzyTextScore {
  const normalizedQuery = normalizeQuery(query);
  if (!normalizedQuery) return { score: 0, kind: "none" };
  const normalizedCandidate = normalizeText(candidate);
  const literal = scoreForQuery(normalizedQuery, normalizedCandidate);
  if (literal.score > 0) return literal;

  // 若候选不含汉字（拼音转换结果与字面相同）或查询含汉字（无法命中拉丁拼音首字母），直接跳过。
  if (!CJK_RE.test(normalizedCandidate) || CJK_RE.test(normalizedQuery)) {
    return { score: 0, kind: "none" };
  }

  const initials = toPinyinInitials(normalizedCandidate);
  if (!initials) return { score: 0, kind: "none" };
  const pinyin = scoreForQuery(normalizedQuery, initials);
  if (pinyin.score <= 0 || pinyin.kind === "none") {
    return { score: 0, kind: "none" };
  }
  const literalKind = pinyin.kind as Exclude<FuzzyMatchKind, "none" | "pinyin">;
  const weights: Record<Exclude<FuzzyMatchKind, "none" | "pinyin">, number> = {
    exact: 360,
    prefix: 320,
    substring: 280,
    subsequence: 240,
  };
  return { score: weights[literalKind], kind: "pinyin" };
}

/**
 * 通用文本模糊匹配：忽略大小写与空白；按 精确 > 前缀 > 子串 > 子序列 排序，
 * 中文额外支持拼音首字母（运行时不支持时静默降级为字面匹配）。
 */
export function matchFuzzyText(
  query: string,
  candidates: readonly string[],
): FuzzyTextMatch[] {
  if (!normalizeQuery(query)) return [];
  const results: FuzzyTextMatch[] = [];
  for (const candidate of candidates) {
    const scored = scoreFuzzyText(query, candidate);
    if (scored.score > 0) {
      results.push({ text: candidate, score: scored.score, kind: scored.kind });
    }
  }
  return results.sort((a, b) => b.score - a.score || a.text.localeCompare(b.text));
}

export interface GlobalSearchAppEntry {
  readonly fileName: string;
  readonly appName: string;
  readonly layout: string;
  readonly bindingCount: number;
  readonly keymap: Keymap;
}

export interface GlobalSearchBindingResult {
  readonly type: "bindings";
  readonly id: string;
  readonly appFile: string;
  readonly appName: string;
  readonly mods: readonly Modifier[];
  readonly layerKey: string;
  readonly layerLabel: string;
  readonly code: string;
  readonly keyLabel: string;
  readonly action: string;
  readonly category: string;
  readonly note: string;
  readonly score: number;
}

export interface GlobalSearchAppResult {
  readonly type: "apps";
  readonly id: string;
  readonly fileName: string;
  readonly appName: string;
  readonly layout: string;
  readonly bindingCount: number;
  readonly score: number;
}

export interface GlobalSearchTextItem {
  readonly id: string;
  readonly group: "settings" | "commands" | "pages";
  readonly title: string;
  readonly titleEn?: string;
  readonly description?: string;
  readonly descriptionEn?: string;
  readonly keywords?: readonly string[];
}

export interface GlobalSearchTextResult {
  readonly type: "settings" | "commands" | "pages";
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly score: number;
  readonly item: GlobalSearchTextItem;
}

export type GlobalSearchResult =
  | GlobalSearchBindingResult
  | GlobalSearchAppResult
  | GlobalSearchTextResult;

function toEntry(fileName: string, keymap: Keymap): GlobalSearchAppEntry {
  return {
    fileName,
    appName: keymap.app || fileName,
    layout: keymap.layout,
    bindingCount: keymap.bindings.length,
    keymap,
  };
}

/**
 * 全局搜索索引：通过 Storage 注入，按需惰性构建；文件损坏只跳过并计数，绝不中断构建。
 */
export class GlobalSearchIndex {
  private readonly storage: Storage;
  private entries = new Map<string, GlobalSearchAppEntry>();
  private corrupted = new Set<string>();
  private built = false;
  private building: Promise<void> | null = null;
  private generation = 0;

  constructor(storage: Storage) {
    this.storage = storage;
  }

  get isBuilt(): boolean {
    return this.built;
  }

  get corruptedCount(): number {
    return this.corrupted.size;
  }

  get apps(): readonly GlobalSearchAppEntry[] {
    return Array.from(this.entries.values());
  }

  /** 并发调用共享同一个 in-flight Promise；数据目录切换后由 invalidate 重新构建。 */
  async ensureBuilt(): Promise<void> {
    if (this.built) return;
    if (this.building) return this.building;

    const generation = ++this.generation;
    const task = (async () => {
      const files = await this.storage.list();
      const next = new Map<string, GlobalSearchAppEntry>();
      const nextCorrupted = new Set<string>();
      await Promise.all(
        files.map(async (fileName) => {
          try {
            const raw = await this.storage.load(fileName);
            next.set(fileName, toEntry(fileName, validateKeymap(raw)));
          } catch {
            nextCorrupted.add(fileName);
          }
        }),
      );
      if (generation === this.generation) {
        this.entries = next;
        this.corrupted = nextCorrupted;
        this.built = true;
      }
    })();

    this.building = task;
    try {
      await task;
    } finally {
      if (this.building === task) this.building = null;
    }
  }

  upsertApp(fileName: string, keymap: Keymap): void {
    if (!this.built) return;
    this.entries.set(fileName, toEntry(fileName, keymap));
    this.corrupted.delete(fileName);
  }

  removeApp(fileName: string): void {
    if (!this.built) return;
    this.entries.delete(fileName);
    this.corrupted.delete(fileName);
  }

  renameApp(oldName: string, newName: string, keymap?: Keymap): void {
    if (!this.built) return;
    const existing = this.entries.get(oldName);
    const source = keymap ?? existing?.keymap;
    if (!source) {
      this.corrupted.delete(newName);
      return;
    }
    this.entries.delete(oldName);
    this.corrupted.delete(oldName);
    this.entries.set(newName, toEntry(newName, source));
    this.corrupted.delete(newName);
  }

  markCorrupted(fileName: string): void {
    this.entries.delete(fileName);
    this.corrupted.add(fileName);
  }

  invalidate(): void {
    this.generation += 1;
    this.built = false;
    this.building = null;
    this.entries.clear();
    this.corrupted.clear();
  }
}

function resolveKeyLabel(
  layoutId: string,
  code: string,
  layoutsById?: Readonly<Record<string, KeyboardLayout>>,
  locale: ResolvedLocale = "zh",
): string {
  const mouseDef = getMouseActionDef(code);
  if (mouseDef) return formatMouseActionLabel(code, locale);
  const layout = layoutsById?.[layoutId] ?? getLayout(layoutId);
  return layout?.keys.find((key) => key.code === code)?.label ?? code;
}

const FIELD_WEIGHTS = {
  action: 1,
  category: 0.92,
  keyLabel: 0.88,
  code: 0.84,
  note: 0.76,
  appName: 0.68,
  layerLabel: 0.56,
} as const;

/** 查询全部软件的快捷键绑定，结果含软件 / 层 / 按键 / 操作名。 */
export async function searchGlobalBindings(
  index: GlobalSearchIndex,
  query: string,
  layoutsById?: Readonly<Record<string, KeyboardLayout>>,
  locale: ResolvedLocale = "zh",
): Promise<GlobalSearchBindingResult[]> {
  if (!normalizeQuery(query)) return [];
  await index.ensureBuilt();
  const results: GlobalSearchBindingResult[] = [];

  for (const entry of index.apps) {
    const { keymap } = entry;
    const counts = new Map<string, number>();
    for (const binding of keymap.bindings) {
      const mods = [...binding.mods] as Modifier[];
      const layerKey = getLayerKey(mods);
      const layerLabel = formatLayerLabel(mods, locale);
      const keyLabel = resolveKeyLabel(keymap.layout, binding.code, layoutsById, locale);
      const mouseDef = getMouseActionDef(binding.code);
      const searchTexts = collectBindingSearchTexts(
        binding,
        keymap.categoryLabels,
      );
      const fields: Array<[keyof typeof FIELD_WEIGHTS, string]> = [
        ...searchTexts.actions.map(
          (val): [keyof typeof FIELD_WEIGHTS, string] => ["action", val],
        ),
        ...searchTexts.categories.map(
          (val): [keyof typeof FIELD_WEIGHTS, string] => ["category", val],
        ),
        ["keyLabel", keyLabel],
        ...(mouseDef
          ? mouseDef.searchAliases.map(
              (alias): [keyof typeof FIELD_WEIGHTS, string] => ["keyLabel", alias],
            )
          : []),
        ["code", binding.code],
        ...searchTexts.notes.map(
          (val): [keyof typeof FIELD_WEIGHTS, string] => ["note", val],
        ),
        ["appName", entry.appName],
        ["layerLabel", layerLabel],
      ];
      let score = 0;
      for (const [field, value] of fields) {
        if (!value) continue;
        score = Math.max(score, scoreFuzzyText(query, value).score * FIELD_WEIGHTS[field]);
      }
      if (score <= 0) continue;
      const seq = (counts.get(layerKey) ?? 0) + 1;
      counts.set(layerKey, seq);
      results.push({
        type: "bindings",
        id: `${entry.fileName}::${layerKey}::${binding.code}::${seq - 1}`,
        appFile: entry.fileName,
        appName: entry.appName,
        mods,
        layerKey,
        layerLabel,
        code: binding.code,
        keyLabel,
        action: resolveBindingFullAction(binding, locale),
        category: resolveCategoryLabel(
          binding.category,
          locale,
          keymap.categoryLabels,
        ),
        note: resolveBindingNote(binding, locale, keymap),
        score,
      });
    }
  }
  return results.sort((a, b) => b.score - a.score || a.appFile.localeCompare(b.appFile));
}

/** 查询软件档案名。 */
export async function searchGlobalApps(
  index: GlobalSearchIndex,
  query: string,
): Promise<GlobalSearchAppResult[]> {
  if (!normalizeQuery(query)) return [];
  await index.ensureBuilt();
  const results: GlobalSearchAppResult[] = [];
  for (const entry of index.apps) {
    const nameScore = scoreFuzzyText(query, entry.appName).score;
    const fileScore = scoreFuzzyText(query, entry.fileName).score;
    const score = Math.max(nameScore, fileScore * 0.9);
    if (score <= 0) continue;
    results.push({
      type: "apps",
      id: `app::${entry.fileName}`,
      fileName: entry.fileName,
      appName: entry.appName,
      layout: entry.layout,
      bindingCount: entry.bindingCount,
      score,
    });
  }
  return results.sort((a, b) => b.score - a.score || a.appName.localeCompare(b.appName));
}

/** 查询设置项 / 命令 / 页面文本项，复用同一套模糊打分。 */
export function searchGlobalTextItems<T extends GlobalSearchTextItem>(
  query: string,
  items: readonly T[],
  locale: ResolvedLocale = "zh",
): GlobalSearchTextResult[] {
  if (!normalizeQuery(query)) return [];
  const results: GlobalSearchTextResult[] = [];
  for (const item of items) {
    const titles = [item.title, item.titleEn ?? ""];
    const descriptions = [item.description ?? "", item.descriptionEn ?? ""];
    const keywords = item.keywords ?? [];
    let score = 0;
    for (const title of titles) {
      score = Math.max(score, scoreFuzzyText(query, title).score);
    }
    for (const keyword of keywords) {
      score = Math.max(score, scoreFuzzyText(query, keyword).score * 0.8);
    }
    for (const description of descriptions) {
      score = Math.max(score, scoreFuzzyText(query, description).score * 0.6);
    }
    if (score <= 0) continue;
    results.push({
      type: item.group,
      id: item.id,
      title: locale === "en" ? item.titleEn ?? item.title : item.title,
      description:
        locale === "en" ? item.descriptionEn ?? item.description ?? "" : item.description ?? "",
      score,
      item,
    });
  }
  return results.sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
}

/** 构造一个仅用于搜索的临时 Keymap 条目（测试与外部索引复用）。 */
export function createSearchBindingEntry(
  fileName: string,
  keymap: Keymap,
): GlobalSearchAppEntry {
  return toEntry(fileName, validateKeymap(keymap));
}
