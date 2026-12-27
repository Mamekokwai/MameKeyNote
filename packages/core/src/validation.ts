import {
  cleanBindingI18n,
  SUPPORTED_LOCALES,
} from "./bindingText.js";
import type { ResolvedLocale } from "./i18n.js";
import {
  getBindingId,
  isStandardModifier,
  isValidCustomModifierCode,
  isValidHexColor,
  normalizeHexColor,
  normalizeModifiers,
} from "./modifiers.js";
import {
  KeymapValidationError,
  type Binding,
  type BindingI18n,
  type BindingLocaleText,
  type CategoryLabelsMap,
  type CategoryLocaleLabels,
  type Keymap,
  type Modifier,
} from "./types.js";

const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const KNOWN_KEYMAP_KEYS = new Set(["version", "app", "layout", "defaultLocale", "customModifiers", "categoryColors", "categoryLabels", "matchProcesses", "bindings"]);
const KNOWN_BINDING_KEYS = new Set(["mods", "code", "action", "note", "category", "i18n"]);
const KNOWN_I18N_LOCALE_KEYS = new Set(["action", "note", "short"]);

function isSafeKey(key: string): boolean {
  return !FORBIDDEN_KEYS.has(key);
}

const MAX_UNKNOWN_CLONE_DEPTH = 64;

function cloneUnknownValue(value: unknown, depth = 0): unknown {
  if (depth > MAX_UNKNOWN_CLONE_DEPTH) {
    throw new KeymapValidationError(
      `文件嵌套层级过深（超过 ${MAX_UNKNOWN_CLONE_DEPTH} 层），已拒绝加载`,
      [`文件嵌套层级过深（超过 ${MAX_UNKNOWN_CLONE_DEPTH} 层），已拒绝加载`],
    );
  }
  if (Array.isArray(value)) return value.map((item) => cloneUnknownValue(item, depth + 1));
  if (isRecord(value)) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      if (!isSafeKey(k) || v === undefined) continue;
      Object.defineProperty(out, k, { value: cloneUnknownValue(v, depth + 1), enumerable: true, writable: true, configurable: true });
    }
    return out;
  }
  return value;
}

function extractUnknownFields(record: Record<string, unknown>, knownKeys: ReadonlySet<string>): Record<string, unknown> | undefined {
  const extra: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(record)) {
    if (knownKeys.has(k) || !isSafeKey(k) || v === undefined) continue;
    Object.defineProperty(extra, k, { value: cloneUnknownValue(v), enumerable: true, writable: true, configurable: true });
  }
  return Object.keys(extra).length > 0 ? extra : undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * 校验并规范化未知对象为合法 Keymap。
 * 若结构损坏、字段缺失或存在重复的 mods + code，抛出 KeymapValidationError。
 */
export function validateKeymap(input: unknown): Keymap {
  if (!isRecord(input)) {
    throw new KeymapValidationError("快捷键文件格式损坏：根节点必须是 JSON 对象", [
      "root must be an object",
    ]);
  }

  const issues: string[] = [];

  if (input["version"] !== 1) {
    issues.push("version 必须为 1");
  }

  const app = input["app"];
  if (typeof app !== "string" || app.trim().length === 0) {
    issues.push("app 必须为非空字符串");
  }

  const layout = input["layout"];
  if (typeof layout !== "string" || layout.trim().length === 0) {
    issues.push("layout 必须为非空字符串");
  }

  // 可选：defaultLocale（显式声明基础字段语种）
  let defaultLocale: ResolvedLocale | undefined;
  if ("defaultLocale" in input && input["defaultLocale"] !== undefined) {
    const rawLocale = input["defaultLocale"];
    if (rawLocale !== "zh" && rawLocale !== "en") {
      issues.push(`defaultLocale 必须为 "zh" 或 "en"：${String(rawLocale)}`);
    } else {
      defaultLocale = rawLocale;
    }
  }

  // 可选：customModifiers（声明自定义修饰键 KeyboardEvent.code，如 ["Space"]）
  const customModifiers: string[] = [];
  const customModSet = new Set<string>();
  if ("customModifiers" in input && input["customModifiers"] !== undefined) {
    const rawCustom = input["customModifiers"];
    if (!Array.isArray(rawCustom)) {
      issues.push("customModifiers 必须为字符串数组");
    } else {
      rawCustom.forEach((item, idx) => {
        if (!isValidCustomModifierCode(item)) {
          issues.push(
            `customModifiers[${idx}] 不是合法的自定义修饰键代码：${String(item)}`,
          );
        } else if (!customModSet.has(item)) {
          customModSet.add(item);
          customModifiers.push(item);
        }
      });
    }
  }

  // 可选：categoryColors（分类自定义颜色，值须为 #rrggbb）
  let categoryColors: Record<string, string> | undefined;
  if ("categoryColors" in input && input["categoryColors"] !== undefined) {
    const rawColors = input["categoryColors"];
    if (!isRecord(rawColors)) {
      issues.push("categoryColors 必须为对象");
    } else {
      const normalizedColors: Record<string, string> = {};
      for (const [catKey, colorVal] of Object.entries(rawColors)) {
        const trimmedCat = catKey.trim();
        if (!trimmedCat || !isSafeKey(trimmedCat)) continue;
        if (!isValidHexColor(colorVal)) {
          issues.push(
            `categoryColors["${trimmedCat}"] 必须为 6 位十六进制颜色（如 #2f5fa7）：${String(colorVal)}`,
          );
        } else {
          Object.defineProperty(normalizedColors, trimmedCat, {
            value: normalizeHexColor(colorVal),
            enumerable: true,
            writable: true,
            configurable: true,
          });
        }
      }
      if (Object.keys(normalizedColors).length > 0) {
        categoryColors = normalizedColors;
      }
    }
  }

  // 可选：categoryLabels（分类多语言显示名映射）
  let categoryLabels: CategoryLabelsMap | undefined;
  if ("categoryLabels" in input && input["categoryLabels"] !== undefined) {
    const rawLabels = input["categoryLabels"];
    if (!isRecord(rawLabels)) {
      issues.push("categoryLabels 必须为对象");
    } else {
      const normalizedLabels: CategoryLabelsMap = {};
      for (const [catKey, locObj] of Object.entries(rawLabels)) {
        const trimmedCat = catKey.trim();
        if (!trimmedCat || !isSafeKey(trimmedCat)) continue;
        if (!isRecord(locObj)) {
          issues.push(`categoryLabels["${trimmedCat}"] 必须为语言映射对象`);
          continue;
        }
        const entry: Partial<Record<ResolvedLocale, string>> = {};
        for (const loc of SUPPORTED_LOCALES) {
          if (loc in locObj && locObj[loc] !== undefined) {
            if (typeof locObj[loc] !== "string") {
              issues.push(
                `categoryLabels["${trimmedCat}"].${loc} 必须为字符串`,
              );
            } else if ((locObj[loc] as string).trim().length > 0) {
              entry[loc] = (locObj[loc] as string).trim();
            }
          }
        }
        const extraLocals = extractUnknownFields(locObj, new Set(SUPPORTED_LOCALES));
        if (entry.zh || entry.en || extraLocals) {
          Object.defineProperty(normalizedLabels, trimmedCat, {
            value: { ...entry, ...(extraLocals as CategoryLocaleLabels | undefined) },
            enumerable: true,
            writable: true,
            configurable: true,
          });
        }
      }
      if (Object.keys(normalizedLabels).length > 0) {
        categoryLabels = normalizedLabels;
      }
    }
  }

  const rawMatchProcesses = input["matchProcesses"];
  let matchProcesses: string[] | undefined;
  if (rawMatchProcesses !== undefined) {
    if (!Array.isArray(rawMatchProcesses)) {
      issues.push("matchProcesses 必须为字符串数组");
    } else {
      const seenProc = new Set<string>();
      const cleanedProc: string[] = [];
      for (const item of rawMatchProcesses) {
        if (typeof item !== "string" || item.trim().length === 0) {
          issues.push("matchProcesses 中的进程名必须为非空字符串");
          continue;
        }
        const normalized = item.trim().toLowerCase();
        if (!seenProc.has(normalized)) {
          seenProc.add(normalized);
          cleanedProc.push(normalized);
        }
      }
      if (cleanedProc.length > 0) {
        matchProcesses = cleanedProc;
      }
    }
  }

  const rawBindings = input["bindings"];
  if (!Array.isArray(rawBindings)) {
    issues.push("bindings 必须为数组");
  }

  const bindings: Binding[] = [];
  const seenIds = new Set<string>();

  if (Array.isArray(rawBindings)) {
    rawBindings.forEach((item, index) => {
      if (!isRecord(item)) {
        issues.push(`bindings[${index}] 必须是对象`);
        return;
      }

      const rawMods = item["mods"];
      if (!Array.isArray(rawMods)) {
        issues.push(`bindings[${index}].mods 必须是数组`);
        return;
      }

      const validMods: Modifier[] = [];
      let modsValid = true;
      const localModSet = new Set<Modifier>();
      for (const mod of rawMods) {
        const allowed =
          isStandardModifier(mod) ||
          (typeof mod === "string" && customModSet.has(mod));
        if (!allowed) {
          issues.push(
            `bindings[${index}].mods 包含无效修饰键：${String(mod)}`,
          );
          modsValid = false;
        } else if (localModSet.has(mod)) {
          issues.push(`bindings[${index}].mods 包含重复修饰键：${mod}`);
          modsValid = false;
        } else {
          localModSet.add(mod);
          validMods.push(mod);
        }
      }

      const code = item["code"];
      if (typeof code !== "string" || code.trim().length === 0) {
        issues.push(`bindings[${index}].code 必须为非空字符串`);
        return;
      }

      const action = item["action"];
      if (typeof action !== "string") {
        issues.push(`bindings[${index}].action 必须为字符串`);
        return;
      }

      const note = item["note"];
      if (typeof note !== "string") {
        issues.push(`bindings[${index}].note 必须为字符串`);
        return;
      }

      const category = item["category"];
      if (typeof category !== "string") {
        issues.push(`bindings[${index}].category 必须为字符串`);
        return;
      }

      let normalizedI18n: BindingI18n | undefined;
      if ("i18n" in item && item["i18n"] !== undefined) {
        const rawI18n = item["i18n"];
        if (!isRecord(rawI18n)) {
          issues.push(`bindings[${index}].i18n 必须为对象`);
          return;
        }
        const draftI18n: BindingI18n = {};
        for (const loc of SUPPORTED_LOCALES) {
          if (!(loc in rawI18n) || rawI18n[loc] === undefined) continue;
          const rawEntry = rawI18n[loc];
          if (!isRecord(rawEntry)) {
            issues.push(`bindings[${index}].i18n.${loc} 必须为对象`);
            continue;
          }
          const entry: BindingLocaleText = {};
          if ("action" in rawEntry && rawEntry["action"] !== undefined) {
            if (typeof rawEntry["action"] !== "string") {
              issues.push(`bindings[${index}].i18n.${loc}.action 必须为字符串`);
            } else {
              entry.action = rawEntry["action"];
            }
          }
          if ("note" in rawEntry && rawEntry["note"] !== undefined) {
            if (typeof rawEntry["note"] !== "string") {
              issues.push(`bindings[${index}].i18n.${loc}.note 必须为字符串`);
            } else {
              entry.note = rawEntry["note"];
            }
          }
          if ("short" in rawEntry && rawEntry["short"] !== undefined) {
            if (typeof rawEntry["short"] !== "string") {
              issues.push(`bindings[${index}].i18n.${loc}.short 必须为字符串`);
            } else {
              entry.short = rawEntry["short"];
            }
          }
          const extraLocaleFields = extractUnknownFields(rawEntry, KNOWN_I18N_LOCALE_KEYS);
          draftI18n[loc] = extraLocaleFields ? ({ ...entry, ...extraLocaleFields } as BindingLocaleText) : entry;
        }
        const extraI18nLocales = extractUnknownFields(rawI18n, new Set(SUPPORTED_LOCALES));
        const cleaned = cleanBindingI18n(draftI18n);
        if (cleaned || extraI18nLocales) {
          normalizedI18n = { ...(cleaned ?? {}), ...(extraI18nLocales as BindingI18n | undefined) };
        }
      }

      if (!modsValid) {
        return;
      }

      const normalizedMods = normalizeModifiers(validMods);
      const bindingId = getBindingId(normalizedMods, code);
      if (seenIds.has(bindingId)) {
        issues.push(`存在重复的快捷键绑定：${bindingId}`);
        return;
      }
      seenIds.add(bindingId);

      const bindingExtra = extractUnknownFields(item, KNOWN_BINDING_KEYS);
      bindings.push({
        mods: normalizedMods,
        code,
        action,
        note,
        category,
        ...(normalizedI18n ? { i18n: normalizedI18n } : {}),
        ...(bindingExtra ? bindingExtra : {}),
      });
    });
  }

  if (issues.length > 0) {
    throw new KeymapValidationError(
      `快捷键文件校验失败（共 ${issues.length} 处错误）：${issues[0]}`,
      issues,
    );
  }

  const result: Keymap = {
    version: 1,
    app: (app as string).trim(),
    layout: (layout as string).trim(),
    bindings,
  };
  if (defaultLocale) {
    result.defaultLocale = defaultLocale;
  }
  if (customModifiers.length > 0) {
    result.customModifiers = customModifiers;
  }
  if (categoryColors && Object.keys(categoryColors).length > 0) {
    result.categoryColors = categoryColors;
  }
  if (categoryLabels && Object.keys(categoryLabels).length > 0) {
    result.categoryLabels = categoryLabels;
  }
  if (matchProcesses && matchProcesses.length > 0) {
    result.matchProcesses = matchProcesses;
  }
  const topExtra = extractUnknownFields(input, KNOWN_KEYMAP_KEYS);
  if (topExtra) {
    Object.assign(result, topExtra);
  }
  return result;
}

export function parseKeymapJson(rawJson: string): Keymap {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new KeymapValidationError(`JSON 解析失败：${detail}`, [detail]);
  }
  return validateKeymap(parsed);
}

export function serializeKeymap(keymap: Keymap): string {
  const validated = validateKeymap(keymap);
  return `${JSON.stringify(validated, null, 2)}\n`;
}
