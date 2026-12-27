import { useMemo, useState } from "react";
import {
  ANSI_87_LAYOUT,
  formatKeyCodeSymbol,
  formatModifierLabel,
  getLayout,
  getLayerKey,
  matchesChinesePinyin,
  normalizeModifiers,
  type Binding,
  type Keymap,
  type Modifier,
  type ResolvedLocale,
  type StoreKeymapMeta,
} from "@mamekeynote/core";
import { KeyboardView, LocaleContext } from "@mamekeynote/ui";
import { Check, Copy, RotateCcw, Search, X } from "lucide-react";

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
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [exportFeedback, setExportFeedback] = useState<string | null>(null);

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

  return (
    <LocaleContext.Provider value={locale}>
      <div className="space-y-6">
        {/* 交互式键盘反查舞台（复用 @mamekeynote/ui KeyboardView） */}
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
                return (
                  <button
                    key={layer.key || "default"}
                    type="button"
                    onClick={() => setActiveMods(layer.mods)}
                    className="cursor-pointer rounded border px-2.5 py-1 text-xs font-medium transition-colors"
                    style={
                      active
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
                    {layer.label}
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
              searchMatches={[]}
              onSelectKey={(code) =>
                setSelectedCode((prev) => (prev === code ? null : code))
              }
              defaultLocale={keymap.defaultLocale}
              categoryColors={keymap.categoryColors}
              categoryLabels={keymap.categoryLabels}
              showCategoryColors={true}
              compactMode={false}
            />
          </div>

          <p className="mt-2 text-xs" style={{ color: "var(--qp-text-secondary)" }}>
            {isEn
              ? "Tip: Click any key on the keyboard above to reverse-lookup all shortcuts bound to that key across layers."
              : "提示：点击上方任意按键即可反向查询该按键在所有修饰层下的全部快捷键功能。"}
          </p>
        </section>

        {/* 交互式检索、分类过滤与导出条 */}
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
                    ? "Filter shortcuts by action, description, or key..."
                    : "搜索功能名称、拼音或按键组合…"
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

            <div className="flex flex-wrap items-center gap-2">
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
                {exportFeedback === "md" ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {exportFeedback === "md"
                  ? isEn
                    ? "Copied Markdown"
                    : "已复制 Markdown"
                  : isEn
                    ? "Copy Markdown"
                    : "复制 Markdown 表"}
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
                {exportFeedback === "obsidian" ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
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
              {isEn ? `All (${effectiveBindings.length})` : `全部（${effectiveBindings.length}）`}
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

          {/* 实时筛选列表（当用户交互筛选或切换 macOS 时高亮展示） */}
          {(query.trim() || selectedCode || selectedCategory !== "all" || platform === "mac") && (
            <div className="overflow-x-auto pt-2">
              <div className="mb-2 text-xs font-medium" style={{ color: "var(--qp-text-secondary)" }}>
                {isEn
                  ? `Filtered results: ${filteredBindings.length} shortcuts (${platform === "mac" ? "macOS" : "Windows"})`
                  : `筛选结果：共 ${filteredBindings.length} 条快捷键（${platform === "mac" ? "macOS" : "Windows"}）`}
              </div>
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
                        <td className="font-medium">{action}</td>
                        <td style={{ color: "var(--qp-text-secondary)" }}>{cat}</td>
                        <td style={{ color: "var(--qp-text-secondary)" }}>{note}</td>
                        <td>
                          <button
                            type="button"
                            onClick={() => copyText(`${comboStr} — ${action}`, rowId)}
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
          )}
        </section>
      </div>
    </LocaleContext.Provider>
  );
}
