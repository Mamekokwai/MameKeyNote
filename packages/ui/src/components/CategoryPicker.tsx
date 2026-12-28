import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { Pencil, Plus, RotateCcw, X } from "lucide-react";
import {
  BUILTIN_CATEGORY_LABELS,
  CATEGORY_PALETTE_12,
  findCategoryPaletteSlotByHex,
  formatRgbHex,
  getOtherLocale,
  isValidHexColor,
  normalizeHexColor,
  parseHexRgb,
  resolveCategoryLabel,
  type CategoryLabelsMap,
  type ResolvedLocale,
} from "@mamekeynote/core";
import { pickText } from "../i18n/index.js";
import { getCategoryColorVars } from "../utils/categoryColor.js";

function hexToHsv(hex: string): { h: number; s: number; v: number } {
  if (!isValidHexColor(hex)) return { h: 215, s: 0.72, v: 0.65 };
  const [r255, g255, b255] = parseHexRgb(hex);
  const r = r255 / 255;
  const g = g255 / 255;
  const b = b255 / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === r) h = 60 * (((g - b) / d) % 6);
    else if (max === g) h = 60 * ((b - r) / d + 2);
    else h = 60 * ((r - g) / d + 4);
  }
  if (h < 0) h += 360;
  const s = max === 0 ? 0 : d / max;
  return { h, s, v: max };
}

function hsvToHex(h: number, s: number, v: number): string {
  const hue = ((h % 360) + 360) % 360;
  const sat = Math.max(0, Math.min(1, s));
  const val = Math.max(0, Math.min(1, v));
  const c = val * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = val - c;
  let r = 0;
  let g = 0;
  let b = 0;
  if (hue < 60) [r, g, b] = [c, x, 0];
  else if (hue < 120) [r, g, b] = [x, c, 0];
  else if (hue < 180) [r, g, b] = [0, c, x];
  else if (hue < 240) [r, g, b] = [0, x, c];
  else if (hue < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return formatRgbHex((r + m) * 255, (g + m) * 255, (b + m) * 255);
}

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
  /** 隐藏上方「分类」文字标签（用于极致紧凑模式） */
  readonly hideLabel?: boolean;
  /** 下拉候选仅显示当前语言分类名，不附加另一语种副标题 */
  readonly hideSecondaryLocale?: boolean;
  /** 自定义占位文案 */
  readonly placeholder?: string;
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
  hideLabel = false,
  hideSecondaryLocale = false,
  placeholder,
  onSelectCategory,
  onChangeCategoryLabel,
  onChangeCategoryColor,
  onInputKeyDown,
}: CategoryPickerProps) {
  const inputId = useId();
  const zhInputId = useId();
  const enInputId = useId();
  const hexInputId = useId();
  const otherLocale = getOtherLocale(locale);
  const t = (zh: string, en: string) => pickText(locale, zh, en);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const zhInputRef = useRef<HTMLInputElement | null>(null);
  const enInputRef = useRef<HTMLInputElement | null>(null);
  const customPopoverRef = useRef<HTMLDivElement | null>(null);
  const customTriggerRef = useRef<HTMLButtonElement | null>(null);
  const svAreaRef = useRef<HTMLDivElement | null>(null);
  const hueSliderRef = useRef<HTMLDivElement | null>(null);

  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [customPopoverOpen, setCustomPopoverOpen] = useState(false);
  const [hsv, setHsv] = useState<{ h: number; s: number; v: number }>({
    h: 215,
    s: 0.72,
    v: 0.65,
  });
  const [hexDraft, setHexDraft] = useState("#2f5fa7");
  const [hexError, setHexError] = useState<string | null>(null);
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
    setCustomPopoverOpen(false);
    setHexError(null);
    if (!trimmedKey) {
      setEditorOpen(false);
    }
  }, [trimmedKey]);

  // 点击自定义色弹出层外部或按 Esc 时关闭弹出层
  useEffect(() => {
    if (!customPopoverOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        customPopoverRef.current &&
        !customPopoverRef.current.contains(target) &&
        customTriggerRef.current &&
        !customTriggerRef.current.contains(target)
      ) {
        setCustomPopoverOpen(false);
        setHexError(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        setCustomPopoverOpen(false);
        setHexError(null);
      }
    };
    document.addEventListener("mousedown", onPointerDown, true);
    window.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("mousedown", onPointerDown, true);
      window.removeEventListener("keydown", onKeyDown, true);
    };
  }, [customPopoverOpen]);

  // 点击组件外部时关闭下拉并还原输入框显示名
  useEffect(() => {
    if (!dropdownOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
        setDraftQuery(null);
      }
    };
    document.addEventListener("mousedown", onPointerDown, true);
    return () => document.removeEventListener("mousedown", onPointerDown, true);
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
  const matchedPresetSlot = activeHex
    ? findCategoryPaletteSlotByHex(activeHex)
    : -1;
  const isCustomHexSelected = Boolean(
    activeHex && isValidHexColor(activeHex) && matchedPresetSlot === -1,
  );
  const canEditDefinition = Boolean(
    trimmedKey && (onChangeCategoryLabel || onChangeCategoryColor),
  );

  const openCustomColorPopover = () => {
    if (customPopoverOpen) {
      setCustomPopoverOpen(false);
      setHexError(null);
      return;
    }
    const seedHex =
      activeHex && isValidHexColor(activeHex)
        ? normalizeHexColor(activeHex)
        : "#2f5fa7";
    setHsv(hexToHsv(seedHex));
    setHexDraft(seedHex);
    setHexError(null);
    setCustomPopoverOpen(true);
  };

  const applyCustomHex = (nextHex: string) => {
    const normalized = normalizeHexColor(nextHex);
    setHexDraft(normalized);
    setHexError(null);
    onChangeCategoryColor?.(trimmedKey, normalized);
  };

  const updateSvFromClientPoint = (clientX: number, clientY: number) => {
    const rect = svAreaRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return;
    const s = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const v = Math.max(0, Math.min(1, 1 - (clientY - rect.top) / rect.height));
    const next = { h: hsv.h, s, v };
    setHsv(next);
    applyCustomHex(hsvToHex(next.h, next.s, next.v));
  };

  const updateHueFromClientPoint = (clientX: number) => {
    const rect = hueSliderRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const next = { h: ratio * 360, s: hsv.s, v: hsv.v };
    setHsv(next);
    applyCustomHex(hsvToHex(next.h, next.s, next.v));
  };

  const handleSvPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (disabled) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    updateSvFromClientPoint(e.clientX, e.clientY);
  };

  const handleSvPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (disabled || e.buttons === 0) return;
    updateSvFromClientPoint(e.clientX, e.clientY);
  };

  const handleHuePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (disabled) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    updateHueFromClientPoint(e.clientX);
  };

  const handleHuePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (disabled || e.buttons === 0) return;
    updateHueFromClientPoint(e.clientX);
  };

  const handleHexDraftChange = (raw: string) => {
    setHexDraft(raw);
    const trimmed = raw.trim();
    if (trimmed.length === 0) {
      setHexError(
        t(
          "请输入 6 位十六进制色值（如 #3b82f6）",
          "Enter a 6-digit hex color (e.g. #3b82f6)",
        ),
      );
      return;
    }
    const candidate = trimmed.startsWith("#") ? trimmed : `#${trimmed}`;
    if (isValidHexColor(candidate)) {
      const normalized = normalizeHexColor(candidate);
      setHsv(hexToHsv(normalized));
      setHexError(null);
      onChangeCategoryColor?.(trimmedKey, normalized);
    } else {
      setHexError(
        t(
          "色值格式无效，请输入 #RRGGBB（如 #3b82f6）",
          "Invalid hex format. Use #RRGGBB (e.g. #3b82f6)",
        ),
      );
    }
  };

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
      {hideLabel ? null : (
        <label htmlFor={inputId} className={labelClass}>
          {t("分类", "Category")}
        </label>
      )}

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
            placeholder={
              placeholder ??
              t("选择或输入新分类...", "Select or create category...")
            }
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
                !hideSecondaryLocale &&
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
                    onClick={() => {
                      setCustomPopoverOpen(false);
                      setHexError(null);
                      onChangeCategoryColor(trimmedKey, null);
                    }}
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

              <div className="qp-color-picker-row">
                <div
                  className={
                    isObsidian ? "mkn-popover-swatches" : "qp-color-swatch-grid"
                  }
                  role="group"
                  aria-label={t("预设分类颜色", "Preset category colors")}
                >
                  {CATEGORY_PALETTE_12.map((paletteSlot) => {
                    const canonicalHex = paletteSlot.lightFg;
                    const displayColor =
                      themeVariant === "dark"
                        ? paletteSlot.darkFg
                        : paletteSlot.lightFg;
                    const isSelected = matchedPresetSlot === paletteSlot.index;
                    return (
                      <button
                        key={paletteSlot.index}
                        type="button"
                        disabled={disabled}
                        aria-label={`${trimmedKey} ${canonicalHex}`}
                        aria-pressed={isSelected}
                        onClick={() => {
                          setCustomPopoverOpen(false);
                          setHexError(null);
                          onChangeCategoryColor(trimmedKey, canonicalHex);
                        }}
                        className={
                          isObsidian
                            ? `mkn-popover-swatch ${
                                isSelected ? "mkn-popover-swatch-active" : ""
                              }`
                            : `qp-color-swatch ${
                                isSelected ? "qp-color-swatch-active" : ""
                              }`
                        }
                        style={{ backgroundColor: displayColor }}
                      />
                    );
                  })}
                </div>

                <span
                  className="qp-color-picker-divider"
                  aria-hidden="true"
                />

                <button
                  ref={customTriggerRef}
                  type="button"
                  disabled={disabled}
                  data-testid="category-custom-color-btn"
                  aria-label={t("自定义分类颜色", "Custom category color")}
                  aria-expanded={customPopoverOpen}
                  aria-pressed={isCustomHexSelected}
                  title={
                    isCustomHexSelected && activeHex
                      ? t(`自定义颜色：${activeHex}`, `Custom color: ${activeHex}`)
                      : t("自定义颜色", "Custom color")
                  }
                  onClick={openCustomColorPopover}
                  className={
                    isObsidian
                      ? `mkn-popover-swatch ${
                          isCustomHexSelected
                            ? "mkn-popover-swatch-active"
                            : "mkn-popover-swatch-custom"
                        }`
                      : `qp-color-swatch ${
                          isCustomHexSelected
                            ? "qp-color-swatch-active"
                            : "qp-color-swatch-custom"
                        }`
                  }
                  style={
                    isCustomHexSelected && activeHex
                      ? { backgroundColor: normalizeHexColor(activeHex) }
                      : undefined
                  }
                >
                  {!isCustomHexSelected ? (
                    <Plus size={11} strokeWidth={2.4} aria-hidden="true" />
                  ) : null}
                </button>
              </div>

              {customPopoverOpen ? (
                <div
                  ref={customPopoverRef}
                  role="dialog"
                  aria-label={t("自定义分类颜色", "Custom category color")}
                  data-testid="category-custom-color-popover"
                  className="qp-color-popover"
                >
                  <div
                    ref={svAreaRef}
                    data-testid="custom-color-sv-area"
                    className="qp-color-sv-area"
                    style={{
                      backgroundColor: `hsl(${Math.round(hsv.h)}, 100%, 50%)`,
                      backgroundImage:
                        "linear-gradient(to top, #000000, transparent), linear-gradient(to right, #ffffff, transparent)",
                    }}
                    onPointerDown={handleSvPointerDown}
                    onPointerMove={handleSvPointerMove}
                  >
                    <span
                      className="qp-color-sv-thumb"
                      style={{
                        left: `${hsv.s * 100}%`,
                        top: `${(1 - hsv.v) * 100}%`,
                        backgroundColor: hsvToHex(hsv.h, hsv.s, hsv.v),
                      }}
                    />
                  </div>

                  <div
                    ref={hueSliderRef}
                    data-testid="custom-color-hue-slider"
                    className="qp-color-hue-slider"
                    onPointerDown={handleHuePointerDown}
                    onPointerMove={handleHuePointerMove}
                  >
                    <span
                      className="qp-color-hue-thumb"
                      style={{
                        left: `${(hsv.h / 360) * 100}%`,
                        backgroundColor: `hsl(${Math.round(hsv.h)}, 100%, 50%)`,
                      }}
                    />
                  </div>

                  <div className="flex items-center gap-1.5">
                    <label
                      htmlFor={hexInputId}
                      className="qp-caption shrink-0 text-[11px]"
                    >
                      {t("十六进制", "Hex")}
                    </label>
                    <input
                      id={hexInputId}
                      type="text"
                      spellCheck={false}
                      autoComplete="off"
                      maxLength={7}
                      disabled={disabled}
                      data-testid="custom-color-hex-input"
                      aria-label={t("十六进制色值", "Hex color")}
                      aria-invalid={Boolean(hexError)}
                      value={hexDraft}
                      placeholder="#3b82f6"
                      onChange={(e) => handleHexDraftChange(e.target.value)}
                      className={
                        isObsidian
                          ? "mkn-popover-input qp-mono min-w-0 flex-1"
                          : "qp-input qp-mono h-7 min-w-0 flex-1 px-2 text-xs"
                      }
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setCustomPopoverOpen(false);
                        setHexError(null);
                      }}
                      className={
                        isObsidian
                          ? "mkn-embed-btn shrink-0"
                          : "qp-btn qp-btn-secondary h-7 shrink-0 px-2 text-xs"
                      }
                    >
                      {t("完成", "Done")}
                    </button>
                  </div>

                  {hexError ? (
                    <div
                      role="alert"
                      data-testid="custom-color-hex-error"
                      className="text-[11px] leading-snug"
                      style={{ color: "var(--qp-status-danger)" }}
                    >
                      {hexError}
                    </div>
                  ) : activeColors ? (
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="qp-caption">{t("预览", "Preview")}</span>
                      <span
                        data-testid="custom-color-preview-pill"
                        className="inline-flex max-w-[160px] items-center gap-1.5 truncate rounded-full border px-2 py-0.5 text-[11px] font-medium"
                        style={{
                          backgroundColor: activeColors.bgVar,
                          color: activeColors.fgVar,
                          borderColor:
                            activeColors.borderVar ?? activeColors.fgVar,
                        }}
                      >
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ backgroundColor: activeColors.fgVar }}
                          aria-hidden="true"
                        />
                        <span className="truncate">{displayValue || trimmedKey}</span>
                      </span>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
