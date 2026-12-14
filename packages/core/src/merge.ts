import { getBindingId, normalizeModifiers } from "./modifiers.js";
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

  return {
    merged: {
      version: 1,
      app: mergedApp,
      layout: mergedLayout,
      bindings: mergedBindings,
    },
    conflicts,
    hasConflicts: conflicts.length > 0,
  };
}
