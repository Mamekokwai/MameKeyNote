import { memo, useEffect, useMemo, useRef, type CSSProperties, type MouseEvent as ReactMouseEvent } from "react";
import {
  clampListColumns,
  DEFAULT_LAYER_LIST_VIEW_OPTIONS,
  DEFAULT_LIST_COLUMNS,
  findKeyDef,
  formatAccessPathLabel,
  formatLayerLabel,
  formatLayerShortcut,
  formatLayerSwitchMode,
  formatMouseActionLabel,
  formatShortcut,
  isMouseActionCode,
  LAYER_LIST_FLAT_GROUP_KEY,
  LAYER_LIST_ORPHAN_GROUP_KEY,
  LAYER_LIST_UNCATEGORIZED_GROUP_KEY,
  normalizeLayerListViewOptions,
  organizeLayerBindings,
  resolveBindingDisplayAction,
  resolveBindingFullAction,
  resolveBindingNote,
  resolveCategoryLabel,
  type Binding,
  type CategoryLabelsMap,
  type KeyboardLayout,
  type LayerListViewOptions,
  type ListItemVisualStyle,
  type Modifier,
  type ResolvedLocale,
  type SearchMatch,
} from "@mamekeynote/core";
import { getCategoryColorVars } from "../utils/categoryColor.js";
import {
  formatCssFontStack,
  type FontSetting,
} from "../utils/deviceSettings.js";
import { pickText, useLocale } from "../i18n/index.js";
import { ListViewOptionsMenu, MouseActionIcon } from "../shared/index.js";

export interface LayerOverviewPanelProps {
  layout: KeyboardLayout;
  activeMods: readonly Modifier[];
  layerBindings: readonly Binding[];
  selectedCode: string | null;
  compactList?: boolean;
  fourCharMode?: boolean;
  defaultLocale?: ResolvedLocale;
  categoryLabels?: Readonly<CategoryLabelsMap>;
  listColumns?: number;
  listViewOptions?: LayerListViewOptions;
  onChangeListViewOptions?: (next: LayerListViewOptions) => void;
  omitModifierPrefix?: boolean;
  listItemStyle?: ListItemVisualStyle;
  showCategoryDot?: boolean;
  showLayerCounts?: boolean;
  showMouseIcons?: boolean;
  listFont?: FontSetting;
  categoryColors?: Readonly<Record<string, string>>;
  categorySlots?: Readonly<Record<string, number>>;
  themeVariant?: "light" | "dark";
  selectedCategories?: readonly string[];
  searchActive?: boolean;
  matchedCodes?: ReadonlySet<string>;
  searchMatches?: readonly SearchMatch[];
  categoryMatches?: readonly SearchMatch[];
  onSelectSearchMatch?: (match: SearchMatch) => void;
  scrollToCategoryRequest?: { readonly key: string; readonly seq: number } | null;
  onSelectKey: (code: string, targetLayoutLayer?: number) => void;
  onKeyContextMenu?: (code: string, event: ReactMouseEvent) => void;
  onCleanupOrphans?: (orphanCodes: readonly string[]) => void;
}

const ORPHAN_GROUP_KEY = LAYER_LIST_ORPHAN_GROUP_KEY;
const UNCATEGORIZED_GROUP_KEY = LAYER_LIST_UNCATEGORIZED_GROUP_KEY;
const FLAT_GROUP_KEY = LAYER_LIST_FLAT_GROUP_KEY;

interface PreparedOverviewItem {
  readonly code: string;
  readonly isMouse: boolean;
  readonly mousePrefixText: string;
  readonly keyLabel: string;
  readonly categoryKey: string;
  readonly isMissing: boolean;
  readonly isModUnavailable: boolean;
  readonly pathLabel: string | null;
  readonly modUnavailableText: string | null;
  readonly badgeShortcutText: string;
  readonly actionText: string;
  readonly hoverTitle: string;
  readonly targetLayer: number;
  readonly dotColor: string;
}

interface OverviewBindingButtonProps {
  readonly item: PreparedOverviewItem;
  readonly compactList: boolean;
  readonly showCategoryDot: boolean;
  readonly showMouseIcons: boolean;
  readonly isSelected: boolean;
  readonly isMatched: boolean;
  readonly isSearchHit: boolean;
  readonly isSearchDimmed: boolean;
  readonly missingBadgeText: string;
  readonly onSelectKey: (code: string, targetLayoutLayer?: number) => void;
  readonly onKeyContextMenu?: (code: string, event: ReactMouseEvent) => void;
}

const OverviewBindingButton = memo(function OverviewBindingButton({
  item,
  compactList,
  showCategoryDot,
  showMouseIcons,
  isSelected,
  isMatched,
  isSearchHit,
  isSearchDimmed,
  missingBadgeText,
  onSelectKey,
  onKeyContextMenu,
}: OverviewBindingButtonProps) {
  const renderKeyBadgeContent = () => {
    if (showMouseIcons && item.isMouse && isMouseActionCode(item.code)) {
      return (
        <span
          className="inline-flex items-center gap-1"
          data-testid={`mouse-icon-badge-${item.code}`}
        >
          {item.mousePrefixText ? <span>{item.mousePrefixText}</span> : null}
          <MouseActionIcon code={item.code} size={14} />
          <span>{item.keyLabel}</span>
        </span>
      );
    }
    return item.badgeShortcutText;
  };
  if (compactList) {
    return (
      <button
        type="button"
        onClick={() => onSelectKey(item.code, item.targetLayer)}
        onContextMenu={
          onKeyContextMenu
            ? (event) => onKeyContextMenu(item.code, event)
            : undefined
        }
        title={item.hoverTitle}
        className={`qp-overview-bubble ${
          item.isMissing ? "qp-overview-bubble-orphan" : ""
        } ${
          item.isModUnavailable ? "qp-overview-bubble-mod-unavail" : ""
        } ${isSelected ? "qp-overview-bubble-selected" : ""} ${
          isSearchHit ? "qp-overview-search-hit" : ""
        }`}
        data-search-match={isSearchHit ? "hit" : isSearchDimmed ? "dim" : undefined}
        style={{ opacity: isSearchDimmed ? 0.26 : isMatched ? 1 : 0.42 }}
      >
        {showCategoryDot ? (
          <span
            className="h-2 w-2 shrink-0 rounded-full"
            style={{ backgroundColor: item.dotColor }}
            aria-hidden="true"
          />
        ) : null}
        <span className="qp-overview-bubble-key">{renderKeyBadgeContent()}</span>
        <span className="qp-overview-bubble-action">{item.actionText}</span>
        {item.pathLabel ? (
          <span
            className="qp-path-badge shrink-0"
            data-testid={`binding-path-badge-${item.code}`}
          >
            {`⟨${item.pathLabel}⟩`}
          </span>
        ) : null}
        {item.isModUnavailable ? (
          <span
            className="qp-mod-unavail-badge shrink-0 rounded px-1 py-0.5 text-[10px]"
            data-testid={`binding-mod-unavail-badge-${item.code}`}
          >
            {item.modUnavailableText}
          </span>
        ) : null}
        {item.isMissing ? (
          <span
            className="qp-orphan-badge shrink-0 rounded px-1 py-0.5 text-[10px]"
            data-testid={`binding-missing-badge-${item.code}`}
          >
            {missingBadgeText}
          </span>
        ) : null}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={() => onSelectKey(item.code, item.targetLayer)}
      onContextMenu={
        onKeyContextMenu
          ? (event) => onKeyContextMenu(item.code, event)
          : undefined
      }
      title={item.hoverTitle}
      className={`qp-overview-row min-w-0 ${
        item.isMissing ? "qp-overview-row-orphan" : ""
      } ${
        item.isModUnavailable ? "qp-overview-row-mod-unavail" : ""
      } ${isSelected ? "qp-overview-row-selected" : ""} ${
        isSearchHit ? "qp-overview-search-hit" : ""
      }`}
      data-search-match={isSearchHit ? "hit" : isSearchDimmed ? "dim" : undefined}
      style={{ opacity: isSearchDimmed ? 0.26 : isMatched ? 1 : 0.42 }}
    >
      <span className="flex min-w-0 flex-1 items-center gap-2">
        {showCategoryDot ? (
          <span
            className="h-2 w-2 shrink-0 rounded-full"
            style={{ backgroundColor: item.dotColor }}
            aria-hidden="true"
          />
        ) : null}
        <span className="min-w-0 truncate text-xs font-medium">
          {item.actionText}
        </span>
        {item.pathLabel ? (
          <span
            className="qp-path-badge shrink-0"
            data-testid={`binding-path-badge-${item.code}`}
          >
            {`⟨${item.pathLabel}⟩`}
          </span>
        ) : null}
        {item.isModUnavailable ? (
          <span
            className="qp-mod-unavail-badge shrink-0 rounded px-1 py-0.5 text-[10px]"
            data-testid={`binding-mod-unavail-badge-${item.code}`}
          >
            {item.modUnavailableText}
          </span>
        ) : null}
        {item.isMissing ? (
          <span
            className="qp-orphan-badge shrink-0 rounded px-1 py-0.5 text-[10px]"
            data-testid={`binding-missing-badge-${item.code}`}
          >
            {missingBadgeText}
          </span>
        ) : null}
      </span>
      <span className="qp-caption qp-mono shrink-0">
        {renderKeyBadgeContent()}
      </span>
    </button>
  );
});

export const LayerOverviewPanel = memo(function LayerOverviewPanel({
  layout,
  activeMods,
  layerBindings,
  selectedCode,
  compactList = true,
  fourCharMode = true,
  defaultLocale,
  categoryLabels,
  listColumns = DEFAULT_LIST_COLUMNS,
  listViewOptions = DEFAULT_LAYER_LIST_VIEW_OPTIONS,
  onChangeListViewOptions,
  omitModifierPrefix = true,
  listItemStyle = "card",
  showCategoryDot = true,
  showLayerCounts = true,
  showMouseIcons = true,
  listFont,
  categoryColors,
  categorySlots,
  themeVariant = "light",
  selectedCategories = [],
  searchActive = false,
  matchedCodes,
  searchMatches,
  categoryMatches,
  onSelectSearchMatch,
  scrollToCategoryRequest = null,
  onSelectKey,
  onKeyContextMenu,
  onCleanupOrphans,
}: LayerOverviewPanelProps) {
  const locale = useLocale();
  const t = (zh: string, en: string) => pickText(locale, zh, en);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const layerLabel = formatLayerLabel(activeMods, locale);

  useEffect(() => {
    const targetKey = scrollToCategoryRequest?.key;
    const container = scrollContainerRef.current;
    if (!targetKey || !container) return;
    const groups = container.querySelectorAll<HTMLElement>(
      "[data-category-group-key]",
    );
    let targetEl: HTMLElement | null = null;
    for (const el of groups) {
      if (el.dataset.categoryGroupKey === targetKey) {
        targetEl = el;
        break;
      }
    }
    if (!targetEl) return;
    const targetTop = Math.max(0, targetEl.offsetTop - container.offsetTop);
    if (typeof container.scrollTo === "function") {
      container.scrollTo({ top: targetTop, behavior: "smooth" });
    } else {
      container.scrollTop = targetTop;
    }
  }, [scrollToCategoryRequest]);
  const selectedCategorySet = useMemo(
    () => new Set(selectedCategories),
    [selectedCategories],
  );
  const hasCategoryFilter = selectedCategorySet.size > 0;

  const effectiveListViewOptions = useMemo(
    () => normalizeLayerListViewOptions(listViewOptions),
    [listViewOptions],
  );

  // 通过 core 纯函数完成分组与排序，再映射为视图所需的展示文本，保证与内嵌/导出完全一致。
  const groupedItems = useMemo(() => {
    const tr = (zh: string, en: string) => pickText(locale, zh, en);
    const organized = organizeLayerBindings({
      bindings: layerBindings,
      layout,
      activeMods,
      options: effectiveListViewOptions,
      locale,
    });

    const toPrepared = (
      entry: (typeof organized.orphanItems)[number],
    ): PreparedOverviewItem => {
      const { binding, isMouse, resolution, categoryKey } = entry;
      const isMissing = !isMouse && resolution.status === "missing";
      const isModUnavailable = !isMouse && resolution.status === "modifier-unavailable";
      const isLayered = !isMouse && resolution.status === "layered";
      const pathLabel = isLayered
        ? formatAccessPathLabel(resolution.primary)
        : null;
      const modUnavailableText = isModUnavailable
        ? tr(
            `切层时无法同时按 ${resolution.unavailableModifiers.join("+")}`,
            `Cannot hold ${resolution.unavailableModifiers.join("+")} on this layer`,
          )
        : null;
      const keyDef = isMouse ? undefined : findKeyDef(layout, binding.code);
      const keyLabel = isMouse
        ? formatMouseActionLabel(binding.code, locale)
        : (keyDef?.label ?? binding.code);
      const fullShortcutText = formatShortcut(binding.mods, keyLabel, layout);
      const badgeShortcutText = formatLayerShortcut(
        binding.mods,
        keyLabel,
        omitModifierPrefix,
        layout,
      );
      const catColors = getCategoryColorVars(
        binding.category,
        categoryColors,
        themeVariant,
        categorySlots?.[categoryKey],
      );
      const actionText =
        resolveBindingDisplayAction(binding, locale, fourCharMode) ||
        tr("（未命名操作）", "(Untitled)");
      const fullAction =
        resolveBindingFullAction(binding, locale) ||
        tr("（未命名操作）", "(Untitled)");
      const fullCat = resolveCategoryLabel(
        binding.category,
        locale,
        categoryLabels,
      );
      const fullNote = resolveBindingNote(binding, locale, {
        defaultLocale,
      }).trim();
      let pathDetail = "";
      if (isLayered) {
        const trig = resolution.primary.triggers[0];
        const modeStr = trig ? formatLayerSwitchMode(trig.kind, locale) : "";
        const altNote =
          resolution.alternatives.length > 0
            ? tr(
                `（另有 ${resolution.alternatives.length} 条路径：${resolution.alternatives
                  .slice(0, 2)
                  .map((p) => `⟨${formatAccessPathLabel(p)}⟩`)
                  .join("、")}）`,
                ` (${resolution.alternatives.length} more: ${resolution.alternatives
                  .slice(0, 2)
                  .map((p) => `⟨${formatAccessPathLabel(p)}⟩`)
                  .join(", ")})`,
              )
            : "";
        pathDetail = tr(
          ` [换层路径：${modeStr ? `${modeStr} ` : ""}⟨${pathLabel}⟩ · L${resolution.primary.targetLayer}${altNote}]`,
          ` [Path: ${modeStr ? `${modeStr} ` : ""}⟨${pathLabel}⟩ · L${resolution.primary.targetLayer}${altNote}]`,
        );
      } else if (isModUnavailable) {
        const blockedStr = resolution.blockedPaths
          .slice(0, 2)
          .map((p) => `⟨${formatAccessPathLabel(p)}⟩`)
          .join("、");
        pathDetail = ` [${modUnavailableText}${blockedStr ? `：${blockedStr}` : ""}]`;
      } else if (isMissing) {
        pathDetail = tr(" [当前配列没有这个键]", " [Key not on this layout]");
      }

      const hoverTitle = `${fullAction} — ${fullShortcutText}${pathDetail}${fullCat ? ` [${fullCat}]` : ""}${fullNote ? `\n${fullNote}` : ""}`;
      const targetLayer = isLayered ? resolution.primary.targetLayer : 0;
      const dotColor = isMissing
        ? "var(--qp-status-danger)"
        : isModUnavailable
          ? "var(--qp-status-warning)"
          : catColors.fgVar;

      const mousePrefixText = isMouse
        ? binding.mods.length === 0
          ? ""
          : omitModifierPrefix
            ? "+"
            : `${formatLayerLabel(binding.mods, locale, layout)} +`
        : "";
      return {
        code: binding.code,
        isMouse,
        mousePrefixText,
        keyLabel,
        categoryKey,
        isMissing,
        isModUnavailable,
        pathLabel,
        modUnavailableText,
        badgeShortcutText,
        actionText,
        hoverTitle,
        targetLayer,
        dotColor,
      };
    };

    const ordered: Array<[string, PreparedOverviewItem[]]> = [];
    if (organized.orphanItems.length > 0) {
      ordered.push([ORPHAN_GROUP_KEY, organized.orphanItems.map(toPrepared)]);
    }
    for (const group of organized.groups) {
      ordered.push([group.key, group.items.map(toPrepared)]);
    }
    return ordered;
  }, [
    activeMods,
    categoryColors,
    categoryLabels,
    categorySlots,
    defaultLocale,
    effectiveListViewOptions,
    fourCharMode,
    layerBindings,
    layout,
    locale,
    omitModifierPrefix,
    themeVariant,
  ]);

  const panelVars = useMemo(() => {
    const vars: CSSProperties & Record<string, string> = {};
    if (listFont?.family) {
      vars["--qp-font-list"] = formatCssFontStack(
        listFont.family,
        "var(--qp-font-sans)",
      );
    }
    if (listFont?.sizePx) vars["--qp-size-list"] = `${listFont.sizePx}px`;
    return vars;
  }, [listFont?.family, listFont?.sizePx]);

  const missingBadgeText = t("当前配列没有这个键", "Key not on this layout");

  const crossLayerFilterView = useMemo(() => {
    const isSearch = Boolean(searchActive && searchMatches);
    const isCategory =
      !isSearch &&
      Boolean(categoryMatches) &&
      selectedCategories.length > 0;
    if (!isSearch && !isCategory) return null;
    const source = isSearch ? searchMatches! : categoryMatches!;
    const byLayer = new Map<
      string,
      {
        readonly layerKey: string;
        readonly layerLabel: string;
        readonly items: SearchMatch[];
      }
    >();
    for (const match of source) {
      let g = byLayer.get(match.layerKey);
      if (!g) {
        g = {
          layerKey: match.layerKey,
          layerLabel: formatLayerLabel(match.binding.mods, locale, layout),
          items: [],
        };
        byLayer.set(match.layerKey, g);
      }
      g.items.push(match);
    }
    return {
      mode: isSearch ? ("search" as const) : ("category" as const),
      total: source.length,
      groups: Array.from(byLayer.values()),
    };
  }, [
    categoryMatches,
    layout,
    locale,
    searchActive,
    searchMatches,
    selectedCategories.length,
  ]);

  return (
    <section
      className={`qp-overview-panel ${
        (crossLayerFilterView ? crossLayerFilterView.groups.length === 0 : layerBindings.length === 0) ? "qp-overview-panel-empty" : ""
      }`.trim()}
      data-list-style={listItemStyle}
      style={panelVars}
      aria-label={t("本层快捷键总览", "Shortcuts in current layer")}
    >
      {crossLayerFilterView !== null ? (
        <>
          <div className="mb-2 flex shrink-0 items-center justify-between gap-2">
            <h2 className="qp-group-title m-0 text-sm">
              {crossLayerFilterView.mode === "search"
                ? t("搜索结果", "Search Results")
                : t("分类筛选", "Category Filter")}
            </h2>
            {showLayerCounts ? (
              <span className="qp-caption qp-mono">
                {crossLayerFilterView.mode === "search"
                  ? t(
                      `匹配 ${crossLayerFilterView.total} 条`,
                      `${crossLayerFilterView.total} ${crossLayerFilterView.total === 1 ? "match" : "matches"}`,
                    )
                  : t(
                      `共 ${crossLayerFilterView.total} 条`,
                      `${crossLayerFilterView.total} ${crossLayerFilterView.total === 1 ? "item" : "items"}`,
                    )}
              </span>
            ) : null}
          </div>
          <div ref={scrollContainerRef} className="qp-overview-scroll">
            {crossLayerFilterView.groups.length === 0 ? (
              <div className="qp-caption flex min-h-0 items-center justify-center py-1 text-center">
                {crossLayerFilterView.mode === "search"
                  ? t("未找到匹配的快捷键", "No matching shortcuts")
                  : t("所选分类下暂无快捷键", "No shortcuts in selected categories")}
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                {crossLayerFilterView.groups.map((g) => (
                  <div
                    key={g.layerKey || "default"}
                    data-testid={
                      crossLayerFilterView.mode === "search"
                        ? `search-layer-group-${g.layerKey || "default"}`
                        : `category-layer-group-${g.layerKey || "default"}`
                    }
                    className="flex flex-col gap-1.5"
                  >
                    <div className="flex items-center gap-1.5"><h3 className="qp-caption m-0 text-[11px] font-medium">{g.layerLabel}</h3><span className="qp-caption qp-mono text-[11px]">{g.items.length}</span></div>
                    <div className={compactList ? "qp-overview-bubble-list" : "grid gap-x-4 gap-y-1"} style={compactList ? undefined : { gridTemplateColumns: `repeat(${clampListColumns(listColumns)}, minmax(0, 1fr))` }}>
                      {g.items.map((m) => {
                        const b = m.binding;
                        const act = resolveBindingDisplayAction(b, locale, fourCharMode) || t("（未命名操作）", "(Untitled)");
                        const kbd = formatLayerShortcut(b.mods, m.keyLabel, omitModifierPrefix, layout);
                        const ck = b.category.trim();
                        const dot = ck ? getCategoryColorVars(ck, categoryColors, themeVariant, categorySlots?.[ck]).fgVar : "var(--qp-accent-default)";
                        const itemClass = `${compactList ? "qp-overview-bubble" : "qp-overview-row"}${
                          crossLayerFilterView.mode === "search" ? " qp-overview-search-hit" : ""
                        }`;
                        return (
                          <button key={`${m.layerKey}::${b.code}`} type="button" onClick={() => onSelectSearchMatch?.(m)} className={itemClass}>
                            {showCategoryDot ? <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: dot }} aria-hidden="true" /> : null}
                            <kbd className="qp-kbd qp-mono shrink-0 text-[11px] font-semibold">{showMouseIcons && isMouseActionCode(b.code) ? <span className="inline-flex items-center gap-1"><MouseActionIcon code={b.code} size={13} /><span>{m.keyLabel}</span></span> : kbd}</kbd>
                            <span className="min-w-0 truncate">{act}</span>
                            {m.accessPathLabel ? <span className="qp-caption qp-mono shrink-0 opacity-75">{`⟨${m.accessPathLabel}⟩`}</span> : null}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      ) : (() => {
        const visibleGroupedItems = searchActive
          ? groupedItems
              .map(([groupKey, groupItems]): [string, PreparedOverviewItem[]] => [
                groupKey,
                groupItems.filter((item) => Boolean(matchedCodes?.has(item.code))),
              ])
              .filter(([, items]) => items.length > 0)
          : groupedItems;
        const visibleCount = searchActive
          ? visibleGroupedItems.reduce((sum, [, items]) => sum + items.length, 0)
          : layerBindings.length;

        return (
          <>
      <div className="mb-2 flex shrink-0 flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <h2 className="qp-group-title m-0 truncate text-sm">
            {t(`本层快捷键（${layerLabel}）`, `Shortcuts (${layerLabel})`)}
          </h2>
          {showLayerCounts ? (
            <span className="qp-caption qp-mono shrink-0">
              {searchActive
                ? t(
                    `匹配 ${visibleCount} 条`,
                    `${visibleCount} ${visibleCount === 1 ? "match" : "matches"}`,
                  )
                : t(
                    `共 ${layerBindings.length} 条`,
                    `${layerBindings.length} ${layerBindings.length === 1 ? "shortcut" : "shortcuts"}`,
                  )}
            </span>
          ) : null}
        </div>
        {onChangeListViewOptions ? (
          <ListViewOptionsMenu
            value={effectiveListViewOptions}
            locale={locale}
            onChange={onChangeListViewOptions}
          />
        ) : null}
      </div>

      <div ref={scrollContainerRef} className="qp-overview-scroll">
        {layerBindings.length === 0 ? (
          <div className="qp-caption flex min-h-0 items-center justify-center py-1 text-center">
            {t(
              "本层暂无快捷键，选择上方键帽即可录入",
              "No shortcuts in this layer. Select a key above to add one.",
            )}
          </div>
        ) : visibleGroupedItems.length === 0 ? (
          <div className="qp-caption flex min-h-0 items-center justify-center py-1 text-center">
            {t(
              "本层无匹配结果",
              "No matching shortcuts in this layer",
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {visibleGroupedItems.map(([groupKey, groupItems]) => {
              const isOrphanGroup = groupKey === ORPHAN_GROUP_KEY;
              const isUncategorizedGroup = groupKey === UNCATEGORIZED_GROUP_KEY;
              const isFlatGroup = groupKey === FLAT_GROUP_KEY;
              const groupLabel = isOrphanGroup
                ? t("需要处理", "Needs Attention")
                : isUncategorizedGroup
                  ? t("未分类", "Uncategorized")
                  : resolveCategoryLabel(groupKey, locale, categoryLabels);
              const groupCategoryMatches =
                !hasCategoryFilter ||
                (isOrphanGroup || isFlatGroup
                  ? groupItems.some((item) =>
                      selectedCategorySet.has(item.categoryKey),
                    )
                  : selectedCategorySet.has(groupKey));
              const groupMatches = groupCategoryMatches;
              const groupDotColor = isOrphanGroup
                ? "var(--qp-status-danger)"
                : isUncategorizedGroup || isFlatGroup
                  ? null
                  : getCategoryColorVars(
                      groupKey,
                      categoryColors,
                      themeVariant,
                      categorySlots?.[groupKey],
                    ).fgVar;
              return (
                <div
                  key={groupKey}
                  data-testid={`layer-category-group-${groupKey}`}
                  data-category-group-key={groupKey}
                  className="flex flex-col gap-1.5"
                  style={{ opacity: groupMatches ? 1 : 0.45 }}
                >
                  {!isFlatGroup ? (
                    <div className="flex items-center gap-1.5">
                      {groupDotColor ? (
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ backgroundColor: groupDotColor }}
                          aria-hidden="true"
                        />
                      ) : null}
                      <h3
                        className="qp-caption m-0 text-[11px] font-medium"
                        style={
                          isOrphanGroup
                            ? { color: "var(--qp-status-danger)" }
                            : undefined
                        }
                      >
                        {groupLabel}
                      </h3>
                      <span
                        className="qp-caption qp-mono text-[11px]"
                        style={
                          isOrphanGroup
                            ? { color: "var(--qp-status-danger)" }
                            : undefined
                        }
                      >
                        {groupItems.length}
                      </span>
                      {isOrphanGroup && onCleanupOrphans ? (
                        <button
                          type="button"
                          data-testid="cleanup-orphan-bindings-btn"
                          className="qp-btn qp-btn-ghost qp-btn-sm ml-auto h-5 px-1.5 text-[11px]"
                          style={{ color: "var(--qp-status-danger)" }}
                          onClick={() => onCleanupOrphans(groupItems.map((it) => it.code))}
                        >
                          {t("一键清理", "Clean Up")}
                        </button>
                      ) : null}
                    </div>
                  ) : null}
                  <div
                    className={
                      compactList
                        ? "qp-overview-bubble-list"
                        : "grid gap-x-4 gap-y-1"
                    }
                    style={
                      compactList
                        ? undefined
                        : {
                            gridTemplateColumns: `repeat(${clampListColumns(listColumns)}, minmax(0, 1fr))`,
                          }
                    }
                  >
                    {groupItems.map((item) => {
                      const isSearchHit = Boolean(
                        searchActive && matchedCodes?.has(item.code),
                      );
                      return (
                      <OverviewBindingButton
                        key={item.code}
                        item={item}
                        compactList={compactList}
                        showCategoryDot={showCategoryDot}
                        showMouseIcons={showMouseIcons}
                        isSelected={selectedCode === item.code}
                        isMatched={
                          !hasCategoryFilter ||
                          selectedCategorySet.has(item.categoryKey)
                        }
                        isSearchHit={isSearchHit}
                        isSearchDimmed={false}
                        missingBadgeText={missingBadgeText}
                        onSelectKey={onSelectKey}
                        onKeyContextMenu={onKeyContextMenu}
                      />
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
          </>
        );
      })()}
    </section>
  );
});
