import { isKeyHeldAsModifier } from "./modifiers.js";
import { isMouseActionCode } from "./mouseActions.js";
import type { Binding, KeyboardLayout, KeyDef, Modifier } from "./types.js";

export const MIN_SPARSE_LAYER_THRESHOLD = 1;
export const MAX_SPARSE_LAYER_THRESHOLD = 12;
export const DEFAULT_SPARSE_LAYER_THRESHOLD = 6;

export type KeyboardZone = "function" | "main" | "nav" | "numpad";
export type LayerDisplayMode = "full" | "sparse" | "zoned" | "mouse-only";

export interface SparseKeyItem {
  readonly keyDef: KeyDef;
  readonly binding: Binding;
}

export interface LayerDisplayOptions {
  /** 「完整键盘」开启时为 true：显示全部区域与按键，以下精简规则均不生效 */
  readonly fullKeyboard: boolean;
  /** 「少量快捷键时紧凑显示」开关，默认 true */
  readonly sparseLayerCompact?: boolean;
  /** 稀疏层判定阈值（1–12，默认 6） */
  readonly sparseLayerThreshold?: number;
}

export interface LayerDisplayPlan {
  readonly mode: LayerDisplayMode;
  /** 本层实际已绑定按键数（不含装饰键与当前层按住的修饰键） */
  readonly boundCount: number;
  /** 稀疏模式下按物理位置（先从上到下，再从左到右）排序的已绑定键 */
  readonly sparseItems: readonly SparseKeyItem[];
  /** 完整/分区模式下的可见按键与动态包围盒 */
  readonly visibleKeys: readonly KeyDef[];
  readonly widthUnits: number;
  readonly heightUnits: number;
  readonly xOffsetUnits: number;
  readonly yOffsetUnits: number;
  /** 本次渲染激活的按键区 */
  readonly activeZones: readonly KeyboardZone[];
}

export function clampSparseLayerThreshold(value: number | undefined): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return DEFAULT_SPARSE_LAYER_THRESHOLD;
  }
  return Math.max(
    MIN_SPARSE_LAYER_THRESHOLD,
    Math.min(MAX_SPARSE_LAYER_THRESHOLD, Math.round(value)),
  );
}

/**
 * 判断配列是否具备标准分区（内置配列，或包含右侧导航/小键盘区 x >= 15.25）。
 * 自定义 60% 等小配列首行常从 y=0 起，不按 F 键区误裁。
 */
export function isZoneCapableLayout(layout: KeyboardLayout): boolean {
  if (layout.source === "builtin") return true;
  return layout.keys.some((k) => k.x >= 15.25);
}

/**
 * 将单个物理按键归入 4 大标准键区之一：
 * - numpad：小键盘区（x >= 18.5）
 * - nav：导航 / 方向键区（15.25 <= x < 18.5）
 * - function：F 键区（y < 1 && x < 15.25）
 * - main：主键区（其余）
 */
export function classifyKeyZone(
  key: KeyDef,
  layout: KeyboardLayout,
): KeyboardZone {
  if (!isZoneCapableLayout(layout)) {
    return "main";
  }
  if (key.x >= 18.5) {
    return "numpad";
  }
  if (key.x >= 15.25) {
    return "nav";
  }
  if (key.y < 1) {
    return "function";
  }
  return "main";
}

function computeBounds(
  keys: readonly KeyDef[],
  fallbackWidth: number,
  fallbackHeight: number,
): {
  readonly widthUnits: number;
  readonly heightUnits: number;
  readonly xOffsetUnits: number;
  readonly yOffsetUnits: number;
} {
  if (keys.length === 0) {
    return {
      widthUnits: fallbackWidth,
      heightUnits: fallbackHeight,
      xOffsetUnits: 0,
      yOffsetUnits: 0,
    };
  }
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const k of keys) {
    minX = Math.min(minX, k.x);
    minY = Math.min(minY, k.y);
    maxX = Math.max(maxX, k.x + k.w);
    maxY = Math.max(maxY, k.y + k.h);
  }
  return {
    widthUnits: maxX - minX || fallbackWidth,
    heightUnits: maxY - minY || fallbackHeight,
    xOffsetUnits: minX,
    yOffsetUnits: minY,
  };
}

/**
 * 统一的修饰键层显示判定引擎（工作台、商店预览、Obsidian 插件与 SVG/PNG 导出共用）：
 * 判定顺序（每层独立判断，且只依据本层实际绑定数，不受搜索过滤/高亮影响）：
 * 1. 「完整键盘」开启 -> 显示全部区域和按键（full）
 * 2. 「完整键盘」关闭 + 稀疏紧凑开关开启 + 1 <= 实际绑定数 <= 阈值 -> 仅渲染已绑定按键，按物理位置（先上到下、再左到右）紧凑排列（sparse）
 * 3. 其他情况 -> 按 4 大键区（F 键区 / 主键区 / 导航与方向键区 / 小键盘区）判断，整区无绑定即隐藏、区内有绑定即整区显示（zoned）；
 *    若本层无任何绑定（如空层或仅修饰键组合），保持现有处理方式显示主键区（含标蓝修饰键）。
 */
export function resolveLayerDisplayPlan(
  layout: KeyboardLayout,
  activeMods: readonly Modifier[],
  layerBindings: readonly Binding[],
  options: LayerDisplayOptions,
): LayerDisplayPlan {
  const activeModSet = new Set<string>(activeMods);
  const bindingByCode = new Map<string, Binding>();
  for (const b of layerBindings) {
    bindingByCode.set(b.code, b);
  }

  // 收集本层实际已绑定的物理按键（排除装饰键与当前层按住的修饰键）
  const boundItems: SparseKeyItem[] = [];
  const boundZonesSet = new Set<KeyboardZone>();
  const allZonesSet = new Set<KeyboardZone>();

  for (const keyDef of layout.keys) {
    const zone = classifyKeyZone(keyDef, layout);
    allZonesSet.add(zone);
    if (keyDef.d === true) continue;
    if (isKeyHeldAsModifier(keyDef, activeModSet)) continue;
    const binding = bindingByCode.get(keyDef.code);
    if (binding) {
      boundItems.push({ keyDef, binding });
      boundZonesSet.add(zone);
    }
  }

  // 物理位置排序：先从上到下（y），再从左到右（x）
  boundItems.sort(
    (a, b) => a.keyDef.y - b.keyDef.y || a.keyDef.x - b.keyDef.x,
  );

  const boundCount = boundItems.length;
  const mouseBoundCount = layerBindings.filter((b) =>
    isMouseActionCode(b.code),
  ).length;
  const sparseLayerCompact = options.sparseLayerCompact !== false;
  const threshold = clampSparseLayerThreshold(options.sparseLayerThreshold);

  // 1. 完整键盘开启：显示全部区域和按键
  if (options.fullKeyboard) {
    const bounds = computeBounds(layout.keys, layout.width, layout.height);
    return {
      mode: "full",
      boundCount,
      sparseItems: boundItems,
      visibleKeys: layout.keys,
      ...bounds,
      activeZones: Array.from(allZonesSet),
    };
  }

  // 1.5 仅含鼠标绑定（无任何键盘键绑定）：跳过空键盘主体渲染，仅呈现鼠标区与修饰键前缀
  if (boundCount === 0 && mouseBoundCount > 0) {
    return {
      mode: "mouse-only",
      boundCount: 0,
      sparseItems: [],
      visibleKeys: [],
      widthUnits: 0,
      heightUnits: 0,
      xOffsetUnits: 0,
      yOffsetUnits: 0,
      activeZones: [],
    };
  }

  // 2. 稀疏层紧凑显示：1 <= boundCount <= threshold
  if (sparseLayerCompact && boundCount > 0 && boundCount <= threshold) {
    const sparseKeys = boundItems.map((item) => item.keyDef);
    const bounds = computeBounds(sparseKeys, layout.width, layout.height);
    return {
      mode: "sparse",
      boundCount,
      sparseItems: boundItems,
      visibleKeys: sparseKeys,
      ...bounds,
      activeZones: Array.from(boundZonesSet),
    };
  }

  // 3. 按键区判断（F 键区、主键区、导航/方向键区、小键盘区）
  // 空层或只有修饰键组合（boundCount === 0）：保持现有处理方式，默认显示主键区（含标蓝修饰键）
  const targetZones: Set<KeyboardZone> =
    boundCount === 0 ? new Set<KeyboardZone>(["main"]) : boundZonesSet;

  const visibleKeys = layout.keys.filter((keyDef) =>
    targetZones.has(classifyKeyZone(keyDef, layout)),
  );
  const safeKeys = visibleKeys.length > 0 ? visibleKeys : layout.keys;
  const bounds = computeBounds(safeKeys, layout.width, layout.height);

  return {
    mode: "zoned",
    boundCount,
    sparseItems: boundItems,
    visibleKeys: safeKeys,
    ...bounds,
    activeZones: Array.from(targetZones),
  };
}
