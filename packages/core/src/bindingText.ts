import type { ResolvedLocale } from "./i18n.js";
import type {
  Binding,
  BindingI18n,
  BindingLocaleText,
  CategoryLabelsMap,
  Keymap,
  Modifier,
} from "./types.js";
import { normalizeModifiers } from "./modifiers.js";

export const SUPPORTED_LOCALES: readonly ResolvedLocale[] = ["zh", "en"];

export const MAX_ZH_SHORT_CHARS = 4;
export const MAX_EN_SHORT_WORDS = 2;

/**
 * 常见标准分类的内置双语词典（作为 Keymap.categoryLabels 未声明时的二级兜底）。
 */
export const BUILTIN_CATEGORY_LABELS: Readonly<
  Record<string, Readonly<Record<ResolvedLocale, string>>>
> = {
  文件: { zh: "文件", en: "File" },
  编辑: { zh: "编辑", en: "Edit" },
  视图: { zh: "视图", en: "View" },
  导航: { zh: "导航", en: "Navigation" },
  搜索: { zh: "搜索", en: "Search" },
  调试: { zh: "调试", en: "Debug" },
  重构: { zh: "重构", en: "Refactor" },
  终端: { zh: "终端", en: "Terminal" },
  标签页: { zh: "标签页", en: "Tabs" },
  工具: { zh: "工具", en: "Tools" },
  选区: { zh: "选区", en: "Selection" },
  选择: { zh: "选择", en: "Selection" },
  图层: { zh: "图层", en: "Layers" },
  调色: { zh: "调色", en: "Color" },
  变换: { zh: "变换", en: "Transform" },
  建模: { zh: "建模", en: "Modeling" },
  物体: { zh: "物体", en: "Object" },
  动画: { zh: "动画", en: "Animation" },
  播放: { zh: "播放", en: "Playback" },
  标记: { zh: "标记", en: "Markers" },
  时间轴: { zh: "时间轴", en: "Timeline" },
  剪辑: { zh: "剪辑", en: "Editing" },
  效果: { zh: "效果", en: "Effects" },
  项目面板: { zh: "项目面板", en: "Project" },
  通用: { zh: "通用", en: "General" },
  窗口: { zh: "窗口", en: "Window" },
  File: { zh: "文件", en: "File" },
  Edit: { zh: "编辑", en: "Edit" },
  View: { zh: "视图", en: "View" },
  Navigation: { zh: "导航", en: "Navigation" },
  Search: { zh: "搜索", en: "Search" },
  Debug: { zh: "调试", en: "Debug" },
  Refactor: { zh: "重构", en: "Refactor" },
  Terminal: { zh: "终端", en: "Terminal" },
  Tabs: { zh: "标签页", en: "Tabs" },
  Tools: { zh: "工具", en: "Tools" },
  Selection: { zh: "选择", en: "Selection" },
  Layers: { zh: "图层", en: "Layers" },
  Color: { zh: "调色", en: "Color" },
  Transform: { zh: "变换", en: "Transform" },
  Modeling: { zh: "建模", en: "Modeling" },
  Object: { zh: "物体", en: "Object" },
  Animation: { zh: "动画", en: "Animation" },
  Playback: { zh: "播放", en: "Playback" },
  Markers: { zh: "标记", en: "Markers" },
  Timeline: { zh: "时间轴", en: "Timeline" },
  Editing: { zh: "剪辑", en: "Editing" },
  Effects: { zh: "效果", en: "Effects" },
  Project: { zh: "项目面板", en: "Project" },
};

const PUNCTUATION_RE = /[\p{P}\p{S}]/u;

function nonEmpty(value: string | undefined): string | undefined {
  if (typeof value !== "string") return undefined;
  return value.trim().length > 0 ? value : undefined;
}

export function getOtherLocale(locale: ResolvedLocale): ResolvedLocale {
  return locale === "zh" ? "en" : "zh";
}

/**
 * 确定绑定基础字段（binding.action / binding.note）的语种。
 * 不依赖脆弱的字符猜测：
 * 1. 若 Keymap 显式声明 defaultLocale，直接采用；
 * 2. 若 binding.i18n 仅有一个语种的 action（或 note）与基础字段严格一致，确定为该语种；
 * 3. 否则返回 null（语种不明），编辑时必须保留基础字段原值。
 */
export function resolveBaseFieldLocale(
  keymap: Pick<Keymap, "defaultLocale"> | undefined,
  binding: Pick<Binding, "action" | "note" | "i18n">,
): ResolvedLocale | null {
  if (keymap?.defaultLocale === "zh" || keymap?.defaultLocale === "en") {
    return keymap.defaultLocale;
  }

  const baseAction = binding.action.trim();
  if (baseAction.length > 0 && binding.i18n) {
    const zhMatches = binding.i18n.zh?.action?.trim() === baseAction;
    const enMatches = binding.i18n.en?.action?.trim() === baseAction;
    if (zhMatches && !enMatches) return "zh";
    if (enMatches && !zhMatches) return "en";
  }

  const baseNote = binding.note.trim();
  if (baseNote.length > 0 && binding.i18n) {
    const zhNoteMatches = binding.i18n.zh?.note?.trim() === baseNote;
    const enNoteMatches = binding.i18n.en?.note?.trim() === baseNote;
    if (zhNoteMatches && !enNoteMatches) return "zh";
    if (enNoteMatches && !zhNoteMatches) return "en";
  }

  return null;
}

/**
 * 解析当前语言下的完整操作名：
 * 兜底顺序：i18n[locale].action → 基础 binding.action
 */
export function resolveBindingFullAction(
  binding: Pick<Binding, "action" | "i18n">,
  locale: ResolvedLocale,
): string {
  return nonEmpty(binding.i18n?.[locale]?.action) ?? binding.action;
}

/**
 * 解析当前语言下的显式简化描述（无则返回 undefined）。
 */
export function resolveBindingShortAction(
  binding: Pick<Binding, "i18n">,
  locale: ResolvedLocale,
): string | undefined {
  return nonEmpty(binding.i18n?.[locale]?.short);
}

/**
 * 解析当前语言下应展示的操作名：
 * - shortMode = true：i18n[locale].short → i18n[locale].action → 基础 binding.action
 * - shortMode = false：i18n[locale].action → 基础 binding.action
 */
export function resolveBindingDisplayAction(
  binding: Pick<Binding, "action" | "i18n">,
  locale: ResolvedLocale,
  shortMode: boolean = true,
): string {
  if (shortMode) {
    return (
      nonEmpty(binding.i18n?.[locale]?.short) ??
      nonEmpty(binding.i18n?.[locale]?.action) ??
      binding.action
    );
  }
  return nonEmpty(binding.i18n?.[locale]?.action) ?? binding.action;
}

/**
 * 逐字段解析当前语言下的说明（note）：
 * - 若 i18n[locale].note 显式存在（包括显式留空 ""），直接返回该值；
 * - 若该字段缺失（undefined），当基础字段为同语言或语言不明（null）时，回退显示基础 binding.note；
 * - 仅当能确定基础字段属于另一语言时，不将另一语言的说明漏到当前语言界面。
 */
export function resolveBindingNote(
  binding: Pick<Binding, "action" | "note" | "i18n">,
  locale: ResolvedLocale,
  keymap?: Pick<Keymap, "defaultLocale">,
): string {
  const localeEntry = binding.i18n?.[locale];
  if (localeEntry && typeof localeEntry.note === "string") {
    return localeEntry.note;
  }
  const baseLocale = resolveBaseFieldLocale(keymap, binding);
  if (baseLocale === null || baseLocale === locale) {
    return binding.note;
  }
  return "";
}

/**
 * 解析分类在当前语言下的显示名：
 * keymap.categoryLabels[category][locale] → 内置标准分类双语词典 → 分类原值
 */
export function resolveCategoryLabel(
  category: string,
  locale: ResolvedLocale,
  categoryLabels?: Readonly<CategoryLabelsMap>,
): string {
  const key = category.trim();
  if (!key) return "";
  const custom = categoryLabels?.[key]?.[locale]?.trim();
  if (custom) return custom;
  const builtin = BUILTIN_CATEGORY_LABELS[key]?.[locale];
  if (builtin) return builtin;
  return key;
}

/**
 * 收集一条绑定在两种语言下所有可搜索的文本字段（含 action、short、note、category 双语名）。
 */
export function collectBindingSearchTexts(
  binding: Binding,
  categoryLabels?: Readonly<CategoryLabelsMap>,
): {
  readonly actions: readonly string[];
  readonly notes: readonly string[];
  readonly categories: readonly string[];
} {
  const actions = new Set<string>();
  const notes = new Set<string>();
  const categories = new Set<string>();

  if (binding.action.trim()) actions.add(binding.action);
  if (binding.note.trim()) notes.add(binding.note);
  if (binding.category.trim()) {
    categories.add(binding.category);
    for (const loc of SUPPORTED_LOCALES) {
      const label = resolveCategoryLabel(binding.category, loc, categoryLabels);
      if (label) categories.add(label);
    }
  }

  for (const loc of SUPPORTED_LOCALES) {
    const entry = binding.i18n?.[loc];
    if (!entry) continue;
    if (entry.action?.trim()) actions.add(entry.action);
    if (entry.short?.trim()) actions.add(entry.short);
    if (entry.note?.trim()) notes.add(entry.note);
  }

  return {
    actions: Array.from(actions),
    notes: Array.from(notes),
    categories: Array.from(categories),
  };
}

export interface ShortLabelValidation {
  readonly ok: boolean;
  readonly count: number;
  readonly limit: number;
  readonly hasPunctuation: boolean;
  readonly warning?: string;
}

export function countChineseShortChars(text: string): number {
  return Array.from(text.trim()).length;
}

export function countEnglishShortWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).filter(Boolean).length;
}

/**
 * 检查简化描述长度并生成温和提示（绝不静默截断用户输入）。
 */
export function validateShortLabelInput(
  text: string,
  locale: ResolvedLocale,
): ShortLabelValidation {
  const trimmed = text.trim();
  if (!trimmed) {
    return {
      ok: true,
      count: 0,
      limit: locale === "zh" ? MAX_ZH_SHORT_CHARS : MAX_EN_SHORT_WORDS,
      hasPunctuation: false,
    };
  }

  if (locale === "zh") {
    const count = countChineseShortChars(trimmed);
    const hasPunctuation = PUNCTUATION_RE.test(trimmed);
    const tooLong = count > MAX_ZH_SHORT_CHARS;
    if (tooLong && hasPunctuation) {
      return {
        ok: false,
        count,
        limit: MAX_ZH_SHORT_CHARS,
        hasPunctuation,
        warning: `已输入 ${count} 字且含标点，建议不超过 ${MAX_ZH_SHORT_CHARS} 个字并尽量不带标点`,
      };
    }
    if (tooLong) {
      return {
        ok: false,
        count,
        limit: MAX_ZH_SHORT_CHARS,
        hasPunctuation,
        warning: `已输入 ${count} 字，键帽中文建议最多 ${MAX_ZH_SHORT_CHARS} 个字`,
      };
    }
    if (hasPunctuation) {
      return {
        ok: false,
        count,
        limit: MAX_ZH_SHORT_CHARS,
        hasPunctuation,
        warning: "中文简化描述建议尽量不带标点，写成通顺短语",
      };
    }
    return { ok: true, count, limit: MAX_ZH_SHORT_CHARS, hasPunctuation: false };
  }

  const count = countEnglishShortWords(trimmed);
  if (count > MAX_EN_SHORT_WORDS) {
    return {
      ok: false,
      count,
      limit: MAX_EN_SHORT_WORDS,
      hasPunctuation: false,
      warning: `${count} words entered; keep short labels to at most ${MAX_EN_SHORT_WORDS} words`,
    };
  }
  return { ok: true, count, limit: MAX_EN_SHORT_WORDS, hasPunctuation: false };
}

export function cleanBindingI18n(
  i18n: BindingI18n | undefined,
): BindingI18n | undefined {
  if (!i18n) return undefined;
  const cleaned: BindingI18n = {};
  const knownLocaleKeys = new Set(["action", "short", "note"]);
  for (const loc of SUPPORTED_LOCALES) {
    const raw = i18n[loc];
    if (!raw) continue;
    const entry: BindingLocaleText = {};
    if (typeof raw.action === "string" && raw.action.length > 0) {
      entry.action = raw.action;
    }
    if (typeof raw.short === "string" && raw.short.trim().length > 0) {
      entry.short = raw.short;
    }
    // 保留显式 note: ""，仅在 undefined 时省略
    if (typeof raw.note === "string") {
      entry.note = raw.note;
    }
    const rawRecord = raw as unknown as Record<string, unknown>;
    const entryRecord = entry as unknown as Record<string, unknown>;
    for (const [k, v] of Object.entries(rawRecord)) {
      if (
        knownLocaleKeys.has(k) ||
        k === "__proto__" ||
        k === "constructor" ||
        k === "prototype" ||
        v === undefined
      ) {
        continue;
      }
      entryRecord[k] = v;
    }
    if (Object.keys(entryRecord).length > 0) {
      cleaned[loc] = entry;
    }
  }
  const record = i18n as Record<string, unknown>;
  const extraLocales: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(record)) {
    if (
      k === "zh" ||
      k === "en" ||
      k === "__proto__" ||
      k === "constructor" ||
      k === "prototype" ||
      v === undefined
    ) {
      continue;
    }
    extraLocales[k] = v;
  }
  const hasSupported = Boolean(cleaned.zh || cleaned.en);
  const hasExtra = Object.keys(extraLocales).length > 0;
  if (!hasSupported && !hasExtra) return undefined;
  return {
    ...cleaned,
    ...(hasExtra ? (extraLocales as unknown as BindingI18n) : {}),
  };
}

export interface BindingLocaleFieldPatch {
  /** 要更新的目标语言（默认即当前界面语言，或“其他语言”折叠区中的另一语言） */
  readonly locale: ResolvedLocale;
  readonly action?: string;
  readonly note?: string;
  readonly short?: string;
  readonly category?: string;
}

/**
 * 安全地按语言编辑一条绑定，严格执行基础字段保护：
 * 1. 只修改目标语言 i18n[locale] 中本次实际变更的字段（如仅编辑 short 时绝不触碰 note）；
 * 2. 若基础 action/note 非空，仅当能确定基础字段属于当前编辑语言时才同步更新基础字段；
 *    无法确定（或属于另一语言）时严格保留基础字段原值；
 * 3. 新建绑定（existing === undefined）时，将当前编辑语言的 action/note 写入基础字段与 i18n[locale]。
 */
export function applyBindingLocalePatch(
  keymap: Pick<Keymap, "defaultLocale"> | undefined,
  existing: Binding | undefined,
  mods: readonly Modifier[],
  code: string,
  patch: BindingLocaleFieldPatch,
): Binding {
  const { locale } = patch;
  const normalizedMods = normalizeModifiers(mods);

  if (!existing) {
    const nextAction = patch.action ?? "";
    const nextNote = patch.note ?? "";
    const nextCategory = patch.category ?? "";
    const entry: BindingLocaleText = {};
    if (patch.action !== undefined && patch.action.length > 0) {
      entry.action = patch.action;
    }
    if (patch.short !== undefined && patch.short.trim().length > 0) {
      entry.short = patch.short;
    }
    if (patch.note !== undefined && patch.note.length > 0) {
      entry.note = patch.note;
    }
    const i18n = cleanBindingI18n({ [locale]: entry });
    return {
      mods: normalizedMods,
      code,
      action: nextAction,
      note: nextNote,
      category: nextCategory,
      ...(i18n ? { i18n } : {}),
    };
  }

  const baseLocale = resolveBaseFieldLocale(keymap, existing);
  const canUpdateBaseAction =
    existing.action.trim().length === 0 || baseLocale === locale;
  const canUpdateBaseNote =
    (existing.action.trim().length === 0 && existing.note.trim().length === 0) ||
    baseLocale === locale;

  const prevLocaleEntry = existing.i18n?.[locale] ?? {};
  const nextLocaleEntry: BindingLocaleText = { ...prevLocaleEntry };

  let nextBaseAction = existing.action;
  if (patch.action !== undefined) {
    if (patch.action.length > 0) {
      nextLocaleEntry.action = patch.action;
    } else {
      delete nextLocaleEntry.action;
    }
    if (canUpdateBaseAction) {
      nextBaseAction = patch.action;
    }
  }

  if (patch.short !== undefined) {
    if (patch.short.trim().length > 0) {
      nextLocaleEntry.short = patch.short;
    } else {
      delete nextLocaleEntry.short;
    }
  }

  let nextBaseNote = existing.note;
  if (patch.note !== undefined) {
    // 显式写入 string（含 ""），保证用户在当前语言下主动清空说明生效
    nextLocaleEntry.note = patch.note;
    if (canUpdateBaseNote) {
      nextBaseNote = patch.note;
    }
  }

  const nextI18n = cleanBindingI18n({
    ...(existing.i18n ?? {}),
    [locale]: nextLocaleEntry,
  });

  const nextCategory =
    patch.category !== undefined ? patch.category : existing.category;

  const existingRecord = existing as unknown as Record<string, unknown>;
  const knownKeys = new Set([
    "mods",
    "code",
    "action",
    "note",
    "category",
    "i18n",
  ]);
  const extraFields: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(existingRecord)) {
    if (
      knownKeys.has(k) ||
      k === "__proto__" ||
      k === "constructor" ||
      k === "prototype" ||
      v === undefined
    ) {
      continue;
    }
    extraFields[k] = v;
  }

  return {
    ...(Object.keys(extraFields).length > 0 ? extraFields : {}),
    mods: normalizedMods,
    code,
    action: nextBaseAction,
    note: nextBaseNote,
    category: nextCategory,
    ...(nextI18n ? { i18n: nextI18n } : {}),
  } as Binding;
}

const CJK_CHAR_RE = /[\u2e80-\u9fff\u3040-\u30ff\uac00-\ud7af]/u;

function containsCjk(text: string): boolean {
  return CJK_CHAR_RE.test(text);
}

function isCjkChar(ch: string): boolean {
  return CJK_CHAR_RE.test(ch);
}

function countChars(text: string): number {
  return Array.from(text).length;
}

/** 连接/分隔类标点：仅这些标点作为断行分隔符，绝不删除 + - % # & * 等功能符号与数字字母。 */
const SHORT_LABEL_SEPARATOR_RE = /[/\\|·、，,:：]+/u;

export interface ShortLabelLines {
  readonly lines: readonly string[];
  readonly twoLine: boolean;
}

/**
 * 简化描述智能断行：
 * - 仅按连接/分隔类标点切分（`/ \ | · 、 ， , : ：`），功能符号（+ - % # & * 等）与数字字母原样保留；
 * - 切分出 >= 2 段时：拼接总长 <= 2 字返回单行；否则首段 + 其余段合并为双行
 *   （CJK 双段且两段都 <= 2 字时保留两段；CJK 双段不均衡或 3+ 段且拼接 <= 4 字时合并为单行）；
 * - 无分隔标点：CJK <= 2 字单行、>= 3 字前 2 字 + 剩余；拉丁按空白拆词双行。
 */
export function formatShortLabelLines(shortText: string): ShortLabelLines {
  const trimmed = shortText.trim();
  if (!trimmed) {
    return { lines: [], twoLine: false };
  }

  const segments = trimmed
    .split(SHORT_LABEL_SEPARATOR_RE)
    .filter((s) => s.length > 0);

  if (segments.length >= 2) {
    const joined = segments.join("");
    const n = countChars(joined);
    if (n <= 2) {
      return { lines: [joined], twoLine: false };
    }
    const allCjk = Array.from(joined).every(isCjkChar);
    if (segments.length === 2 && allCjk) {
      const a = countChars(segments[0]!);
      const b = countChars(segments[1]!);
      if (a <= 2 && b <= 2) {
        return { lines: [segments[0]!, segments[1]!], twoLine: true };
      }
      return { lines: [joined], twoLine: false };
    }
    if (segments.length === 2) {
      return { lines: [segments[0]!, segments[1]!], twoLine: true };
    }
    if (allCjk && n <= 4) {
      return { lines: [joined], twoLine: false };
    }
    return {
      lines: [segments[0]!, segments.slice(1).join("")],
      twoLine: true,
    };
  }

  if (containsCjk(trimmed)) {
    const chars = Array.from(trimmed);
    if (chars.length <= 2) {
      return { lines: [trimmed], twoLine: false };
    }
    return {
      lines: [chars.slice(0, 2).join(""), chars.slice(2).join("")],
      twoLine: true,
    };
  }

  const words = trimmed.split(/\s+/).filter((w) => w.length > 0);
  if (words.length >= 2) {
    return {
      lines: [words[0]!, words.slice(1).join(" ")],
      twoLine: true,
    };
  }
  return { lines: [trimmed], twoLine: false };
}

export interface KeycapActionLinesResult {
  readonly text: string;
  readonly lines: readonly string[];
  readonly twoLine: boolean;
  readonly fromShort: boolean;
}

/**
 * 解析键帽上操作描述的行排布：
 * - 有 i18n[locale].short：走简化描述智能断行，fromShort = true；
 * - 否则取完整操作名（不删任何符号）：CJK 3–4 字按 2+2 双行、1–2 字单行、
 *   超过 4 字交由网格框自动换行（单行原样）；拉丁/混合不拆词，单行原样。
 */
export function resolveKeycapActionLines(
  binding: Pick<Binding, "action" | "i18n">,
  locale: ResolvedLocale,
): KeycapActionLinesResult {
  const short = nonEmpty(binding.i18n?.[locale]?.short);
  if (short) {
    const layout = formatShortLabelLines(short);
    return {
      text: short,
      lines: layout.lines,
      twoLine: layout.twoLine,
      fromShort: true,
    };
  }

  const full = resolveBindingFullAction(binding, locale).trim();
  if (!full) {
    return { text: "", lines: [], twoLine: false, fromShort: false };
  }

  if (containsCjk(full)) {
    const chars = Array.from(full);
    if (chars.length <= 2) {
      return { text: full, lines: [full], twoLine: false, fromShort: false };
    }
    if (chars.length <= 4) {
      return {
        text: full,
        lines: [chars.slice(0, 2).join(""), chars.slice(2).join("")],
        twoLine: true,
        fromShort: false,
      };
    }
    return { text: full, lines: [full], twoLine: false, fromShort: false };
  }

  return { text: full, lines: [full], twoLine: false, fromShort: false };
}
