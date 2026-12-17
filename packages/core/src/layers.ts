import { getLayerKey, normalizeModifiers } from "./modifiers.js";
import { MODIFIER_ORDER, type Keymap, type Modifier } from "./types.js";

const MOD_INDEX = new Map<Modifier, number>(
  MODIFIER_ORDER.map((mod, idx) => [mod, idx]),
);

/**
 * 比较两个修饰键层的排序顺序：
 * 1. 层级长度优先：默认层(0) -> 单修饰键(1) -> 多修饰键(2+)
 * 2. 同级按 Ctrl / Shift / Alt / Meta 字典序
 */
export function compareLayers(
  a: readonly Modifier[],
  b: readonly Modifier[],
): number {
  const na = normalizeModifiers(a);
  const nb = normalizeModifiers(b);
  if (na.length !== nb.length) {
    return na.length - nb.length;
  }
  for (let i = 0; i < na.length; i += 1) {
    const ma = na[i]!;
    const mb = nb[i]!;
    const ia = MOD_INDEX.get(ma);
    const ib = MOD_INDEX.get(mb);
    if (ia !== undefined && ib !== undefined) {
      if (ia !== ib) return ia - ib;
    } else if (ia !== undefined) {
      return -1;
    } else if (ib !== undefined) {
      return 1;
    } else {
      const cmp = ma.localeCompare(mb);
      if (cmp !== 0) return cmp;
    }
  }
  return 0;
}

export function sortLayers(layers: readonly (readonly Modifier[])[]): Modifier[][] {
  const unique = new Map<string, Modifier[]>();
  for (const layer of layers) {
    const normalized = normalizeModifiers(layer);
    const key = getLayerKey(normalized);
    if (!unique.has(key)) {
      unique.set(key, normalized);
    }
  }
  return Array.from(unique.values()).sort(compareLayers);
}

/**
 * 收集 Keymap 中所有存在绑定的修饰键层并按规范顺序排序。
 * 若没有任何绑定，返回 [[]]（单个默认层）。
 */
export function collectSortedLayers(keymap: Keymap): Modifier[][] {
  if (keymap.bindings.length === 0) {
    return [[]];
  }
  return sortLayers(keymap.bindings.map((binding) => binding.mods));
}
