import {
  collectBindingSearchTexts,
  resolveBindingFullAction,
  resolveBindingNote,
  resolveCategoryLabel,
} from "./bindingText.js";
import type { ResolvedLocale } from "./i18n.js";
import {
  formatAccessPathLabel,
  resolveBindingInLayout,
} from "./layoutLayers.js";
import { findKeyDef, getLayoutOrDefault } from "./layouts/index.js";
import { formatLayerLabel, getLayerKey } from "./modifiers.js";
import { formatMouseActionLabel, getMouseActionDef } from "./mouseActions.js";
import { matchesChinesePinyin } from "./pinyin.js";
import type {
  KeyboardLayout,
  Keymap,
  SearchMatch,
  SearchMatchField,
} from "./types.js";

export interface SearchBindingScopes {
  readonly description: boolean;
  readonly category: boolean;
  readonly key: boolean;
}

export const DEFAULT_SEARCH_BINDING_SCOPES: SearchBindingScopes = {
  description: true,
  category: true,
  key: true,
};

export interface SearchBindingsOptions {
  readonly scopes?: Partial<SearchBindingScopes>;
  /** 可选当前界面语言：传入时仅检索该语言对应的描述/分类文本，剔除其他语言干扰；中文下自动启用拼音匹配。 */
  readonly locale?: ResolvedLocale;
}

/**
 * 在当前软件的所有修饰键层中搜索匹配绑定。
 * 支持按描述（操作名/简称/说明）、分类、键值（键帽/键码/换层路径）独立组合筛选；
 * 指定 `locale` 时仅检索当前语言内容，中文环境自动支持声母、全拼与混合前缀拼音搜索。
 */
export function searchBindings(
  keymap: Keymap,
  query: string,
  layout?: KeyboardLayout,
  options?: SearchBindingsOptions,
): SearchMatch[] {
  const needle = query.trim().toLocaleLowerCase();
  if (needle.length === 0) {
    return [];
  }

  const matchDesc = options?.scopes?.description ?? true;
  const matchCat = options?.scopes?.category ?? true;
  const matchKey = options?.scopes?.key ?? true;
  if (!matchDesc && !matchCat && !matchKey) {
    return [];
  }

  const activeLocale = options?.locale;
  const enablePinyin = activeLocale !== "en";
  const matchesText = (text: string): boolean => {
    if (!text) return false;
    if (text.toLocaleLowerCase().includes(needle)) return true;
    return enablePinyin && matchesChinesePinyin(text, needle);
  };

  const resolvedLayout = layout ?? getLayoutOrDefault(keymap.layout);
  const results: SearchMatch[] = [];

  for (const binding of keymap.bindings) {
    const mouseDef = getMouseActionDef(binding.code);
    const keyDef = mouseDef ? undefined : findKeyDef(resolvedLayout, binding.code);
    const keyLabel = mouseDef
      ? formatMouseActionLabel(binding.code, activeLocale ?? "zh")
      : (keyDef?.label ?? binding.code);
    const resolution = mouseDef
      ? ({ status: "direct" } as const)
      : resolveBindingInLayout(
          resolvedLayout,
          binding.code,
          binding.mods,
        );
    const accessPathLabel =
      resolution.status === "layered"
        ? formatAccessPathLabel(resolution.primary)
        : undefined;
    const accessLayerIndex =
      resolution.status === "layered"
        ? resolution.primary.targetLayer
        : undefined;

    const matchedFields: SearchMatchField[] = [];
    let actionTexts: readonly string[];
    let noteTexts: readonly string[];
    let categoryTexts: readonly string[];

    if (activeLocale) {
      const resolvedAction = resolveBindingFullAction(binding, activeLocale).trim();
      const resolvedShort = binding.i18n?.[activeLocale]?.short?.trim() ?? "";
      const resolvedNote = resolveBindingNote(binding, activeLocale, keymap).trim();
      const resolvedCat = binding.category.trim()
        ? resolveCategoryLabel(binding.category, activeLocale, keymap.categoryLabels).trim()
        : "";
      actionTexts = [resolvedAction, resolvedShort].filter(Boolean);
      noteTexts = resolvedNote ? [resolvedNote] : [];
      categoryTexts = resolvedCat ? [resolvedCat] : [];
    } else {
      const texts = collectBindingSearchTexts(binding, keymap.categoryLabels);
      actionTexts = texts.actions;
      noteTexts = texts.notes;
      categoryTexts = texts.categories;
    }

    if (matchDesc && actionTexts.some(matchesText)) {
      matchedFields.push("action");
    }
    if (matchDesc && noteTexts.some(matchesText)) {
      matchedFields.push("note");
    }
    if (matchCat && categoryTexts.some(matchesText)) {
      matchedFields.push("category");
    }
    if (matchKey && binding.code.toLocaleLowerCase().includes(needle)) {
      matchedFields.push("code");
    }
    if (
      matchKey &&
      (matchesText(keyLabel) ||
        (mouseDef &&
          (activeLocale === "zh"
            ? matchesText(mouseDef.labelZh) || matchesText(mouseDef.shortZh)
            : activeLocale === "en"
              ? matchesText(mouseDef.labelEn) || matchesText(mouseDef.shortEn)
              : mouseDef.searchAliases.some((alias) => alias.includes(needle)))))
    ) {
      matchedFields.push("label");
    }
    if (
      matchKey &&
      accessPathLabel &&
      accessPathLabel.toLocaleLowerCase().includes(needle)
    ) {
      matchedFields.push("path");
    }

    if (matchedFields.length > 0) {
      results.push({
        binding,
        layerKey: getLayerKey(binding.mods),
        layerLabel: formatLayerLabel(binding.mods),
        keyLabel,
        matchedFields,
        ...(accessPathLabel ? { accessPathLabel } : {}),
        ...(accessLayerIndex !== undefined ? { accessLayerIndex } : {}),
      });
    }
  }

  return results;
}
