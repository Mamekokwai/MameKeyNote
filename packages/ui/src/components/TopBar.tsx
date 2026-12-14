import { useState, type FormEvent, type Ref } from "react";
import { Plus, Search, X } from "lucide-react";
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

export interface TopBarProps {
  apps: readonly string[];
  currentAppFile: string | null;
  searchQuery: string;
  searchMatches: readonly SearchMatch[];
  searchDisabled?: boolean;
  searchInputRef?: Ref<HTMLInputElement>;
  isCreating: boolean;
  onToggleCreating: (next: boolean) => void;
  onSelectApp: (fileName: string) => void;
  onCreateApp: (rawName: string) => Promise<string | null>;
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
  onToggleCreating,
  onSelectApp,
  onCreateApp,
  onSearchQueryChange,
  onSelectSearchMatch,
}: TopBarProps) {
  const [newAppName, setNewAppName] = useState("");
  const [createError, setCreateError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const appOptions = apps.map((appFile) => ({ value: appFile, label: appFile }));
  const hasQuery = searchQuery.trim().length > 0;

  async function handleSubmit(event: FormEvent) {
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
          className="w-44 shrink-0"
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
            }}
          >
            {isCreating ? "取消" : "新建软件"}
          </QuietButton>
        </QuietTooltip>
      </div>

      {/* Inline New App Creation Form */}
      {isCreating ? (
        <form
          onSubmit={handleSubmit}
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
