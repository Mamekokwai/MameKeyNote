import { DEFAULT_LAYOUT_ID } from "./layouts/index.js";
import { getBindingId, getLayerKey, normalizeModifiers } from "./modifiers.js";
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
  return {
    version: 1,
    app: newAppName.trim(),
    layout: source.layout,
    bindings: source.bindings.map((binding) => ({
      ...binding,
      mods: normalizeModifiers(binding.mods),
    })),
  };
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
