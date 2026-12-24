import {
  cleanBindingI18n,
  resolveBaseFieldLocale,
  resolveBindingNote,
  SUPPORTED_LOCALES,
} from "./bindingText.js";
import type { ResolvedLocale } from "./i18n.js";
import {
  getBindingId,
  isValidCustomModifierCode,
  normalizeCustomModifiers,
  normalizeModifiers,
} from "./modifiers.js";
import type {
  Binding,
  BindingI18n,
  BindingLocaleText,
  CategoryLabelsMap,
  Keymap,
} from "./types.js";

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

export interface MetadataConflict {
  readonly field: string;
  readonly base?: unknown;
  readonly local?: unknown;
  readonly remote?: unknown;
}

export interface KeymapMergeResult {
  readonly merged: Keymap;
  readonly conflicts: readonly BindingConflict[];
  readonly metadataConflicts: readonly MetadataConflict[];
  readonly hasConflicts: boolean;
}

function localeTextEqual(
  a: BindingLocaleText | undefined,
  b: BindingLocaleText | undefined,
): boolean {
  if (!a && !b) return true;
  if (!a || !b) return false;
  return a.action === b.action && a.note === b.note && a.short === b.short;
}

function bindingI18nEqual(
  a: BindingI18n | undefined,
  b: BindingI18n | undefined,
): boolean {
  const ca = cleanBindingI18n(a);
  const cb = cleanBindingI18n(b);
  if (!ca && !cb) return true;
  if (!ca || !cb) return false;
  return localeTextEqual(ca.zh, cb.zh) && localeTextEqual(ca.en, cb.en);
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
    a.category === b.category &&
    bindingI18nEqual(a.i18n, b.i18n)
  );
}

const MERGE_FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const MERGE_KNOWN_KEYMAP_KEYS = new Set([
  "version",
  "app",
  "layout",
  "defaultLocale",
  "customModifiers",
  "categoryColors",
  "categoryLabels",
  "bindings",
]);
const MERGE_KNOWN_BINDING_KEYS = new Set([
  "mods",
  "code",
  "action",
  "note",
  "category",
  "i18n",
]);

function cloneMergeUnknown<T>(value: T): T {
  if (typeof structuredClone === "function") {
    try {
      return structuredClone(value);
    } catch {
      return value;
    }
  }
  return value;
}

function extractMergeUnknownFields(
  obj: object | undefined,
  knownKeys: ReadonlySet<string>,
): Record<string, unknown> {
  if (!obj) return {};
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
    if (knownKeys.has(k) || MERGE_FORBIDDEN_KEYS.has(k) || v === undefined) {
      continue;
    }
    Object.defineProperty(out, k, {
      value: cloneMergeUnknown(v),
      enumerable: true,
      writable: true,
      configurable: true,
    });
  }
  return out;
}

function mergeUnknownRecordsThreeWay(
  baseExtra: Record<string, unknown>,
  localExtra: Record<string, unknown>,
  remoteExtra: Record<string, unknown>,
  onConflict?: (field: string, base: unknown, local: unknown, remote: unknown) => void,
): Record<string, unknown> {
  const keys = new Set<string>([
    ...Object.keys(remoteExtra),
    ...Object.keys(localExtra),
    ...Object.keys(baseExtra),
  ]);
  const out: Record<string, unknown> = {};
  for (const k of keys) {
    if (MERGE_FORBIDDEN_KEYS.has(k)) continue;
    const bv = JSON.stringify(baseExtra[k]);
    const lv = JSON.stringify(localExtra[k]);
    const rv = JSON.stringify(remoteExtra[k]);
    let chosen: unknown;
    if (lv === rv) {
      chosen = localExtra[k];
    } else if (lv === bv) {
      chosen = remoteExtra[k];
    } else if (rv === bv) {
      chosen = localExtra[k];
    } else {
      onConflict?.(k, baseExtra[k], localExtra[k], remoteExtra[k]);
      chosen = localExtra[k];
    }
    if (chosen !== undefined) {
      Object.defineProperty(out, k, {
        value: cloneMergeUnknown(chosen),
        enumerable: true,
        writable: true,
        configurable: true,
      });
    }
  }
  return out;
}

function indexBindings(keymap: Keymap): Map<string, Binding> {
  const map = new Map<string, Binding>();
  for (const b of keymap.bindings) {
    const cleanedI18n = cleanBindingI18n(b.i18n);
    const extra = extractMergeUnknownFields(b, MERGE_KNOWN_BINDING_KEYS);
    const normalized: Binding = {
      ...extra,
      mods: normalizeModifiers(b.mods),
      code: b.code,
      action: b.action,
      note: b.note,
      category: b.category,
      ...(cleanedI18n ? { i18n: cleanedI18n } : {}),
    };
    map.set(getBindingId(normalized.mods, normalized.code), normalized);
  }
  return map;
}

function mergeCategoryLabelsThreeWay(
  baseLabels: CategoryLabelsMap | undefined,
  localLabels: CategoryLabelsMap | undefined,
  remoteLabels: CategoryLabelsMap | undefined,
): CategoryLabelsMap | undefined {
  const bMap = baseLabels ?? {};
  const lMap = localLabels ?? {};
  const rMap = remoteLabels ?? {};
  const allCats = new Set<string>([
    ...Object.keys(rMap),
    ...Object.keys(lMap),
    ...Object.keys(bMap),
  ]);
  const out: CategoryLabelsMap = {};
  for (const cat of allCats) {
    const bRec = (bMap[cat] ?? {}) as Record<string, unknown>;
    const lRec = (lMap[cat] ?? {}) as Record<string, unknown>;
    const rRec = (rMap[cat] ?? {}) as Record<string, unknown>;
    const allLocs = new Set<string>([
      ...SUPPORTED_LOCALES,
      ...Object.keys(rRec),
      ...Object.keys(lRec),
      ...Object.keys(bRec),
    ]);
    const entry: Record<string, unknown> = {};
    for (const loc of allLocs) {
      if (MERGE_FORBIDDEN_KEYS.has(loc)) continue;
      const bv = bRec[loc];
      const lv = lRec[loc];
      const rv = rRec[loc];
      let chosen: unknown;
      if (JSON.stringify(lv) === JSON.stringify(rv)) {
        chosen = lv;
      } else if (JSON.stringify(lv) === JSON.stringify(bv)) {
        chosen = rv;
      } else {
        chosen = lv;
      }
      if (chosen !== undefined && chosen !== "") {
        entry[loc] = cloneMergeUnknown(chosen);
      }
    }
    if (Object.keys(entry).length > 0) {
      out[cat] = entry as CategoryLabelsMap[string];
    }
  }
  return Object.keys(out).length > 0 ? out : undefined;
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
        if (r) mergedBindings.push(r);
        continue;
      }

      if (remoteUnchanged) {
        if (l) mergedBindings.push(l);
        continue;
      }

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

  const metadataConflicts: MetadataConflict[] = [];

  const mergeScalarMeta = <T>(
    field: string,
    bVal: T,
    lVal: T,
    rVal: T,
  ): T => {
    if (lVal === rVal) return lVal;
    if (lVal === bVal) return rVal;
    if (rVal === bVal) return lVal;
    metadataConflicts.push({ field, base: bVal, local: lVal, remote: rVal });
    return lVal;
  };

  const mergedApp = mergeScalarMeta("app", base.app, local.app, remote.app);
  const mergedLayout = mergeScalarMeta(
    "layout",
    base.layout,
    local.layout,
    remote.layout,
  );
  const mergedDefaultLocale = mergeScalarMeta(
    "defaultLocale",
    base.defaultLocale,
    local.defaultLocale,
    remote.defaultLocale,
  );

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
    } else if (!inB && (inL || inR)) {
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
    } else if (rc === bc) {
      if (lc) mergedColors[cat] = lc;
    } else {
      metadataConflicts.push({
        field: `categoryColors.${cat}`,
        base: bc,
        local: lc,
        remote: rc,
      });
      if (lc) mergedColors[cat] = lc;
    }
  }

  const mergedLabels = mergeCategoryLabelsThreeWay(
    base.categoryLabels,
    local.categoryLabels,
    remote.categoryLabels,
  );

  const mergedExtra = mergeUnknownRecordsThreeWay(
    extractMergeUnknownFields(base, MERGE_KNOWN_KEYMAP_KEYS),
    extractMergeUnknownFields(local, MERGE_KNOWN_KEYMAP_KEYS),
    extractMergeUnknownFields(remote, MERGE_KNOWN_KEYMAP_KEYS),
    (field, bVal, lVal, rVal) => {
      metadataConflicts.push({
        field,
        base: bVal,
        local: lVal,
        remote: rVal,
      });
    },
  );

  const merged: Keymap = {
    version: 1,
    app: mergedApp,
    layout: mergedLayout,
    ...(mergedDefaultLocale ? { defaultLocale: mergedDefaultLocale } : {}),
    bindings: mergedBindings,
  };
  if (mergedModSet.size > 0) {
    merged.customModifiers = Array.from(mergedModSet);
  }
  if (Object.keys(mergedColors).length > 0) {
    merged.categoryColors = mergedColors;
  }
  if (mergedLabels) {
    merged.categoryLabels = mergedLabels;
  }
  if (Object.keys(mergedExtra).length > 0) {
    Object.assign(merged, mergedExtra);
  }

  return {
    merged,
    conflicts,
    metadataConflicts,
    hasConflicts: conflicts.length > 0 || metadataConflicts.length > 0,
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
  readonly supplementedCount: number;
  readonly conflicts: readonly StoreSmartMergeConflict[];
}

function nonEmptyTrimmed(value: string | undefined): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function incomingActionForLocale(
  incomingKeymap: Keymap,
  inc: Binding,
  loc: ResolvedLocale,
): string | undefined {
  const explicit = nonEmptyTrimmed(inc.i18n?.[loc]?.action);
  if (explicit) return explicit;
  const incBase = resolveBaseFieldLocale(incomingKeymap, inc);
  if (incBase === loc) return nonEmptyTrimmed(inc.action);
  if (!inc.i18n && incBase === null) return nonEmptyTrimmed(inc.action);
  return undefined;
}

function incomingNoteForLocale(
  incomingKeymap: Keymap,
  inc: Binding,
  loc: ResolvedLocale,
): string | undefined {
  const entry = inc.i18n?.[loc];
  if (entry && typeof entry.note === "string") {
    return nonEmptyTrimmed(entry.note);
  }
  const incBase = resolveBaseFieldLocale(incomingKeymap, inc);
  if (incBase === loc || (!inc.i18n && incBase === null)) {
    return nonEmptyTrimmed(inc.note);
  }
  return undefined;
}

function mergeBindingWithStoreNonDestructive(
  localKeymap: Keymap,
  existing: Binding,
  incomingKeymap: Keymap,
  inc: Binding,
): {
  readonly binding: Binding;
  readonly hasConflict: boolean;
  readonly supplemented: boolean;
} {
  const localBase = resolveBaseFieldLocale(localKeymap, existing);
  const rawBaseAction = nonEmptyTrimmed(existing.action);

  const incActions: Record<ResolvedLocale, string | undefined> = {
    zh: incomingActionForLocale(incomingKeymap, inc, "zh"),
    en: incomingActionForLocale(incomingKeymap, inc, "en"),
  };

  // 若本地是无 defaultLocale 且无匹配 i18n 的旧单语绑定，仅当基础 action 严格等于商店某一语种 action 时，才能确认它对应同一操作
  let inferredLocalBase: ResolvedLocale | null = localBase;
  let ambiguousSameBase = false;
  if (inferredLocalBase === null && rawBaseAction) {
    const matchesZh = Boolean(incActions.zh && rawBaseAction === incActions.zh);
    const matchesEn = Boolean(incActions.en && rawBaseAction === incActions.en);
    if (matchesZh && !matchesEn) {
      inferredLocalBase = "zh";
    } else if (matchesEn && !matchesZh) {
      inferredLocalBase = "en";
    } else if (matchesZh && matchesEn) {
      ambiguousSameBase = true;
    }
  }

  const localActions: Record<ResolvedLocale, string | undefined> = {
    zh:
      nonEmptyTrimmed(existing.i18n?.zh?.action) ??
      (inferredLocalBase === "zh" ? rawBaseAction : undefined),
    en:
      nonEmptyTrimmed(existing.i18n?.en?.action) ??
      (inferredLocalBase === "en" ? rawBaseAction : undefined),
  };

  const actionMatches: Record<ResolvedLocale, boolean> = {
    zh: Boolean(
      localActions.zh && incActions.zh && localActions.zh === incActions.zh,
    ),
    en: Boolean(
      localActions.en && incActions.en && localActions.en === incActions.en,
    ),
  };

  const actionConflicts: Record<ResolvedLocale, boolean> = {
    zh: Boolean(
      localActions.zh && incActions.zh && localActions.zh !== incActions.zh,
    ),
    en: Boolean(
      localActions.en && incActions.en && localActions.en !== incActions.en,
    ),
  };

  // 若本地基础 action 非空，既无明确归属语种，也不匹配商店任何一门语言 -> 确认为自定义冲突动作
  const unknownBaseActionConflict =
    !localActions.zh &&
    !localActions.en &&
    Boolean(rawBaseAction) &&
    !ambiguousSameBase;

  const anyActionConflict =
    actionConflicts.zh || actionConflicts.en || unknownBaseActionConflict;
  const sameOperationConfirmed =
    !anyActionConflict &&
    (actionMatches.zh || actionMatches.en || ambiguousSameBase);

  let hasConflict = anyActionConflict;
  let supplemented = false;

  const nextI18nDraft: BindingI18n = {};
  if (existing.i18n?.zh) nextI18nDraft.zh = { ...existing.i18n.zh };
  if (existing.i18n?.en) nextI18nDraft.en = { ...existing.i18n.en };

  for (const loc of SUPPORTED_LOCALES) {
    const incEntry = inc.i18n?.[loc];
    const incAction = incActions[loc];
    const incShort = nonEmptyTrimmed(incEntry?.short);
    const incNote = incomingNoteForLocale(incomingKeymap, inc, loc);

    const localHasAction = Boolean(localActions[loc]);
    const localActionMatched = actionMatches[loc] || ambiguousSameBase;

    // 1. 同一语言 action 冲突：绝不补该语言的 action / short / note，不改变用户当前看到的文字
    if (actionConflicts[loc]) {
      continue;
    }

    // 2. 该语言在本地缺失 action：仅当已确认是同一个操作时，才能补齐另一语言的 action/short/note
    if (!localHasAction) {
      if (!sameOperationConfirmed) {
        continue;
      }
      const nextEntry: BindingLocaleText = { ...(nextI18nDraft[loc] ?? {}) };
      if (incAction && !nonEmptyTrimmed(nextEntry.action)) {
        nextEntry.action = inc.i18n?.[loc]?.action ?? incAction;
        supplemented = true;
      }
      if (incShort && !nonEmptyTrimmed(nextEntry.short)) {
        nextEntry.short = inc.i18n?.[loc]?.short ?? incShort;
        supplemented = true;
      }
      const localVisibleNote = resolveBindingNote(existing, loc, localKeymap).trim();
      if (
        nextEntry.note === undefined &&
        localVisibleNote.length === 0 &&
        incNote
      ) {
        nextEntry.note = inc.i18n?.[loc]?.note ?? incNote;
        supplemented = true;
      }
      if (
        nextEntry.action !== undefined ||
        nextEntry.short !== undefined ||
        nextEntry.note !== undefined
      ) {
        nextI18nDraft[loc] = nextEntry;
      }
      continue;
    }

    // 3. 确认同一操作（无任何语言 action 冲突）且本地已有该语言 action 与商店一致：只补缺失的 short（及无冲突时的空 note）
    if (!anyActionConflict && localActionMatched) {
      const nextEntry: BindingLocaleText = { ...(nextI18nDraft[loc] ?? {}) };
      const localShort = nonEmptyTrimmed(nextEntry.short);
      if (incShort) {
        if (!localShort) {
          nextEntry.short = inc.i18n?.[loc]?.short ?? incShort;
          supplemented = true;
        } else if (localShort !== incShort) {
          hasConflict = true;
        }
      }

      const localExplicitNote = nextEntry.note;
      const localVisibleNote = resolveBindingNote(existing, loc, localKeymap).trim();
      if (incNote) {
        if (localExplicitNote === undefined && localVisibleNote.length === 0) {
          nextEntry.note = inc.i18n?.[loc]?.note ?? incNote;
          supplemented = true;
        } else if (
          localVisibleNote.length > 0 &&
          localVisibleNote !== incNote
        ) {
          hasConflict = true;
        }
      }

      if (
        nextEntry.action !== undefined ||
        nextEntry.short !== undefined ||
        nextEntry.note !== undefined
      ) {
        nextI18nDraft[loc] = nextEntry;
      }
    }
  }

  const cleanedI18n = cleanBindingI18n(nextI18nDraft);
  const existingExtra = extractMergeUnknownFields(
    existing,
    MERGE_KNOWN_BINDING_KEYS,
  );
  const nextBinding: Binding = {
    ...existingExtra,
    mods: existing.mods,
    code: existing.code,
    action: existing.action,
    note: existing.note,
    category: existing.category,
    ...(cleanedI18n ? { i18n: cleanedI18n } : {}),
  };

  return {
    binding: nextBinding,
    hasConflict,
    supplemented,
  };
}

/**
 * 商店智能合并（面向本地已有同名软件的场景）：
 * - 默认（overwriteConflicts = false）：
 *   1. 100% 保留用户本地已有绑定与显示文本，绝不覆盖用户自定义修改；
 *   2. 仅补充本地缺失的按键；
 *   3. 对本地已有按键：按同一语言比对，仅当确认对应同一操作时才补齐缺失语言/缺失字段；
 *      本地 action 与商店同语言不一致时绝不补该语言的 action/short/note，也不补另一语言；
 * - 记录冲突清单供 UI 在导入前逐条展示；
 * - 仅当用户显式开启 overwriteConflicts = true 时，才用商店条目覆盖冲突绑定。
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
  let supplementedCount = 0;

  for (const [id, incBinding] of incomingMap.entries()) {
    const existing = localMap.get(id);
    if (!existing) {
      mergedMap.set(id, incBinding);
      addedCount += 1;
      continue;
    }

    if (bindingsEqual(existing, incBinding)) {
      skippedCount += 1;
      continue;
    }

    const analysis = mergeBindingWithStoreNonDestructive(
      local,
      existing,
      incoming,
      incBinding,
    );

    if (analysis.hasConflict) {
      conflicts.push({ id, local: existing, incoming: incBinding });
      if (overwriteConflicts) {
        mergedMap.set(id, incBinding);
        overwrittenCount += 1;
      } else {
        mergedMap.set(id, analysis.binding);
        if (analysis.supplemented) {
          supplementedCount += 1;
        }
        skippedCount += 1;
      }
    } else {
      mergedMap.set(id, analysis.binding);
      if (analysis.supplemented) {
        supplementedCount += 1;
      }
      skippedCount += 1;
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

  // categoryLabels：保留本地已有分类译名（含额外语种），仅补齐缺失分类或缺失语种
  const mergedLabels: CategoryLabelsMap = {};
  const allLabelCats = new Set<string>([
    ...Object.keys(incoming.categoryLabels ?? {}),
    ...Object.keys(local.categoryLabels ?? {}),
  ]);
  for (const cat of allLabelCats) {
    const lRec = (local.categoryLabels?.[cat] ?? {}) as Record<string, unknown>;
    const iRec = (incoming.categoryLabels?.[cat] ?? {}) as Record<string, unknown>;
    const allLocs = new Set<string>([
      ...SUPPORTED_LOCALES,
      ...Object.keys(iRec),
      ...Object.keys(lRec),
    ]);
    const entry: Record<string, unknown> = {};
    for (const loc of allLocs) {
      if (MERGE_FORBIDDEN_KEYS.has(loc)) continue;
      const val = lRec[loc] ?? iRec[loc];
      if (val !== undefined && val !== "") {
        entry[loc] = cloneMergeUnknown(val);
      }
    }
    if (Object.keys(entry).length > 0) {
      mergedLabels[cat] = entry as CategoryLabelsMap[string];
    }
  }

  const localTopExtra = extractMergeUnknownFields(local, MERGE_KNOWN_KEYMAP_KEYS);
  const merged: Keymap = {
    version: 1,
    app: local.app,
    layout: local.layout,
    ...(local.defaultLocale ? { defaultLocale: local.defaultLocale } : {}),
    bindings: mergedBindings,
  };
  if (mergedModSet.size > 0) {
    merged.customModifiers = Array.from(mergedModSet);
  }
  if (Object.keys(mergedColors).length > 0) {
    merged.categoryColors = mergedColors;
  }
  if (Object.keys(mergedLabels).length > 0) {
    merged.categoryLabels = mergedLabels;
  }
  if (Object.keys(localTopExtra).length > 0) {
    Object.assign(merged, localTopExtra);
  }

  return {
    merged,
    addedCount,
    skippedCount,
    overwrittenCount,
    supplementedCount,
    conflicts,
  };
}
