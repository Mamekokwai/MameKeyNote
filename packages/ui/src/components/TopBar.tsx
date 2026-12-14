import { useEffect, useRef, useState, type FormEvent, type Ref } from "react";
import {
  ChevronDown,
  Copy,
  CopyPlus,
  Image as ImageIcon,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { formatShortcut, type SearchMatch } from "@mamekeynote/core";
import {
  QuietBadge,
  QuietButton,
  QuietInput,
  QuietSelect,
  QuietTooltip,
} from "../shared/index.js";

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
  onOpenExportImage?: () => void;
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
  onToggleCreating,
  onSelectApp,
  onCreateApp,
  onRenameApp,
  onDuplicateApp,
  onDeleteApp,
  onCopyCodeBlock,
  onOpenExportImage,
  onSearchQueryChange,
  onSelectSearchMatch,
}: TopBarProps) {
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
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setCopyMenuOpen(false);
    };
    window.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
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

  async function handleCreateSubmit(event: FormEvent) {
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

  async function handleRenameSubmit(event: FormEvent) {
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
      {/* Single compact top row: App Select + Search Input + New App */}
      <div className="flex items-center gap-2.5">
        <QuietSelect
          ariaLabel="选择软件"
          value={currentAppFile ?? ""}
          options={appOptions}
          placeholder="暂无软件"
          searchable
          searchPlaceholder="筛选软件..."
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
                        aria-label={`重命名软件：${opt.label}`}
                        title="重命名软件"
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
                        aria-label={`复制软件：${opt.label}`}
                        title="复制软件"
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
                        aria-label={`删除软件：${opt.label}`}
                        title="移入回收站"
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
          className="w-48 shrink-0"
        />

        <div className="relative min-w-0 flex-1">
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
            placeholder="搜索操作名、分类或按键..."
            aria-label="搜索快捷键"
            className="qp-input qp-input-with-icon"
          />
          {hasQuery ? (
            <button
              type="button"
              aria-label="清空搜索"
              onClick={() => onSearchQueryChange("")}
              className="qp-btn qp-btn-ghost absolute top-1/2 right-1.5 h-6 w-6 -translate-y-1/2 p-0"
            >
              <X size={13} />
            </button>
          ) : null}
        </div>

        {canCopyCodeBlock && onCopyCodeBlock ? (
          <div ref={copyMenuRef} className="relative flex shrink-0 items-center">
            <QuietButton
              variant="secondary"
              size="md"
              icon={<Copy size={14} />}
              disabled={searchDisabled}
              onClick={() => void onCopyCodeBlock("reference", false)}
              className="rounded-r-none border-r-0"
            >
              复制引用
            </QuietButton>
            <QuietButton
              variant="secondary"
              size="md"
              aria-label="更多复制选项"
              aria-expanded={copyMenuOpen}
              aria-haspopup="menu"
              disabled={searchDisabled}
              onClick={() => setCopyMenuOpen((prev) => !prev)}
              className="rounded-l-none px-2"
            >
              <ChevronDown size={14} aria-hidden="true" />
            </QuietButton>

            {copyMenuOpen ? (
              <div
                role="menu"
                aria-label="复制代码块选项"
                className="qp-select-menu top-full right-0 left-auto mt-1 min-w-[176px]"
              >
                <button
                  type="button"
                  role="menuitem"
                  className="qp-select-option"
                  onClick={() => {
                    setCopyMenuOpen(false);
                    void onCopyCodeBlock("reference", false);
                  }}
                >
                  复制引用（全部层）
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="qp-select-option"
                  onClick={() => {
                    setCopyMenuOpen(false);
                    void onCopyCodeBlock("reference", true);
                  }}
                >
                  复制引用（仅当前层）
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="qp-select-option"
                  onClick={() => {
                    setCopyMenuOpen(false);
                    void onCopyCodeBlock("inline", false);
                  }}
                >
                  复制内嵌（全部层）
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="qp-select-option"
                  onClick={() => {
                    setCopyMenuOpen(false);
                    void onCopyCodeBlock("inline", true);
                  }}
                >
                  复制内嵌（仅当前层）
                </button>
              </div>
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
            导出图片
          </QuietButton>
        ) : null}

        <QuietTooltip
          label={isCreating ? "关闭新建表单" : "新建软件档案"}
          actionId="app.newSoftware"
        >
          <QuietButton
            variant={isCreating ? "secondary" : "primary"}
            size="md"
            icon={isCreating ? <X size={14} /> : <Plus size={14} />}
            onClick={() => {
              onToggleCreating(!isCreating);
              setCreateError(null);
              setRenamingFile(null);
              setDeletingFile(null);
            }}
          >
            {isCreating ? "取消" : "新建软件"}
          </QuietButton>
        </QuietTooltip>
      </div>

      {/* Inline New App Creation Form */}
      {isCreating ? (
        <form
          onSubmit={handleCreateSubmit}
          className="qp-panel flex flex-wrap items-end gap-2 p-2.5"
        >
          <QuietInput
            autoFocus
            value={newAppName}
            onChange={(e) => {
              setNewAppName(e.target.value);
              setCreateError(null);
            }}
            placeholder="输入软件名称（支持中文，如：剪映专业版）"
            aria-label="新软件名称"
            className="min-w-[200px] flex-1"
          />
          <QuietButton type="submit" variant="primary" loading={isSubmitting}>
            确认创建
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
          onSubmit={handleRenameSubmit}
          className="qp-panel flex flex-wrap items-end gap-2 p-2.5"
        >
          <QuietInput
            autoFocus
            label={`重命名软件「${renamingFile}」`}
            value={renameInput}
            onChange={(e) => {
              setRenameInput(e.target.value);
              setRenameError(null);
            }}
            placeholder="输入新的软件名称（支持中文）"
            aria-label="重命名软件名称"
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
            取消
          </QuietButton>
          <QuietButton type="submit" variant="primary" loading={isRenaming}>
            确认重命名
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
            确定将软件「<strong>{deletingFile}</strong>」的快捷键文件移入系统回收站？
            {deleteError ? `（${deleteError}）` : ""}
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
              取消
            </QuietButton>
            <QuietButton
              size="sm"
              variant="danger"
              loading={isDeleting}
              onClick={() => void handleConfirmDelete()}
            >
              确认删除
            </QuietButton>
          </div>
        </div>
      ) : null}

      {/* Compact Cross-Layer Search Results Panel (only visible while searching) */}
      {hasQuery ? (
        <section
          aria-label="软件内快捷键搜索结果"
          className="qp-panel px-3 py-2.5"
        >
          <div className="qp-caption mb-1.5 flex items-center justify-between">
            <span>
              找到 <strong className="qp-mono">{searchMatches.length}</strong>{" "}
              个匹配项（点击跳转到对应修饰键层）
            </span>
          </div>
          {searchMatches.length === 0 ? (
            <div className="qp-caption py-1">当前软件内没有匹配的快捷键</div>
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
                        title={match.binding.action || "（未命名操作）"}
                      >
                        {match.binding.action || "（未命名操作）"}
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
