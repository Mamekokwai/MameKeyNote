import { useEffect, useMemo, useRef, useState } from "react";
import {
  formatKeyCodeSymbol,
  formatModifierLabel,
  type ResolvedLocale,
} from "@mamekeynote/core";
import { Search, X, ArrowRight, Keyboard } from "lucide-react";
import {
  searchPlatformIndex,
  type PlatformSearchIndex,
} from "../../lib/shortcutSearch.js";
import { recordWebAppClick, recordWebSearch } from "../../lib/webStats.js";

export interface GlobalSearchIslandProps {
  readonly locale: ResolvedLocale;
  readonly appCount: number;
  readonly actionCount: number;
}

const HOT_QUERIES_ZH = [
  "Photoshop 反选",
  "Ctrl+Shift+S",
  "Blender 视图",
  "VS Code 终端",
  "Premiere 剪辑",
];

const HOT_QUERIES_EN = [
  "Photoshop invert",
  "Ctrl+Shift+S",
  "Blender viewport",
  "VS Code terminal",
  "Figma frame",
];

let cachedIndexPromise: Promise<PlatformSearchIndex> | null = null;

function loadSearchIndex(): Promise<PlatformSearchIndex> {
  if (!cachedIndexPromise) {
    cachedIndexPromise = fetch("/search-index.json").then((res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json() as Promise<PlatformSearchIndex>;
    });
  }
  return cachedIndexPromise;
}

function formatActionCombo(mods: readonly string[], code: string): string[] {
  return [...mods.map((m) => formatModifierLabel(m)), formatKeyCodeSymbol(code)];
}

export function GlobalSearchIsland({
  locale,
  appCount,
  actionCount,
}: GlobalSearchIslandProps) {
  const isEn = locale === "en";
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState<PlatformSearchIndex | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const lastRecordedQueryRef = useRef<string>("");

  const ensureIndex = () => {
    if (index || loading) return;
    setLoading(true);
    setError(null);
    loadSearchIndex()
      .then((data) => {
        setIndex(data);
        setLoading(false);
      })
      .catch(() => {
        setError(isEn ? "Failed to load search index." : "搜索索引加载失败，请重试。");
        setLoading(false);
      });
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        inputRef.current?.focus();
        ensureIndex();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  const results = useMemo(() => {
    if (!index || !query.trim()) return null;
    return searchPlatformIndex(index, query, locale);
  }, [index, query, locale]);

  // 搜索防抖统计：用户完成输入 600ms 后记录一次有效搜索（连续相同词不重复计数）
  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed || !index) return;
    if (trimmed === lastRecordedQueryRef.current) return;
    const timer = window.setTimeout(() => {
      lastRecordedQueryRef.current = trimmed;
      recordWebSearch();
    }, 600);
    return () => window.clearTimeout(timer);
  }, [index, query]);

  const hasResults =
    results &&
    (results.apps.length > 0 ||
      results.comboMatches.length > 0 ||
      results.actionMatches.length > 0);

  const appHref = (id: string, q?: string) => {
    const base = isEn ? `/en/apps/${id}/` : `/apps/${id}/`;
    const trimmed = q?.trim();
    return trimmed ? `${base}?q=${encodeURIComponent(trimmed)}` : base;
  };
  const hotQueries = isEn ? HOT_QUERIES_EN : HOT_QUERIES_ZH;

  return (
    <div className="mx-auto w-full max-w-2xl">
      <div
        className="flex items-center gap-2 rounded-lg border px-3.5 py-2.5 transition-colors"
        style={{
          borderColor: "var(--qp-border-strong)",
          backgroundColor: "var(--qp-bg-panel)",
        }}
      >
        <Search className="h-4 w-4 shrink-0" style={{ color: "var(--qp-text-secondary)" }} />
        <input
          ref={inputRef}
          type="search"
          value={query}
          onFocus={ensureIndex}
          onChange={(e) => {
            ensureIndex();
            setQuery(e.target.value);
          }}
          placeholder={
            isEn
              ? `Search ${appCount} apps, ${actionCount.toLocaleString()} shortcuts, or combos like Ctrl+Shift+S...`
              : `搜索 ${appCount} 款软件、${actionCount.toLocaleString()} 条快捷键、拼音或组合键（如 Ctrl+Shift+S）…`
          }
          className="min-w-0 flex-1 border-0 bg-transparent text-sm outline-none"
          style={{ color: "var(--qp-text-primary)" }}
          aria-label={isEn ? "Global shortcut search" : "全局快捷键搜索"}
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery("")}
            className="cursor-pointer rounded p-1"
            style={{ color: "var(--qp-text-secondary)" }}
            aria-label={isEn ? "Clear search" : "清空搜索"}
          >
            <X className="h-4 w-4" />
          </button>
        )}
        <kbd
          className="hidden rounded border px-1.5 py-0.5 font-mono text-[11px] sm:inline-block"
          style={{
            borderColor: "var(--qp-border-subtle)",
            backgroundColor: "var(--qp-bg-subpanel)",
            color: "var(--qp-text-secondary)",
          }}
        >
          Ctrl K
        </kbd>
      </div>

      {/* 热门示例词 */}
      <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-xs">
        <span style={{ color: "var(--qp-text-secondary)" }}>
          {isEn ? "Try:" : "热门搜索："}
        </span>
        {hotQueries.map((chip) => (
          <button
            key={chip}
            type="button"
            onClick={() => {
              ensureIndex();
              setQuery(chip);
              inputRef.current?.focus();
            }}
            className="cursor-pointer rounded border px-2 py-0.5 text-xs transition-colors"
            style={{
              borderColor: "var(--qp-border-subtle)",
              backgroundColor: "var(--qp-bg-control)",
              color: "var(--qp-text-secondary)",
            }}
          >
            {chip}
          </button>
        ))}
      </div>

      {/* 搜索结果面板 */}
      {query.trim() && (
        <div
          className="mt-4 rounded-lg border p-4 text-left"
          style={{
            borderColor: "var(--qp-border-default)",
            backgroundColor: "var(--qp-bg-panel)",
          }}
        >
          {loading && (
            <div className="py-6 text-center text-xs" style={{ color: "var(--qp-text-secondary)" }}>
              {isEn ? "Loading shortcut index..." : "正在加载全站快捷键索引…"}
            </div>
          )}

          {error && (
            <div className="py-4 text-center text-xs" style={{ color: "var(--qp-status-danger)" }}>
              {error}
            </div>
          )}

          {!loading && !error && results && !hasResults && (
            <div className="py-6 text-center text-xs" style={{ color: "var(--qp-text-secondary)" }}>
              {isEn
                ? `No shortcuts matched "${query}". Try an app name, action, or combo like Ctrl+C.`
                : `未找到与「${query}」匹配的软件或快捷键，可尝试软件名、拼音或组合键（如 Ctrl+C）。`}
            </div>
          )}

          {!loading && !error && results && hasResults && (
            <div className="space-y-5">
              {results.apps.length > 0 && (
                <div>
                  <div
                    className="mb-2 text-[11px] font-semibold uppercase tracking-wider"
                    style={{ color: "var(--qp-text-secondary)" }}
                  >
                    {isEn ? `Software (${results.apps.length})` : `匹配软件（${results.apps.length}）`}
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {results.apps.map((app) => (
                      <a
                        key={app.id}
                        href={appHref(app.id)}
                        onClick={() => recordWebAppClick(app.id)}
                        className="flex min-w-0 items-center justify-between gap-2 rounded border px-3 py-2 no-underline transition-colors"
                        style={{
                          borderColor: "var(--qp-border-subtle)",
                          backgroundColor: "var(--qp-bg-subpanel)",
                          color: "var(--qp-text-primary)",
                        }}
                      >
                        <div className="min-w-0">
                          <div className="truncate text-xs font-semibold">
                            {isEn ? app.nameEn : app.name}
                          </div>
                          <div className="truncate text-[11px]" style={{ color: "var(--qp-text-secondary)" }}>
                            {app.appVersion} · {app.entryCount} {isEn ? "shortcuts" : "条快捷键"}
                          </div>
                        </div>
                        <ArrowRight className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--qp-text-secondary)" }} />
                      </a>
                    ))}
                  </div>
                </div>
              )}

              {results.comboMatches.length > 0 && (
                <div>
                  <div
                    className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider"
                    style={{ color: "var(--qp-text-secondary)" }}
                  >
                    <Keyboard className="h-3.5 w-3.5" />
                    {isEn
                      ? `Shortcut Combo Reverse Lookup: ${results.normalizedCombo} (${results.comboMatches.length})`
                      : `按键组合反查：${results.normalizedCombo}（${results.comboMatches.length}）`}
                  </div>
                  <div className="divide-y rounded border" style={{ borderColor: "var(--qp-border-subtle)" }}>
                    {results.comboMatches.map(({ app, action }, idx) => {
                      const actionLabel = isEn
                        ? action.ae || action.az
                        : action.az || action.ae;
                      return (
                      <a
                        key={`${app.id}-${action.c}-${idx}`}
                        href={appHref(app.id, actionLabel)}
                        onClick={() => recordWebAppClick(app.id)}
                        className="flex min-w-0 items-center justify-between gap-3 px-3 py-2 text-xs no-underline"
                        style={{
                          borderColor: "var(--qp-border-subtle)",
                          color: "var(--qp-text-primary)",
                        }}
                      >
                        <div className="min-w-0 flex-1">
                          <span className="font-medium">{actionLabel}</span>
                          <span className="ml-2 text-[11px]" style={{ color: "var(--qp-text-secondary)" }}>
                            {isEn ? app.nameEn : app.name}
                          </span>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          {formatActionCombo(action.m, action.c).map((tok, i) => (
                            <kbd
                              key={i}
                              className="rounded border px-1.5 py-0.5 font-mono text-[11px]"
                              style={{
                                borderColor: "var(--qp-border-default)",
                                backgroundColor: "var(--qp-bg-control)",
                              }}
                            >
                              {tok}
                            </kbd>
                          ))}
                        </div>
                      </a>
                      );
                    })}
                  </div>
                </div>
              )}

              {results.actionMatches.length > 0 && (
                <div>
                  <div
                    className="mb-2 text-[11px] font-semibold uppercase tracking-wider"
                    style={{ color: "var(--qp-text-secondary)" }}
                  >
                    {isEn
                      ? `Matching Actions (${results.actionMatches.length})`
                      : `匹配功能操作（${results.actionMatches.length}）`}
                  </div>
                  <div className="divide-y rounded border" style={{ borderColor: "var(--qp-border-subtle)" }}>
                    {results.actionMatches.map(({ app, action }, idx) => {
                      const actionLabel = isEn
                        ? action.ae || action.az
                        : action.az || action.ae;
                      return (
                      <a
                        key={`${app.id}-${action.c}-${idx}`}
                        href={appHref(app.id, actionLabel)}
                        onClick={() => recordWebAppClick(app.id)}
                        className="flex min-w-0 items-center justify-between gap-3 px-3 py-2 text-xs no-underline"
                        style={{
                          borderColor: "var(--qp-border-subtle)",
                          color: "var(--qp-text-primary)",
                        }}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="truncate font-medium">
                            {actionLabel}
                          </div>
                          <div className="truncate text-[11px]" style={{ color: "var(--qp-text-secondary)" }}>
                            {isEn ? app.nameEn : app.name} · {isEn ? action.ce || action.cz : action.cz || action.ce}
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          {formatActionCombo(action.m, action.c).map((tok, i) => (
                            <kbd
                              key={i}
                              className="rounded border px-1.5 py-0.5 font-mono text-[11px]"
                              style={{
                                borderColor: "var(--qp-border-default)",
                                backgroundColor: "var(--qp-bg-control)",
                              }}
                            >
                              {tok}
                            </kbd>
                          ))}
                        </div>
                      </a>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
