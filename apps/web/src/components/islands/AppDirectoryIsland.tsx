import { useEffect, useMemo, useState } from "react";
import { matchesChinesePinyin, type ResolvedLocale } from "@mamekeynote/core";
import { Search, X } from "lucide-react";

export interface DirectoryAppItem {
  readonly id: string;
  readonly name: string;
  readonly nameEn: string;
  readonly appVersion: string;
  readonly category: string;
  readonly categoryTags: readonly string[];
  readonly aliases: readonly string[];
  readonly platforms: readonly string[];
  readonly entryCount: number;
}

export interface DirectoryCategoryItem {
  readonly id: string;
  readonly label: string;
}

export interface AppDirectoryIslandProps {
  readonly locale: ResolvedLocale;
  readonly apps: readonly DirectoryAppItem[];
  readonly categories: readonly DirectoryCategoryItem[];
}

export function AppDirectoryIsland({
  locale,
  apps,
  categories,
}: AppDirectoryIslandProps) {
  const isEn = locale === "en";
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [selectedPlatform, setSelectedPlatform] = useState<string>("all");
  const [query, setQuery] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const cat = params.get("category");
    if (cat && categories.some((c) => c.id === cat)) {
      setSelectedCategory(cat);
    }
  }, [categories]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return apps.filter((app) => {
      if (
        selectedCategory !== "all" &&
        app.category !== selectedCategory &&
        !app.categoryTags.includes(selectedCategory)
      ) {
        return false;
      }
      if (selectedPlatform !== "all" && !app.platforms.includes(selectedPlatform)) {
        return false;
      }
      if (!q) return true;
      const fields = [app.name, app.nameEn, app.id, ...app.aliases];
      return fields.some(
        (f) => f.toLowerCase().includes(q) || matchesChinesePinyin(f, q),
      );
    });
  }, [apps, selectedCategory, selectedPlatform, query]);

  const appHref = (id: string) => (isEn ? `/en/apps/${id}/` : `/apps/${id}/`);
  const catLabelMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c.label])),
    [categories],
  );

  return (
    <div className="space-y-5">
      {/* 筛选工具栏 */}
      <div
        className="space-y-3 rounded-lg border p-4"
        style={{
          borderColor: "var(--qp-border-subtle)",
          backgroundColor: "var(--qp-bg-panel)",
        }}
      >
        <div className="flex flex-wrap items-center gap-3">
          <div
            className="flex min-w-[220px] flex-1 items-center gap-2 rounded border px-3 py-1.5"
            style={{
              borderColor: "var(--qp-border-default)",
              backgroundColor: "var(--qp-bg-app)",
            }}
          >
            <Search className="h-4 w-4 shrink-0" style={{ color: "var(--qp-text-secondary)" }} />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                isEn
                  ? "Filter software by name or alias..."
                  : "按软件名、英文名或拼音筛选…"
              }
              className="min-w-0 flex-1 border-0 bg-transparent text-xs outline-none"
              style={{ color: "var(--qp-text-primary)" }}
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                className="cursor-pointer"
                style={{ color: "var(--qp-text-secondary)" }}
                aria-label={isEn ? "Clear" : "清空"}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1 text-xs">
            {(["all", "win", "mac", "linux"] as const).map((plat) => (
              <button
                key={plat}
                type="button"
                onClick={() => setSelectedPlatform(plat)}
                className="cursor-pointer rounded border px-2.5 py-1 text-xs font-medium transition-colors"
                style={
                  selectedPlatform === plat
                    ? {
                        borderColor: "var(--qp-accent-default)",
                        backgroundColor: "var(--qp-accent-muted)",
                        color: "var(--qp-accent-default)",
                      }
                    : {
                        borderColor: "var(--qp-border-subtle)",
                        backgroundColor: "var(--qp-bg-control)",
                        color: "var(--qp-text-secondary)",
                      }
                }
              >
                {plat === "all"
                  ? isEn
                    ? "All OS"
                    : "全部系统"
                  : plat === "win"
                    ? "Windows"
                    : plat === "mac"
                      ? "macOS"
                      : "Linux"}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedCategory("all")}
            className="cursor-pointer rounded border px-2.5 py-1 text-xs font-medium"
            style={
              selectedCategory === "all"
                ? {
                    borderColor: "var(--qp-accent-default)",
                    backgroundColor: "var(--qp-accent-muted)",
                    color: "var(--qp-accent-default)",
                  }
                : {
                    borderColor: "var(--qp-border-subtle)",
                    backgroundColor: "var(--qp-bg-control)",
                    color: "var(--qp-text-secondary)",
                  }
            }
          >
            {isEn ? `All (${apps.length})` : `全部（${apps.length}）`}
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategory(cat.id)}
              className="cursor-pointer rounded border px-2.5 py-1 text-xs font-medium"
              style={
                selectedCategory === cat.id
                  ? {
                      borderColor: "var(--qp-accent-default)",
                      backgroundColor: "var(--qp-accent-muted)",
                      color: "var(--qp-accent-default)",
                    }
                  : {
                      borderColor: "var(--qp-border-subtle)",
                      backgroundColor: "var(--qp-bg-control)",
                      color: "var(--qp-text-secondary)",
                    }
              }
            >
              {cat.label}
            </button>
          ))}
        </div>
      </div>

      <div className="text-xs" style={{ color: "var(--qp-text-secondary)" }}>
        {isEn
          ? `Showing ${filtered.length} of ${apps.length} active software keymaps`
          : `当前显示 ${filtered.length} / ${apps.length} 款活跃软件快捷键`}
      </div>

      {/* 软件卡片网格 */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {filtered.map((app) => (
          <a
            key={app.id}
            href={appHref(app.id)}
            className="flex min-w-0 flex-col justify-between gap-3 rounded-lg border p-4 no-underline transition-colors"
            style={{
              borderColor: "var(--qp-border-subtle)",
              backgroundColor: "var(--qp-bg-panel)",
              color: "var(--qp-text-primary)",
            }}
          >
            <div className="min-w-0 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <h3 className="min-w-0 truncate text-sm font-semibold">
                  {isEn ? app.nameEn : app.name}
                </h3>
                <span
                  className="shrink-0 rounded px-1.5 py-0.5 font-mono text-[11px]"
                  style={{
                    backgroundColor: "var(--qp-bg-subpanel)",
                    color: "var(--qp-text-secondary)",
                  }}
                >
                  {app.entryCount}
                </span>
              </div>
              <div className="truncate text-xs" style={{ color: "var(--qp-text-secondary)" }}>
                {catLabelMap.get(app.category) ?? app.category} · {app.appVersion}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {app.platforms.map((p) => (
                <span
                  key={p}
                  className="rounded border px-1.5 py-0.5 text-[10px] uppercase"
                  style={{
                    borderColor: "var(--qp-border-subtle)",
                    color: "var(--qp-text-secondary)",
                  }}
                >
                  {p}
                </span>
              ))}
            </div>
          </a>
        ))}
      </div>
    </div>
  );
}
