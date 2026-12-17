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
): Keymap {
  return {
    version: 1,
    app: app.trim(),
    layout,
    bindings: [],
  };
}

export function duplicateKeymap(source: Keymap, newAppName: string): Keymap {
  const next: Keymap = {
    version: 1,
    app: newAppName.trim(),
    layout: source.layout,
    bindings: source.bindings.map((binding) => ({
      ...binding,
      mods: normalizeModifiers(binding.mods),
    })),
  };
  if (source.customModifiers && source.customModifiers.length > 0) {
    next.customModifiers = [...source.customModifiers];
  }
  if (source.categoryColors && Object.keys(source.categoryColors).length > 0) {
    next.categoryColors = { ...source.categoryColors };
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
  const normalizedBinding: Binding = {
    mods: normalizeModifiers(binding.mods),
    code: binding.code,
    action: binding.action,
    note: binding.note,
    category: binding.category,
  };
  const targetId = getBindingId(normalizedBinding.mods, normalizedBinding.code);

  let replaced = false;
  const nextBindings = keymap.bindings.map((item) => {
    if (getBindingId(item.mods, item.code) === targetId) {
      replaced = true;
      return normalizedBinding;
    }
    return item;
  });

  if (!replaced) {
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
