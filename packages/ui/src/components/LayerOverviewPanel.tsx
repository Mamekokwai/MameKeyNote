import { memo, useEffect, useRef, type CSSProperties } from "react";
import {
  clampListColumns,
  DEFAULT_LIST_COLUMNS,
  findKeyDef,
  formatAccessPathLabel,
  formatLayerLabel,
  formatLayerShortcut,
  formatLayerSwitchMode,
  formatShortcut,
  resolveBindingDisplayAction,
  resolveBindingFullAction,
  resolveBindingInLayout,
  resolveBindingNote,
  resolveCategoryLabel,
  type Binding,
  type CategoryLabelsMap,
  type KeyboardLayout,
  type ListItemVisualStyle,
  type Modifier,
  type ResolvedLocale,
} from "@mamekeynote/core";
import { getCategoryColorVars } from "../utils/categoryColor.js";
import {
  formatCssFontStack,
  type FontSetting,
} from "../utils/deviceSettings.js";
import { pickText, useLocale } from "../i18n/index.js";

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
  omitModifierPrefix?: boolean;
  listItemStyle?: ListItemVisualStyle;
  showCategoryDot?: boolean;
  showLayerCounts?: boolean;
  listFont?: FontSetting;
  categoryColors?: Readonly<Record<string, string>>;
  categorySlots?: Readonly<Record<string, number>>;
  themeVariant?: "light" | "dark";
  selectedCategories?: readonly string[];
  scrollToCategoryRequest?: { readonly key: string; readonly seq: number } | null;
  onSelectKey: (code: string, targetLayoutLayer?: number) => void;
}

const ORPHAN_GROUP_KEY = "__orphan_warning__";
const UNCATEGORIZED_GROUP_KEY = "__uncategorized__";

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
  omitModifierPrefix = true,
  listItemStyle = "card",
  showCategoryDot = true,
  showLayerCounts = true,
  listFont,
  categoryColors,
  categorySlots,
  themeVariant = "light",
  selectedCategories = [],
  scrollToCategoryRequest = null,
  onSelectKey,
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
  const selectedCategorySet = new Set(selectedCategories);
  const hasCategoryFilter = selectedCategorySet.size > 0;
  const groupedBindings = (() => {
    const orphanBindings: Binding[] = [];
    const uncategorizedBindings: Binding[] = [];
    const categorizedGroups = new Map<string, Binding[]>();

    for (const binding of layerBindings) {
      const resolution = resolveBindingInLayout(layout, binding.code, binding.mods);
      if (
        resolution.status === "missing" ||
        resolution.status === "modifier-unavailable"
      ) {
        orphanBindings.push(binding);
        continue;
      }
      const key = binding.category.trim();
      if (!key) {
        uncategorizedBindings.push(binding);
        continue;
      }
      const list = categorizedGroups.get(key) ?? [];
      list.push(binding);
      categorizedGroups.set(key, list);
    }

    const ordered: Array<[string, Binding[]]> = [];
    if (orphanBindings.length > 0) {
      ordered.push([ORPHAN_GROUP_KEY, orphanBindings]);
    }
    if (uncategorizedBindings.length > 0) {
      ordered.push([UNCATEGORIZED_GROUP_KEY, uncategorizedBindings]);
    }
    for (const entry of categorizedGroups.entries()) {
      ordered.push(entry);
    }
    return ordered;
  })();
  const panelVars: CSSProperties & Record<string, string> = {};
  if (listFont?.family) {
    panelVars["--qp-font-list"] = formatCssFontStack(
      listFont.family,
      "var(--qp-font-sans)",
    );
  }
  if (listFont?.sizePx) panelVars["--qp-size-list"] = `${listFont.sizePx}px`;

  return (
    <section
      className={`qp-overview-panel ${
        layerBindings.length === 0 ? "qp-overview-panel-empty" : ""
      }`.trim()}
      data-list-style={listItemStyle}
      style={panelVars}
      aria-label={t("本层快捷键总览", "Shortcuts in current layer")}
    >
      <div className="mb-2 flex shrink-0 items-center justify-between gap-2">
        <h2 className="qp-group-title m-0 text-sm">
          {t(`本层快捷键（${layerLabel}）`, `Shortcuts (${layerLabel})`)}
        </h2>
        {showLayerCounts ? (
          <span className="qp-caption qp-mono">
            {t(
              `共 ${layerBindings.length} 条`,
              `${layerBindings.length} ${layerBindings.length === 1 ? "shortcut" : "shortcuts"}`,
            )}
          </span>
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
        ) : (
          <div className="flex flex-col gap-3">
            {groupedBindings.map(([groupKey, groupBindings]) => {
              const isOrphanGroup = groupKey === ORPHAN_GROUP_KEY;
              const isUncategorizedGroup = groupKey === UNCATEGORIZED_GROUP_KEY;
              const groupLabel = isOrphanGroup
                ? t("警告", "Warning")
                : isUncategorizedGroup
                  ? t("未分类", "Uncategorized")
                  : resolveCategoryLabel(groupKey, locale, categoryLabels);
              const groupMatches =
                !hasCategoryFilter ||
                (isOrphanGroup
                  ? groupBindings.some((b) =>
                      selectedCategorySet.has(b.category.trim()),
                    )
                  : selectedCategorySet.has(groupKey));
              const groupDotColor = isOrphanGroup
                ? "var(--qp-status-danger)"
                : isUncategorizedGroup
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
                      {groupBindings.length}
                    </span>
                  </div>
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
                    {groupBindings.map((binding) => {
                      const keyDef = findKeyDef(layout, binding.code);
                      const resolution = resolveBindingInLayout(
                        layout,
                        binding.code,
                        binding.mods,
                      );
                      const isMissing = resolution.status === "missing";
                      const isModUnavailable =
                        resolution.status === "modifier-unavailable";
                      const isLayered = resolution.status === "layered";
                      const pathLabel = isLayered
                        ? formatAccessPathLabel(resolution.primary)
                        : null;
                      const modUnavailableText = isModUnavailable
                        ? t(
                            `该路径下 ${resolution.unavailableModifiers.join("+")} 不可用`,
                            `${resolution.unavailableModifiers.join("+")} unavailable on path`,
                          )
                        : null;
                      const keyLabel = keyDef?.label ?? binding.code;
                      const fullShortcutText = formatShortcut(
                        binding.mods,
                        keyLabel,
                        layout,
                      );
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
                        categorySlots?.[binding.category.trim()],
                      );
                      const isSelected = selectedCode === binding.code;
                      const isMatched =
                        !hasCategoryFilter ||
                        selectedCategorySet.has(binding.category.trim());
                      const actionText =
                        resolveBindingDisplayAction(
                          binding,
                          locale,
                          fourCharMode,
                        ) || t("（未命名操作）", "(Untitled)");
                      const fullAction =
                        resolveBindingFullAction(binding, locale) ||
                        t("（未命名操作）", "(Untitled)");
                      const fullCat = resolveCategoryLabel(
                        binding.category,
                        locale,
                        categoryLabels,
                      );
                      const fullNote = resolveBindingNote(binding, locale, {
                        defaultLocale,
                      }).trim();
                      const pathDetail = (() => {
                        if (isLayered) {
                          const trig = resolution.primary.triggers[0];
                          const modeStr = trig
                            ? formatLayerSwitchMode(trig.kind, locale)
                            : "";
                          const altNote =
                            resolution.alternatives.length > 0
                              ? t(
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
                          return t(
                            ` [换层路径：${modeStr ? `${modeStr} ` : ""}⟨${pathLabel}⟩ · L${resolution.primary.targetLayer}${altNote}]`,
                            ` [Path: ${modeStr ? `${modeStr} ` : ""}⟨${pathLabel}⟩ · L${resolution.primary.targetLayer}${altNote}]`,
                          );
                        }
                        if (isModUnavailable) {
                          const blockedStr = resolution.blockedPaths
                            .slice(0, 2)
                            .map((p) => `⟨${formatAccessPathLabel(p)}⟩`)
                            .join("、");
                          return ` [${modUnavailableText}${blockedStr ? `：${blockedStr}` : ""}]`;
                        }
                        if (isMissing) {
                          return t(" [当前配列无此键]", " [Not in layout]");
                        }
                        return "";
                      })();
                      const hoverTitle = `${fullAction} — ${fullShortcutText}${pathDetail}${fullCat ? ` [${fullCat}]` : ""}${fullNote ? `\n${fullNote}` : ""}`;
                      const targetLayer = isLayered
                        ? resolution.primary.targetLayer
                        : 0;
                      const dotColor = isMissing
                        ? "var(--qp-status-danger)"
                        : isModUnavailable
                          ? "var(--qp-status-warning)"
                          : catColors.fgVar;

                      return compactList ? (
                        <button
                          key={binding.code}
                          type="button"
                          onClick={() => onSelectKey(binding.code, targetLayer)}
                          title={hoverTitle}
                          className={`qp-overview-bubble ${
                            isMissing ? "qp-overview-bubble-orphan" : ""
                          } ${
                            isModUnavailable
                              ? "qp-overview-bubble-mod-unavail"
                              : ""
                          } ${isSelected ? "qp-overview-bubble-selected" : ""}`}
                          style={{ opacity: isMatched ? 1 : 0.42 }}
                        >
                          {showCategoryDot ? (
                            <span
                              className="h-2 w-2 shrink-0 rounded-full"
                              style={{ backgroundColor: dotColor }}
                              aria-hidden="true"
                            />
                          ) : null}
                          <span className="qp-overview-bubble-key">
                            {badgeShortcutText}
                          </span>
                          <span className="qp-overview-bubble-action">
                            {actionText}
                          </span>
                          {pathLabel ? (
                            <span
                              className="qp-path-badge shrink-0"
                              data-testid={`binding-path-badge-${binding.code}`}
                            >
                              {`⟨${pathLabel}⟩`}
                            </span>
                          ) : null}
                          {isModUnavailable ? (
                            <span
                              className="qp-mod-unavail-badge shrink-0 rounded px-1 py-0.5 text-[10px]"
                              data-testid={`binding-mod-unavail-badge-${binding.code}`}
                            >
                              {modUnavailableText}
                            </span>
                          ) : null}
                          {isMissing ? (
                            <span
                              className="qp-orphan-badge shrink-0 rounded px-1 py-0.5 text-[10px]"
                              data-testid={`binding-missing-badge-${binding.code}`}
                            >
                              {t("当前配列无此键", "Not in layout")}
                            </span>
                          ) : null}
                        </button>
                      ) : (
                        <button
                          key={binding.code}
                          type="button"
                          onClick={() => onSelectKey(binding.code, targetLayer)}
                          title={hoverTitle}
                          className={`qp-overview-row min-w-0 ${
                            isMissing ? "qp-overview-row-orphan" : ""
                          } ${
                            isModUnavailable
                              ? "qp-overview-row-mod-unavail"
                              : ""
                          } ${isSelected ? "qp-overview-row-selected" : ""}`}
                          style={{ opacity: isMatched ? 1 : 0.42 }}
                        >
                          <span className="flex min-w-0 flex-1 items-center gap-2">
                            {showCategoryDot ? (
                              <span
                                className="h-2 w-2 shrink-0 rounded-full"
                                style={{ backgroundColor: dotColor }}
                                aria-hidden="true"
                              />
                            ) : null}
                            <span className="min-w-0 truncate text-xs font-medium">
                              {actionText}
                            </span>
                            {pathLabel ? (
                              <span
                                className="qp-path-badge shrink-0"
                                data-testid={`binding-path-badge-${binding.code}`}
                              >
                                {`⟨${pathLabel}⟩`}
                              </span>
                            ) : null}
                            {isModUnavailable ? (
                              <span
                                className="qp-mod-unavail-badge shrink-0 rounded px-1 py-0.5 text-[10px]"
                                data-testid={`binding-mod-unavail-badge-${binding.code}`}
                              >
                                {modUnavailableText}
                              </span>
                            ) : null}
                            {isMissing ? (
                              <span
                                className="qp-orphan-badge shrink-0 rounded px-1 py-0.5 text-[10px]"
                                data-testid={`binding-missing-badge-${binding.code}`}
                              >
                                {t("当前配列无此键", "Not in layout")}
                              </span>
                            ) : null}
                          </span>
                          <span className="qp-caption qp-mono shrink-0">
                            {badgeShortcutText}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
});
