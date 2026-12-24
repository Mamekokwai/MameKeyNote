import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { Pencil, Plus, RotateCcw, X } from "lucide-react";
import {
  BUILTIN_CATEGORY_LABELS,
  CATEGORY_PALETTE_12,
  findCategoryPaletteSlotByHex,
  getOtherLocale,
  resolveCategoryLabel,
  type CategoryLabelsMap,
  type ResolvedLocale,
} from "@mamekeynote/core";
import { pickText } from "../i18n/index.js";
import { getCategoryColorVars } from "../utils/categoryColor.js";

export interface CategoryPickerProps {
  /** 当前绑定存储的分类原始键（如 "视图"、"View" 或 ""） */
  readonly value: string;
  readonly locale: ResolvedLocale;
  readonly existingCategories: readonly string[];
  readonly categoryLabels?: Readonly<CategoryLabelsMap>;
  readonly categoryColors?: Readonly<Record<string, string>>;
  readonly categorySlots?: Readonly<Record<string, number>>;
  readonly themeVariant?: "light" | "dark";
  readonly disabled?: boolean;
  /** 视觉变体：desktop 使用工作台 qp-* 样式，obsidian 使用弹窗 mkn-popover-* 样式 */
  readonly variant?: "desktop" | "obsidian";
  /** 选中或新建分类归属（传出 category key；清空时传 ""） */
  readonly onSelectCategory: (categoryKey: string) => void;
  /** 修改分类某语言显示名（仅写 categoryLabels，不迁移主键） */
  readonly onChangeCategoryLabel?: (
    categoryKey: string,
    targetLocale: ResolvedLocale,
    label: string,
  ) => void;
  /** 修改分类颜色 */
  readonly onChangeCategoryColor?: (
    categoryKey: string,
    hexColor: string | null,
  ) => void;
  /** 下拉与编辑面板均关闭时透传键盘事件（如 Obsidian 弹窗快捷键保存） */
  readonly onInputKeyDown?: (e: ReactKeyboardEvent<HTMLInputElement>) => void;
}

export function CategoryPicker({
  value,
  locale,
  existingCategories,
  categoryLabels,
  categoryColors,
  categorySlots,
  themeVariant = "light",
  disabled = false,
  variant = "desktop",
  onSelectCategory,
  onChangeCategoryLabel,
  onChangeCategoryColor,
  onInputKeyDown,
}: CategoryPickerProps) {
  const inputId = useId();
  const zhInputId = useId();
  const enInputId = useId();
  const otherLocale = getOtherLocale(locale);
  const t = (zh: string, en: string) => pickText(locale, zh, en);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const zhInputRef = useRef<HTMLInputElement | null>(null);
  const enInputRef = useRef<HTMLInputElement | null>(null);

  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [draftQuery, setDraftQuery] = useState<string | null>(null);
  const [highlight, setHighlight] = useState(0);

  const trimmedKey = value.trim();
  const displayValue = trimmedKey
    ? resolveCategoryLabel(trimmedKey, locale, categoryLabels)
    : "";

  // 切换选中绑定或清空分类时重置临时态
  useEffect(() => {
    setDraftQuery(null);
    setDropdownOpen(false);
    if (!trimmedKey) {
      setEditorOpen(false);
    }
  }, [trimmedKey]);

  // 点击组件外部时关闭下拉并还原输入框显示名
  useEffect(() => {
    if (!dropdownOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
        setDraftQuery(null);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [dropdownOpen]);

  const queryText = (draftQuery ?? "").trim();
  const normalizedQuery = queryText.toLocaleLowerCase();

  const filteredOptions = useMemo(() => {
    if (existingCategories.length === 0) return [];
    if (draftQuery === null || normalizedQuery.length === 0) {
      return existingCategories;
    }
    return existingCategories.filter((cat) => {
      const zhLabel = resolveCategoryLabel(cat, "zh", categoryLabels);
      const enLabel = resolveCategoryLabel(cat, "en", categoryLabels);
      return (
        cat.toLocaleLowerCase().includes(normalizedQuery) ||
        zhLabel.toLocaleLowerCase().includes(normalizedQuery) ||
        enLabel.toLocaleLowerCase().includes(normalizedQuery)
      );
    });
  }, [categoryLabels, draftQuery, existingCategories, normalizedQuery]);

  const exactMatch = useMemo(() => {
    if (!normalizedQuery) return false;
    return existingCategories.some((cat) => {
      const zhLabel = resolveCategoryLabel(cat, "zh", categoryLabels);
      const enLabel = resolveCategoryLabel(cat, "en", categoryLabels);
      return (
        cat.toLocaleLowerCase() === normalizedQuery ||
        zhLabel.toLocaleLowerCase() === normalizedQuery ||
        enLabel.toLocaleLowerCase() === normalizedQuery
      );
    });
  }, [categoryLabels, existingCategories, normalizedQuery]);

  const canCreateNew =
    draftQuery !== null && queryText.length > 0 && !exactMatch;

  const totalActionItems = filteredOptions.length + (canCreateNew ? 1 : 0);

  useEffect(() => {
    setHighlight((prev) =>
      totalActionItems === 0 ? 0 : Math.min(prev, totalActionItems - 1),
    );
  }, [totalActionItems]);

  // 当前语言缺失译名检测（仅在原始键与当前语言文字体系不一致且无显式/内置译名时提示）
  const missingLocaleHint = useMemo(() => {
    if (!trimmedKey || !onChangeCategoryLabel) return null;
    const hasExplicit = Boolean(categoryLabels?.[trimmedKey]?.[locale]?.trim());
    const hasBuiltin = Boolean(BUILTIN_CATEGORY_LABELS[trimmedKey]?.[locale]);
    if (hasExplicit || hasBuiltin) return null;

    if (locale === "en" && /[\u4e00-\u9fff]/.test(trimmedKey)) {
      return {
        targetLocale: "en" as const,
        text: `No English name for "${trimmedKey}" yet`,
        cta: "Add English",
      };
    }
    if (
      locale === "zh" &&
      /[A-Za-z]/.test(trimmedKey) &&
      !/[\u4e00-\u9fff]/.test(trimmedKey)
    ) {
      return {
        targetLocale: "zh" as const,
        text: `暂无中文名（当前回退显示「${trimmedKey}」）`,
        cta: "补填中文",
      };
    }
    return null;
  }, [categoryLabels, locale, onChangeCategoryLabel, trimmedKey]);

  const activeColors = trimmedKey
    ? getCategoryColorVars(
        trimmedKey,
        categoryColors,
        themeVariant,
        categorySlots?.[trimmedKey],
      )
    : null;
  const activeHex = trimmedKey ? categoryColors?.[trimmedKey] : undefined;
  const canEditDefinition = Boolean(
    trimmedKey && (onChangeCategoryLabel || onChangeCategoryColor),
  );

  const commitSelect = (catKey: string) => {
    onSelectCategory(catKey);
    setDraftQuery(null);
    setDropdownOpen(false);
  };

  const openEditorAndFocus = (targetLocale?: ResolvedLocale) => {
    setDropdownOpen(false);
    setDraftQuery(null);
    setEditorOpen(true);
    if (targetLocale) {
      window.setTimeout(() => {
        if (targetLocale === "zh") {
          zhInputRef.current?.focus();
        } else {
          enInputRef.current?.focus();
        }
      }, 0);
    }
  };

  const handleKeyDown = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown" && dropdownOpen && totalActionItems > 0) {
      e.preventDefault();
      setHighlight((prev) => (prev + 1) % totalActionItems);
      return;
    }
    if (e.key === "ArrowUp" && dropdownOpen && totalActionItems > 0) {
      e.preventDefault();
      setHighlight(
        (prev) => (prev - 1 + totalActionItems) % totalActionItems,
      );
      return;
    }
    if (e.key === "Enter" && dropdownOpen && totalActionItems > 0) {
      e.preventDefault();
      e.stopPropagation();
      if (highlight < filteredOptions.length) {
        commitSelect(filteredOptions[highlight]!);
      } else if (canCreateNew) {
        commitSelect(queryText);
      }
      return;
    }
    if (e.key === "Escape") {
      if (dropdownOpen) {
        e.preventDefault();
        e.stopPropagation();
        setDropdownOpen(false);
        setDraftQuery(null);
        return;
      }
      if (editorOpen) {
        e.preventDefault();
        e.stopPropagation();
        setEditorOpen(false);
        return;
      }
    }
    onInputKeyDown?.(e);
  };

  const isObsidian = variant === "obsidian";
  const labelClass = isObsidian ? "mkn-popover-label" : "qp-field-label";
  const inputClass = isObsidian ? "mkn-popover-input" : "qp-input";
  const popoverClass = isObsidian
    ? "mkn-popover-category-menu"
    : "qp-category-popover";
  const pillClass = isObsidian
    ? "mkn-popover-category-pill"
    : "qp-category-pill";
  const pillActiveClass = isObsidian
    ? "mkn-popover-category-pill-active"
    : "qp-category-pill-active";
  const editorClass = isObsidian
    ? "mkn-popover-category-editor"
    : "qp-category-editor";

  const showDropdown =
    dropdownOpen && !disabled && (filteredOptions.length > 0 || canCreateNew);

  const zhRaw = trimmedKey ? (categoryLabels?.[trimmedKey]?.zh ?? "") : "";
  const enRaw = trimmedKey ? (categoryLabels?.[trimmedKey]?.en ?? "") : "";
  const zhPlaceholder = trimmedKey
    ? resolveCategoryLabel(trimmedKey, "zh", categoryLabels)
    : t("例如：视图", "e.g. 视图");
  const enPlaceholder = trimmedKey
    ? resolveCategoryLabel(trimmedKey, "en", categoryLabels)
    : "e.g. View";

  return (
    <div
      ref={rootRef}
      className={
        isObsidian
          ? "mkn-popover-field mkn-popover-category-wrap"
          : "qp-field relative flex flex-col gap-1"
      }
    >
      <label htmlFor={inputId} className={labelClass}>
        {t("分类", "Category")}
      </label>

      <div className="relative flex items-center gap-1.5">
        <div className="relative min-w-0 flex-1">
          <input
            id={inputId}
            type="text"
            role="combobox"
            aria-expanded={showDropdown}
            aria-autocomplete="list"
            disabled={disabled}
            value={draftQuery !== null ? draftQuery : displayValue}
            autoComplete="off"
            placeholder={t("选择或输入新分类...", "Select or create category...")}
            onFocus={() => {
              setDropdownOpen(true);
            }}
            onClick={() => {
              setDropdownOpen(true);
            }}
            onChange={(e) => {
              const next = e.target.value;
              setDraftQuery(next);
              setDropdownOpen(true);
              setHighlight(0);
              if (next.trim().length === 0 && trimmedKey.length > 0) {
                onSelectCategory("");
              }
            }}
            onKeyDown={handleKeyDown}
            className={`${inputClass} w-full`}
          />
        </div>

        {canEditDefinition ? (
          <button
            type="button"
            disabled={disabled}
            data-testid="category-edit-btn"
            aria-label={t("编辑分类", "Edit category")}
            aria-expanded={editorOpen}
            title={t("编辑分类名称与颜色", "Edit category name & color")}
            onClick={() => {
              if (editorOpen) {
                setEditorOpen(false);
              } else {
                openEditorAndFocus();
              }
            }}
            className={
              isObsidian
                ? `mkn-embed-btn mkn-popover-cat-edit-btn ${editorOpen ? "mkn-embed-btn-primary" : ""}`
                : `qp-category-edit-btn ${editorOpen ? "qp-category-edit-btn-active" : ""}`
            }
          >
            {activeColors ? (
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: activeColors.fgVar }}
                aria-hidden="true"
              />
            ) : null}
            <Pencil size={12} aria-hidden="true" />
          </button>
        ) : null}

        {showDropdown ? (
          <div
            role="listbox"
            aria-label={t("已有分类", "Existing categories")}
            data-testid="category-suggestions-popover"
            className={popoverClass}
          >
            {filteredOptions.map((cat, idx) => {
              const primary = resolveCategoryLabel(cat, locale, categoryLabels);
              const secondary = resolveCategoryLabel(
                cat,
                otherLocale,
                categoryLabels,
              );
              const showSecondary =
                secondary.trim().length > 0 &&
                secondary.trim().toLocaleLowerCase() !==
                  primary.trim().toLocaleLowerCase();
              const isActive = trimmedKey === cat;
              const isHighlighted = idx === highlight;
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
                  onMouseEnter={() => setHighlight(idx)}
                  onClick={() => commitSelect(cat)}
                  className={`${pillClass} ${isActive ? pillActiveClass : ""} ${
                    isHighlighted ? "qp-category-pill-highlight" : ""
                  }`.trim()}
                >
                  <span
                    className={
                      isObsidian
                        ? "mkn-popover-category-dot"
                        : "h-2 w-2 shrink-0 rounded-full"
                    }
                    style={{ backgroundColor: colors.fgVar }}
                    aria-hidden="true"
                  />
                  <span className="truncate">{primary}</span>
                  {showSecondary ? (
                    <span
                      className="truncate text-[10px] opacity-60"
                      aria-hidden="true"
                    >
                      · {secondary}
                    </span>
                  ) : null}
                </button>
              );
            })}

            {canCreateNew ? (
              <button
                type="button"
                role="option"
                aria-selected={false}
                data-testid="category-create-option"
                onMouseDown={(e) => e.preventDefault()}
                onMouseEnter={() => setHighlight(filteredOptions.length)}
                onClick={() => commitSelect(queryText)}
                className={`${pillClass} qp-category-create-pill ${
                  highlight === filteredOptions.length
                    ? "qp-category-pill-highlight"
                    : ""
                }`.trim()}
              >
                <Plus size={11} aria-hidden="true" />
                <span className="truncate">
                  {t(
                    `新建并归入「${queryText}」`,
                    `Create & assign "${queryText}"`,
                  )}
                </span>
              </button>
            ) : null}
          </div>
        ) : null}
      </div>

      {missingLocaleHint && !editorOpen ? (
        <div
          className="flex flex-wrap items-center justify-between gap-1.5 text-[11px] leading-snug"
          data-testid="category-missing-locale-hint"
        >
          <span className="qp-caption">{missingLocaleHint.text}</span>
          <button
            type="button"
            disabled={disabled}
            data-testid="category-add-translation-btn"
            onClick={() => openEditorAndFocus(missingLocaleHint.targetLocale)}
            className={
              isObsidian
                ? "mkn-embed-btn"
                : "qp-btn qp-btn-ghost h-5 px-1.5 text-[11px]"
            }
          >
            {missingLocaleHint.cta}
          </button>
        </div>
      ) : null}

      {editorOpen && canEditDefinition ? (
        <div
          className={editorClass}
          data-testid="category-editor-panel"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-xs font-semibold">
              {t(
                `编辑「${displayValue}」分类`,
                `Edit "${displayValue}"`,
              )}
            </span>
            <button
              type="button"
              aria-label={t("关闭分类编辑", "Close category editor")}
              onClick={() => setEditorOpen(false)}
              className={
                isObsidian
                  ? "mkn-embed-icon-btn"
                  : "qp-icon-hit-btn h-5 w-5"
              }
            >
              <X size={12} aria-hidden="true" />
            </button>
          </div>

          {onChangeCategoryLabel ? (
            <div className="grid grid-cols-2 gap-2">
              <div className="flex flex-col gap-1">
                <label htmlFor={zhInputId} className="qp-caption text-[11px]">
                  {t("中文名", "Chinese")}
                </label>
                <input
                  ref={zhInputRef}
                  id={zhInputId}
                  type="text"
                  disabled={disabled}
                  value={zhRaw}
                  placeholder={zhPlaceholder}
                  onChange={(e) =>
                    onChangeCategoryLabel(trimmedKey, "zh", e.target.value)
                  }
                  className={
                    isObsidian
                      ? "mkn-popover-input"
                      : "qp-input h-7 px-2 text-xs"
                  }
                />
              </div>
              <div className="flex flex-col gap-1">
                <label htmlFor={enInputId} className="qp-caption text-[11px]">
                  {t("英文名", "English")}
                </label>
                <input
                  ref={enInputRef}
                  id={enInputId}
                  type="text"
                  disabled={disabled}
                  value={enRaw}
                  placeholder={enPlaceholder}
                  onChange={(e) =>
                    onChangeCategoryLabel(trimmedKey, "en", e.target.value)
                  }
                  className={
                    isObsidian
                      ? "mkn-popover-input"
                      : "qp-input h-7 px-2 text-xs"
                  }
                />
              </div>
            </div>
          ) : null}

          {onChangeCategoryColor ? (
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="qp-caption text-[11px]">
                  {t("分类颜色", "Category color")}
                </span>
                {activeHex ? (
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => onChangeCategoryColor(trimmedKey, null)}
                    className={
                      isObsidian
                        ? "mkn-embed-btn"
                        : "qp-btn qp-btn-ghost h-5 px-1.5 text-[11px]"
                    }
                  >
                    <RotateCcw size={10} aria-hidden="true" />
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
                      aria-label={`${trimmedKey} ${canonicalHex}`}
                      aria-pressed={isSelected}
                      onClick={() =>
                        onChangeCategoryColor(trimmedKey, canonicalHex)
                      }
                      className={
                        isObsidian
                          ? `mkn-popover-swatch ${
                              isSelected ? "mkn-popover-swatch-active" : ""
                            }`
                          : "h-5 w-5 cursor-pointer rounded-full border p-0"
                      }
                      style={
                        isObsidian
                          ? { backgroundColor: displayColor }
                          : {
                              backgroundColor: displayColor,
                              borderColor: isSelected
                                ? "var(--qp-text-primary)"
                                : "transparent",
                              boxShadow: isSelected
                                ? "0 0 0 2px var(--qp-bg-panel), 0 0 0 3.5px var(--qp-accent-default)"
                                : undefined,
                            }
                      }
                    />
                  );
                })}
                <label
                  className={
                    isObsidian
                      ? "inline-flex items-center"
                      : "inline-flex h-5 cursor-pointer items-center gap-1 rounded border px-1.5 text-[11px]"
                  }
                  style={
                    isObsidian
                      ? undefined
                      : {
                          borderColor: "var(--qp-border-default)",
                          color: activeColors?.fgVar,
                          backgroundColor: activeColors?.bgVar,
                        }
                  }
                  title={t("自定义色值", "Custom color")}
                >
                  <input
                    type="color"
                    disabled={disabled}
                    aria-label={t("自定义分类颜色", "Custom category color")}
                    value={activeHex ?? "#2f5fa7"}
                    onChange={(e) =>
                      onChangeCategoryColor(trimmedKey, e.target.value)
                    }
                    className={
                      isObsidian
                        ? "mkn-popover-color-input"
                        : "h-3.5 w-3.5 cursor-pointer border-0 bg-transparent p-0"
                    }
                  />
                </label>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
