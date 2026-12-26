import { useEffect, useRef, useState, type Ref, type SyntheticEvent } from "react";
import {
  ChevronDown,
  Copy,
  CopyPlus,
  Image as ImageIcon,
  PanelRight,
  Pencil,
  Plus,
  Redo2,
  Search,
  Trash2,
  Undo2,
  X,
} from "lucide-react";
import { formatShortcut, type SearchMatch } from "@mamekeynote/core";
import {
  QuietBadge,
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
  searchDisabled?: boolean;
  searchInputRef?: Ref<HTMLInputElement>;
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
  onOpenExportImage?: () => void;
  onQuickCopyImage?: () => void;
  inspectorOpen?: boolean;
  onToggleInspector?: () => void;
  onOpenGlobalSearch?: () => void;
  onSearchQueryChange: (nextQuery: string) => void;
  onSelectSearchMatch: (match: SearchMatch) => void;
}

export function TopBar({
  apps,
  currentAppFile,
  searchQuery,
  searchMatches,
  searchDisabled = false,
  searchInputRef,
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
  onOpenExportImage,
  onQuickCopyImage,
  inspectorOpen = true,
  onToggleInspector,
  onSearchQueryChange,
  onSelectSearchMatch,
}: TopBarProps) {
  const locale = useLocale();
  const t = (zh: string, en: string) => pickText(locale, zh, en);
  const [copyMenuOpen, setCopyMenuOpen] = useState(false);
  const copyMenuRef = useRef<HTMLDivElement | null>(null);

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

  const appOptions = apps.map((appFile) => ({ value: appFile, label: appFile }));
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
              ? (opt, closeMenu) => (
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

        <QuietTooltip
          label={
            isCreating
              ? t("关闭新建表单", "Close form")
              : t("新建软件档案", "Create new app profile")
          }
          actionId="app.newSoftware"
        >
          <QuietButton
            variant={isCreating ? "secondary" : "primary"}
            size="md"
            icon={isCreating ? <X size={15} /> : <Plus size={15} />}
            aria-label={
              isCreating ? t("取消", "Cancel") : t("新建软件", "New App")
            }
            onClick={() => {
              onToggleCreating(!isCreating);
              setCreateError(null);
              setRenamingFile(null);
              setDeletingFile(null);
            }}
            className="qp-btn-icon"
          />
        </QuietTooltip>

        <div className="relative min-w-[140px] flex-1">
          <Search
            size={15}
            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 opacity-55"
            aria-hidden="true"
          />
          <input
            ref={searchInputRef}
            type="search"
            disabled={searchDisabled}
            value={searchQuery}
            onChange={(e) => onSearchQueryChange(e.target.value)}
            placeholder={t("搜索操作名、分类或按键...", "Search actions, categories, or keys...")}
            aria-label={t("搜索快捷键", "Search shortcuts")}
            className="qp-input qp-input-with-icon"
          />
          {hasQuery ? (
            <button
              type="button"
              aria-label={t("清空搜索", "Clear search")}
              onClick={() => onSearchQueryChange("")}
              className="qp-btn qp-btn-ghost absolute top-1/2 right-1.5 h-6 w-6 -translate-y-1/2 p-0"
            >
              <X size={13} />
            </button>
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
              aria-label={t(
                "按默认参数复制键位图",
                "Copy image to clipboard with default settings",
              )}
              disabled={searchDisabled}
              onClick={onQuickCopyImage}
              className="qp-btn-icon"
            />
          </QuietTooltip>
        ) : null}

        {canCopyCodeBlock && onCopyCodeBlock ? (
          <div ref={copyMenuRef} className="relative flex shrink-0 items-center">
            <QuietButton
              variant="secondary"
              size="md"
              icon={<Copy size={14} />}
              aria-label={t("更多操作", "More actions")}
              aria-expanded={copyMenuOpen}
              aria-haspopup="menu"
              disabled={searchDisabled}
              onClick={() => setCopyMenuOpen((prev) => !prev)}
            >
              {t("更多", "More")}
              <ChevronDown size={13} aria-hidden="true" />
            </QuietButton>

            {copyMenuOpen ? (
              <QuietMenu
                ariaLabel={t("更多操作", "More actions")}
                className="qp-menu-popover top-full right-0 left-auto mt-1"
                onClose={() => setCopyMenuOpen(false)}
                items={[
                  {
                    key: "all-layers",
                    label: t("复制内嵌（全部层）", "Copy Inline (All layers)"),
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

        {canCopyCodeBlock && onOpenExportImage ? (
          <QuietButton
            variant="secondary"
            size="md"
            icon={<ImageIcon size={14} />}
            disabled={searchDisabled}
            onClick={onOpenExportImage}
            className="shrink-0"
          >
            {t("导出图片", "Export Image")}
          </QuietButton>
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

      {/* Compact Cross-Layer Search Results Panel (only visible while searching) */}
      {hasQuery ? (
        <section
          aria-label={t("软件内快捷键搜索结果", "Shortcut search results")}
          className="qp-panel px-3 py-2.5"
        >
          <div className="qp-caption mb-1.5 flex items-center justify-between">
            <span>
              {locale === "en" ? (
                <>
                  Found <strong className="qp-mono">{searchMatches.length}</strong>{" "}
                  matches (click to jump to layer)
                </>
              ) : (
                <>
                  找到 <strong className="qp-mono">{searchMatches.length}</strong>{" "}
                  个匹配项（点击跳转到对应修饰键层）
                </>
              )}
            </span>
          </div>
          {searchMatches.length === 0 ? (
            <div className="qp-caption py-1">
              {t("当前软件内没有匹配的快捷键", "No matching shortcuts found in this app")}
            </div>
          ) : (
            <ul className="m-0 grid max-h-32 list-none grid-cols-1 gap-1.5 overflow-y-auto p-0 sm:grid-cols-2 lg:grid-cols-3">
              {searchMatches.map((match) => (
                <li
                  key={`${match.layerKey}::${match.binding.code}`}
                  className="min-w-0"
                >
                  <button
                    type="button"
                    onClick={() => onSelectSearchMatch(match)}
                    className="qp-subpanel-inset flex w-full items-center justify-between gap-2 px-2.5 py-1.5 text-left"
                  >
                    <div className="min-w-0 flex-1">
                      <div
                        className="truncate text-xs font-semibold"
                        title={match.binding.action || t("（未命名操作）", "(Untitled)")}
                      >
                        {match.binding.action || t("（未命名操作）", "(Untitled)")}
                      </div>
                      <div className="qp-caption truncate">
                        {formatShortcut(match.binding.mods, match.keyLabel)}
                        {match.binding.category
                          ? ` · ${match.binding.category}`
                          : ""}
                      </div>
                    </div>
                    <QuietBadge tone="busy" className="shrink-0">
                      {match.layerLabel}
                    </QuietBadge>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}
    </header>
  );
}
