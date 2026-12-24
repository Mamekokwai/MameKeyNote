import { cleanBindingI18n } from "./bindingText.js";
import type { ResolvedLocale } from "./i18n.js";
import { DEFAULT_LAYOUT_ID } from "./layouts/index.js";
import {
  getBindingId,
  getLayerKey,
  isValidCustomModifierCode,
  isValidHexColor,
  normalizeCustomModifiers,
  normalizeHexColor,
  normalizeModifiers,
} from "./modifiers.js";
import type { Binding, Keymap, Modifier } from "./types.js";

export function createEmptyKeymap(
  app: string,
  layout: string = DEFAULT_LAYOUT_ID,
  defaultLocale?: ResolvedLocale,
): Keymap {
  return {
    version: 1,
    app: app.trim(),
    layout,
    ...(defaultLocale ? { defaultLocale } : {}),
    bindings: [],
  };
}

export function duplicateKeymap(source: Keymap, newAppName: string): Keymap {
  const knownBindingKeys = new Set([
    "mods",
    "code",
    "action",
    "note",
    "category",
    "i18n",
  ]);
  const next: Keymap = {
    version: 1,
    app: newAppName.trim(),
    layout: source.layout,
    bindings: source.bindings.map((binding) => {
      const i18n = cleanBindingI18n(binding.i18n);
      const bindingExtra: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(
        binding as unknown as Record<string, unknown>,
      )) {
        if (
          knownBindingKeys.has(k) ||
          k === "__proto__" ||
          k === "constructor" ||
          k === "prototype" ||
          v === undefined
        ) {
          continue;
        }
        bindingExtra[k] = typeof structuredClone === "function" ? structuredClone(v) : v;
      }
      return {
        ...bindingExtra,
        mods: normalizeModifiers(binding.mods),
        code: binding.code,
        action: binding.action,
        note: binding.note,
        category: binding.category,
        ...(i18n ? { i18n } : {}),
      };
    }),
  };
  if (source.defaultLocale) {
    next.defaultLocale = source.defaultLocale;
  }
  if (source.customModifiers && source.customModifiers.length > 0) {
    next.customModifiers = [...source.customModifiers];
  }
  if (source.categoryColors && Object.keys(source.categoryColors).length > 0) {
    next.categoryColors = { ...source.categoryColors };
  }
  if (source.categoryLabels && Object.keys(source.categoryLabels).length > 0) {
    const clonedLabels: NonNullable<Keymap["categoryLabels"]> = {};
    for (const [k, v] of Object.entries(source.categoryLabels)) {
      clonedLabels[k] = { ...v };
    }
    next.categoryLabels = clonedLabels;
  }
  const knownKeys = new Set([
    "version",
    "app",
    "layout",
    "defaultLocale",
    "customModifiers",
    "categoryColors",
    "categoryLabels",
    "bindings",
  ]);
  for (const [k, v] of Object.entries(source as unknown as Record<string, unknown>)) {
    if (
      knownKeys.has(k) ||
      k === "__proto__" ||
      k === "constructor" ||
      k === "prototype" ||
      v === undefined
    ) {
      continue;
    }
    Object.defineProperty(next, k, {
      value: typeof structuredClone === "function" ? structuredClone(v) : v,
      enumerable: true,
      writable: true,
      configurable: true,
    });
  }
  return next;
}

export function addCustomModifier(keymap: Keymap, code: string): Keymap {
  const trimmed = code.trim();
  if (!isValidCustomModifierCode(trimmed)) return keymap;
  const existing = normalizeCustomModifiers(keymap.customModifiers);
  if (existing.includes(trimmed)) return keymap;
  return {
    ...keymap,
    customModifiers: [...existing, trimmed],
  };
}

export function removeCustomModifier(keymap: Keymap, code: string): Keymap {
  const existing = normalizeCustomModifiers(keymap.customModifiers);
  if (!existing.includes(code)) return keymap;
  // 若仍有绑定在使用该自定义修饰键，不删除其声明（保护数据完整）
  const inUse = keymap.bindings.some((b) => b.mods.includes(code));
  if (inUse) return keymap;
  const nextList = existing.filter((c) => c !== code);
  const next: Keymap = { ...keymap };
  if (nextList.length > 0) {
    next.customModifiers = nextList;
  } else {
    delete next.customModifiers;
  }
  return next;
}

export function setCategoryColor(
  keymap: Keymap,
  category: string,
  hexColor: string | null,
): Keymap {
  const trimmedCat = category.trim();
  if (!trimmedCat) return keymap;
  const nextColors: Record<string, string> = {
    ...(keymap.categoryColors ?? {}),
  };
  if (hexColor === null || hexColor.trim().length === 0) {
    if (!(trimmedCat in nextColors)) return keymap;
    delete nextColors[trimmedCat];
  } else {
    if (!isValidHexColor(hexColor)) return keymap;
    nextColors[trimmedCat] = normalizeHexColor(hexColor);
  }
  const next: Keymap = { ...keymap };
  if (Object.keys(nextColors).length > 0) {
    next.categoryColors = nextColors;
  } else {
    delete next.categoryColors;
  }
  return next;
}

export function setCategoryLabel(
  keymap: Keymap,
  category: string,
  locale: ResolvedLocale,
  label: string | null,
): Keymap {
  const trimmedCat = category.trim();
  if (!trimmedCat) return keymap;
  const nextLabels: NonNullable<Keymap["categoryLabels"]> = {};
  for (const [k, v] of Object.entries(keymap.categoryLabels ?? {})) {
    nextLabels[k] = { ...v };
  }
  const current = { ...(nextLabels[trimmedCat] ?? {}) };
  const trimmedVal = label === null ? "" : label.trim();
  if (!trimmedVal) {
    delete current[locale];
  } else {
    current[locale] = trimmedVal;
  }
  if (Object.keys(current).length > 0) {
    nextLabels[trimmedCat] = current;
  } else {
    delete nextLabels[trimmedCat];
  }
  const next: Keymap = { ...keymap };
  if (Object.keys(nextLabels).length > 0) {
    next.categoryLabels = nextLabels;
  } else {
    delete next.categoryLabels;
  }
  return next;
}

export function findBinding(
  keymap: Keymap,
  mods: readonly Modifier[],
  code: string,
): Binding | undefined {
  const targetId = getBindingId(mods, code);
  return keymap.bindings.find(
    (binding) => getBindingId(binding.mods, binding.code) === targetId,
  );
}

export function getBindingsForLayer(
  keymap: Keymap,
  mods: readonly Modifier[],
): Binding[] {
  const targetLayer = getLayerKey(mods);
  return keymap.bindings.filter(
    (binding) => getLayerKey(binding.mods) === targetLayer,
  );
}

export function upsertBinding(keymap: Keymap, binding: Binding): Keymap {
  const cleanedI18n = cleanBindingI18n(binding.i18n);
  const knownBindingKeys = new Set([
    "mods",
    "code",
    "action",
    "note",
    "category",
    "i18n",
  ]);
  const extractExtra = (src: Binding | undefined): Record<string, unknown> => {
    if (!src) return {};
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(src as unknown as Record<string, unknown>)) {
      if (
        knownBindingKeys.has(k) ||
        k === "__proto__" ||
        k === "constructor" ||
        k === "prototype" ||
        v === undefined
      ) {
        continue;
      }
      out[k] = typeof structuredClone === "function" ? structuredClone(v) : v;
    }
    return out;
  };
  const normalizedMods = normalizeModifiers(binding.mods);
  const targetId = getBindingId(normalizedMods, binding.code);

  let replaced = false;
  let existingExtra: Record<string, unknown> = {};
  const nextBindings = keymap.bindings.map((item) => {
    if (getBindingId(item.mods, item.code) === targetId) {
      replaced = true;
      existingExtra = extractExtra(item);
      const mergedBinding: Binding = {
        ...existingExtra,
        ...extractExtra(binding),
        mods: normalizedMods,
        code: binding.code,
        action: binding.action,
        note: binding.note,
        category: binding.category,
        ...(cleanedI18n ? { i18n: cleanedI18n } : {}),
      };
      return mergedBinding;
    }
    return item;
  });

  if (!replaced) {
    const normalizedBinding: Binding = {
      ...extractExtra(binding),
      mods: normalizedMods,
      code: binding.code,
      action: binding.action,
      note: binding.note,
      category: binding.category,
      ...(cleanedI18n ? { i18n: cleanedI18n } : {}),
    };
    nextBindings.push(normalizedBinding);
  }

  return {
    ...keymap,
    bindings: nextBindings,
  };
}

export function removeBinding(
  keymap: Keymap,
  mods: readonly Modifier[],
  code: string,
): Keymap {
  const targetId = getBindingId(mods, code);
  const nextBindings = keymap.bindings.filter(
    (item) => getBindingId(item.mods, item.code) !== targetId,
  );
  if (nextBindings.length === keymap.bindings.length) {
    return keymap;
  }
  return {
    ...keymap,
    bindings: nextBindings,
  };
}
