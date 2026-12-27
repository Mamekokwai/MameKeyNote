import { resolveBindingFullAction } from "./bindingText.js";
import type { ResolvedLocale } from "./i18n.js";
import { findKeyDef } from "./layouts/index.js";
import {
  buildLayoutKeyIdIndex,
  resolveBindingInLayout,
} from "./layoutLayers.js";

type BindingLayoutResolution =
  | ReturnType<typeof resolveBindingInLayout>
  | { readonly status: "direct" };
import { formatMouseActionLabel, isMouseActionCode } from "./mouseActions.js";
import type { Binding, KeyboardLayout, Modifier } from "./types.js";

export type LayerListSortBy = "position" | "key" | "action" | "order";
export type LayerListSortDirection = "asc" | "desc";

export interface LayerListViewOptions {
  readonly groupByCategory: boolean;
  readonly sortBy: LayerListSortBy;
  readonly direction: LayerListSortDirection;
}

export const DEFAULT_LAYER_LIST_VIEW_OPTIONS: LayerListViewOptions = {
  groupByCategory: true,
  sortBy: "order",
  direction: "asc",
};

export const LAYER_LIST_ORPHAN_GROUP_KEY = "__orphan_warning__";
export const LAYER_LIST_UNCATEGORIZED_GROUP_KEY = "__uncategorized__";
export const LAYER_LIST_FLAT_GROUP_KEY = "__all__";

export function normalizeLayerListViewOptions(
  raw?: Partial<LayerListViewOptions> | null,
): LayerListViewOptions {
  const groupByCategory =
    typeof raw?.groupByCategory === "boolean"
      ? raw.groupByCategory
      : DEFAULT_LAYER_LIST_VIEW_OPTIONS.groupByCategory;
  const sortBy: LayerListSortBy =
    raw?.sortBy === "position" ||
    raw?.sortBy === "key" ||
    raw?.sortBy === "action" ||
    raw?.sortBy === "order"
      ? raw.sortBy
      : DEFAULT_LAYER_LIST_VIEW_OPTIONS.sortBy;
  const direction: LayerListSortDirection =
    raw?.direction === "asc" || raw?.direction === "desc"
      ? raw.direction
      : DEFAULT_LAYER_LIST_VIEW_OPTIONS.direction;
  return { groupByCategory, sortBy, direction };
}

export interface LayerListEntry {
  readonly binding: Binding;
  readonly originalIndex: number;
  readonly isMouse: boolean;
  readonly resolution: BindingLayoutResolution;
  readonly categoryKey: string;
  readonly keySortLabel: string;
  readonly actionSortLabel: string;
  /** 物理键在默认层布局上的坐标（无对应物理键时为 null） */
  readonly physicalPos: { readonly y: number; readonly x: number } | null;
}

export interface LayerListGroup {
  readonly key: string;
  readonly items: readonly LayerListEntry[];
}

export interface OrganizeLayerBindingsParams {
  readonly bindings: readonly Binding[];
  readonly layout: KeyboardLayout;
  readonly activeMods: readonly Modifier[];
  readonly options?: Partial<LayerListViewOptions> | null;
  readonly locale?: ResolvedLocale;
  /** 可选分类筛选：传入非空集合时仅保留命中分类的条目（需要处理组不受分类筛选隐藏或按需保留） */
  readonly selectedCategories?: ReadonlySet<string> | readonly string[];
  /** 可选搜索命中键码集合：传入时可只返回命中条目或按调用方过滤 */
  readonly onlyMatchedCodes?: ReadonlySet<string>;
}

export interface OrganizedLayerBindings {
  readonly options: LayerListViewOptions;
  /** “需要处理”分组始终置顶且不参与排序 */
  readonly orphanItems: readonly LayerListEntry[];
  /** 正常条目分组（groupByCategory=true 按分类，false 为单个 __all__ 平铺组） */
  readonly groups: readonly LayerListGroup[];
  /** 所有正常条目的最终顺序（已按分组与排序展开，供导出与列表复用） */
  readonly orderedNormalBindings: readonly Binding[];
  /** 含置顶“需要处理”在内的完整最终绑定顺序 */
  readonly orderedAllBindings: readonly Binding[];
}

let cachedPinyinCollator: Intl.Collator | undefined;
let cachedEnCollator: Intl.Collator | undefined;

function getActionCollator(locale: ResolvedLocale): Intl.Collator {
  if (locale === "zh") {
    if (cachedPinyinCollator === undefined) {
      try {
        cachedPinyinCollator = new Intl.Collator("zh-Hans-CN-u-co-pinyin", {
          sensitivity: "base",
          numeric: true,
        });
      } catch {
        cachedPinyinCollator = new Intl.Collator("zh-CN", {
          sensitivity: "base",
          numeric: true,
        });
      }
    }
    return cachedPinyinCollator;
  }
  if (cachedEnCollator === undefined) {
    cachedEnCollator = new Intl.Collator("en-US", {
      sensitivity: "base",
      numeric: true,
    });
  }
  return cachedEnCollator;
}

function getKeyCollator(): Intl.Collator {
  if (cachedEnCollator === undefined) {
    cachedEnCollator = new Intl.Collator("en-US", {
      sensitivity: "base",
      numeric: true,
    });
  }
  return cachedEnCollator;
}

function resolvePhysicalPosition(
  layout: KeyboardLayout,
  keyIndex: ReturnType<typeof buildLayoutKeyIdIndex>,
  binding: Binding,
  resolution: BindingLayoutResolution,
  isMouse: boolean,
): { readonly y: number; readonly x: number } | null {
  if (isMouse) return null;
  if (resolution.status === "layered") {
    const targetKey = keyIndex.byId.get(resolution.primary.targetKeyId);
    if (targetKey) {
      return { y: targetKey.y, x: targetKey.x };
    }
  }
  if (resolution.status === "direct") {
    const directKey = findKeyDef(layout, binding.code);
    if (directKey) {
      return { y: directKey.y, x: directKey.x };
    }
  }
  return null;
}

function compareLayerListEntries(
  a: LayerListEntry,
  b: LayerListEntry,
  sortBy: LayerListSortBy,
  direction: LayerListSortDirection,
  locale: ResolvedLocale,
): number {
  const dir = direction === "desc" ? -1 : 1;

  if (sortBy === "order") {
    return (a.originalIndex - b.originalIndex) * dir;
  }

  if (sortBy === "position") {
    if (a.physicalPos && b.physicalPos) {
      // 允许自定义 KLE 配列同行微米级误差（0.1u 内视作同行）
      const rowDiff =
        Math.round(a.physicalPos.y * 10) - Math.round(b.physicalPos.y * 10);
      if (rowDiff !== 0) return rowDiff * dir;
      const colDiff = a.physicalPos.x - b.physicalPos.x;
      if (Math.abs(colDiff) > 0.001) return (colDiff < 0 ? -1 : 1) * dir;
      return a.originalIndex - b.originalIndex;
    }
    if (a.physicalPos && !b.physicalPos) return -1;
    if (!a.physicalPos && b.physicalPos) return 1;
    return a.originalIndex - b.originalIndex;
  }

  if (sortBy === "key") {
    const cmp = getKeyCollator().compare(a.keySortLabel, b.keySortLabel);
    if (cmp !== 0) return cmp * dir;
    return a.originalIndex - b.originalIndex;
  }

  // sortBy === "action"
  const cmp = getActionCollator(locale).compare(
    a.actionSortLabel,
    b.actionSortLabel,
  );
  if (cmp !== 0) return cmp * dir;
  return a.originalIndex - b.originalIndex;
}

/**
 * 纯函数：对本层快捷键执行分类分组与排序：
 * - “需要处理”（当前配列缺失物理键）始终置顶且不参与排序；
 * - 按键盘位置排序以默认层物理布局为准（上到下、左到右），换层绑定按其实际按下的物理键位置排序；
 * - 支持与分类筛选、搜索命中结果组合使用。
 */
export function organizeLayerBindings(
  params: OrganizeLayerBindingsParams,
): OrganizedLayerBindings {
  const {
    bindings,
    layout,
    activeMods,
    locale = "zh",
    selectedCategories,
    onlyMatchedCodes,
  } = params;
  const options = normalizeLayerListViewOptions(params.options);
  const keyIndex = buildLayoutKeyIdIndex(layout);

  const selectedCatSet =
    selectedCategories instanceof Set
      ? selectedCategories
      : Array.isArray(selectedCategories) && selectedCategories.length > 0
        ? new Set(selectedCategories)
        : null;

  const orphanItems: LayerListEntry[] = [];
  const normalItems: LayerListEntry[] = [];

  bindings.forEach((binding, originalIndex) => {
    if (onlyMatchedCodes && !onlyMatchedCodes.has(binding.code)) {
      return;
    }

    const isMouse = isMouseActionCode(binding.code);
    const resolution: BindingLayoutResolution = isMouse
      ? { status: "direct" }
      : resolveBindingInLayout(layout, binding.code, activeMods);
    const isMissing =
      !isMouse &&
      (resolution.status === "missing" ||
        resolution.status === "modifier-unavailable");
    const categoryKey = binding.category.trim();

    if (!isMissing && selectedCatSet && selectedCatSet.size > 0) {
      if (!selectedCatSet.has(categoryKey)) {
        return;
      }
    }

    const keyDef = isMouse ? undefined : findKeyDef(layout, binding.code);
    const keySortLabel = isMouse
      ? formatMouseActionLabel(binding.code, locale)
      : (keyDef?.label ?? binding.code);
    const actionSortLabel = resolveBindingFullAction(binding, locale).trim();
    const physicalPos = resolvePhysicalPosition(
      layout,
      keyIndex,
      binding,
      resolution,
      isMouse,
    );

    const entry: LayerListEntry = {
      binding,
      originalIndex,
      isMouse,
      resolution,
      categoryKey,
      keySortLabel,
      actionSortLabel,
      physicalPos,
    };

    if (isMissing) {
      orphanItems.push(entry);
    } else {
      normalItems.push(entry);
    }
  });

  const groups: LayerListGroup[] = [];

  if (options.groupByCategory) {
    const categorizedMap = new Map<string, LayerListEntry[]>();
    const uncategorized: LayerListEntry[] = [];

    for (const item of normalItems) {
      if (!item.categoryKey) {
        uncategorized.push(item);
      } else {
        const list = categorizedMap.get(item.categoryKey) ?? [];
        list.push(item);
        categorizedMap.set(item.categoryKey, list);
      }
    }

    if (uncategorized.length > 0) {
      const sorted = [...uncategorized].sort((a, b) =>
        compareLayerListEntries(a, b, options.sortBy, options.direction, locale),
      );
      groups.push({ key: LAYER_LIST_UNCATEGORIZED_GROUP_KEY, items: sorted });
    }

    for (const [catKey, items] of categorizedMap.entries()) {
      const sorted = [...items].sort((a, b) =>
        compareLayerListEntries(a, b, options.sortBy, options.direction, locale),
      );
      groups.push({ key: catKey, items: sorted });
    }
  } else if (normalItems.length > 0) {
    const sorted = [...normalItems].sort((a, b) =>
      compareLayerListEntries(a, b, options.sortBy, options.direction, locale),
    );
    groups.push({ key: LAYER_LIST_FLAT_GROUP_KEY, items: sorted });
  }

  const orderedNormalBindings: Binding[] = [];
  for (const g of groups) {
    for (const item of g.items) {
      orderedNormalBindings.push(item.binding);
    }
  }
  const orderedAllBindings: Binding[] = [
    ...orphanItems.map((i) => i.binding),
    ...orderedNormalBindings,
  ];

  return {
    options,
    orphanItems,
    groups,
    orderedNormalBindings,
    orderedAllBindings,
  };
}

export function formatLayerListSortLabel(
  sortBy: LayerListSortBy,
  locale: ResolvedLocale = "zh",
): string {
  const zh = locale === "zh";
  switch (sortBy) {
    case "position":
      return zh ? "键盘位置" : "Key position";
    case "key":
      return zh ? "按键名 A–Z" : "Key A–Z";
    case "action":
      return zh ? "动作名" : "Action name";
    case "order":
    default:
      return zh ? "添加顺序" : "Added order";
  }
}

export function formatLayerListViewSummary(
  options: LayerListViewOptions,
  locale: ResolvedLocale = "zh",
): string {
  const arrow = options.direction === "desc" ? "↓" : "↑";
  const sortLabel = formatLayerListSortLabel(options.sortBy, locale);
  if (locale === "en") {
    const groupText = options.groupByCategory ? "Category" : "None";
    return `Group: ${groupText} · Sort: ${sortLabel} ${arrow}`;
  }
  const groupText = options.groupByCategory ? "分类" : "无";
  return `分组：${groupText} · 排序：${sortLabel} ${arrow}`;
}
