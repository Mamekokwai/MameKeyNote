import type { Ref } from "react";
import { Search, X } from "lucide-react";
import { formatShortcut, type SearchMatch } from "@mamekeynote/core";
import { QuietBadge, QuietButton } from "../shared/index.js";

export interface SearchPanelProps {
  query: string;
  matches: readonly SearchMatch[];
  onQueryChange: (nextQuery: string) => void;
  onSelectMatch: (match: SearchMatch) => void;
  disabled?: boolean;
  inputRef?: Ref<HTMLInputElement>;
}

export function SearchPanel({
  query,
  matches,
  onQueryChange,
  onSelectMatch,
  disabled = false,
  inputRef,
}: SearchPanelProps) {
  const hasQuery = query.trim().length > 0;

  return (
    <section
      className="qp-panel px-4 py-3"
      aria-label="软件内快捷键搜索"
    >
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[220px] flex-1">
          <Search
            size={14}
            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 opacity-60"
            aria-hidden="true"
          />
          <input
            ref={inputRef}
            type="search"
            disabled={disabled}
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder="搜索当前软件快捷键（操作名 / 备注 / 分类 / 按键）..."
            aria-label="搜索快捷键"
            className="qp-input pl-8"
          />
        </div>
        {hasQuery ? (
          <QuietButton
            size="sm"
            variant="ghost"
            icon={<X size={13} />}
            onClick={() => onQueryChange("")}
          >
            清空
          </QuietButton>
        ) : null}
      </div>

      {hasQuery ? (
        <div className="mt-3">
          <div className="qp-caption mb-2">
            找到 <strong className="qp-mono">{matches.length}</strong>{" "}
            个匹配项（点击可跳转到对应修饰键层）
          </div>
          {matches.length === 0 ? (
            <div className="qp-subpanel-inset qp-caption">
              当前软件内没有匹配的快捷键
            </div>
          ) : (
            <ul className="m-0 grid max-h-40 list-none grid-cols-1 gap-1.5 overflow-y-auto p-0 sm:grid-cols-2 lg:grid-cols-3">
              {matches.map((match) => (
                <li
                  key={`${match.layerKey}::${match.binding.code}`}
                  className="min-w-0"
                >
                  <button
                    type="button"
                    onClick={() => onSelectMatch(match)}
                    className="qp-subpanel-inset flex w-full items-center justify-between gap-2 px-3 py-2 text-left transition-colors"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs font-semibold">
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
        </div>
      ) : null}
    </section>
  );
}
