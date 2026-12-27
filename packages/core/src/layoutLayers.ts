import type { ResolvedLocale } from "./i18n.js";
import { isStandardModifier, normalizeModifiers } from "./modifiers.js";
import type {
  Binding,
  KeyboardLayout,
  KeyboardLayoutLayer,
  KeyDef,
  LayerKeyAction,
  LayerSwitchKind,
  LayerSwitchSpec,
  Modifier,
  StandardModifier,
} from "./types.js";

/**
 * 第一阶段（1a）支持的换层触发方式：
 * - 支持：mo（按住）、tt（点按切换/按住）、tg（切换）、to（跳转切换）、lt（按住切层/点按原键）
 * - 暂不支持（第二阶段）：osl（单次生效）、df（更改默认层）
 */
export const STAGE_1A_SUPPORTED_SWITCH_KINDS: ReadonlySet<LayerSwitchKind> =
  new Set<LayerSwitchKind>(["mo", "tt", "tg", "to", "lt"]);

const MAX_LAYER_SWITCH_DEPTH = 4;

const SWITCH_USABILITY_RANK: Readonly<Record<LayerSwitchKind, number>> = {
  mo: 0,
  lt: 0,
  tt: 1,
  osl: 2,
  tg: 3,
  to: 4,
  df: 5,
};

export interface EffectiveKeyOnStack {
  readonly keyId: string;
  readonly keyDef: KeyDef;
  /** 实际生效的层号（0 为基础层） */
  readonly sourceLayer: number;
  readonly code?: string;
  /** 该层此物理键输出时自动附带的修饰键集合 */
  readonly mods?: readonly StandardModifier[];
  readonly label?: string;
  readonly layerSwitch?: LayerSwitchSpec;
  /** 顶层为透明键且穿透到下层生效 */
  readonly penetrated: boolean;
  /** 遇到 KC_NO / &none 被明确阻断 */
  readonly blocked: boolean;
  /** 无法识别的固件键码（宏、自定义、未知 QK_* 等） */
  readonly unrecognized?: boolean;
  readonly rawToken?: string;
}

export interface KeyAccessTriggerStep {
  readonly keyId: string;
  readonly keyLabel: string;
  readonly kind: LayerSwitchKind;
  readonly targetLayer: number;
  readonly fromLayer: number;
}

export interface KeyAccessPath {
  readonly source: "layer" | "manual";
  readonly triggers: readonly KeyAccessTriggerStep[];
  readonly targetKeyId: string;
  readonly targetKeyDef: KeyDef;
  readonly targetLayer: number;
  /** 该路径激活的层集合（升序，始终包含 0） */
  readonly activeLayers: readonly number[];
  /** 是否经由透明键穿透到达 */
  readonly penetrated: boolean;
  /** 该物理键自身输出的修饰键集合（如 MEH(KC_P) -> ["Ctrl","Shift","Alt"]） */
  readonly outputMods?: readonly StandardModifier[];
  /** 除该键自身输出修饰键外，仍需手动按住的剩余修饰键 */
  readonly manualMods?: readonly Modifier[];
  /** 需要同时/依次按下的物理键总数（换层键数 + 需手按修饰键数 + 目标键 1） */
  readonly physicalKeyCount?: number;
  readonly modifiersAvailable: boolean;
  readonly unavailableModifiers: readonly Modifier[];
}

export type LogicalKeyResolution =
  | {
      readonly status: "direct";
      readonly code: string;
      readonly keyId: string;
      readonly keyDef: KeyDef;
    }
  | {
      readonly status: "layered";
      readonly code: string;
      readonly primary: KeyAccessPath;
      readonly alternatives: readonly KeyAccessPath[];
      readonly blockedPaths: readonly KeyAccessPath[];
    }
  | {
      readonly status: "modifier-unavailable";
      readonly code: string;
      readonly blockedPaths: readonly KeyAccessPath[];
      readonly unavailableModifiers: readonly Modifier[];
    }
  | {
      readonly status: "missing";
      readonly code: string;
    };

function inferStdModFromCode(code: string | undefined): Modifier | undefined {
  if (!code) return undefined;
  if (code === "ControlLeft" || code === "ControlRight") return "Ctrl";
  if (code === "ShiftLeft" || code === "ShiftRight") return "Shift";
  if (code === "AltLeft" || code === "AltRight") return "Alt";
  if (code === "MetaLeft" || code === "MetaRight") return "Meta";
  return undefined;
}

/**
 * 为单个物理键生成确定性稳定标识（不依赖 layout.keys 数组下标）：
 * 1. 若已有合法 id，原样返回；
 * 2. 若带矩阵坐标 matrix: [row, col]，返回 "${row},${col}"；
 * 3. 否则按物理几何坐标与基础键值确定性生成 "k:${round(x*100)}_${round(y*100)}_${code}"。
 */
export function generateDeterministicKeyId(
  keyDef: Pick<KeyDef, "id" | "matrix" | "x" | "y" | "code">,
): string {
  if (typeof keyDef.id === "string" && keyDef.id.trim().length > 0) {
    return keyDef.id.trim();
  }
  if (
    Array.isArray(keyDef.matrix) &&
    keyDef.matrix.length === 2 &&
    Number.isInteger(keyDef.matrix[0]) &&
    Number.isInteger(keyDef.matrix[1])
  ) {
    return `${keyDef.matrix[0]},${keyDef.matrix[1]}`;
  }
  const rx = Math.round(keyDef.x * 100);
  const ry = Math.round(keyDef.y * 100);
  const safeCode = keyDef.code.trim().replace(/[^A-Za-z0-9_-]/g, "") || "blank";
  return `k:${rx}_${ry}_${safeCode}`;
}

export interface LayoutKeyIdIndex {
  readonly byId: ReadonlyMap<string, KeyDef>;
  readonly idByKey: ReadonlyMap<KeyDef, string>;
  readonly orderedIds: readonly string[];
}

/**
 * 为配列中所有物理键构建稳定的 id 索引（仅在几何与键值完全碰撞时追加 ~2 / ~3 后缀）。
 */
export function buildLayoutKeyIdIndex(layout: KeyboardLayout): LayoutKeyIdIndex {
  const byId = new Map<string, KeyDef>();
  const idByKey = new Map<KeyDef, string>();
  const orderedIds: string[] = [];
  const used = new Set<string>();

  for (const keyDef of layout.keys) {
    const baseId = generateDeterministicKeyId(keyDef);
    let uniqueId = baseId;
    if (used.has(uniqueId)) {
      let suffix = 2;
      while (used.has(`${baseId}~${suffix}`)) {
        suffix += 1;
      }
      uniqueId = `${baseId}~${suffix}`;
    }
    used.add(uniqueId);
    byId.set(uniqueId, keyDef);
    idByKey.set(keyDef, uniqueId);
    orderedIds.push(uniqueId);
  }

  return { byId, idByKey, orderedIds };
}

/**
 * 返回所有物理键均已填充稳定 id 的配列副本（不修改原数组；保留所有未知字段）。
 */
export function ensureLayoutKeyIds(layout: KeyboardLayout): KeyboardLayout {
  const index = buildLayoutKeyIdIndex(layout);
  let changed = false;
  const nextKeys = layout.keys.map((keyDef) => {
    const stableId = index.idByKey.get(keyDef)!;
    if (keyDef.id === stableId) return keyDef;
    changed = true;
    return {
      ...keyDef,
      id: stableId,
    };
  });
  if (!changed) return layout;
  return {
    ...layout,
    keys: nextKeys,
  };
}

export function getKeyDefById(
  layout: KeyboardLayout,
  keyId: string,
): KeyDef | undefined {
  return buildLayoutKeyIdIndex(layout).byId.get(keyId);
}

/**
 * 从基础层键码（如 MO1、TT2、TG1、TO2）回退推断换层语义（仅在 layers[0] 未显式声明时作为兜底）。
 */
export function inferLayerSwitchFromCode(
  code: string | undefined,
): LayerSwitchSpec | undefined {
  if (!code) return undefined;
  const m = code.trim().match(/^(MO|TG|TO|TT|OSL|DF)(\d{1,2})$/i);
  if (!m) return undefined;
  const kind = m[1]!.toLowerCase() as LayerSwitchKind;
  const targetLayer = Number.parseInt(m[2]!, 10);
  if (!Number.isInteger(targetLayer) || targetLayer < 0) return undefined;
  return { kind, targetLayer };
}

export function formatLayerSwitchMode(
  kind: LayerSwitchKind,
  locale: ResolvedLocale = "zh",
): string {
  const zh = locale === "zh";
  switch (kind) {
    case "mo":
      return zh ? "按住" : "Hold";
    case "tg":
      return zh ? "切换" : "Toggle";
    case "to":
      return zh ? "跳转切换" : "Switch to";
    case "tt":
      return zh ? "点按切换 / 按住" : "Tap-toggle / Hold";
    case "lt":
      return zh ? "按住切层（点按输出原键）" : "Hold for layer / Tap key";
    case "osl":
      return zh ? "单次生效" : "One-shot";
    case "df":
      return zh ? "设为默认层" : "Default layer";
  }
}

export function formatLayerSwitchState(
  kind: LayerSwitchKind,
  locale: ResolvedLocale = "zh",
  options: { readonly compact?: boolean } = {},
): string {
  const zh = locale === "zh";
  if (options.compact) {
    if (kind === "mo" || kind === "lt") {
      return zh ? "按住切层" : "Hold";
    }
    return zh ? "切层中" : "Layer";
  }
  switch (kind) {
    case "mo":
    case "lt":
      return zh ? "按住" : "Held";
    case "tg":
    case "to":
      return zh ? "已切换" : "Toggled";
    case "tt":
      return zh ? "按住 / 已切换" : "Held / Toggled";
    case "osl":
      return zh ? "单次生效" : "One-shot";
    case "df":
      return zh ? "默认层" : "Default";
  }
}

export function formatAccessPathLabel(path: KeyAccessPath): string {
  const parts: string[] = [];
  if (
    path.outputMods &&
    path.outputMods.length > 0 &&
    path.manualMods &&
    path.manualMods.length > 0
  ) {
    parts.push(...path.manualMods);
  }
  for (const t of path.triggers) {
    parts.push(t.keyLabel);
  }
  parts.push(path.targetKeyDef.label || path.targetKeyDef.code);
  return parts.join("+");
}

function buildLayerMap(
  layout: KeyboardLayout,
): Map<number, KeyboardLayoutLayer> {
  const map = new Map<number, KeyboardLayoutLayer>();
  for (const layer of layout.layers ?? []) {
    if (Number.isInteger(layer.index) && layer.index >= 0) {
      map.set(layer.index, layer);
    }
  }
  return map;
}

function normalizeActiveStack(activeLayerStack: readonly number[]): number[] {
  const set = new Set<number>([0]);
  for (const idx of activeLayerStack) {
    if (Number.isInteger(idx) && idx >= 0) {
      set.add(idx);
    }
  }
  return Array.from(set).sort((a, b) => a - b);
}

/**
 * 在给定的激活层集合（如 [0, 2] 或 [0, 1, 2]）下，从高到低解析单个物理键的有效输出：
 * - 遇到 blocked (KC_NO / &none) 立即阻断，不再向下穿透；
 * - 遇到 transparent (KC_TRNS / &trans) 或该层未声明该键，继续向激活集合内的更低层穿透；
 * - 最终落到第 0 层基础键位。
 */
export function resolveEffectiveKeyOnStack(
  layout: KeyboardLayout,
  keyId: string,
  activeLayerStack: readonly number[],
  precomputedIndex?: LayoutKeyIdIndex,
  precomputedLayerMap?: ReadonlyMap<number, KeyboardLayoutLayer>,
): EffectiveKeyOnStack | undefined {
  const index = precomputedIndex ?? buildLayoutKeyIdIndex(layout);
  const keyDef = index.byId.get(keyId);
  if (!keyDef) return undefined;

  const layerMap = precomputedLayerMap ?? buildLayerMap(layout);
  const sortedAsc = normalizeActiveStack(activeLayerStack);
  const topLayer = sortedAsc[sortedAsc.length - 1] ?? 0;

  for (let i = sortedAsc.length - 1; i >= 0; i -= 1) {
    const layerIdx = sortedAsc[i]!;
    const layer = layerMap.get(layerIdx);
    const action: LayerKeyAction | undefined = layer?.keys[keyId];

    if (layerIdx > 0) {
      if (!action || action.transparent) {
        continue;
      }
      if (action.blocked) {
        return {
          keyId,
          keyDef,
          sourceLayer: layerIdx,
          penetrated: layerIdx < topLayer,
          blocked: true,
        };
      }
      return {
        keyId,
        keyDef,
        sourceLayer: layerIdx,
        code: action.code,
        ...(action.mods && action.mods.length > 0 ? { mods: action.mods } : {}),
        label: action.label ?? action.code,
        layerSwitch: action.layerSwitch,
        penetrated: layerIdx < topLayer,
        blocked: false,
        ...(action.unrecognized ? { unrecognized: true } : {}),
        ...(action.rawToken ? { rawToken: action.rawToken } : {}),
      };
    }

    // layerIdx === 0（基础层）
    if (action?.blocked) {
      return {
        keyId,
        keyDef,
        sourceLayer: 0,
        penetrated: topLayer > 0,
        blocked: true,
      };
    }
    const baseCode = action?.code ?? keyDef.code;
    const baseLabel = action?.label ?? keyDef.label;
    const baseSwitch = action?.layerSwitch ?? inferLayerSwitchFromCode(baseCode);
    return {
      keyId,
      keyDef,
      sourceLayer: 0,
      code: baseCode,
      ...(action?.mods && action.mods.length > 0 ? { mods: action.mods } : {}),
      label: baseLabel,
      layerSwitch: baseSwitch,
      penetrated: topLayer > 0,
      blocked: false,
      ...(action?.unrecognized ? { unrecognized: true } : {}),
      ...(action?.rawToken ? { rawToken: action.rawToken } : {}),
    };
  }

  return undefined;
}

/**
 * 批量计算激活层集合下整块键盘的有效输出（供 UI 切换配列层重画键帽）。
 */
export function resolveEffectiveLayerKeys(
  layout: KeyboardLayout,
  activeLayerStack: readonly number[],
): EffectiveKeyOnStack[] {
  const index = buildLayoutKeyIdIndex(layout);
  const layerMap = buildLayerMap(layout);
  const results: EffectiveKeyOnStack[] = [];
  for (const keyId of index.orderedIds) {
    const eff = resolveEffectiveKeyOnStack(
      layout,
      keyId,
      activeLayerStack,
      index,
      layerMap,
    );
    if (eff) results.push(eff);
  }
  return results;
}

/**
 * 检查在指定激活层集合下，绑定所需的全部修饰键（标准修饰键或自定义修饰键）
 * 是否在未被占用的物理键位上仍然可用。
 */
export function checkModifiersAvailableOnStack(
  layout: KeyboardLayout,
  mods: readonly Modifier[],
  activeLayerStack: readonly number[],
  occupiedKeyIds: ReadonlySet<string> = new Set(),
  precomputedIndex?: LayoutKeyIdIndex,
  precomputedLayerMap?: ReadonlyMap<number, KeyboardLayoutLayer>,
): {
  readonly available: boolean;
  readonly unavailableModifiers: readonly Modifier[];
} {
  if (mods.length === 0) {
    return { available: true, unavailableModifiers: [] };
  }

  const index = precomputedIndex ?? buildLayoutKeyIdIndex(layout);
  const layerMap = precomputedLayerMap ?? buildLayerMap(layout);

  const availableStdMods = new Set<Modifier>();
  const availableCodes = new Set<string>();

  for (const keyId of index.orderedIds) {
    if (occupiedKeyIds.has(keyId)) continue;
    const keyDef = index.byId.get(keyId);
    if (!keyDef || keyDef.d === true) continue;
    const eff = resolveEffectiveKeyOnStack(
      layout,
      keyId,
      activeLayerStack,
      index,
      layerMap,
    );
    if (!eff || eff.blocked || !eff.code) continue;
    availableCodes.add(eff.code);
    const stdMod = inferStdModFromCode(eff.code);
    if (stdMod) {
      availableStdMods.add(stdMod);
    }
  }

  const unavailable: Modifier[] = [];
  for (const mod of mods) {
    // 仅校验标准修饰键（Ctrl/Shift/Alt/Meta）；自定义修饰键（如 Space/CapsLock 或虚拟修饰层）不误报不可用
    if (!isStandardModifier(mod)) continue;
    if (!availableStdMods.has(mod)) {
      unavailable.push(mod);
    }
  }

  return {
    available: unavailable.length === 0,
    unavailableModifiers: unavailable,
  };
}

function matchOutputModsSubset(
  requiredMods: readonly Modifier[],
  outputMods: readonly StandardModifier[] | undefined,
): { matched: boolean; remainingMods: Modifier[] } {
  if (!outputMods || outputMods.length === 0) {
    return { matched: true, remainingMods: [...requiredMods] };
  }
  const reqSet = new Set<Modifier>(requiredMods);
  for (const outMod of outputMods) {
    if (!reqSet.has(outMod)) {
      return { matched: false, remainingMods: [] };
    }
  }
  const outSet = new Set<Modifier>(outputMods);
  return {
    matched: true,
    remainingMods: requiredMods.filter((m) => !outSet.has(m)),
  };
}

function compareAccessPaths(a: KeyAccessPath, b: KeyAccessPath): number {
  const countA = a.physicalKeyCount ?? a.triggers.length + 1;
  const countB = b.physicalKeyCount ?? b.triggers.length + 1;
  if (countA !== countB) {
    return countA - countB;
  }
  if (a.triggers.length !== b.triggers.length) {
    return a.triggers.length - b.triggers.length;
  }
  if (a.source !== b.source) {
    return a.source === "layer" ? -1 : 1;
  }
  const rankA = a.triggers.reduce(
    (sum, t) => sum + (SWITCH_USABILITY_RANK[t.kind] ?? 9),
    0,
  );
  const rankB = b.triggers.reduce(
    (sum, t) => sum + (SWITCH_USABILITY_RANK[t.kind] ?? 9),
    0,
  );
  if (rankA !== rankB) {
    return rankA - rankB;
  }
  if (a.targetLayer !== b.targetLayer) {
    return a.targetLayer - b.targetLayer;
  }
  return a.targetKeyId.localeCompare(b.targetKeyId);
}

/**
 * 反向解析绑定（逻辑键 + 可选修饰键）在当前配列上的可达方式：
 * 1. 收集基础层直按路径（含基础层自身带组合修饰输出的键）与各可达配列层的输出路径（支持输出修饰集合 O ⊆ M，剩余修饰 M\O 仍需手按）；
 * 2. 按“需要同时/依次按下的物理键数量最少”排序，其次按换层次数、换层方式易用度与层号；
 * 3. 若最优可用路径为基础层普通直按（triggers 为空且无内建修饰输出），返回 status: "direct"；
 * 4. 否则返回 status: "layered"（包含主路径 primary 与其余合法路径 alternatives）；
 * 5. 若仅存在修饰键不可用的路径，返回 status: "modifier-unavailable"；
 * 6. 均找不到则返回 status: "missing"。
 */
export function resolveBindingInLayout(
  layout: KeyboardLayout,
  logicalCode: string,
  mods: readonly Modifier[] = [],
): LogicalKeyResolution {
  const index = buildLayoutKeyIdIndex(layout);
  const layerMap = buildLayerMap(layout);
  const normalizedMods = normalizeModifiers(mods);

  const candidatePaths: KeyAccessPath[] = [];

  // 1. 基础层直按候选路径
  for (const keyId of index.orderedIds) {
    const keyDef = index.byId.get(keyId)!;
    if (keyDef.d === true) continue;
    const eff0 = resolveEffectiveKeyOnStack(layout, keyId, [0], index, layerMap);
    if (!eff0 || eff0.blocked || eff0.unrecognized || eff0.code !== logicalCode) {
      continue;
    }
    const subset = matchOutputModsSubset(normalizedMods, eff0.mods);
    if (!subset.matched) continue;

    // 无修饰键且基础层直按仅需 1 键：不可能有更短路径，直接返回 direct
    if (normalizedMods.length === 0 && (!eff0.mods || eff0.mods.length === 0)) {
      return {
        status: "direct",
        code: logicalCode,
        keyId,
        keyDef,
      };
    }

    const occupied = new Set<string>([keyId]);
    const modCheck = checkModifiersAvailableOnStack(
      layout,
      subset.remainingMods,
      [0],
      occupied,
      index,
      layerMap,
    );

    candidatePaths.push({
      source: "layer",
      triggers: [],
      targetKeyId: keyId,
      targetKeyDef: keyDef,
      targetLayer: 0,
      activeLayers: [0],
      penetrated: false,
      ...(eff0.mods && eff0.mods.length > 0 ? { outputMods: eff0.mods } : {}),
      manualMods: subset.remainingMods,
      physicalKeyCount: subset.remainingMods.length + 1,
      modifiersAvailable: modCheck.available,
      unavailableModifiers: modCheck.unavailableModifiers,
    });
  }

  // 2. 多层 BFS 搜索（按激活层集合穿透，支持组合键输出 O ⊆ M）
  if (layerMap.size > 0) {
    interface BfsState {
      readonly activeLayers: readonly number[];
      readonly triggers: readonly KeyAccessTriggerStep[];
      readonly visitedStackKeys: ReadonlySet<string>;
    }

    const queue: BfsState[] = [
      {
        activeLayers: [0],
        triggers: [],
        visitedStackKeys: new Set(["0"]),
      },
    ];
    const bestDepthByStackKey = new Map<string, number>([["0", 0]]);

    while (queue.length > 0) {
      const state = queue.shift()!;
      const depth = state.triggers.length;

      // 在非基础层状态下检查本激活集合是否能输出目标逻辑键（或其修饰子集）
      if (depth > 0) {
        const occupiedTriggers = new Set<string>(
          state.triggers
            .filter((t) => t.kind === "mo" || t.kind === "lt")
            .map((t) => t.keyId),
        );

        for (const keyId of index.orderedIds) {
          const keyDef = index.byId.get(keyId)!;
          if (keyDef.d === true) continue;
          const eff = resolveEffectiveKeyOnStack(
            layout,
            keyId,
            state.activeLayers,
            index,
            layerMap,
          );
          if (!eff || eff.blocked || eff.unrecognized || eff.code !== logicalCode) {
            continue;
          }
          const subset = matchOutputModsSubset(normalizedMods, eff.mods);
          if (!subset.matched) continue;

          const occupied = new Set<string>(occupiedTriggers);
          occupied.add(keyId);
          const modCheck = checkModifiersAvailableOnStack(
            layout,
            subset.remainingMods,
            state.activeLayers,
            occupied,
            index,
            layerMap,
          );

          candidatePaths.push({
            source: "layer",
            triggers: state.triggers,
            targetKeyId: keyId,
            targetKeyDef: keyDef,
            targetLayer: eff.sourceLayer,
            activeLayers: state.activeLayers,
            penetrated: eff.penetrated,
            ...(eff.mods && eff.mods.length > 0 ? { outputMods: eff.mods } : {}),
            manualMods: subset.remainingMods,
            physicalKeyCount:
              state.triggers.length + subset.remainingMods.length + 1,
            modifiersAvailable: modCheck.available,
            unavailableModifiers: modCheck.unavailableModifiers,
          });
        }
      }

      if (depth >= MAX_LAYER_SWITCH_DEPTH) continue;

      // 扩展从当前激活层集合出发的换层边
      for (const keyId of index.orderedIds) {
        const keyDef = index.byId.get(keyId)!;
        if (keyDef.d === true) continue;
        const eff = resolveEffectiveKeyOnStack(
          layout,
          keyId,
          state.activeLayers,
          index,
          layerMap,
        );
        if (!eff || eff.blocked || !eff.layerSwitch) continue;

        const { kind, targetLayer } = eff.layerSwitch;
        // 第一阶段仅支持 mo/tt/tg/to/lt；明确跳过 df / osl
        if (!STAGE_1A_SUPPORTED_SWITCH_KINDS.has(kind)) continue;
        if (targetLayer <= 0 || !layerMap.has(targetLayer)) continue;
        // 循环保护：不重复激活已在当前激活集合中的层
        if (state.activeLayers.includes(targetLayer)) continue;

        const nextActiveLayers =
          kind === "to"
            ? normalizeActiveStack([0, targetLayer])
            : normalizeActiveStack([...state.activeLayers, targetLayer]);
        const nextStackKey = nextActiveLayers.join(",");

        if (state.visitedStackKeys.has(nextStackKey)) continue;
        const nextDepth = depth + 1;
        const prevBest = bestDepthByStackKey.get(nextStackKey);
        if (prevBest !== undefined && prevBest < nextDepth) continue;
        bestDepthByStackKey.set(nextStackKey, nextDepth);

        const nextVisited = new Set(state.visitedStackKeys);
        nextVisited.add(nextStackKey);

        queue.push({
          activeLayers: nextActiveLayers,
          triggers: [
            ...state.triggers,
            {
              keyId,
              keyLabel: keyDef.label || keyDef.code,
              kind,
              targetLayer,
              fromLayer: eff.sourceLayer,
            },
          ],
          visitedStackKeys: nextVisited,
        });
      }
    }
  }

  // 3. 配列内手动映射（manualMappings，按稳定 keyId 引用）
  for (const mapping of layout.manualMappings ?? []) {
    if (mapping.code !== logicalCode) continue;
    const targetKeyDef = index.byId.get(mapping.targetKeyId);
    if (!targetKeyDef || targetKeyDef.d === true) continue;

    const triggerSteps: KeyAccessTriggerStep[] = [];
    let allTriggersValid = mapping.triggers.length > 0;
    for (const trig of mapping.triggers) {
      const trigDef = index.byId.get(trig.keyId);
      if (!trigDef || trigDef.d === true) {
        allTriggersValid = false;
        break;
      }
      triggerSteps.push({
        keyId: trig.keyId,
        keyLabel: trigDef.label || trigDef.code,
        kind: trig.kind,
        targetLayer: mapping.layerIndex ?? 1,
        fromLayer: 0,
      });
    }
    if (!allTriggersValid) continue;

    const activeLayers =
      mapping.layerIndex !== undefined && layerMap.has(mapping.layerIndex)
        ? normalizeActiveStack([0, mapping.layerIndex])
        : [0];
    const occupied = new Set<string>([
      mapping.targetKeyId,
      ...triggerSteps.map((t) => t.keyId),
    ]);
    const modCheck = checkModifiersAvailableOnStack(
      layout,
      mods,
      activeLayers,
      occupied,
      index,
      layerMap,
    );

    candidatePaths.push({
      source: "manual",
      triggers: triggerSteps,
      targetKeyId: mapping.targetKeyId,
      targetKeyDef,
      targetLayer: mapping.layerIndex ?? 1,
      activeLayers,
      penetrated: false,
      manualMods: normalizedMods,
      physicalKeyCount: triggerSteps.length + normalizedMods.length + 1,
      modifiersAvailable: modCheck.available,
      unavailableModifiers: modCheck.unavailableModifiers,
    });
  }

  // 4. 去重并按确定性规则排序
  const dedupedBySig = new Map<string, KeyAccessPath>();
  for (const p of candidatePaths) {
    const sig = `${p.triggers.map((t) => `${t.keyId}:${t.kind}:${t.targetLayer}`).join(">")}->${p.targetKeyId}:${(p.outputMods ?? []).join("+")}`;
    const existing = dedupedBySig.get(sig);
    if (!existing || compareAccessPaths(p, existing) < 0) {
      dedupedBySig.set(sig, p);
    }
  }

  const allPaths = Array.from(dedupedBySig.values()).sort(compareAccessPaths);
  const usablePaths = allPaths.filter((p) => p.modifiersAvailable);
  const blockedPaths = allPaths.filter((p) => !p.modifiersAvailable);

  if (usablePaths.length > 0) {
    const best = usablePaths[0]!;
    // 最优可用路径是基础层普通直按（无需换层且无内建修饰输出），返回 direct 保持既有契约
    if (
      best.triggers.length === 0 &&
      best.targetLayer === 0 &&
      (!best.outputMods || best.outputMods.length === 0)
    ) {
      return {
        status: "direct",
        code: logicalCode,
        keyId: best.targetKeyId,
        keyDef: best.targetKeyDef,
      };
    }
    return {
      status: "layered",
      code: logicalCode,
      primary: best,
      alternatives: usablePaths.slice(1),
      blockedPaths,
    };
  }

  if (blockedPaths.length > 0) {
    return {
      status: "modifier-unavailable",
      code: logicalCode,
      blockedPaths,
      unavailableModifiers: blockedPaths[0]!.unavailableModifiers,
    };
  }

  return {
    status: "missing",
    code: logicalCode,
  };
}

/**
 * 快捷入口：不带修饰键约束时反向解析逻辑键在当前配列上的可达方式。
 */
export function resolveLogicalKeyInLayout(
  layout: KeyboardLayout,
  logicalCode: string,
): LogicalKeyResolution {
  return resolveBindingInLayout(layout, logicalCode, []);
}

export interface ReachableLayoutLayerSummary {
  readonly layerIndex: number;
  readonly name: string;
  readonly count: number;
  readonly triggerKinds: Readonly<Record<string, LayerSwitchKind>>;
}

/**
 * 统计给定绑定集合中，确有经由换层可达的非基础配列层（仅当至少存在 1 条 layered 绑定时返回非空）。
 * 供工作台与 Obsidian/StackedKeymapView 按需渲染「配列层」分段控件。
 */
export function collectReachableLayoutLayers(
  layout: KeyboardLayout,
  bindings: readonly Binding[],
): ReachableLayoutLayerSummary[] {
  const layerNameByIdx = new Map<number, string>();
  for (const l of layout.layers ?? []) {
    if (l.name?.trim()) {
      layerNameByIdx.set(l.index, l.name.trim());
    }
  }

  const byLayer = new Map<
    number,
    { count: number; triggerKinds: Record<string, LayerSwitchKind> }
  >();

  for (const b of bindings) {
    const res = resolveBindingInLayout(layout, b.code, b.mods);
    if (res.status !== "layered") continue;
    const layerIdx = res.primary.targetLayer;
    if (layerIdx <= 0) continue;
    let entry = byLayer.get(layerIdx);
    if (!entry) {
      entry = { count: 0, triggerKinds: {} };
      byLayer.set(layerIdx, entry);
    }
    entry.count += 1;
    for (const trig of res.primary.triggers) {
      if (!entry.triggerKinds[trig.keyId]) {
        entry.triggerKinds[trig.keyId] = trig.kind;
      }
    }
  }

  return Array.from(byLayer.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([layerIndex, info]) => ({
      layerIndex,
      name: layerNameByIdx.get(layerIndex) ?? `L${layerIndex}`,
      count: info.count,
      triggerKinds: info.triggerKinds,
    }));
}

export interface ProjectedLayoutLayerView {
  readonly layout: KeyboardLayout;
  readonly activeLayerIndex: number;
  /** 激活该层的换层物理键 keyId -> 换层方式 */
  readonly triggerKeyStates: Readonly<Record<string, LayerSwitchKind>>;
  /** 该层上处于透明穿透（淡显基础层）状态的物理键 keyId 集合 */
  readonly transparentKeyIds: ReadonlySet<string>;
  /** 该层上被 KC_NO / &none 阻断的物理键 keyId 集合 */
  readonly blockedKeyIds: ReadonlySet<string>;
  /** 该层上附带输出修饰键的物理键 keyId -> 修饰键集合（如 MEH(KC_P) -> ["Ctrl","Shift","Alt"]） */
  readonly keyOutputMods: Readonly<Record<string, readonly StandardModifier[]>>;
  /** 该层上无法识别的固件键码物理键 keyId 集合 */
  readonly unrecognizedKeyIds: ReadonlySet<string>;
  /** 该层上保留原始固件 token 的物理键 keyId -> rawToken */
  readonly keyRawTokens: Readonly<Record<string, string>>;
}

/**
 * 将配列投影到指定配列层（0 为基础层原样返回并收集输出修饰/未识别元数据；> 0 时按有效层输出重画各物理键，
 * 同时返回激活的换层键、透明穿透键、阻断键、组合键输出修饰与未识别键集合，供画布、稀疏层与 SVG 导出共享）。
 */
export function projectLayoutForLayer(
  layout: KeyboardLayout,
  activeLayerIndex: number,
): ProjectedLayoutLayerView {
  const index = buildLayoutKeyIdIndex(layout);
  const layerMap = buildLayerMap(layout);
  const keyOutputMods: Record<string, readonly StandardModifier[]> = {};
  const unrecognizedKeyIds = new Set<string>();
  const keyRawTokens: Record<string, string> = {};

  if (!Number.isInteger(activeLayerIndex) || activeLayerIndex <= 0) {
    if (layerMap.has(0)) {
      const layer0 = layerMap.get(0)!;
      for (const keyId of index.orderedIds) {
        const action = layer0.keys[keyId];
        if (!action) continue;
        if (action.mods && action.mods.length > 0) {
          keyOutputMods[keyId] = action.mods;
        }
        if (action.unrecognized) {
          unrecognizedKeyIds.add(keyId);
        }
        if (action.rawToken) {
          keyRawTokens[keyId] = action.rawToken;
        }
      }
    }
    return {
      layout,
      activeLayerIndex: 0,
      triggerKeyStates: {},
      transparentKeyIds: new Set(),
      blockedKeyIds: new Set(),
      keyOutputMods,
      unrecognizedKeyIds,
      keyRawTokens,
    };
  }

  const triggerKeyStates: Record<string, LayerSwitchKind> = {};
  const transparentKeyIds = new Set<string>();
  const blockedKeyIds = new Set<string>();

  const activeLayerObj = layerMap.get(activeLayerIndex);
  const hasExplicitActiveLayerOutput = (keyId: string): boolean => {
    const action = activeLayerObj?.keys[keyId];
    if (!action || action.transparent || action.blocked) return false;
    if (
      action.layerSwitch &&
      action.layerSwitch.targetLayer === activeLayerIndex
    ) {
      return false;
    }
    return Boolean(action.code);
  };

  // 收集基础层或手动映射中指向 activeLayerIndex 的换层键
  const candidateTriggers: Array<{ keyId: string; kind: LayerSwitchKind }> = [];
  const seenCandidateIds = new Set<string>();
  for (const keyId of index.orderedIds) {
    const eff0 = resolveEffectiveKeyOnStack(layout, keyId, [0], index, layerMap);
    if (
      eff0?.layerSwitch &&
      STAGE_1A_SUPPORTED_SWITCH_KINDS.has(eff0.layerSwitch.kind) &&
      eff0.layerSwitch.targetLayer === activeLayerIndex
    ) {
      seenCandidateIds.add(keyId);
      candidateTriggers.push({ keyId, kind: eff0.layerSwitch.kind });
    }
  }
  const manualByTargetId = new Map<string, string>();
  for (const m of layout.manualMappings ?? []) {
    if ((m.layerIndex ?? 1) !== activeLayerIndex) continue;
    manualByTargetId.set(m.targetKeyId, m.code);
    for (const t of m.triggers) {
      if (!seenCandidateIds.has(t.keyId)) {
        seenCandidateIds.add(t.keyId);
        candidateTriggers.push({ keyId: t.keyId, kind: t.kind });
      }
    }
  }

  // 1) 若目标层自身为该物理位定义了独立输出（非透明/非阻断/非同层切层），优先允许编辑该输出；
  // 2) 若存在多个切层入口（例如同时有 MO(1) 与 LT(1, A)），LT/TG/TO 键在经由其他入口进入目标层时仍可正常使用，不再一刀切锁死。
  const hasMultipleTriggers = candidateTriggers.length > 1;
  for (const cand of candidateTriggers) {
    if (hasExplicitActiveLayerOutput(cand.keyId)) continue;
    if (
      hasMultipleTriggers &&
      (cand.kind === "lt" || cand.kind === "tg" || cand.kind === "to")
    ) {
      continue;
    }
    triggerKeyStates[cand.keyId] = cand.kind;
  }

  const hasLayerData = layerMap.has(activeLayerIndex);
  const effectiveKeys = resolveEffectiveLayerKeys(
    layout,
    hasLayerData ? [0, activeLayerIndex] : [0],
  );

  const projectedKeys: KeyDef[] = effectiveKeys.map((eff) => {
    const keyId = eff.keyId;
    const isTrigger = keyId in triggerKeyStates;
    const manualCode = manualByTargetId.get(keyId);

    if (isTrigger) {
      return {
        ...eff.keyDef,
        id: keyId,
      };
    }

    if (manualCode && (!hasLayerData || eff.penetrated)) {
      return {
        ...eff.keyDef,
        id: keyId,
        code: manualCode,
        label: manualCode,
        subLabel: eff.keyDef.label || undefined,
      };
    }

    if (eff.blocked) {
      blockedKeyIds.add(keyId);
      return {
        ...eff.keyDef,
        id: keyId,
        code: `Blocked_${keyId}`,
        label: "",
        subLabel: undefined,
      };
    }

    if (eff.penetrated || !hasLayerData) {
      transparentKeyIds.add(keyId);
      return {
        ...eff.keyDef,
        id: keyId,
      };
    }

    const nextCode = eff.code ?? eff.keyDef.code;
    const nextLabel = eff.label ?? nextCode;
    if (eff.mods && eff.mods.length > 0) {
      keyOutputMods[keyId] = eff.mods;
    }
    if (eff.unrecognized) {
      unrecognizedKeyIds.add(keyId);
    }
    if (eff.rawToken) {
      keyRawTokens[keyId] = eff.rawToken;
    }
    return {
      ...eff.keyDef,
      id: keyId,
      code: nextCode,
      label: nextLabel,
      subLabel:
        eff.keyDef.label && eff.keyDef.label !== nextLabel
          ? eff.keyDef.label
          : undefined,
    };
  });

  return {
    layout: {
      ...layout,
      keys: projectedKeys,
    },
    activeLayerIndex,
    triggerKeyStates,
    transparentKeyIds,
    blockedKeyIds,
    keyOutputMods,
    unrecognizedKeyIds,
    keyRawTokens,
  };
}
