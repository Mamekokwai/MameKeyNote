import { useEffect, useMemo, useState } from "react";
import {
  ANSI_87_LAYOUT,
  DEFAULT_LAYER_LIST_VIEW_OPTIONS,
  findKeyDef,
  formatKeyCodeSymbol,
  formatLayerLabel,
  formatModifierLabel,
  getLayout,
  getLayerKey,
  matchesChinesePinyin,
  normalizeModifiers,
  searchBindings,
  type Binding,
  type Keymap,
  type LayerListViewOptions,
  type Modifier,
  type ResolvedLocale,
  type SearchMatch,
  type StoreKeymapMeta,
} from "@mamekeynote/core";
import {
  KeyboardView,
  LayerOverviewPanel,
  LocaleContext,
} from "@mamekeynote/ui";
import {
  Check,
  Copy,
  LayoutList,
  RotateCcw,
  Search,
  Table2,
  X,
} from "lucide-react";

export interface AppDetailInteractiveIslandProps {
  readonly locale: ResolvedLocale;
  readonly keymap: Keymap;
  readonly meta: StoreKeymapMeta;
}

function getEffectiveMods(
  mods: readonly Modifier[],
  code: string,
  platform: "win" | "mac",
  macEquivalents?: readonly string[],
): Modifier[] {
  if (platform !== "mac") return [...mods];
  const key = `${mods.join("+")}::${code}`;
  if (macEquivalents?.includes(key) && mods.includes("Ctrl")) {
    return mods.map((m) => (m === "Ctrl" ? "Meta" : m));
  }
  return [...mods];
}

function formatTokens(
  mods: readonly Modifier[],
  code: string,
  platform: "win" | "mac",
): string[] {
  const modLabels = mods.map((m) =>
    platform === "mac" && m === "Meta"
      ? "⌘"
      : platform === "mac" && m === "Alt"
        ? "⌥"
        : formatModifierLabel(m),
  );
  return [...modLabels, formatKeyCodeSymbol(code)];
}

export function AppDetailInteractiveIsland({
  locale,
  keymap,
  meta,
}: AppDetailInteractiveIslandProps) {
  const isEn = locale === "en";
  const supportsMac = meta.platforms.includes("mac");
  const supportsWin = meta.platforms.includes("win");

  const [platform, setPlatform] = useState<"win" | "mac">(
    meta.basePlatform === "mac" && !supportsWin ? "mac" : "win",
  );
  const [activeMods, setActiveMods] = useState<Modifier[]>([]);
  const [selectedCode, setSelectedCode] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [query, setQuery] = useState("");
  const [fourCharMode, setFourCharMode] = useState(true);
  const [viewMode, setViewMode] = useState<"list" | "table">("list");
  const [listViewOptions, setListViewOptions] = useState<LayerListViewOptions>(
    DEFAULT_LAYER_LIST_VIEW_OPTIONS,
  );
  const [themeVariant, setThemeVariant] = useState<"light" | "dark">("light");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [exportFeedback, setExportFeedback] = useState<string | null>(null);

  // 同步官网深浅主题，并支持从全站搜索跳转携带 ?q= 自动填充筛选
  useEffect(() => {
    if (typeof document === "undefined") return;
    const readTheme = () =>
      document.documentElement.dataset.theme === "dark" ? "dark" : "light";
    setThemeVariant(readTheme());
    const observer = new MutationObserver(() => {
      setThemeVariant(readTheme());
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    try {
      const params = new URLSearchParams(window.location.search);
      const q = params.get("q");
      if (q && q.trim()) {
        setQuery(q.trim());
      }
    } catch {
      // ignore invalid URL search
    }
    return () => observer.disconnect();
  }, []);

  const layout = useMemo(
    () => getLayout(keymap.layout) ?? ANSI_87_LAYOUT,
    [keymap.layout],
  );

  // 按当前所选操作系统生成等效绑定列表（严守 macEquivalents 白名单）
  const effectiveBindings: readonly Binding[] = useMemo(() => {
    return keymap.bindings.map((b) => ({
      ...b,
      mods: normalizeModifiers(
        getEffectiveMods(b.mods, b.code, platform, meta.macEquivalents),
      ),
    }));
  }, [keymap.bindings, platform, meta.macEquivalents]);

  const effectiveKeymap = useMemo<Keymap>(
    () => ({
      ...keymap,
      bindings: [...effectiveBindings],
    }),
    [keymap, effectiveBindings],
  );

  // 与桌面端一致的跨层搜索结果（支持中文/英文/简述/说明/拼音/组合键，驱动键盘高亮与修饰层命中提示）
  const isSearchActive = Boolean(query.trim());
  const searchMatches = useMemo<readonly SearchMatch[]>(() => {
    if (!isSearchActive) return [];
    return searchBindings(effectiveKeymap, query, layout, { locale });
  }, [effectiveKeymap, isSearchActive, query, layout, locale]);

  const searchHitCountByLayer = useMemo(() => {
    const map = new Map<string, number>();
    for (const m of searchMatches) {
      map.set(m.layerKey, (map.get(m.layerKey) ?? 0) + 1);
    }
    return map;
  }, [searchMatches]);

  const currentLayerMatchCodes = useMemo(() => {
    const set = new Set<string>();
    const activeKey = getLayerKey(activeMods);
    for (const m of searchMatches) {
      if (m.layerKey === activeKey) set.add(m.binding.code);
    }
    return set;
  }, [searchMatches, activeMods]);

  const categoryMatches = useMemo<readonly SearchMatch[] | undefined>(() => {
    if (selectedCategory === "all") return undefined;
    return effectiveBindings
      .filter((b) => b.category === selectedCategory)
      .map((binding) => ({
        binding,
        layerKey: getLayerKey(binding.mods),
        layerLabel: formatLayerLabel(binding.mods, locale),
        keyLabel:
          findKeyDef(layout, binding.code)?.label ??
          formatKeyCodeSymbol(binding.code),
        matchedFields: ["category" as const],
      }));
  }, [effectiveBindings, selectedCategory, locale, layout]);

  // 提取当前软件所有修饰层
  const availableLayers = useMemo(() => {
    const map = new Map<string, Modifier[]>();
    map.set("", []);
    for (const b of effectiveBindings) {
      const k = getLayerKey(b.mods);
      if (!map.has(k)) map.set(k, [...b.mods]);
    }
    return Array.from(map.entries()).map(([key, mods]) => ({
      key,
      mods,
      label:
        mods.length === 0
          ? isEn
            ? "Default"
            : "默认层"
          : mods
              .map((m) =>
                platform === "mac" && m === "Meta"
                  ? "⌘"
                  : platform === "mac" && m === "Alt"
                    ? "⌥"
                    : formatModifierLabel(m),
              )
              .join(" + "),
    }));
  }, [effectiveBindings, isEn, platform]);

  const activeLayerKey = getLayerKey(activeMods);
  const layerBindings = useMemo(
    () =>
      effectiveBindings.filter((b) => getLayerKey(b.mods) === activeLayerKey),
    [effectiveBindings, activeLayerKey],
  );

  // 分类列表
  const categories = useMemo(() => {
    const seen = new Set<string>();
    const list: { key: string; label: string }[] = [];
    for (const b of effectiveBindings) {
      if (!b.category || seen.has(b.category)) continue;
      seen.add(b.category);
      const labelEntry = keymap.categoryLabels?.[b.category];
      const label = isEn
        ? labelEntry?.en || labelEntry?.zh || b.category
        : labelEntry?.zh || labelEntry?.en || b.category;
      list.push({ key: b.category, label });
    }
    return list;
  }, [effectiveBindings, keymap.categoryLabels, isEn]);

  // 综合筛选结果（支持点击键盘按键反向查询 + 关键词/拼音 + 分类）
  const filteredBindings = useMemo(() => {
    const q = query.trim().toLowerCase();
    return effectiveBindings.filter((b) => {
      if (selectedCode && b.code !== selectedCode) return false;
      if (selectedCategory !== "all" && b.category !== selectedCategory) return false;
      if (!q) return true;
      const actionZh = b.i18n?.zh?.action || b.action || "";
      const actionEn = b.i18n?.en?.action || "";
      const noteZh = b.i18n?.zh?.note || b.note || "";
      const noteEn = b.i18n?.en?.note || "";
      const comboText = formatTokens(b.mods, b.code, platform).join("+").toLowerCase();
      return (
        comboText.includes(q.replace(/\s+/g, "")) ||
        actionZh.toLowerCase().includes(q) ||
        actionEn.toLowerCase().includes(q) ||
        noteZh.toLowerCase().includes(q) ||
        noteEn.toLowerCase().includes(q) ||
        matchesChinesePinyin(actionZh, q) ||
        matchesChinesePinyin(noteZh, q)
      );
    });
  }, [effectiveBindings, selectedCode, selectedCategory, query, platform]);

  const copyText = (text: string, id: string, isExport = false) => {
    if (typeof navigator === "undefined" || !navigator.clipboard) return;
    void navigator.clipboard
      .writeText(text)
      .then(() => {
        if (isExport) {
          setExportFeedback(id);
          setTimeout(() => setExportFeedback(null), 1800);
        } else {
          setCopiedId(id);
          setTimeout(() => setCopiedId(null), 1400);
        }
      })
      .catch(() => {
        // 忽略剪贴板权限拒绝，避免未处理 Promise 报错
      });
  };

  const handleExportMarkdown = () => {
    const header = isEn
      ? `| Shortcut | Action | Category | Notes |\n| --- | --- | --- | --- |`
      : `| 快捷键 | 功能操作 | 分类 | 说明 |\n| --- | --- | --- | --- |`;
    const rows = filteredBindings.map((b) => {
      const combo = formatTokens(b.mods, b.code, platform).join(" + ");
      const action = isEn
        ? b.i18n?.en?.action || b.action
        : b.i18n?.zh?.action || b.action;
      const note = isEn
        ? b.i18n?.en?.note || b.note || ""
        : b.i18n?.zh?.note || b.note || "";
      const catEntry = keymap.categoryLabels?.[b.category];
      const cat = isEn
        ? catEntry?.en || b.category
        : catEntry?.zh || b.category;
      return `| \`${combo}\` | ${action} | ${cat} | ${note} |`;
    });
    copyText(`${header}\n${rows.join("\n")}\n`, "md", true);
  };

  const handleExportObsidianBlock = () => {
    const payload = JSON.stringify(keymap, null, 2);
    copyText(`\`\`\`mamehotkey\n${payload}\n\`\`\`\n`, "obsidian", true);
  };

  const handleSelectSearchMatch = (match: SearchMatch) => {
    setActiveMods(normalizeModifiers(match.binding.mods));
    setSelectedCode(match.binding.code);
  };

  const selectedCategories = useMemo(
    () => (selectedCategory === "all" ? [] : [selectedCategory]),
    [selectedCategory],
  );

  return (
    <LocaleContext.Provider value={locale}>
      <div className="space-y-5">
        {/* 顶部搜索栏 + 分类筛选 + 简化描述与视图控制 */}
        <section
          className="space-y-3 rounded-lg border p-4"
          style={{
            borderColor: "var(--qp-border-subtle)",
            backgroundColor: "var(--qp-bg-panel)",
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div
              className="flex min-w-[220px] flex-1 items-center gap-2 rounded border px-3 py-1.5"
              style={{
                borderColor: isSearchActive
                  ? "var(--qp-accent-default)"
                  : "var(--qp-border-default)",
                backgroundColor: "var(--qp-bg-app)",
              }}
            >
              <Search
                className="h-4 w-4 shrink-0"
                style={{ color: "var(--qp-text-secondary)" }}
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={
                  isEn
                    ? "Search action, short label, description, or key..."
                    : "搜索功能名称、简化描述、拼音或按键组合…"
                }
                className="min-w-0 flex-1 border-0 bg-transparent text-xs outline-none"
                style={{ color: "var(--qp-text-primary)" }}
              />
              {isSearchActive && (
                <span
                  className="shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium"
                  style={{
                    backgroundColor: "var(--qp-accent-muted)",
                    color: "var(--qp-accent-default)",
                  }}
                >
                  {isEn
                    ? `${searchMatches.length} hits`
                    : `命中 ${searchMatches.length}`}
                </span>
              )}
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

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                aria-pressed={fourCharMode}
                onClick={() => setFourCharMode((v) => !v)}
                className="cursor-pointer rounded border px-2.5 py-1 text-xs font-medium transition-colors"
                style={
                  fourCharMode
                    ? {
                        borderColor: "var(--qp-accent-default)",
                        backgroundColor: "var(--qp-accent-muted)",
                        color: "var(--qp-accent-default)",
                      }
                    : {
                        borderColor: "var(--qp-border-default)",
                        backgroundColor: "var(--qp-bg-control)",
                        color: "var(--qp-text-secondary)",
                      }
                }
                title={
                  isEn
                    ? "Toggle two-line simplified keycap labels (up to 4 CJK chars / 2 words)"
                    : "开启时键帽按简化描述两行排布（中文最多 4 字、英文最多 2 词）；关闭显示完整操作名"
                }
              >
                {isEn ? "Short labels" : "简化描述"}
              </button>

              <div
                className="inline-flex rounded border p-0.5 text-xs"
                style={{
                  borderColor: "var(--qp-border-subtle)",
                  backgroundColor: "var(--qp-bg-subpanel)",
                }}
              >
                <button
                  type="button"
                  aria-pressed={viewMode === "list"}
                  onClick={() => setViewMode("list")}
                  className="inline-flex cursor-pointer items-center gap-1 rounded px-2 py-0.5 font-medium"
                  style={
                    viewMode === "list"
                      ? {
                          backgroundColor: "var(--qp-accent-default)",
                          color: "var(--qp-text-on-accent)",
                        }
                      : { color: "var(--qp-text-secondary)" }
                  }
                >
                  <LayoutList className="h-3 w-3" />
                  {isEn ? "List" : "列表"}
                </button>
                <button
                  type="button"
                  aria-pressed={viewMode === "table"}
                  onClick={() => setViewMode("table")}
                  className="inline-flex cursor-pointer items-center gap-1 rounded px-2 py-0.5 font-medium"
                  style={
                    viewMode === "table"
                      ? {
                          backgroundColor: "var(--qp-accent-default)",
                          color: "var(--qp-text-on-accent)",
                        }
                      : { color: "var(--qp-text-secondary)" }
                  }
                >
                  <Table2 className="h-3 w-3" />
                  {isEn ? "Table" : "表格"}
                </button>
              </div>

              <button
                type="button"
                onClick={handleExportMarkdown}
                className="inline-flex cursor-pointer items-center gap-1 rounded border px-2.5 py-1 text-xs font-medium"
                style={{
                  borderColor: "var(--qp-border-default)",
                  backgroundColor: "var(--qp-bg-control)",
                  color: "var(--qp-text-primary)",
                }}
              >
                {exportFeedback === "md" ? (
                  <Check className="h-3.5 w-3.5" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                {exportFeedback === "md"
                  ? isEn
                    ? "Copied Markdown"
                    : "已复制 Markdown"
                  : isEn
                    ? "Copy Markdown"
                    : "复制 Markdown"}
              </button>
              <button
                type="button"
                onClick={handleExportObsidianBlock}
                className="inline-flex cursor-pointer items-center gap-1 rounded border px-2.5 py-1 text-xs font-medium"
                style={{
                  borderColor: "var(--qp-border-default)",
                  backgroundColor: "var(--qp-bg-control)",
                  color: "var(--qp-text-primary)",
                }}
              >
                {exportFeedback === "obsidian" ? (
                  <Check className="h-3.5 w-3.5" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                {exportFeedback === "obsidian"
                  ? isEn
                    ? "Copied Obsidian Block"
                    : "已复制 Obsidian 代码块"
                  : isEn
                    ? "Copy for Obsidian"
                    : "复制 Obsidian 代码块"}
              </button>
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
              {isEn
                ? `All (${effectiveBindings.length})`
                : `全部（${effectiveBindings.length}）`}
            </button>
            {categories.map((cat) => (
              <button
                key={cat.key}
                type="button"
                onClick={() => setSelectedCategory(cat.key)}
                className="cursor-pointer rounded border px-2.5 py-1 text-xs font-medium"
                style={
                  selectedCategory === cat.key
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
        </section>

        {/* 交互式键盘反查舞台（复用 @mamekeynote/ui KeyboardView，支持简化描述、搜索高亮与分类联动） */}
        <section
          className="rounded-lg border p-4"
          style={{
            borderColor: "var(--qp-border-subtle)",
            backgroundColor: "var(--qp-bg-panel)",
          }}
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {availableLayers.map((layer) => {
                const active = layer.key === activeLayerKey;
                const hitCount = isSearchActive
                  ? (searchHitCountByLayer.get(layer.key) ?? 0)
                  : 0;
                return (
                  <button
                    key={layer.key || "default"}
                    type="button"
                    onClick={() => setActiveMods(layer.mods)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded border px-2.5 py-1 text-xs font-medium transition-colors"
                    style={
                      active
                        ? {
                            borderColor: "var(--qp-accent-default)",
                            backgroundColor: "var(--qp-accent-muted)",
                            color: "var(--qp-accent-default)",
                          }
                        : hitCount > 0
                          ? {
                              borderColor: "var(--qp-status-warning)",
                              backgroundColor: "var(--qp-bg-control)",
                              color: "var(--qp-text-primary)",
                            }
                          : {
                              borderColor: "var(--qp-border-subtle)",
                              backgroundColor: "var(--qp-bg-control)",
                              color: "var(--qp-text-secondary)",
                            }
                    }
                  >
                    <span>{layer.label}</span>
                    {hitCount > 0 && (
                      <span
                        className="rounded-full px-1.5 py-0 text-[10px] font-semibold"
                        style={{
                          backgroundColor: "var(--qp-status-warning)",
                          color: "var(--qp-text-on-accent)",
                        }}
                      >
                        {hitCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2">
              {supportsWin && supportsMac && (
                <div
                  className="inline-flex rounded border p-0.5 text-xs"
                  style={{
                    borderColor: "var(--qp-border-subtle)",
                    backgroundColor: "var(--qp-bg-subpanel)",
                  }}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setPlatform("win");
                      setActiveMods([]);
                    }}
                    className="cursor-pointer rounded px-2 py-0.5 font-medium"
                    style={
                      platform === "win"
                        ? {
                            backgroundColor: "var(--qp-accent-default)",
                            color: "var(--qp-text-on-accent)",
                          }
                        : { color: "var(--qp-text-secondary)" }
                    }
                  >
                    Windows
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPlatform("mac");
                      setActiveMods([]);
                    }}
                    className="cursor-pointer rounded px-2 py-0.5 font-medium"
                    style={
                      platform === "mac"
                        ? {
                            backgroundColor: "var(--qp-accent-default)",
                            color: "var(--qp-text-on-accent)",
                          }
                        : { color: "var(--qp-text-secondary)" }
                    }
                  >
                    macOS
                  </button>
                </div>
              )}

              {selectedCode && (
                <button
                  type="button"
                  onClick={() => setSelectedCode(null)}
                  className="inline-flex cursor-pointer items-center gap-1 rounded border px-2 py-1 text-xs font-medium"
                  style={{
                    borderColor: "var(--qp-accent-default)",
                    backgroundColor: "var(--qp-accent-muted)",
                    color: "var(--qp-accent-default)",
                  }}
                >
                  <RotateCcw className="h-3 w-3" />
                  {isEn
                    ? `Key: ${formatKeyCodeSymbol(selectedCode)} (Clear)`
                    : `已选按键：${formatKeyCodeSymbol(selectedCode)}（重置）`}
                </button>
              )}
            </div>
          </div>

          <div className="overflow-x-auto">
            <KeyboardView
              layout={layout}
              activeMods={activeMods}
              layerBindings={layerBindings}
              allBindings={effectiveBindings}
              selectedCode={selectedCode}
              searchMatches={searchMatches}
              searchActive={isSearchActive}
              selectedCategories={selectedCategories}
              onSelectKey={(code) =>
                setSelectedCode((prev) => (prev === code ? null : code))
              }
              fourCharMode={fourCharMode}
              themeVariant={themeVariant}
              defaultLocale={keymap.defaultLocale}
              categoryColors={keymap.categoryColors}
              categoryLabels={keymap.categoryLabels}
              showCategoryColors={true}
              compactMode={false}
            />
          </div>

          <p className="mt-2 text-xs" style={{ color: "var(--qp-text-secondary)" }}>
            {isEn
              ? "Tip: Click any key on the keyboard above to filter its shortcuts, or type in the search bar to highlight matching keys across layers."
              : "提示：点击上方任意按键即可反向查询该键功能；在搜索框输入关键词可实时高亮各修饰层命中的按键。"}
          </p>
        </section>

        {/* 基础列表 / 表格视图（默认复用 @mamekeynote/ui LayerOverviewPanel，支持分组、简化描述、搜索跳转与按键反查） */}
        {viewMode === "list" && !selectedCode ? (
          <LayerOverviewPanel
            layout={layout}
            activeMods={activeMods}
            layerBindings={layerBindings}
            selectedCode={selectedCode}
            fourCharMode={fourCharMode}
            defaultLocale={keymap.defaultLocale}
            categoryLabels={keymap.categoryLabels}
            listViewOptions={listViewOptions}
            onChangeListViewOptions={setListViewOptions}
            categoryColors={keymap.categoryColors}
            themeVariant={themeVariant}
            selectedCategories={selectedCategories}
            searchActive={isSearchActive}
            matchedCodes={currentLayerMatchCodes}
            searchMatches={searchMatches}
            categoryMatches={categoryMatches}
            onSelectSearchMatch={handleSelectSearchMatch}
            onSelectKey={(code) =>
              setSelectedCode((prev) => (prev === code ? null : code))
            }
          />
        ) : (
          <section
            className="rounded-lg border p-4"
            style={{
              borderColor: "var(--qp-border-subtle)",
              backgroundColor: "var(--qp-bg-panel)",
            }}
          >
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs font-medium" style={{ color: "var(--qp-text-secondary)" }}>
              <span>
                {isEn
                  ? `Results: ${filteredBindings.length} shortcuts (${platform === "mac" ? "macOS" : "Windows"})`
                  : `当前列表：共 ${filteredBindings.length} 条快捷键（${platform === "mac" ? "macOS" : "Windows"}）`}
              </span>
              {selectedCode && viewMode === "list" && (
                <button
                  type="button"
                  onClick={() => setSelectedCode(null)}
                  className="cursor-pointer underline"
                  style={{ color: "var(--qp-accent-default)" }}
                >
                  {isEn ? "Show full layer overview" : "返回本层概览列表"}
                </button>
              )}
            </div>
            <div className="overflow-x-auto">
              <table className="mkn-web-md-table">
                <thead>
                  <tr>
                    <th>{isEn ? "Shortcut" : "快捷键"}</th>
                    <th>{isEn ? "Action" : "功能操作"}</th>
                    <th>{isEn ? "Category" : "分类"}</th>
                    <th>{isEn ? "Notes" : "说明"}</th>
                    <th className="w-12">{isEn ? "Copy" : "复制"}</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredBindings.map((b, idx) => {
                    const tokens = formatTokens(b.mods, b.code, platform);
                    const comboStr = tokens.join(" + ");
                    const shortAction = isEn
                      ? b.i18n?.en?.short?.trim()
                      : b.i18n?.zh?.short?.trim();
                    const fullAction = isEn
                      ? b.i18n?.en?.action || b.action
                      : b.i18n?.zh?.action || b.action;
                    const displayAction =
                      fourCharMode && shortAction ? shortAction : fullAction;
                    const note = isEn
                      ? b.i18n?.en?.note || b.note || ""
                      : b.i18n?.zh?.note || b.note || "";
                    const catEntry = keymap.categoryLabels?.[b.category];
                    const cat = isEn
                      ? catEntry?.en || b.category
                      : catEntry?.zh || b.category;
                    const rowId = `${b.code}-${idx}`;
                    return (
                      <tr key={rowId}>
                        <td className="whitespace-nowrap">
                          <div className="flex flex-wrap items-center gap-1">
                            {tokens.map((tok, i) => (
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
                        </td>
                        <td className="font-medium" title={fullAction}>
                          {displayAction}
                        </td>
                        <td style={{ color: "var(--qp-text-secondary)" }}>
                          {cat}
                        </td>
                        <td style={{ color: "var(--qp-text-secondary)" }}>
                          {note}
                        </td>
                        <td>
                          <button
                            type="button"
                            onClick={() =>
                              copyText(`${comboStr} — ${fullAction}`, rowId)
                            }
                            className="cursor-pointer rounded border p-1"
                            style={{
                              borderColor: "var(--qp-border-subtle)",
                              color: "var(--qp-text-secondary)",
                            }}
                            aria-label={isEn ? "Copy shortcut" : "复制快捷键"}
                          >
                            {copiedId === rowId ? (
                              <Check className="h-3.5 w-3.5" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>
    </LocaleContext.Provider>
  );
}
