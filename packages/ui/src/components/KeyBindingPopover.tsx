import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { createPortal } from "react-dom";
import { ChevronDown, ChevronRight, RotateCcw, Trash2, X } from "lucide-react";
import {
  formatShortcut,
  getOtherLocale,
  resolveBaseFieldLocale,
  resolveBindingFullAction,
  resolveBindingNote,
  resolveCategoryLabel,
  validateShortLabelInput,
  type Binding,
  type CategoryLabelsMap,
  type KeyDef,
  type Modifier,
  type ResolvedLocale,
} from "@mamekeynote/core";
import {
  CATEGORY_COLOR_SWATCHES,
  getCategoryColorVars,
} from "../utils/categoryColor.js";
import { pickText } from "../i18n/index.js";

export interface PopoverSavePayload {
  readonly locale: ResolvedLocale;
  readonly action: string;
  readonly short: string;
  readonly category: string;
  readonly note: string;
  readonly otherAction?: string;
  readonly otherShort?: string;
  readonly otherNote?: string;
  readonly otherCategoryLabel?: string;
  readonly otherLocale?: ResolvedLocale;
  readonly otherEdited?: boolean;
  readonly defaultLocaleChoice?: ResolvedLocale;
}

export type PopoverSaveResult =
  | { readonly ok: true }
  | {
      readonly ok: false;
      readonly kind: "conflict";
      readonly message: string;
      readonly remoteBinding?: Binding;
    }
  | {
      readonly ok: false;
      readonly kind: "error";
      readonly message: string;
    };

export interface KeyBindingPopoverProps {
  readonly anchorEl: HTMLElement | null;
  readonly layer: readonly Modifier[];
  readonly keyDef: KeyDef;
  readonly initialBinding: Binding | undefined;
  readonly defaultLocale?: ResolvedLocale;
  readonly categoryLabels?: Readonly<CategoryLabelsMap>;
  readonly existingCategories?: readonly string[];
  readonly locale?: ResolvedLocale;
  readonly categoryColors?: Readonly<Record<string, string>>;
  readonly isMobile?: boolean;
  readonly onChangeCategoryColor?: (
    category: string,
    hexColor: string | null,
  ) => void;
  readonly onSave: (
    payload: PopoverSavePayload,
    options: { force?: boolean },
  ) => Promise<PopoverSaveResult>;
  readonly onDelete: (options: { force?: boolean }) => Promise<PopoverSaveResult>;
  readonly onClose: () => void;
  readonly onDiscardAndRefresh: () => void;
}

const VIEWPORT_MARGIN = 10;

export function KeyBindingPopover({
  anchorEl,
  layer,
  keyDef,
  initialBinding,
  defaultLocale,
  categoryLabels,
  existingCategories = [],
  locale = "zh",
  categoryColors,
  isMobile,
  onChangeCategoryColor,
  onSave,
  onDelete,
  onClose,
  onDiscardAndRefresh,
}: KeyBindingPopoverProps) {
  const otherLocale = getOtherLocale(locale);
  const t = (zh: string, en: string) => pickText(locale, zh, en);

  const [categoryOpen, setCategoryOpen] = useState(false);
  const categoryBoxRef = useRef<HTMLDivElement | null>(null);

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

  const baseLocale = initialBinding
    ? resolveBaseFieldLocale({ defaultLocale }, initialBinding)
    : null;
  const initAction = initialBinding
    ? (initialBinding.i18n?.[locale]?.action ??
        (baseLocale === null || baseLocale === locale
          ? initialBinding.action
          : ""))
    : "";
  const initShort = initialBinding?.i18n?.[locale]?.short ?? "";
  const initNote = initialBinding
    ? resolveBindingNote(initialBinding, locale, { defaultLocale })
    : "";
  const initCategory = initialBinding?.category ?? "";
  const initOtherAction = initialBinding?.i18n?.[otherLocale]?.action ?? "";
  const initOtherShort = initialBinding?.i18n?.[otherLocale]?.short ?? "";
  const initOtherNote = initialBinding?.i18n?.[otherLocale]?.note ?? "";
  const initOtherCatLabel = initCategory.trim()
    ? (categoryLabels?.[initCategory.trim()]?.[otherLocale] ?? "")
    : "";

  const [action, setAction] = useState(initAction);
  const [shortLabel, setShortLabel] = useState(initShort);
  const [category, setCategory] = useState(initCategory);
  const visibleCategoryOptions = (() => {
    if (existingCategories.length === 0) return [];
    const query = category.trim().toLocaleLowerCase();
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
  })();
  const [note, setNote] = useState(initNote);
  const [otherOpen, setOtherOpen] = useState(false);
  const [otherAction, setOtherAction] = useState(initOtherAction);
  const [otherShort, setOtherShort] = useState(initOtherShort);
  const [otherNote, setOtherNote] = useState(initOtherNote);
  const [otherCatLabel, setOtherCatLabel] = useState(initOtherCatLabel);

  // 旧文件未声明 defaultLocale 且基础字段语种不明时，询问一次（不按界面语言推断）
  const needsLegacyLocaleAsk = Boolean(
    initialBinding &&
      !defaultLocale &&
      baseLocale === null &&
      (initialBinding.action.trim().length > 0 ||
        initialBinding.note.trim().length > 0),
  );
  const [legacyChoice, setLegacyChoice] = useState<
    ResolvedLocale | "skip" | undefined
  >(undefined);

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [conflict, setConflict] = useState<{
    message: string;
    remoteBinding?: Binding;
    pendingOp: "save" | "delete";
  } | null>(null);
  const [coords, setCoords] = useState<{ left: number; top: number }>({
    left: 12,
    top: 12,
  });

  const popoverRef = useRef<HTMLDivElement | null>(null);
  const actionInputRef = useRef<HTMLInputElement | null>(null);

  const isSheet =
    isMobile === true ||
    (typeof window !== "undefined" && window.innerWidth < 640);

  const otherDirty =
    otherAction !== initOtherAction ||
    otherShort !== initOtherShort ||
    otherNote !== initOtherNote ||
    otherCatLabel !== initOtherCatLabel;

  const isDirty =
    action !== initAction ||
    shortLabel !== initShort ||
    category !== initCategory ||
    note !== initNote ||
    otherDirty ||
    legacyChoice === "zh" ||
    legacyChoice === "en";

  const latestRef = useRef({
    action,
    shortLabel,
    category,
    note,
    otherAction,
    otherShort,
    otherNote,
    otherCatLabel,
    otherDirty,
    legacyChoice,
    isDirty,
    saving,
    conflict,
  });
  latestRef.current = {
    action,
    shortLabel,
    category,
    note,
    otherAction,
    otherShort,
    otherNote,
    otherCatLabel,
    otherDirty,
    legacyChoice,
    isDirty,
    saving,
    conflict,
  };

  useEffect(() => {
    actionInputRef.current?.focus();
  }, []);

  useLayoutEffect(() => {
    if (isSheet || !anchorEl || !popoverRef.current) return;
    const rect = anchorEl.getBoundingClientRect();
    const popRect = popoverRef.current.getBoundingClientRect();

    let top = rect.top - popRect.height - 8;
    if (top < VIEWPORT_MARGIN) {
      top = Math.min(
        window.innerHeight - popRect.height - VIEWPORT_MARGIN,
        rect.bottom + 8,
      );
    }
    const centeredLeft = rect.left + rect.width / 2 - popRect.width / 2;
    const maxLeft = Math.max(
      VIEWPORT_MARGIN,
      window.innerWidth - popRect.width - VIEWPORT_MARGIN,
    );
    const left = Math.min(maxLeft, Math.max(VIEWPORT_MARGIN, centeredLeft));

    setCoords({
      left: Math.round(left),
      top: Math.round(Math.max(VIEWPORT_MARGIN, top)),
    });
  }, [anchorEl, isSheet, errorMsg, conflict, otherOpen]);

  const performSave = useCallback(
    async (force = false) => {
      setSaving(true);
      setErrorMsg(null);
      try {
        const snap = latestRef.current;
        const res = await onSave(
          {
            locale,
            action: snap.action,
            short: snap.shortLabel,
            category: snap.category,
            note: snap.note,
            otherLocale,
            otherEdited: snap.otherDirty,
            otherAction: snap.otherAction,
            otherShort: snap.otherShort,
            otherNote: snap.otherNote,
            otherCategoryLabel: snap.otherCatLabel,
            defaultLocaleChoice:
              snap.legacyChoice === "zh" || snap.legacyChoice === "en"
                ? snap.legacyChoice
                : undefined,
          },
          { force },
        );
        if (res.ok) {
          onClose();
          return;
        }
        if (res.kind === "conflict") {
          setConflict({
            message: res.message,
            remoteBinding: res.remoteBinding,
            pendingOp: "save",
          });
        } else {
          setErrorMsg(res.message);
        }
      } finally {
        setSaving(false);
      }
    },
    [locale, onClose, onSave, otherLocale],
  );

  const performDelete = useCallback(
    async (force = false) => {
      setSaving(true);
      setErrorMsg(null);
      try {
        const res = await onDelete({ force });
        if (res.ok) {
          onClose();
          return;
        }
        if (res.kind === "conflict") {
          setConflict({
            message: res.message,
            remoteBinding: res.remoteBinding,
            pendingOp: "delete",
          });
        } else {
          setErrorMsg(res.message);
        }
      } finally {
        setSaving(false);
      }
    },
    [onClose, onDelete],
  );

  // Esc cancels; clicking outside saves if dirty, otherwise closes
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (popoverRef.current && target && popoverRef.current.contains(target)) {
        return;
      }
      if (anchorEl && target && anchorEl.contains(target)) {
        return;
      }
      if (latestRef.current.saving || latestRef.current.conflict) {
        return;
      }
      if (latestRef.current.isDirty) {
        void performSave(false);
      } else {
        onClose();
      }
    };

    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("mousedown", onPointerDown, true);
    return () => {
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("mousedown", onPointerDown, true);
    };
  }, [anchorEl, onClose, performSave]);

  const handleFieldKeyDown = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && !e.nativeEvent.isComposing) {
      e.preventDefault();
      if (!saving) {
        void performSave(false);
      }
    }
  };

  if (typeof document === "undefined") {
    return null;
  }

  const shortCheck = validateShortLabelInput(shortLabel, locale);
  const otherShortCheck = validateShortLabelInput(otherShort, otherLocale);
  const trimmedCat = category.trim();

  return createPortal(
    <div
      ref={popoverRef}
      role="dialog"
      aria-label={t(
        `编辑快捷键：${formatShortcut(layer, keyDef.label)}`,
        `Edit shortcut: ${formatShortcut(layer, keyDef.label)}`,
      )}
      className={`mkn-popover ${isSheet ? "mkn-popover-sheet" : ""}`.trim()}
      style={isSheet ? undefined : { left: coords.left, top: coords.top }}
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="mkn-popover-header">
        <span className="mkn-popover-title">
          {formatShortcut(layer, keyDef.label)}
        </span>
        <button
          type="button"
          aria-label={t("关闭编辑弹窗", "Close editor")}
          className="mkn-embed-icon-btn"
          onClick={onClose}
        >
          <X size={14} />
        </button>
      </div>

      {conflict ? (
        <div role="alert" className="mkn-popover-alert">
          <div>{conflict.message}</div>
          {conflict.remoteBinding ? (
            <div>
              {t("磁盘当前值：", "On disk: ")}
              {resolveBindingFullAction(conflict.remoteBinding, locale) ||
                t("（空）", "(empty)")}
              {conflict.remoteBinding.category
                ? ` [${conflict.remoteBinding.category}]`
                : ""}
            </div>
          ) : (
            <div>
              {t(
                "磁盘当前状态：该绑定已被外部删除",
                "On disk: binding was removed externally",
              )}
            </div>
          )}
          <div className="mkn-popover-actions">
            <button
              type="button"
              className="mkn-embed-btn"
              disabled={saving}
              onClick={() => {
                onDiscardAndRefresh();
                onClose();
              }}
            >
              {t("放弃并刷新", "Discard & refresh")}
            </button>
            <button
              type="button"
              className="mkn-embed-btn mkn-embed-btn-primary"
              disabled={saving}
              onClick={() => {
                if (conflict.pendingOp === "delete") {
                  void performDelete(true);
                } else {
                  void performSave(true);
                }
              }}
            >
              {t("覆盖写入", "Overwrite")}
            </button>
          </div>
        </div>
      ) : null}

      {needsLegacyLocaleAsk && legacyChoice === undefined ? (
        <div className="mkn-popover-alert" role="status">
          <div>
            {t(
              "该旧文件尚未标明基础语种。原有内容是中文还是英文？（跳过则保留原基础字段）",
              "This legacy file has no default language. Is the existing content Chinese or English? (Skip keeps base fields unchanged.)",
            )}
          </div>
          <div className="mkn-popover-actions">
            <button
              type="button"
              className="mkn-embed-btn"
              onClick={() => setLegacyChoice("zh")}
            >
              中文
            </button>
            <button
              type="button"
              className="mkn-embed-btn"
              onClick={() => setLegacyChoice("en")}
            >
              English
            </button>
            <button
              type="button"
              className="mkn-embed-btn"
              onClick={() => setLegacyChoice("skip")}
            >
              {t("跳过", "Skip")}
            </button>
          </div>
        </div>
      ) : null}

      {errorMsg ? (
        <div role="alert" className="mkn-popover-alert mkn-popover-alert-danger">
          {errorMsg}
        </div>
      ) : null}

      <label className="mkn-popover-field">
        <span className="mkn-popover-label">{t("操作名", "Action")}</span>
        <input
          ref={actionInputRef}
          type="text"
          value={action}
          disabled={saving}
          placeholder={t("例如：保存、重建模型", "e.g. Save, Extrude")}
          onChange={(e) => setAction(e.target.value)}
          onKeyDown={handleFieldKeyDown}
          className="mkn-popover-input"
        />
      </label>

      <label className="mkn-popover-field">
        <span className="mkn-popover-label">
          {locale === "zh"
            ? "简化描述（最多 4 字）"
            : "Short label (max 2 words)"}
        </span>
        <input
          type="text"
          value={shortLabel}
          disabled={saving}
          placeholder={
            locale === "zh" ? "例如：启动调试" : "e.g. Debug Run"
          }
          onChange={(e) => setShortLabel(e.target.value)}
          onKeyDown={handleFieldKeyDown}
          className="mkn-popover-input"
        />
        {shortCheck.warning ? (
          <span className="mkn-popover-hint-warn" role="status">
            {shortCheck.warning}
          </span>
        ) : null}
      </label>

      <div ref={categoryBoxRef} className="mkn-popover-field mkn-popover-category-wrap">
        <span className="mkn-popover-label">{t("分类", "Category")}</span>
        <input
          type="text"
          value={category}
          disabled={saving}
          autoComplete="off"
          placeholder={t("例如：文件、编辑、视图", "e.g. File, Edit, View")}
          onFocus={() => {
            if (existingCategories.length > 0) setCategoryOpen(true);
          }}
          onClick={() => {
            if (existingCategories.length > 0) setCategoryOpen(true);
          }}
          onChange={(e) => {
            setCategory(e.target.value);
            if (existingCategories.length > 0) setCategoryOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape" && categoryOpen) {
              e.stopPropagation();
              setCategoryOpen(false);
              return;
            }
            handleFieldKeyDown(e);
          }}
          className="mkn-popover-input"
        />
        {categoryOpen && !saving && visibleCategoryOptions.length > 0 ? (
          <div
            role="listbox"
            aria-label={t("已有分类", "Existing categories")}
            className="mkn-popover-category-menu"
          >
            {visibleCategoryOptions.map((cat) => {
              const display = resolveCategoryLabel(cat, locale, categoryLabels);
              const isActive = trimmedCat === cat;
              const colors = getCategoryColorVars(cat, categoryColors);
              return (
                <button
                  key={cat}
                  type="button"
                  role="option"
                  aria-selected={isActive}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    setCategory(cat);
                    setCategoryOpen(false);
                  }}
                  className={`mkn-popover-category-pill ${
                    isActive ? "mkn-popover-category-pill-active" : ""
                  }`}
                >
                  <span
                    className="mkn-popover-category-dot"
                    style={{ backgroundColor: colors.fgVar }}
                    aria-hidden="true"
                  />
                  <span>{display}</span>
                </button>
              );
            })}
          </div>
        ) : null}
      </div>

      {onChangeCategoryColor && trimmedCat.length > 0 ? (() => {
        const activeHex = categoryColors?.[trimmedCat];
        return (
          <div className="mkn-popover-field">
            <div className="mkn-popover-color-head">
              <span className="mkn-popover-label">
                {t("分类颜色", "Category color")}
              </span>
              {activeHex ? (
                <button
                  type="button"
                  disabled={saving}
                  className="mkn-embed-btn"
                  onClick={() => onChangeCategoryColor(trimmedCat, null)}
                >
                  <RotateCcw size={10} aria-hidden="true" />
                  <span>{t("自动", "Auto")}</span>
                </button>
              ) : null}
            </div>
            <div className="mkn-popover-swatches">
              {CATEGORY_COLOR_SWATCHES.map((swatch) => (
                <button
                  key={swatch}
                  type="button"
                  disabled={saving}
                  aria-label={`${trimmedCat} ${swatch}`}
                  aria-pressed={activeHex === swatch}
                  onClick={() => onChangeCategoryColor(trimmedCat, swatch)}
                  className={`mkn-popover-swatch ${
                    activeHex === swatch ? "mkn-popover-swatch-active" : ""
                  }`}
                  style={{ backgroundColor: swatch }}
                />
              ))}
              <input
                type="color"
                disabled={saving}
                aria-label={t("自定义分类颜色", "Custom category color")}
                value={activeHex ?? "#2f5fa7"}
                onChange={(e) =>
                  onChangeCategoryColor(trimmedCat, e.target.value)
                }
                className="mkn-popover-color-input"
              />
            </div>
          </div>
        );
      })() : null}

      <label className="mkn-popover-field">
        <span className="mkn-popover-label">{t("说明", "Note")}</span>
        <textarea
          rows={3}
          value={note}
          disabled={saving}
          placeholder={t(
            "触发条件、使用技巧（Enter 换行）",
            "Usage context or tips (Enter for newline)",
          )}
          onChange={(e) => setNote(e.target.value)}
          className="mkn-popover-textarea"
        />
      </label>

      {/* 默认折叠的「其他语言」 */}
      <div className="mkn-popover-details">
        <button
          type="button"
          aria-expanded={otherOpen}
          onClick={() => setOtherOpen((prev) => !prev)}
          className="mkn-popover-details-summary"
          style={{
            display: "flex",
            width: "100%",
            alignItems: "center",
            justifyContent: "space-between",
            background: "transparent",
            border: 0,
            padding: 0,
          }}
        >
          <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
            {otherOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
            {t("其他语言", "Other language")}
          </span>
          <span>{otherLocale === "en" ? "English" : "简体中文"}</span>
        </button>

        {otherOpen ? (
          <div className="mkn-popover-details-body">
            <label className="mkn-popover-field">
              <span className="mkn-popover-label">
                {otherLocale === "en" ? "English Action" : "中文操作名"}
              </span>
              <input
                type="text"
                value={otherAction}
                disabled={saving}
                onChange={(e) => setOtherAction(e.target.value)}
                onKeyDown={handleFieldKeyDown}
                className="mkn-popover-input"
              />
            </label>
            <label className="mkn-popover-field">
              <span className="mkn-popover-label">
                {otherLocale === "en"
                  ? "English Short (max 2 words)"
                  : "中文简化描述（最多 4 字）"}
              </span>
              <input
                type="text"
                value={otherShort}
                disabled={saving}
                onChange={(e) => setOtherShort(e.target.value)}
                onKeyDown={handleFieldKeyDown}
                className="mkn-popover-input"
              />
              {otherShortCheck.warning ? (
                <span className="mkn-popover-hint-warn" role="status">
                  {otherShortCheck.warning}
                </span>
              ) : null}
            </label>
            {trimmedCat ? (
              <label className="mkn-popover-field">
                <span className="mkn-popover-label">
                  {otherLocale === "en"
                    ? `English Category (${trimmedCat})`
                    : `中文分类名（${trimmedCat}）`}
                </span>
                <input
                  type="text"
                  value={otherCatLabel}
                  disabled={saving}
                  onChange={(e) => setOtherCatLabel(e.target.value)}
                  onKeyDown={handleFieldKeyDown}
                  className="mkn-popover-input"
                />
              </label>
            ) : null}
            <label className="mkn-popover-field">
              <span className="mkn-popover-label">
                {otherLocale === "en" ? "English Note" : "中文说明"}
              </span>
              <textarea
                rows={2}
                value={otherNote}
                disabled={saving}
                onChange={(e) => setOtherNote(e.target.value)}
                className="mkn-popover-textarea"
              />
            </label>
          </div>
        ) : null}
      </div>

      <div className="mkn-popover-footer">
        {initialBinding ? (
          <button
            type="button"
            disabled={saving}
            onClick={() => void performDelete(false)}
            className="mkn-embed-btn mkn-embed-btn-danger"
          >
            <Trash2 size={12} aria-hidden="true" />
            {t("删除", "Delete")}
          </button>
        ) : (
          <span />
        )}

        <div className="mkn-popover-actions">
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="mkn-embed-btn"
          >
            {t("取消", "Cancel")}
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void performSave(false)}
            className="mkn-embed-btn mkn-embed-btn-primary"
          >
            {saving ? t("保存中...", "Saving...") : t("保存", "Save")}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
