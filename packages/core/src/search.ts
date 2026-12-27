import {
  collectBindingSearchTexts,
  resolveBindingFullAction,
  resolveBindingNote,
  resolveCategoryLabel,
} from "./bindingText.js";
import type { ResolvedLocale } from "./i18n.js";
import { formatAccessPathLabel, resolveBindingInLayout } from "./layoutLayers.js";
import { getLayoutOrDefault } from "./layouts/index.js";
import { formatLayerLabel, getLayerKey } from "./modifiers.js";
import { formatMouseActionLabel, getMouseActionDef } from "./mouseActions.js";
import { matchesChinesePinyin } from "./pinyin.js";
import type { KeyboardLayout, KeyDef, Keymap, SearchMatch, SearchMatchField } from "./types.js";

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
  readonly locale?: ResolvedLocale;
}

interface CachedAccessPath {
  readonly accessPathLabel?: string;
  readonly accessLayerIndex?: number;
}

const ASCII_PINYIN_QUERY_RE = /^[a-z0-9]+$/i;
const layoutKeyByCodeCache = new WeakMap<KeyboardLayout, Map<string, KeyDef>>();
const layoutAccessPathCache = new WeakMap<KeyboardLayout, Map<string, CachedAccessPath>>();

function getLayoutKeyMap(layout: KeyboardLayout): Map<string, KeyDef> {
  let map = layoutKeyByCodeCache.get(layout);
  if (!map) {
    map = new Map<string, KeyDef>();
    for (const key of layout.keys) {
      if (!map.has(key.code)) map.set(key.code, key);
    }
    layoutKeyByCodeCache.set(layout, map);
  }
  return map;
}

function getLayoutAccessPathCache(layout: KeyboardLayout): Map<string, CachedAccessPath> {
  let cache = layoutAccessPathCache.get(layout);
  if (!cache) {
    cache = new Map<string, CachedAccessPath>();
    layoutAccessPathCache.set(layout, cache);
  }
  return cache;
}

export function searchBindings(
  keymap: Keymap,
  query: string,
  layout?: KeyboardLayout,
  options?: SearchBindingsOptions,
): SearchMatch[] {
  const needle = query.trim().toLocaleLowerCase();
  if (needle.length === 0) return [];

  const matchDesc = options?.scopes?.description ?? true;
  const matchCat = options?.scopes?.category ?? true;
  const matchKey = options?.scopes?.key ?? true;
  if (!matchDesc && !matchCat && !matchKey) return [];

  const activeLocale = options?.locale;
  const compactNeedle = needle.replace(/\s+/g, "");
  const canMatchPinyin =
    activeLocale !== "en" && compactNeedle.length > 0 && ASCII_PINYIN_QUERY_RE.test(compactNeedle);

  const matchesText = (text: string): boolean => {
    if (!text) return false;
    if (text.toLocaleLowerCase().includes(needle)) return true;
    return canMatchPinyin && matchesChinesePinyin(text, compactNeedle);
  };

  const resolvedLayout = layout ?? getLayoutOrDefault(keymap.layout);
  const keyMap = getLayoutKeyMap(resolvedLayout);
  const hasMultiLayerOrManual = Boolean(
    (resolvedLayout.layers && resolvedLayout.layers.length > 1) ||
      (resolvedLayout.manualMappings && resolvedLayout.manualMappings.length > 0),
  );
  const accessCache = hasMultiLayerOrManual ? getLayoutAccessPathCache(resolvedLayout) : null;

  const resolveCachedAccess = (code: string, mods: Keymap["bindings"][number]["mods"], layerKey: string): CachedAccessPath => {
    if (!accessCache) return {};
    const cacheKey = `${code}\0${layerKey}`;
    let cached = accessCache.get(cacheKey);
    if (!cached) {
      const res = resolveBindingInLayout(resolvedLayout, code, mods);
      cached = res.status === "layered"
        ? { accessPathLabel: formatAccessPathLabel(res.primary), accessLayerIndex: res.primary.targetLayer }
        : {};
      accessCache.set(cacheKey, cached);
    }
    return cached;
  };

  const results: SearchMatch[] = [];

  for (const binding of keymap.bindings) {
    const matchedFields: SearchMatchField[] = [];
    if (matchDesc || matchCat) {
      if (activeLocale) {
        if (matchDesc) {
          const act = resolveBindingFullAction(binding, activeLocale).trim();
          const sh = binding.i18n?.[activeLocale]?.short?.trim() ?? "";
          if ((act && matchesText(act)) || (sh && matchesText(sh))) matchedFields.push("action");
          const nt = resolveBindingNote(binding, activeLocale, keymap).trim();
          if (nt && matchesText(nt)) matchedFields.push("note");
        }
        if (matchCat && binding.category.trim()) {
          const cat = resolveCategoryLabel(binding.category, activeLocale, keymap.categoryLabels).trim();
          if (cat && matchesText(cat)) matchedFields.push("category");
        }
      } else {
        const texts = collectBindingSearchTexts(binding, keymap.categoryLabels);
        if (matchDesc && texts.actions.some(matchesText)) matchedFields.push("action");
        if (matchDesc && texts.notes.some(matchesText)) matchedFields.push("note");
        if (matchCat && texts.categories.some(matchesText)) matchedFields.push("category");
      }
    }

    let mouseDef: ReturnType<typeof getMouseActionDef> | undefined;
    let resolvedKeyLabel: string | undefined;
    let cachedLayerKey: string | undefined;
    let cachedAccess: CachedAccessPath | undefined;

    const getKeyLabel = (): string => {
      if (resolvedKeyLabel !== undefined) return resolvedKeyLabel;
      mouseDef = getMouseActionDef(binding.code);
      resolvedKeyLabel = mouseDef
        ? formatMouseActionLabel(binding.code, activeLocale ?? "zh")
        : (keyMap.get(binding.code)?.label ?? binding.code);
      return resolvedKeyLabel;
    };

    const getAccess = (): CachedAccessPath => {
      if (cachedAccess !== undefined) return cachedAccess;
      if (mouseDef === undefined) mouseDef = getMouseActionDef(binding.code);
      if (mouseDef || !accessCache) cachedAccess = {};
      else {
        cachedLayerKey ??= getLayerKey(binding.mods);
        cachedAccess = resolveCachedAccess(binding.code, binding.mods, cachedLayerKey);
      }
      return cachedAccess;
    };

    if (matchKey) {
      if (binding.code.toLocaleLowerCase().includes(needle)) matchedFields.push("code");
      const keyLabel = getKeyLabel();
      if (
        matchesText(keyLabel) ||
        (mouseDef &&
          (activeLocale === "zh"
            ? matchesText(mouseDef.labelZh) || matchesText(mouseDef.shortZh)
            : activeLocale === "en"
              ? matchesText(mouseDef.labelEn) || matchesText(mouseDef.shortEn)
              : mouseDef.searchAliases.some((a) => a.includes(needle))))
      ) {
        matchedFields.push("label");
      }
      if (accessCache) {
        const acc = getAccess();
        if (acc.accessPathLabel && acc.accessPathLabel.toLocaleLowerCase().includes(needle)) {
          matchedFields.push("path");
        }
      }
    }

    if (matchedFields.length > 0) {
      const layerKey = cachedLayerKey ?? getLayerKey(binding.mods);
      const keyLabel = getKeyLabel();
      const acc = accessCache ? getAccess() : {};
      results.push({
        binding,
        layerKey,
        layerLabel: formatLayerLabel(binding.mods),
        keyLabel,
        matchedFields,
        ...(acc.accessPathLabel ? { accessPathLabel: acc.accessPathLabel } : {}),
        ...(acc.accessLayerIndex !== undefined ? { accessLayerIndex: acc.accessLayerIndex } : {}),
      });
    }
  }
  return results;
}
