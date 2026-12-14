import { formatShortcut, type SearchMatch } from "@mamekeynote/core";

export interface SearchPanelProps {
  query: string;
  matches: readonly SearchMatch[];
  onQueryChange: (nextQuery: string) => void;
  onSelectMatch: (match: SearchMatch) => void;
  disabled?: boolean;
}

export function SearchPanel({
  query,
  matches,
  onQueryChange,
  onSelectMatch,
  disabled = false,
}: SearchPanelProps) {
  const hasQuery = query.trim().length > 0;

  return (
    <section
      className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
      aria-label="软件内快捷键搜索"
    >
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="search"
          disabled={disabled}
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          placeholder="搜索当前软件快捷键（操作名 / 备注 / 分类 / 按键）..."
          aria-label="搜索快捷键"
          className="min-w-[220px] flex-1 rounded-lg border border-slate-300 bg-slate-50/60 px-3 py-1.5 text-sm outline-none focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-500/20 disabled:opacity-50"
        />
        {hasQuery ? (
          <button
            type="button"
            onClick={() => onQueryChange("")}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-600 hover:bg-slate-50"
          >
            清空
          </button>
        ) : null}
      </div>

      {hasQuery ? (
        <div className="mt-3">
          <div className="mb-2 text-xs text-slate-500">
            找到 <span className="font-semibold text-slate-800">{matches.length}</span>{" "}
            个匹配项（点击可跳转到对应修饰键层）
          </div>
          {matches.length === 0 ? (
            <div className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-400">
              当前软件内没有匹配的快捷键
            </div>
          ) : (
            <ul className="grid max-h-40 grid-cols-1 gap-1.5 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3">
              {matches.map((match) => (
                <li
                  key={`${match.layerKey}::${match.binding.code}`}
                  className="list-none"
                >
                  <button
                    type="button"
                    onClick={() => onSelectMatch(match)}
                    className="flex w-full items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-left text-xs transition-colors hover:border-indigo-400 hover:bg-indigo-50/60"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-slate-800">
                        {match.binding.action || "（未命名操作）"}
                      </div>
                      <div className="truncate text-[11px] text-slate-500">
                        {formatShortcut(match.binding.mods, match.keyLabel)}
                        {match.binding.category
                          ? ` · ${match.binding.category}`
                          : ""}
                      </div>
                    </div>
                    <span className="shrink-0 rounded-md bg-indigo-100 px-2 py-0.5 text-[10px] font-semibold text-indigo-700">
                      {match.layerLabel}
                    </span>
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
