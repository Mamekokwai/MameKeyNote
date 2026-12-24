import { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronRight,
  PanelRight,
  RotateCcw,
  Trash2,
} from "lucide-react";
import {
  buildLayoutKeyIdIndex,
  formatAccessPathLabel,
  formatLayerLabel,
  formatLayerSwitchMode,
  formatShortcut,
  getOtherLocale,
  resolveBaseFieldLocale,
  resolveBindingInLayout,
  resolveBindingNote,
  resolveCategoryLabel,
  validateShortLabelInput,
  type Binding,
  type CategoryLabelsMap,
  type KeyboardLayout,
  type KeyDef,
  type LayerSwitchKind,
  type ManualKeyMapping,
  type Modifier,
  type ResolvedLocale,
} from "@mamekeynote/core";
import { QuietButton, QuietInput, QuietTooltip } from "../shared/index.js";
import { pickText, useLocale } from "../i18n/index.js";
import {
  CATEGORY_PALETTE_12,
  findCategoryPaletteSlotByHex,
} from "@mamekeynote/core";
import { getCategoryColorVars } from "../utils/categoryColor.js";
import type { SaveStatus } from "./TopBar.js";

export interface BindingLocaleEditPatch {
  readonly locale: ResolvedLocale;
  readonly action?: string;
  readonly short?: string;
  readonly note?: string;
  readonly category?: string;
  readonly categoryLabel?: {
    readonly category: string;
    readonly locale: ResolvedLocale;
    readonly label: string;
  };
}

export interface BindingSidebarProps {
  selectedKey: KeyDef | null;
  /** 当选中了当前配列基础层不存在的绑定（如换层键或缺失键）时的逻辑键码 */
  selectedCode?: string | null;
  layout?: KeyboardLayout;
  activeMods: readonly Modifier[];
  binding: Binding | undefined;
  defaultLocale?: ResolvedLocale;
  categoryLabels?: Readonly<CategoryLabelsMap>;
  existingCategories?: readonly string[];
  saveStatus: SaveStatus;
  disabled?: boolean;
  categoryColors?: Readonly<Record<string, string>>;
  categorySlots?: Readonly<Record<string, number>>;
  themeVariant?: "light" | "dark";
  onChangeCategoryColor?: (category: string, hexColor: string | null) => void;
  onChangeBinding: (patch: BindingLocaleEditPatch) => void;
  onDeleteBinding: () => void;
  /** 可选：仅可编辑工作台传入，为当前自定义配列添加手动换层映射（不修改快捷键文件） */
  onAddManualMapping?: (mapping: ManualKeyMapping) => Promise<void> | void;
  /** 可选：仅可编辑工作台传入，移除当前自定义配列中指定逻辑键的手动换层映射 */
  onRemoveManualMapping?: (code: string) => Promise<void> | void;
  onCollapseInspector?: () => void;
}

function getSaveStatusView(
  status: SaveStatus,
  locale: ResolvedLocale,
): {
  text: string;
  color: string;
  showCheck?: boolean;
} {
  const t = (zh: string, en: string) => pickText(locale, zh, en);
  switch (status) {
    case "dirty":
      return {
        text: t("待保存...", "Unsaved changes..."),
        color: "var(--qp-status-warning)",
      };
    case "saving":
      return { text: t("正在保存...", "Saving..."), color: "var(--qp-status-busy)" };
    case "saved":
      return {
        text: t("已自动保存", "Auto-saved"),
        color: "var(--qp-status-ready)",
        showCheck: true,
      };
    case "error":
      return {
        text: t("写入失败", "Save failed"),
        color: "var(--qp-status-danger)",
      };
    case "conflict":
      return {
        text: t("检测到外部修改", "External change detected"),
        color: "var(--qp-status-warning)",
      };
    case "corrupted":
      return {
        text: t("文件损坏（只读保护）", "Corrupted file (read-only)"),
        color: "var(--qp-status-danger)",
      };
    default:
      return {
        text: t("已就绪", "Ready"),
        color: "var(--qp-text-secondary)",
        showCheck: true,
      };
  }
}

export function BindingSidebar({
  selectedKey,
  selectedCode = null,
  layout,
  activeMods,
  binding,
  defaultLocale,
  categoryLabels,
  existingCategories = [],
  saveStatus,
  disabled = false,
  categoryColors,
  categorySlots,
  themeVariant = "light",
  onChangeCategoryColor,
  onChangeBinding,
  onDeleteBinding,
  onAddManualMapping,
  onRemoveManualMapping,
  onCollapseInspector,
}: BindingSidebarProps) {
  const locale = useLocale();
  const otherLocale = getOtherLocale(locale);
  const t = (zh: string, en: string) => pickText(locale, zh, en);
  const statusView = getSaveStatusView(saveStatus, locale);
  const [otherOpen, setOtherOpen] = useState(false);
  const [categoryOpen, setCategoryOpen] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);
  const [manualTriggerKeyId, setManualTriggerKeyId] = useState("");
  const [manualTriggerKind, setManualTriggerKind] =
    useState<LayerSwitchKind>("tt");
  const [manualTargetKeyId, setManualTargetKeyId] = useState("");
  const [manualBusy, setManualBusy] = useState(false);
  const categoryBoxRef = useRef<HTMLDivElement | null>(null);

  const effectiveSelectedCode = selectedKey?.code ?? selectedCode ?? null;
  const effectiveSelectedLabel =
    selectedKey?.label ?? binding?.code ?? selectedCode ?? "";

  useEffect(() => {
    setCategoryOpen(false);
    setManualOpen(false);
  }, [effectiveSelectedCode]);

  const bindingResolution = useMemo(() => {
    if (!layout || !effectiveSelectedCode) return null;
    return resolveBindingInLayout(layout, effectiveSelectedCode, activeMods);
  }, [activeMods, effectiveSelectedCode, layout]);

  const layoutKeyOptions = useMemo(() => {
    if (!layout) return [];
    const index = buildLayoutKeyIdIndex(layout);
    return index.orderedIds
      .map((id) => {
        const kd = index.byId.get(id)!;
        return { id, kd };
      })
      .filter(({ kd }) => kd.d !== true);
  }, [layout]);

  useEffect(() => {
    if (!categoryOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (
        categoryBoxRef.current &&
        !categoryBoxRef.current.contains(e.target as Node)
      ) {
        setCategoryOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [categoryOpen]);

  const baseLocale = binding
    ? resolveBaseFieldLocale({ defaultLocale }, binding)
    : null;

  // 当前界面语言字段值（说明按逐字段规则回退：仅显式 "" 才留空；action 未填时若无其他语种判定可回显基础值）
  const currentAction = binding
    ? (binding.i18n?.[locale]?.action ??
        (baseLocale === null || baseLocale === locale ? binding.action : ""))
    : "";
  const currentShort = binding?.i18n?.[locale]?.short ?? "";
  const currentNote = binding
    ? resolveBindingNote(binding, locale, { defaultLocale })
    : "";
  const category = binding?.category ?? "";

  // 另一种语言字段值（默认折叠区）
  const otherAction = binding?.i18n?.[otherLocale]?.action ?? "";
  const otherShort = binding?.i18n?.[otherLocale]?.short ?? "";
  const otherNote = binding?.i18n?.[otherLocale]?.note ?? "";
  const trimmedCat = category.trim();
  const currentCatDisplay = trimmedCat
    ? resolveCategoryLabel(trimmedCat, locale, categoryLabels)
    : "";
  const otherCatLabel = trimmedCat
    ? (categoryLabels?.[trimmedCat]?.[otherLocale] ?? "")
    : "";

  const visibleCategoryOptions = useMemo(() => {
    if (existingCategories.length === 0) return [];
    const query = trimmedCat.toLocaleLowerCase();
    if (!query) return existingCategories;
    const exactMatch = existingCategories.some((cat) => {
      const display = resolveCategoryLabel(cat, locale, categoryLabels);
      return (
        cat.toLocaleLowerCase() === query ||
        display.toLocaleLowerCase() === query
      );
    });
    if (exactMatch) return existingCategories;
    return existingCategories.filter((cat) => {
      const display = resolveCategoryLabel(cat, locale, categoryLabels);
      return (
        cat.toLocaleLowerCase().includes(query) ||
        display.toLocaleLowerCase().includes(query)
      );
    });
  }, [categoryLabels, existingCategories, locale, trimmedCat]);

  const currentShortCheck = validateShortLabelInput(currentShort, locale);
  const otherShortCheck = validateShortLabelInput(otherShort, otherLocale);
  const hasExplicitLocaleAction = Boolean(
    binding?.i18n?.[locale]?.action?.trim(),
  );
  const rawBaseAction = binding?.action.trim() ?? "";
  const fallbackActionHint = (() => {
    if (!binding || hasExplicitLocaleAction || !rawBaseAction) return null;
    if (baseLocale !== null && baseLocale !== locale) {
      return t(
        `当前词条暂无中文翻译（原文：${rawBaseAction}）；直接在此输入即可补充中文`,
        `No English translation yet (original: ${rawBaseAction}). Type above to add English.`,
      );
    }
    if (baseLocale === null) {
      if (locale === "en" && /[\u4e00-\u9fff]/.test(rawBaseAction)) {
        return "No English translation in this file yet — showing original text. Edit above to add English.";
      }
      if (
        locale === "zh" &&
        /[A-Za-z]/.test(rawBaseAction) &&
        !/[\u4e00-\u9fff]/.test(rawBaseAction)
      ) {
        return "当前词条暂无中文翻译，回退显示原文；直接在此输入即可补充中文。";
      }
    }
    return null;
  })();

  return (
    <aside
      className="qp-inspector-rail"
      aria-label={t("快捷键编辑侧栏", "Shortcut inspector")}
    >
      {onCollapseInspector ? (
        <div className="mb-1 flex shrink-0 items-center justify-start">
          <QuietTooltip
            label={t("隐藏右侧编辑栏", "Hide inspector sidebar")}
            placement="bottom"
          >
            <button
              type="button"
              aria-label={t("隐藏右侧编辑栏", "Hide inspector sidebar")}
              aria-pressed={true}
              onClick={onCollapseInspector}
              data-testid="toggle-inspector-btn"
              className="qp-icon-hit-btn"
            >
              <PanelRight size={15} aria-hidden="true" />
            </button>
          </QuietTooltip>
        </div>
      ) : null}
      {!effectiveSelectedCode ? (
        <div className="flex flex-1 flex-col items-center justify-center text-center">
          <p className="qp-caption m-0 max-w-[22ch]">
            {t(
              `选择键帽，编辑「${formatLayerLabel(activeMods, locale)}」快捷键`,
              `Select a key to edit ${formatLayerLabel(activeMods, locale)} shortcuts`,
            )}
          </p>
        </div>
      ) : (
        <div className="-mx-2 flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-2 py-1">
          <div>
            <div className="truncate text-2xl font-bold tracking-tight">
              {formatShortcut(activeMods, effectiveSelectedLabel, layout)}
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <span className="qp-kbd">{effectiveSelectedCode}</span>
              <span className="qp-caption">
                {formatLayerLabel(activeMods, locale)}
              </span>
            </div>
            {bindingResolution?.status === "layered" ? (
              <div
                className="qp-caption mt-1.5 flex flex-wrap items-center gap-1.5"
                data-testid="sidebar-layer-path-info"
              >
                <span className="qp-path-badge">
                  {`⟨${formatAccessPathLabel(bindingResolution.primary)}⟩`}
                </span>
                <span>
                  {bindingResolution.primary.triggers[0]
                    ? `${formatLayerSwitchMode(bindingResolution.primary.triggers[0].kind, locale)} · L${bindingResolution.primary.targetLayer}`
                    : `L${bindingResolution.primary.targetLayer}`}
                </span>
                {bindingResolution.alternatives.length > 0 ? (
                  <span>
                    {t(
                      `（另有 ${bindingResolution.alternatives.length} 条路径）`,
                      `(${bindingResolution.alternatives.length} more)`,
                    )}
                  </span>
                ) : null}
                {bindingResolution.primary.source === "manual" &&
                onRemoveManualMapping &&
                layout &&
                layout.id !== "ansi-87" ? (
                  <button
                    type="button"
                    disabled={disabled || manualBusy}
                    data-testid="remove-manual-mapping-btn"
                    className="qp-btn qp-btn-ghost h-5 px-1.5 text-[11px]"
                    style={{ color: "var(--qp-status-danger)" }}
                    onClick={async () => {
                      setManualBusy(true);
                      try {
                        await onRemoveManualMapping(effectiveSelectedCode);
                      } finally {
                        setManualBusy(false);
                      }
                    }}
                  >
                    {t("移除该配列映射", "Remove layout mapping")}
                  </button>
                ) : null}
              </div>
            ) : null}
            {bindingResolution?.status === "modifier-unavailable" ? (
              <div
                className="qp-alert qp-alert-warning mt-2 text-xs"
                data-testid="sidebar-mod-unavailable-info"
              >
                {t(
                  `该路径下 ${bindingResolution.unavailableModifiers.join("+")} 不可用（目标层覆盖或占用了修饰键物理位）`,
                  `${bindingResolution.unavailableModifiers.join("+")} unavailable on path (modifier key overwritten or occupied on target layer)`,
                )}
              </div>
            ) : null}
            {bindingResolution?.status === "missing" &&
            onAddManualMapping &&
            layout &&
            layout.id !== "ansi-87" ? (
              <div className="mt-2 flex flex-col gap-2">
                {!manualOpen ? (
                  <QuietButton
                    size="sm"
                    variant="secondary"
                    disabled={disabled}
                    data-testid="open-manual-mapping-btn"
                    onClick={() => {
                      const defaultTrig =
                        layoutKeyOptions.find((k) =>
                          /^(TT|MO|TG|TO|Fn)\d*$/i.test(k.kd.code),
                        )?.id ??
                        layoutKeyOptions[0]?.id ??
                        "";
                      const defaultTarget =
                        layoutKeyOptions.find((k) => k.id !== defaultTrig)?.id ??
                        layoutKeyOptions[0]?.id ??
                        "";
                      setManualTriggerKeyId(defaultTrig);
                      setManualTargetKeyId(defaultTarget);
                      setManualOpen(true);
                    }}
                  >
                    {t("添加到当前配列映射", "Add to layout mapping")}
                  </QuietButton>
                ) : (
                  <div
                    className="qp-subpanel-inset flex flex-col gap-2 p-2.5"
                    data-testid="manual-mapping-form"
                  >
                    <div className="qp-caption font-medium">
                      {t(
                        `为「${effectiveSelectedCode}」添加配列换层路径（仅写入配列文件）`,
                        `Map "${effectiveSelectedCode}" in this layout (layout file only)`,
                      )}
                    </div>
                    <div className="flex flex-col gap-1">
                      <label className="qp-caption" htmlFor="mkn-manual-trigger">
                        {t("换层键", "Layer key")}
                      </label>
                      <select
                        id="mkn-manual-trigger"
                        value={manualTriggerKeyId}
                        onChange={(e) => setManualTriggerKeyId(e.target.value)}
                        className="qp-input h-8 text-xs"
                      >
                        {layoutKeyOptions.map(({ id, kd }) => (
                          <option key={id} value={id}>
                            {kd.label || kd.code} ({kd.code})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="flex flex-col gap-1">
                      <label className="qp-caption" htmlFor="mkn-manual-kind">
                        {t("换层方式", "Switch mode")}
                      </label>
                      <select
                        id="mkn-manual-kind"
                        value={manualTriggerKind}
                        onChange={(e) =>
                          setManualTriggerKind(e.target.value as LayerSwitchKind)
                        }
                        className="qp-input h-8 text-xs"
                      >
                        <option value="tt">{t("点按切换 / 按住 (TT)", "Tap-toggle / Hold (TT)")}</option>
                        <option value="mo">{t("按住 (MO)", "Hold (MO)")}</option>
                        <option value="tg">{t("切换 (TG)", "Toggle (TG)")}</option>
                        <option value="lt">{t("按住切层 (LT)", "Hold for layer (LT)")}</option>
                        <option value="to">{t("跳转切换 (TO)", "Switch to (TO)")}</option>
                      </select>
                    </div>
                    <div className="flex flex-col gap-1">
                      <label className="qp-caption" htmlFor="mkn-manual-target">
                        {t("目标物理键", "Target physical key")}
                      </label>
                      <select
                        id="mkn-manual-target"
                        value={manualTargetKeyId}
                        onChange={(e) => setManualTargetKeyId(e.target.value)}
                        className="qp-input h-8 text-xs"
                      >
                        {layoutKeyOptions.map(({ id, kd }) => (
                          <option key={id} value={id}>
                            {kd.label || kd.code} ({kd.code})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="flex items-center justify-end gap-1.5 pt-1">
                      <QuietButton
                        size="sm"
                        variant="ghost"
                        disabled={manualBusy}
                        onClick={() => setManualOpen(false)}
                      >
                        {t("取消", "Cancel")}
                      </QuietButton>
                      <QuietButton
                        size="sm"
                        variant="primary"
                        disabled={
                          manualBusy ||
                          !manualTriggerKeyId ||
                          !manualTargetKeyId ||
                          manualTriggerKeyId === manualTargetKeyId
                        }
                        onClick={async () => {
                          if (!manualTriggerKeyId || !manualTargetKeyId) return;
                          setManualBusy(true);
                          try {
                            await onAddManualMapping({
                              code: effectiveSelectedCode,
                              triggers: [
                                {
                                  keyId: manualTriggerKeyId,
                                  kind: manualTriggerKind,
                                },
                              ],
                              targetKeyId: manualTargetKeyId,
                              layerIndex: 1,
                            });
                            setManualOpen(false);
                          } finally {
                            setManualBusy(false);
                          }
                        }}
                      >
                        {t("保存映射", "Save mapping")}
                      </QuietButton>
                    </div>
                  </div>
                )}
              </div>
            ) : null}
          </div>

          <div className="flex flex-col gap-1">
            <QuietInput
              label={t("操作名", "Action")}
              disabled={disabled}
              value={currentAction}
              placeholder={t(
                "例如：保存、重建模型、命令面板",
                "e.g. Save, Extrude, Command Palette",
              )}
              onChange={(e) =>
                onChangeBinding({
                  locale,
                  action: e.target.value,
                })
              }
            />
            {fallbackActionHint ? (
              <span
                className="qp-caption text-[11px] leading-snug"
                data-testid="binding-locale-fallback-hint"
              >
                {fallbackActionHint}
              </span>
            ) : null}
          </div>

          <div className="flex flex-col gap-1">
            <QuietInput
              label={
                locale === "zh"
                  ? "简化描述（最多 4 字）"
                  : "Short label (max 2 words)"
              }
              disabled={disabled}
              value={currentShort}
              placeholder={
                locale === "zh"
                  ? "键帽简写，如：启动调试"
                  : "Keycap label, e.g. Debug Run"
              }
              onChange={(e) =>
                onChangeBinding({
                  locale,
                  short: e.target.value,
                })
              }
            />
            {currentShortCheck.warning ? (
              <span
                role="status"
                className="text-[11px] leading-snug"
                style={{ color: "var(--qp-status-warning)" }}
                data-testid="binding-short-warning"
              >
                {currentShortCheck.warning}
              </span>
            ) : null}
          </div>

          <div ref={categoryBoxRef} className="relative flex flex-col gap-1">
            <QuietInput
              label={t("分类", "Category")}
              disabled={disabled}
              value={category}
              autoComplete="off"
              placeholder={t("例如：文件、编辑、视图", "e.g. File, Edit, View")}
              onFocus={() => {
                if (existingCategories.length > 0) setCategoryOpen(true);
              }}
              onClick={() => {
                if (existingCategories.length > 0) setCategoryOpen(true);
              }}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  setCategoryOpen(false);
                }
              }}
              onChange={(e) => {
                onChangeBinding({
                  locale,
                  category: e.target.value,
                });
                if (existingCategories.length > 0) setCategoryOpen(true);
              }}
            />
            {categoryOpen && !disabled && visibleCategoryOptions.length > 0 ? (
              <div
                role="listbox"
                aria-label={t("已有分类", "Existing categories")}
                data-testid="category-suggestions-popover"
                className="qp-category-popover"
              >
                {visibleCategoryOptions.map((cat) => {
                  const display = resolveCategoryLabel(
                    cat,
                    locale,
                    categoryLabels,
                  );
                  const isActive = trimmedCat === cat;
                  const colors = getCategoryColorVars(
                    cat,
                    categoryColors,
                    themeVariant,
                    categorySlots?.[cat],
                  );
                  return (
                    <button
                      key={cat}
                      type="button"
                      role="option"
                      aria-selected={isActive}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        onChangeBinding({
                          locale,
                          category: cat,
                        });
                        setCategoryOpen(false);
                      }}
                      className={`qp-category-pill ${
                        isActive ? "qp-category-pill-active" : ""
                      }`}
                    >
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: colors.fgVar }}
                        aria-hidden="true"
                      />
                      <span className="truncate">{display}</span>
                    </button>
                  );
                })}
              </div>
            ) : null}
            {trimmedCat && currentCatDisplay !== trimmedCat ? (
              <span className="qp-caption">
                {t(
                  `当前显示：${currentCatDisplay}`,
                  `Displayed as: ${currentCatDisplay}`,
                )}
              </span>
            ) : null}
          </div>

          {onChangeCategoryColor && trimmedCat.length > 0 ? (() => {
            const activeHex = categoryColors?.[trimmedCat];
            const previewColors = getCategoryColorVars(
              trimmedCat,
              categoryColors,
              themeVariant,
              categorySlots?.[trimmedCat],
            );
            return (
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="qp-field-label m-0">
                    {t("分类颜色", "Category Color")}
                  </span>
                  {activeHex ? (
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => onChangeCategoryColor(trimmedCat, null)}
                      className="qp-btn qp-btn-ghost h-5 px-1.5 text-[11px]"
                    >
                      <RotateCcw size={11} aria-hidden="true" />
                      <span>{t("自动", "Auto")}</span>
                    </button>
                  ) : null}
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {CATEGORY_PALETTE_12.map((paletteSlot) => {
                    const canonicalHex = paletteSlot.lightFg;
                    const displayColor =
                      themeVariant === "dark"
                        ? paletteSlot.darkFg
                        : paletteSlot.lightFg;
                    const matchedSlot = activeHex
                      ? findCategoryPaletteSlotByHex(activeHex)
                      : -1;
                    const isSelected = matchedSlot === paletteSlot.index;
                    return (
                      <button
                        key={paletteSlot.index}
                        type="button"
                        disabled={disabled}
                        aria-label={`${trimmedCat} ${canonicalHex}`}
                        aria-pressed={isSelected}
                        onClick={() =>
                          onChangeCategoryColor(trimmedCat, canonicalHex)
                        }
                        className="h-5 w-5 cursor-pointer rounded-full border p-0"
                        style={{
                          backgroundColor: displayColor,
                          borderColor: isSelected
                            ? "var(--qp-text-primary)"
                            : "transparent",
                          boxShadow: isSelected
                            ? "0 0 0 2px var(--qp-bg-panel), 0 0 0 3.5px var(--qp-accent-default)"
                            : undefined,
                        }}
                      />
                    );
                  })}
                  <label
                    className="inline-flex h-5 cursor-pointer items-center gap-1 rounded border px-1.5 text-[11px]"
                    style={{
                      borderColor: "var(--qp-border-default)",
                      color: previewColors.fgVar,
                      backgroundColor: previewColors.bgVar,
                    }}
                    title={t("自定义色值", "Custom color")}
                  >
                    <input
                      type="color"
                      disabled={disabled}
                      aria-label={t("自定义分类颜色", "Custom category color")}
                      value={activeHex ?? "#2f5fa7"}
                      onChange={(e) =>
                        onChangeCategoryColor(trimmedCat, e.target.value)
                      }
                      className="h-3.5 w-3.5 cursor-pointer border-0 bg-transparent p-0"
                    />
                  </label>
                </div>
              </div>
            );
          })() : null}

          <div className="qp-field">
            <label htmlFor="mkn-binding-note" className="qp-field-label">
              {t("说明", "Note")}
            </label>
            <textarea
              id="mkn-binding-note"
              rows={4}
              disabled={disabled}
              value={currentNote}
              placeholder={t("触发条件、使用技巧", "Usage context or tips")}
              onChange={(e) =>
                onChangeBinding({
                  locale,
                  note: e.target.value,
                })
              }
              className="qp-textarea resize-none"
            />
          </div>

          {/* 默认折叠的「其他语言」区块 */}
          <div
            className="rounded-lg border p-2"
            style={{ borderColor: "var(--qp-border-subtle)" }}
          >
            <button
              type="button"
              aria-expanded={otherOpen}
              onClick={() => setOtherOpen((prev) => !prev)}
              className="flex w-full cursor-pointer items-center justify-between gap-2 border-0 bg-transparent p-0 text-left text-xs font-semibold"
              style={{ color: "var(--qp-text-secondary)" }}
            >
              <span className="inline-flex items-center gap-1">
                {otherOpen ? (
                  <ChevronDown size={13} aria-hidden="true" />
                ) : (
                  <ChevronRight size={13} aria-hidden="true" />
                )}
                <span>{t("其他语言", "Other language")}</span>
              </span>
              <span className="qp-caption">
                {otherLocale === "en" ? "English" : "简体中文"}
              </span>
            </button>

            {otherOpen ? (
              <div
                className="mt-2.5 flex flex-col gap-2.5"
                data-testid="binding-other-language-fields"
              >
                <QuietInput
                  label={
                    otherLocale === "en" ? "English Action" : "中文操作名"
                  }
                  disabled={disabled}
                  value={otherAction}
                  placeholder={
                    otherLocale === "en" ? "e.g. Save File" : "例如：保存文件"
                  }
                  onChange={(e) =>
                    onChangeBinding({
                      locale: otherLocale,
                      action: e.target.value,
                    })
                  }
                />

                <div className="flex flex-col gap-1">
                  <QuietInput
                    label={
                      otherLocale === "en"
                        ? "English Short (max 2 words)"
                        : "中文简化描述（最多 4 字）"
                    }
                    disabled={disabled}
                    value={otherShort}
                    placeholder={
                      otherLocale === "en"
                        ? "e.g. Debug Run"
                        : "例如：启动调试"
                    }
                    onChange={(e) =>
                      onChangeBinding({
                        locale: otherLocale,
                        short: e.target.value,
                      })
                    }
                  />
                  {otherShortCheck.warning ? (
                    <span
                      role="status"
                      className="text-[11px] leading-snug"
                      style={{ color: "var(--qp-status-warning)" }}
                    >
                      {otherShortCheck.warning}
                    </span>
                  ) : null}
                </div>

                {trimmedCat ? (
                  <QuietInput
                    label={
                      otherLocale === "en"
                        ? `English Category (${trimmedCat})`
                        : `中文分类名（${trimmedCat}）`
                    }
                    disabled={disabled}
                    value={otherCatLabel}
                    placeholder={
                      otherLocale === "en" ? "e.g. Navigation" : "例如：导航"
                    }
                    onChange={(e) =>
                      onChangeBinding({
                        locale: otherLocale,
                        categoryLabel: {
                          category: trimmedCat,
                          locale: otherLocale,
                          label: e.target.value,
                        },
                      })
                    }
                  />
                ) : null}

                <div className="qp-field">
                  <label
                    htmlFor="mkn-binding-note-other"
                    className="qp-field-label"
                  >
                    {otherLocale === "en" ? "English Note" : "中文说明"}
                  </label>
                  <textarea
                    id="mkn-binding-note-other"
                    rows={3}
                    disabled={disabled}
                    value={otherNote}
                    placeholder={
                      otherLocale === "en"
                        ? "Usage context or tips"
                        : "触发条件、使用技巧"
                    }
                    onChange={(e) =>
                      onChangeBinding({
                        locale: otherLocale,
                        note: e.target.value,
                      })
                    }
                    className="qp-textarea resize-none"
                  />
                </div>
              </div>
            ) : null}
          </div>
        </div>
      )}

      {/* Pinned footer: Save status + Delete action */}
      <div
        className="mt-auto flex shrink-0 flex-col gap-2.5 pt-3"
        style={{ borderTop: "1px solid var(--qp-border-subtle)" }}
      >
        <div
          role="status"
          aria-live="polite"
          data-testid="save-status"
          className="flex items-center gap-1.5 text-xs font-medium"
          style={{ color: statusView.color }}
        >
          {statusView.showCheck ? (
            <Check size={14} aria-hidden="true" />
          ) : (
            <span
              className="inline-block h-2 w-2 rounded-full"
              style={{ backgroundColor: statusView.color }}
              aria-hidden="true"
            />
          )}
          <span>{statusView.text}</span>
        </div>

        {effectiveSelectedCode && binding ? (
          <QuietTooltip label={t("删除此绑定", "Delete binding")}>
            <QuietButton
              size="sm"
              variant="danger"
              disabled={disabled}
              icon={<Trash2 size={14} aria-hidden="true" />}
              onClick={onDeleteBinding}
              className="w-full"
            >
              {t("删除绑定", "Delete")}
            </QuietButton>
          </QuietTooltip>
        ) : null}
      </div>
    </aside>
  );
}
