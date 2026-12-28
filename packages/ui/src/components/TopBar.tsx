import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type Ref,
  type SyntheticEvent,
} from "react";
import {
  Check,
  Copy,
  CopyPlus,
  Image as ImageIcon,
  MoreHorizontal,
  PanelRight,
  Pencil,
  Plus,
  Redo2,
  Search,
  SlidersHorizontal,
  Trash2,
  Undo2,
  X,
} from "lucide-react";
import {
  APP_BRAND_NAME,
  DEFAULT_SEARCH_BINDING_SCOPES,
  type SearchBindingScopes,
  type SearchMatch,
} from "@mamekeynote/core";
import { isBuiltinSelfApp } from "../utils/shortcutStore.js";
import {
  QuietButton,
  QuietInput,
  QuietMenu,
  QuietSelect,
  QuietTooltip,
} from "../shared/index.js";
import { pickText, useLocale } from "../i18n/index.js";

export type SaveStatus =
  | "idle"
  | "dirty"
  | "saving"
  | "saved"
  | "error"
  | "conflict"
  | "corrupted";

export type CopyCodeBlockMode = "reference" | "inline";

export interface TopBarProps {
  apps: readonly string[];
  currentAppFile: string | null;
  searchQuery: string;
  searchMatches: readonly SearchMatch[];
  searchScopes?: SearchBindingScopes;
  onToggleSearchScope?: (scope: keyof SearchBindingScopes) => void;
  searchDisabled?: boolean;
  searchInputRef?: Ref<HTMLInputElement>;
  newAppButtonRef?: Ref<HTMLButtonElement>;
  highlightNewApp?: boolean;
  newAppHintText?: string | null;
  onDismissNewAppHint?: () => void;
  isCreating: boolean;
  canRenameApp?: boolean;
  canDuplicateApp?: boolean;
  canDeleteApp?: boolean;
  canCopyCodeBlock?: boolean;
  canUndo?: boolean;
  canRedo?: boolean;
  onUndo?: () => void;
  onRedo?: () => void;
  onToggleCreating: (next: boolean) => void;
  onSelectApp: (fileName: string) => void;
  onCreateApp: (rawName: string) => Promise<string | null>;
  onRenameApp?: (oldFileName: string, rawNewName: string) => Promise<string | null>;
  onDuplicateApp?: (sourceFileName: string) => Promise<string | null>;
  onDeleteApp?: (fileName: string) => Promise<string | null>;
  onCopyCodeBlock?: (
    mode: CopyCodeBlockMode,
    currentLayerOnly: boolean,
  ) => Promise<void>;
  onOpenHistorySnapshots?: () => void;
  currentMatchProcesses?: readonly string[];
  onUpdateMatchProcesses?: (processes: readonly string[]) => void;
  onExportKeymapJson?: () => void;
  onImportKeymapJson?: () => void;
  onOpenExportImage?: () => void;
  onQuickCopyImage?: () => void;
  inspectorOpen?: boolean;
  onToggleInspector?: () => void;
  onOpenGlobalSearch?: () => void;
  onSearchQueryChange: (nextQuery: string) => void;
  onSelectSearchMatch?: (match: SearchMatch) => void;
}

export function TopBar({
  apps,
  currentAppFile,
  searchQuery,
  searchMatches,
  searchScopes = DEFAULT_SEARCH_BINDING_SCOPES,
  onToggleSearchScope,
  searchDisabled = false,
  searchInputRef,
  newAppButtonRef,
  highlightNewApp = false,
  newAppHintText = null,
  onDismissNewAppHint,
  isCreating,
  canRenameApp = false,
  canDuplicateApp = false,
  canDeleteApp = false,
  canCopyCodeBlock = false,
  canUndo = false,
  canRedo = false,
  onUndo,
  onRedo,
  onToggleCreating,
  onSelectApp,
  onCreateApp,
  onRenameApp,
  onDuplicateApp,
  onDeleteApp,
  onCopyCodeBlock,
  onOpenHistorySnapshots,
  currentMatchProcesses,
  onUpdateMatchProcesses,
  onExportKeymapJson,
  onImportKeymapJson,
  onOpenExportImage,
  onQuickCopyImage,
  inspectorOpen = true,
  onToggleInspector,
  onSearchQueryChange,
}: TopBarProps) {
  const locale = useLocale();
  const t = (zh: string, en: string) => pickText(locale, zh, en);
  const [copyMenuOpen, setCopyMenuOpen] = useState(false);
  const [editingProcesses, setEditingProcesses] = useState(false);
  const [processInput, setProcessInput] = useState("");
  useEffect(() => {
    setEditingProcesses(false);
  }, [currentAppFile]);
  const copyMenuRef = useRef<HTMLDivElement | null>(null);
  const [scopeMenuOpen, setScopeMenuOpen] = useState(false);
  const scopeMenuRef = useRef<HTMLDivElement | null>(null);
  const scopePopoverRef = useRef<HTMLDivElement | null>(null);
  const scopeTriggerRef = useRef<HTMLButtonElement | null>(null);
  const scopeItemRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    if (!copyMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (
        copyMenuRef.current &&
        !copyMenuRef.current.contains(e.target as Node)
      ) {
        setCopyMenuOpen(false);
      }
    };
    window.addEventListener("mousedown", onPointerDown);
    return () => window.removeEventListener("mousedown", onPointerDown);
  }, [copyMenuOpen]);

  useEffect(() => {
    if (!scopeMenuOpen) return;
    const onPointerDown = (e: Event) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (
        scopeTriggerRef.current?.contains(target) ||
        scopePopoverRef.current?.contains(target)
      ) {
        return;
      }
      setScopeMenuOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        setScopeMenuOpen(false);
        scopeTriggerRef.current?.focus();
      }
    };
    const onBlur = () => setScopeMenuOpen(false);
    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("mousedown", onPointerDown, true);
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("blur", onBlur);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("mousedown", onPointerDown, true);
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("blur", onBlur);
    };
  }, [scopeMenuOpen]);

  const searchScopeItems: ReadonlyArray<{
    readonly key: keyof SearchBindingScopes;
    readonly labelZh: string;
    readonly labelEn: string;
    readonly descZh: string;
    readonly descEn: string;
  }> = [
      {
        key: "description",
        labelZh: "描述",
        labelEn: "Descriptions",
        descZh: "操作名、简称、说明",
        descEn: "Action, short label, note",
      },
      {
        key: "category",
        labelZh: "分类",
        labelEn: "Categories",
        descZh: "分类名称与译名",
        descEn: "Category names & labels",
      },
      {
        key: "key",
        labelZh: "按键",
        labelEn: "Keys",
        descZh: "键帽、键码、换层路径",
        descEn: "Keycaps, codes, layer paths",
      },
    ];

  const activeScopeCount = searchScopeItems.reduce(
    (sum, item) => sum + (searchScopes[item.key] ? 1 : 0),
    0,
  );
  const isScopeNarrowed = activeScopeCount < searchScopeItems.length;

  const openScopeMenuAndFocus = (focusIndex = 0) => {
    setScopeMenuOpen(true);
    window.setTimeout(() => {
      scopeItemRefs.current[focusIndex]?.focus();
    }, 0);
  };

  const handleScopeTriggerKeyDown = (
    e: ReactKeyboardEvent<HTMLButtonElement>,
  ) => {
    if (e.key === "ArrowDown" || e.key === "Enter" || e.key === " ") {
      if (!scopeMenuOpen) {
        e.preventDefault();
        openScopeMenuAndFocus(0);
      }
    } else if (e.key === "ArrowUp" && !scopeMenuOpen) {
      e.preventDefault();
      openScopeMenuAndFocus(searchScopeItems.length - 1);
    }
  };

  const handleScopeItemKeyDown = (
    index: number,
    e: ReactKeyboardEvent<HTMLButtonElement>,
  ) => {
    const total = searchScopeItems.length;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      scopeItemRefs.current[(index + 1) % total]?.focus();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      scopeItemRefs.current[(index - 1 + total) % total]?.focus();
    } else if (e.key === "Home") {
      e.preventDefault();
      scopeItemRefs.current[0]?.focus();
    } else if (e.key === "End") {
      e.preventDefault();
      scopeItemRefs.current[total - 1]?.focus();
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      setScopeMenuOpen(false);
      scopeTriggerRef.current?.focus();
    }
  };

  const handleResetAllScopes = () => {
    if (!onToggleSearchScope) return;
    for (const item of searchScopeItems) {
      if (!searchScopes[item.key]) {
        onToggleSearchScope(item.key);
      }
    }
  };
  const [newAppName, setNewAppName] = useState("");
  const [createError, setCreateError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [renamingFile, setRenamingFile] = useState<string | null>(null);
  const [renameInput, setRenameInput] = useState("");
  const [renameError, setRenameError] = useState<string | null>(null);
  const [isRenaming, setIsRenaming] = useState(false);

  const [deletingFile, setDeletingFile] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const appOptions = apps.map((appFile) => ({
    value: appFile,
    label: isBuiltinSelfApp(appFile) ? APP_BRAND_NAME : appFile,
  }));
  const hasQuery = searchQuery.trim().length > 0;

  async function handleCreateSubmit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    setCreateError(null);
    setIsSubmitting(true);
    try {
      const error = await onCreateApp(newAppName);
      if (error) {
        setCreateError(error);
      } else {
        setNewAppName("");
        onToggleCreating(false);
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleRenameSubmit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!renamingFile || !onRenameApp) return;
    setRenameError(null);
    setIsRenaming(true);
    try {
      const error = await onRenameApp(renamingFile, renameInput);
      if (error) {
        setRenameError(error);
      } else {
        setRenamingFile(null);
        setRenameInput("");
      }
    } finally {
      setIsRenaming(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deletingFile || !onDeleteApp) return;
    setDeleteError(null);
    setIsDeleting(true);
    try {
      const error = await onDeleteApp(deletingFile);
      if (error) {
        setDeleteError(error);
      } else {
        setDeletingFile(null);
      }
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <header className="flex shrink-0 flex-col gap-2">
      {/* Compact responsive top row: wraps main controls cleanly while keeping inspector toggle pinned top-right */}
      <div className="flex items-start gap-2">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
          <QuietSelect
            ariaLabel={t("选择软件", "Select software")}
            value={currentAppFile ?? ""}
            options={appOptions}
            placeholder={t("暂无软件", "No apps")}
            searchable
            searchPlaceholder={t("筛选软件...", "Filter apps...")}
            onChange={(value) => {
              if (value) onSelectApp(value);
            }}
            renderOptionActions={
              canRenameApp || canDuplicateApp || canDeleteApp
                ? (opt, closeMenu) =>
                  isBuiltinSelfApp(opt.value) ? (
                    <span
                      className="qp-caption shrink-0 px-1 text-[10px]"
                      data-testid="builtin-self-app-badge"
                    >
                      {t("内置", "Built-in")}
                    </span>
                  ) : (
                    <>
                      {canRenameApp ? (
                        <button
                          type="button"
                          aria-label={t(`重命名软件：${opt.label}`, `Rename app: ${opt.label}`)}
                          title={t("重命名软件", "Rename app")}
                          className="qp-select-action-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            closeMenu();
                            onToggleCreating(false);
                            setDeletingFile(null);
                            setDeleteError(null);
                            setRenamingFile(opt.value);
                            setRenameInput(opt.label);
                            setRenameError(null);
                          }}
                        >
                          <Pencil size={12} aria-hidden="true" />
                        </button>
                      ) : null}
                      {canDuplicateApp && onDuplicateApp ? (
                        <button
                          type="button"
                          aria-label={t(`复制软件：${opt.label}`, `Duplicate app: ${opt.label}`)}
                          title={t("复制软件", "Duplicate app")}
                          className="qp-select-action-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            closeMenu();
                            void onDuplicateApp(opt.value);
                          }}
                        >
                          <CopyPlus size={12} aria-hidden="true" />
                        </button>
                      ) : null}
                      {canDeleteApp ? (
                        <button
                          type="button"
                          aria-label={t(`删除软件：${opt.label}`, `Delete app: ${opt.label}`)}
                          title={t("移入回收站", "Move to Trash")}
                          className="qp-select-action-btn qp-select-action-btn-danger"
                          onClick={(e) => {
                            e.stopPropagation();
                            closeMenu();
                            onToggleCreating(false);
                            setRenamingFile(null);
                            setRenameError(null);
                            setDeletingFile(opt.value);
                            setDeleteError(null);
                          }}
                        >
                          <Trash2 size={12} aria-hidden="true" />
                        </button>
                      ) : null}
                    </>
                  )
                : undefined
            }
            className="qp-app-select shrink-0"
          />

          <div className="relative inline-flex shrink-0">
            <QuietTooltip
              label={
                isCreating
                  ? t("关闭新建表单", "Close form")
                  : t("新建软件档案", "Create new app profile")
              }
              actionId="app.newSoftware"
            >
              <QuietButton
                ref={newAppButtonRef}
                variant={isCreating ? "secondary" : "primary"}
                size="md"
                icon={isCreating ? <X size={15} /> : <Plus size={15} />}
                aria-label={
                  isCreating ? t("取消", "Cancel") : t("新建软件", "New App")
                }
                onClick={() => {
                  onDismissNewAppHint?.();
                  onToggleCreating(!isCreating);
                  setCreateError(null);
                  setRenamingFile(null);
                  setDeletingFile(null);
                }}
                className={`qp-btn-icon ${
                  highlightNewApp ? "qp-new-app-highlight" : ""
                }`.trim()}
              />
            </QuietTooltip>
            {newAppHintText ? (
              <div
                role="status"
                aria-live="polite"
                data-testid="builtin-edit-new-app-hint"
                className="qp-new-app-callout"
              >
                <span className="min-w-0 flex-1">{newAppHintText}</span>
                {onDismissNewAppHint ? (
                  <button
                    type="button"
                    aria-label={t("关闭提示", "Dismiss hint")}
                    onClick={onDismissNewAppHint}
                    className="qp-new-app-callout-close"
                  >
                    <X size={12} aria-hidden="true" />
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>

          <div
            ref={scopeMenuRef}
            className="relative min-w-[200px] flex-1"
          >
            <Search
              size={15}
              className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 opacity-55"
              aria-hidden="true"
            />
            <input
              ref={searchInputRef}
              type="text"
              role="searchbox"
              disabled={searchDisabled}
              value={searchQuery}
              onChange={(e) => onSearchQueryChange(e.target.value)}
              placeholder={t("搜索操作名、分类或按键...", "Search actions, categories, or keys...")}
              aria-label={t("搜索快捷键", "Search shortcuts")}
              className="qp-input qp-input-with-icon"
              style={{
                paddingRight: hasQuery
                  ? onToggleSearchScope
                    ? "116px"
                    : "84px"
                  : onToggleSearchScope
                    ? "42px"
                    : undefined,
              }}
            />
            <div className="absolute top-1/2 right-1.5 flex -translate-y-1/2 items-center gap-1">
              {hasQuery ? (
                <>
                  <span
                    data-testid="search-match-count"
                    className="qp-caption qp-mono pointer-events-none select-none whitespace-nowrap px-1 text-[11px]"
                    style={{
                      color:
                        searchMatches.length > 0
                          ? "var(--qp-status-warning)"
                          : "var(--qp-text-tertiary)",
                    }}
                  >
                    {locale === "en"
                      ? `${searchMatches.length}`
                      : `${searchMatches.length} 项`}
                  </span>
                  <button
                    type="button"
                    aria-label={t("清空搜索", "Clear search")}
                    onClick={() => onSearchQueryChange("")}
                    className="qp-btn qp-btn-ghost h-6 w-6 shrink-0 p-0"
                  >
                    <X size={13} />
                  </button>
                </>
              ) : null}
              {onToggleSearchScope ? (
                <QuietTooltip
                  label={
                    isScopeNarrowed
                      ? t(
                        `搜索范围（已选 ${activeScopeCount}/${searchScopeItems.length} 项）`,
                        `Search scope (${activeScopeCount}/${searchScopeItems.length} active)`,
                      )
                      : t("搜索范围（全部）", "Search scope (All)")
                  }
                >
                  <button
                    ref={scopeTriggerRef}
                    type="button"
                    disabled={searchDisabled}
                    aria-label={t("搜索范围", "Search scope")}
                    aria-haspopup="menu"
                    aria-expanded={scopeMenuOpen}
                    data-testid="search-scope-trigger"
                    data-scope-narrowed={isScopeNarrowed ? "true" : "false"}
                    onClick={() => {
                      if (scopeMenuOpen) {
                        setScopeMenuOpen(false);
                      } else {
                        openScopeMenuAndFocus(0);
                      }
                    }}
                    onKeyDown={handleScopeTriggerKeyDown}
                    className={`qp-search-scope-btn ${isScopeNarrowed ? "qp-search-scope-btn-filtered" : ""
                      }`}
                  >
                    <SlidersHorizontal size={14} aria-hidden="true" />
                    {isScopeNarrowed ? (
                      <span
                        data-testid="search-scope-dot"
                        className="qp-search-scope-dot"
                        aria-hidden="true"
                      />
                    ) : null}
                  </button>
                </QuietTooltip>
              ) : null}
            </div>

            {scopeMenuOpen && onToggleSearchScope ? (
              <div
                ref={scopePopoverRef}
                role="menu"
                aria-label={t("搜索范围", "Search scope")}
                data-testid="search-scope-popover"
                className="qp-search-scope-popover"
              >
                <div className="mb-1 flex items-center justify-between gap-2 px-2 py-0.5">
                  <span className="qp-caption text-[11px] font-semibold">
                    {t("搜索范围", "Search scope")}
                  </span>
                  {isScopeNarrowed ? (
                    <button
                      type="button"
                      data-testid="search-scope-reset-all"
                      onClick={handleResetAllScopes}
                      className="qp-btn qp-btn-ghost h-5 whitespace-nowrap px-1.5 text-[11px]"
                    >
                      {t("全部", "All")}
                    </button>
                  ) : null}
                </div>
                <div className="flex flex-col gap-0.5">
                  {searchScopeItems.map((item, idx) => {
                    const active = searchScopes[item.key];
                    return (
                      <button
                        key={item.key}
                        ref={(el) => {
                          scopeItemRefs.current[idx] = el;
                        }}
                        type="button"
                        role="menuitemcheckbox"
                        aria-checked={active}
                        disabled={searchDisabled}
                        data-testid={`search-scope-${item.key}`}
                        onClick={() => onToggleSearchScope(item.key)}
                        onKeyDown={(e) => handleScopeItemKeyDown(idx, e)}
                        className="qp-search-scope-option"
                      >
                        <span className="flex min-w-0 flex-1 flex-col">
                          <span className="truncate text-xs font-medium">
                            {t(item.labelZh, item.labelEn)}
                          </span>
                          <span className="qp-caption truncate text-[11px]">
                            {t(item.descZh, item.descEn)}
                          </span>
                        </span>
                        <span
                          className={`qp-search-scope-check ${active ? "qp-search-scope-check-active" : ""}`}
                          aria-hidden="true"
                        >
                          {active ? <Check size={11} strokeWidth={2.6} /> : null}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}
          </div>

          {onUndo || onRedo ? (
            <div className="flex shrink-0 items-center gap-1.5">
              {onUndo ? (
                <QuietTooltip
                  label={t("撤销上一步修改", "Undo last change")}
                  actionId="app.undo"
                >
                  <QuietButton
                    variant="secondary"
                    size="md"
                    icon={<Undo2 size={14} />}
                    aria-label={t("撤销上一步修改", "Undo last change")}
                    disabled={searchDisabled || !canUndo}
                    onClick={onUndo}
                    className="qp-btn-icon"
                  />
                </QuietTooltip>
              ) : null}
              {onRedo ? (
                <QuietTooltip
                  label={t("重做上一步修改", "Redo last change")}
                  actionId="app.redo"
                >
                  <QuietButton
                    variant="secondary"
                    size="md"
                    icon={<Redo2 size={14} />}
                    aria-label={t("重做上一步修改", "Redo last change")}
                    disabled={searchDisabled || !canRedo}
                    onClick={onRedo}
                    className="qp-btn-icon"
                  />
                </QuietTooltip>
              ) : null}
            </div>
          ) : null}

          {canCopyCodeBlock && onQuickCopyImage ? (
            <QuietTooltip
              label={t(
                "按默认参数复制图片键位图",
                "Copy image to clipboard with default settings",
              )}
            >
              <QuietButton
                variant="secondary"
                size="md"
                icon={<Copy size={14} />}
                aria-label={t("复制键位图", "Copy image")}
                disabled={searchDisabled}
                onClick={() => {
                  setCopyMenuOpen(false);
                  onQuickCopyImage();
                }}
                className="qp-btn-icon"
              />
            </QuietTooltip>
          ) : null}

          {canCopyCodeBlock && onOpenExportImage ? (
            <QuietTooltip label={t("导出图片", "Export Image")}>
              <QuietButton
                variant="secondary"
                size="md"
                icon={<ImageIcon size={14} />}
                aria-label={t("导出图片", "Export Image")}
                disabled={searchDisabled}
                onClick={onOpenExportImage}
                className="qp-btn-icon"
              />
            </QuietTooltip>
          ) : null}

          {canCopyCodeBlock &&
            (onCopyCodeBlock ||
              onOpenHistorySnapshots ||
              onUpdateMatchProcesses ||
              onExportKeymapJson ||
              onImportKeymapJson) ? (
            <div ref={copyMenuRef} className="relative flex shrink-0 items-center">
              <QuietTooltip label={t("更多选项", "More options")}>
                <QuietButton
                  variant="secondary"
                  size="md"
                  icon={<MoreHorizontal size={15} />}
                  aria-label={t("更多选项", "More options")}
                  aria-expanded={copyMenuOpen}
                  aria-haspopup="menu"
                  disabled={searchDisabled}
                  onClick={() => setCopyMenuOpen((prev) => !prev)}
                  className="qp-btn-icon"
                />
              </QuietTooltip>

              {copyMenuOpen ? (
                <QuietMenu
                  ariaLabel={t("更多选项", "More options")}
                  className="qp-menu-popover top-full right-0 left-auto mt-1"
                  onClose={() => setCopyMenuOpen(false)}
                  items={[
                    ...(onCopyCodeBlock
                      ? [
                        {
                          key: "all-layers",
                          label: t(
                            "复制内嵌（全部层）",
                            "Copy Inline (All layers)",
                          ),
                          onSelect: () => void onCopyCodeBlock("inline", false),
                        },
                        {
                          key: "current-layer",
                          label: t(
                            "复制内嵌（仅当前层）",
                            "Copy Inline (Current layer)",
                          ),
                          onSelect: () => void onCopyCodeBlock("inline", true),
                        },
                      ]
                      : []),
                    ...(onExportKeymapJson
                      ? [
                        {
                          key: "export-json",
                          label: t("导出 JSON 文件…", "Export JSON file…"),
                          onSelect: () => onExportKeymapJson(),
                        },
                      ]
                      : []),
                    ...(onImportKeymapJson
                      ? [
                        {
                          key: "import-json",
                          label: t("导入 JSON 文件…", "Import JSON file…"),
                          onSelect: () => onImportKeymapJson(),
                        },
                      ]
                      : []),
                    ...(onUpdateMatchProcesses
                      ? [
                        {
                          key: "match-processes",
                          label:
                            currentMatchProcesses && currentMatchProcesses.length > 0
                              ? t(
                                  `自动切换进程 (${currentMatchProcesses.length})…`,
                                  `Match Processes (${currentMatchProcesses.length})…`,
                                )
                              : t("自动切换进程…", "Match Processes…"),
                          onSelect: () => {
                            onToggleCreating(false);
                            setRenamingFile(null);
                            setDeletingFile(null);
                            setProcessInput((currentMatchProcesses ?? []).join(", "));
                            setEditingProcesses(true);
                          },
                        },
                      ]
                      : []),
                    ...(onOpenHistorySnapshots
                      ? [
                        {
                          key: "history-snapshots",
                          label: t("历史版本…", "Version History…"),
                          onSelect: () => onOpenHistorySnapshots(),
                        },
                      ]
                      : []),
                  ]}
                />
              ) : null}
            </div>
          ) : null}
        </div>

        {!inspectorOpen && onToggleInspector ? (
          <QuietTooltip
            label={t("展开右侧编辑栏", "Show inspector sidebar")}
          >
            <QuietButton
              variant="secondary"
              size="md"
              icon={<PanelRight size={15} />}
              aria-label={t("展开右侧编辑栏", "Show inspector sidebar")}
              aria-pressed={false}
              onClick={onToggleInspector}
              data-testid="toggle-inspector-btn"
              className="qp-btn-icon"
            />
          </QuietTooltip>
        ) : null}
      </div>

      {/* Inline New App Creation Form */}
      {isCreating ? (
        <form
          onSubmit={(e) => void handleCreateSubmit(e)}
          className="qp-panel flex flex-wrap items-end gap-2 p-2.5"
        >
          <QuietInput
            autoFocus
            value={newAppName}
            onChange={(e) => {
              setNewAppName(e.target.value);
              setCreateError(null);
            }}
            placeholder={t("输入软件名称（支持中文，如：剪映专业版）", "Enter app name (e.g. Blender, Premiere Pro)")}
            aria-label={t("新软件名称", "New app name")}
            className="min-w-[200px] flex-1"
          />
          <QuietButton type="submit" variant="primary" loading={isSubmitting}>
            {t("确认创建", "Create")}
          </QuietButton>
          {createError ? (
            <div
              role="alert"
              className="w-full text-xs font-medium"
              style={{ color: "var(--qp-status-danger)" }}
            >
              {createError}
            </div>
          ) : null}
        </form>
      ) : null}

      {/* Inline Rename App Form */}
      {renamingFile ? (
        <form
          onSubmit={(e) => void handleRenameSubmit(e)}
          className="qp-panel flex flex-wrap items-end gap-2 p-2.5"
        >
          <QuietInput
            autoFocus
            label={t(`重命名软件「${renamingFile}」`, `Rename "${renamingFile}"`)}
            value={renameInput}
            onChange={(e) => {
              setRenameInput(e.target.value);
              setRenameError(null);
            }}
            placeholder={t("输入新的软件名称（支持中文）", "Enter new app name")}
            aria-label={t("重命名软件名称", "Rename app name")}
            className="min-w-[200px] flex-1"
          />
          <QuietButton
            size="md"
            variant="ghost"
            onClick={() => {
              setRenamingFile(null);
              setRenameError(null);
            }}
          >
            {t("取消", "Cancel")}
          </QuietButton>
          <QuietButton type="submit" variant="primary" loading={isRenaming}>
            {t("确认重命名", "Rename")}
          </QuietButton>
          {renameError ? (
            <div
              role="alert"
              className="w-full text-xs font-medium"
              style={{ color: "var(--qp-status-danger)" }}
            >
              {renameError}
            </div>
          ) : null}
        </form>
      ) : null}

      {/* Inline Match Processes Form */}
      {editingProcesses && onUpdateMatchProcesses ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const parsed = processInput
              .split(/[\s,，;；]+/)
              .map((s) => s.trim())
              .filter(Boolean);
            onUpdateMatchProcesses(parsed);
            setEditingProcesses(false);
          }}
          className="qp-panel flex flex-wrap items-end gap-2 p-2.5"
          data-testid="match-processes-form"
        >
          <QuietInput
            autoFocus
            label={t(
              "关联自动切换进程（留空则按软件名自动匹配）",
              "Match processes for auto-switch (leave blank for auto-detection)",
            )}
            value={processInput}
            onChange={(e) => setProcessInput(e.target.value)}
            placeholder={t(
              "输入可执行文件名，多个用逗号分隔（如：SolidCraft.exe, Weixin.exe）",
              "Executable names separated by commas (e.g. SolidCraft.exe, Code.exe)",
            )}
            aria-label={t("自动切换进程名", "Match process names")}
            className="min-w-[220px] flex-1"
          />
          <QuietButton
            size="md"
            variant="ghost"
            onClick={() => setEditingProcesses(false)}
          >
            {t("取消", "Cancel")}
          </QuietButton>
          <QuietButton type="submit" variant="primary">
            {t("保存进程", "Save")}
          </QuietButton>
        </form>
      ) : null}

      {/* Inline Delete App Confirmation Banner */}
      {deletingFile ? (
        <div role="alert" className="qp-alert qp-alert-danger">
          <span className="min-w-0 flex-1">
            {locale === "en" ? (
              <>
                Move shortcut file for <strong>{deletingFile}</strong> to Trash?
                {deleteError ? ` (${deleteError})` : ""}
              </>
            ) : (
              <>
                确定将软件「<strong>{deletingFile}</strong>」的快捷键文件移入系统回收站？
                {deleteError ? `（${deleteError}）` : ""}
              </>
            )}
          </span>
          <div className="flex shrink-0 items-center gap-2">
            <QuietButton
              size="sm"
              variant="secondary"
              disabled={isDeleting}
              onClick={() => {
                setDeletingFile(null);
                setDeleteError(null);
              }}
            >
              {t("取消", "Cancel")}
            </QuietButton>
            <QuietButton
              size="sm"
              variant="danger"
              loading={isDeleting}
              onClick={() => void handleConfirmDelete()}
            >
              {t("确认删除", "Delete")}
            </QuietButton>
          </div>
        </div>
      ) : null}
    </header>
  );
}
