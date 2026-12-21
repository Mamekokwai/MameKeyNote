import {
  getBindingId,
  isValidCustomModifierCode,
  normalizeCustomModifiers,
  normalizeModifiers,
} from "./modifiers.js";
import type { Binding, Keymap } from "./types.js";

export type BindingConflictKind =
  | "both-modified"
  | "both-added"
  | "local-delete-remote-modify"
  | "remote-delete-local-modify";

export interface BindingConflict {
  readonly id: string;
  readonly kind: BindingConflictKind;
  readonly base?: Binding;
  readonly local?: Binding;
  readonly remote?: Binding;
}

export interface KeymapMergeResult {
  readonly merged: Keymap;
  readonly conflicts: readonly BindingConflict[];
  readonly hasConflicts: boolean;
}

export function bindingsEqual(
  a: Binding | undefined,
  b: Binding | undefined,
): boolean {
  if (!a && !b) return true;
  if (!a || !b) return false;
  const modsA = normalizeModifiers(a.mods);
  const modsB = normalizeModifiers(b.mods);
  if (modsA.length !== modsB.length) return false;
  for (let i = 0; i < modsA.length; i += 1) {
    if (modsA[i] !== modsB[i]) return false;
  }
  return (
    a.code === b.code &&
    a.action === b.action &&
    a.note === b.note &&
    a.category === b.category
  );
}

function indexBindings(keymap: Keymap): Map<string, Binding> {
  const map = new Map<string, Binding>();
  for (const b of keymap.bindings) {
    const normalized: Binding = {
      ...b,
      mods: normalizeModifiers(b.mods),
    };
    map.set(getBindingId(normalized.mods, normalized.code), normalized);
  }
  return map;
}

/**
 * 基于 mods + code 键执行三方合并（支持新增、修改与删除）：
 * - 一方删除、另一方未改 -> 执行删除
 * - 一方删除、另一方修改 -> 报冲突，不静默覆盖
 * - 双方分别修改/新增/删除不同按键 -> 自动无损保留两处改动
 */
export function mergeKeymaps(
  base: Keymap,
  local: Keymap,
  remote: Keymap,
): KeymapMergeResult {
  const baseMap = indexBindings(base);
  const localMap = indexBindings(local);
  const remoteMap = indexBindings(remote);

  const allIds = new Set<string>([
    ...remoteMap.keys(),
    ...localMap.keys(),
    ...baseMap.keys(),
  ]);

  const mergedBindings: Binding[] = [];
  const conflicts: BindingConflict[] = [];

  for (const id of allIds) {
    const b = baseMap.get(id);
    const l = localMap.get(id);
    const r = remoteMap.get(id);

    if (bindingsEqual(l, r)) {
      if (l) mergedBindings.push(l);
      continue;
    }

    if (b) {
      const localUnchanged = bindingsEqual(l, b);
      const remoteUnchanged = bindingsEqual(r, b);

      if (localUnchanged) {
        // 仅远端修改或删除
        if (r) mergedBindings.push(r);
        continue;
      }

      if (remoteUnchanged) {
        // 仅本地修改或删除
        if (l) mergedBindings.push(l);
        continue;
      }

      // 双方均相对 base 发生了不同变化 -> 冲突
      if (!l && r) {
        conflicts.push({
          id,
          kind: "local-delete-remote-modify",
          base: b,
          remote: r,
        });
        mergedBindings.push(r);
      } else if (l && !r) {
        conflicts.push({
          id,
          kind: "remote-delete-local-modify",
          base: b,
          local: l,
        });
        mergedBindings.push(l);
      } else if (l && r) {
        conflicts.push({
          id,
          kind: "both-modified",
          base: b,
          local: l,
          remote: r,
        });
        mergedBindings.push(l);
      }
      continue;
    }

    // base 中不存在该绑定
    if (l && !r) {
      mergedBindings.push(l);
    } else if (!l && r) {
      mergedBindings.push(r);
    } else if (l && r) {
      conflicts.push({
        id,
        kind: "both-added",
        local: l,
        remote: r,
      });
      mergedBindings.push(l);
    }
  }

  const mergedApp =
    local.app !== base.app ? local.app : remote.app;
  const mergedLayout =
    local.layout !== base.layout ? local.layout : remote.layout;

  // 三方合并 customModifiers（并且确保所有合并后绑定用到的自定义修饰键均在声明中）
  const baseMods = new Set(normalizeCustomModifiers(base.customModifiers));
  const localMods = new Set(normalizeCustomModifiers(local.customModifiers));
  const remoteMods = new Set(normalizeCustomModifiers(remote.customModifiers));
  const mergedModSet = new Set<string>();
  const allCandidateMods = new Set<string>([
    ...remoteMods,
    ...localMods,
    ...baseMods,
  ]);
  for (const mod of allCandidateMods) {
    const inB = baseMods.has(mod);
    const inL = localMods.has(mod);
    const inR = remoteMods.has(mod);
    if (inL && inR) {
      mergedModSet.add(mod);
    } else if (inB) {
      // 仅一方删除且另一方保留 -> 删除（若仍有绑定使用则在下方补回）
      if (inL && inR) mergedModSet.add(mod);
    } else if (inL || inR) {
      mergedModSet.add(mod);
    }
  }
  for (const b of mergedBindings) {
    for (const m of b.mods) {
      if (isValidCustomModifierCode(m)) {
        mergedModSet.add(m);
      }
    }
  }

  // 三方合并 categoryColors
  const baseColors = base.categoryColors ?? {};
  const localColors = local.categoryColors ?? {};
  const remoteColors = remote.categoryColors ?? {};
  const mergedColors: Record<string, string> = {};
  const allCats = new Set<string>([
    ...Object.keys(remoteColors),
    ...Object.keys(localColors),
    ...Object.keys(baseColors),
  ]);
  for (const cat of allCats) {
    const bc = baseColors[cat];
    const lc = localColors[cat];
    const rc = remoteColors[cat];
    if (lc === rc) {
      if (lc) mergedColors[cat] = lc;
    } else if (lc === bc) {
      if (rc) mergedColors[cat] = rc;
    } else {
      if (lc) mergedColors[cat] = lc;
    }
  }

  const merged: Keymap = {
    version: 1,
    app: mergedApp,
    layout: mergedLayout,
    bindings: mergedBindings,
  };
  if (mergedModSet.size > 0) {
    merged.customModifiers = Array.from(mergedModSet);
  }
  if (Object.keys(mergedColors).length > 0) {
    merged.categoryColors = mergedColors;
  }

  return {
    merged,
    conflicts,
    hasConflicts: conflicts.length > 0,
  };
}

export interface StoreSmartMergeConflict {
  readonly id: string;
  readonly local: Binding;
  readonly incoming: Binding;
}

export interface StoreSmartMergeOptions {
  /** 是否用商店条目覆盖冲突的本地绑定；默认严格为 false（不覆盖本地绑定）。 */
  readonly overwriteConflicts?: boolean;
}

export interface StoreSmartMergeResult {
  readonly merged: Keymap;
  readonly addedCount: number;
  readonly skippedCount: number;
  readonly overwrittenCount: number;
  readonly conflicts: readonly StoreSmartMergeConflict[];
}

/**
 * 商店智能合并（面向本地已有同名软件的场景）：
 * - 默认（overwriteConflicts = false）：100% 保留用户本地已有绑定，绝不覆盖用户自定义修改，仅补充缺失键位；
 * - 记录同键但内容不同的冲突清单供 UI 在导入前逐条展示；
 * - 仅当用户显式开启 overwriteConflicts = true 时，才用商店条目覆盖冲突绑定；
 * - 产出 100% 纯净的本地 Keymap。
 */
export function mergeStoreKeymap(
  local: Keymap,
  incoming: Keymap,
  options: StoreSmartMergeOptions = {},
): StoreSmartMergeResult {
  const overwriteConflicts = options.overwriteConflicts === true;
  const localMap = indexBindings(local);
  const incomingMap = indexBindings(incoming);

  const mergedMap = new Map<string, Binding>(localMap);
  const conflicts: StoreSmartMergeConflict[] = [];
  let addedCount = 0;
  let skippedCount = 0;
  let overwrittenCount = 0;

  for (const [id, incBinding] of incomingMap.entries()) {
    const existing = localMap.get(id);
    if (!existing) {
      mergedMap.set(id, incBinding);
      addedCount += 1;
    } else if (bindingsEqual(existing, incBinding)) {
      skippedCount += 1;
    } else {
      conflicts.push({ id, local: existing, incoming: incBinding });
      if (overwriteConflicts) {
        mergedMap.set(id, incBinding);
        overwrittenCount += 1;
      } else {
        skippedCount += 1;
      }
    }
  }

  const mergedBindings = Array.from(mergedMap.values());

  const mergedModSet = new Set<string>([
    ...normalizeCustomModifiers(local.customModifiers),
    ...normalizeCustomModifiers(incoming.customModifiers),
  ]);
  for (const b of mergedBindings) {
    for (const m of b.mods) {
      if (isValidCustomModifierCode(m)) {
        mergedModSet.add(m);
      }
    }
  }

  const mergedColors: Record<string, string> = {
    ...(incoming.categoryColors ?? {}),
    ...(local.categoryColors ?? {}),
  };

  const merged: Keymap = {
    version: 1,
    app: local.app,
    layout: local.layout,
    bindings: mergedBindings,
  };
  if (mergedModSet.size > 0) {
    merged.customModifiers = Array.from(mergedModSet);
  }
  if (Object.keys(mergedColors).length > 0) {
    merged.categoryColors = mergedColors;
  }

  return {
    merged,
    addedCount,
    skippedCount,
    overwrittenCount,
    conflicts,
  };
}
