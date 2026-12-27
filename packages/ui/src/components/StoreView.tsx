import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  RefreshCw,
  Search,
  ShieldCheck,
  Store,
} from "lucide-react";
import {
  createStoreClient,
  filterStoreEntries,
  KEYMAPS_REPOSITORY_URL,
  listLayouts,
  resolveStoreKeymapForPlatform,
  STORE_CATEGORIES,
  type KeyboardLayout,
  type Keymap,
  type StoreBasePlatform,
  type StoreCategory,
  type StoreClient,
  type StoreIndex,
  type StoreIndexEntry,
  type StoreIndexFetchResult,
  type StoreKeymapFetchResult,
  type StorePresetType,
} from "@mamekeynote/core";
import {
  QuietBadge,
  QuietButton,
  QuietInput,
  QuietSegmented,
  QuietSelect,
} from "../shared/index.js";
import { pickText, useLocale } from "../i18n/index.js";
import type { DeviceSettings } from "../utils/deviceSettings.js";
import { StackedKeymapView } from "./StackedKeymapView.js";
import {
  StoreImportModal,
  type StoreImportConfirmPayload,
} from "./StoreImportModal.js";

const CATEGORY_LABELS: Readonly<
  Record<StoreCategory | "all", { readonly zh: string; readonly en: string }>
> = {
  all: { zh: "全部", en: "All" },
  video: { zh: "视频剪辑", en: "Video" },
  design: { zh: "平面设计", en: "Design" },
  "3d-cad": { zh: "3D / CAD", en: "3D / CAD" },
  dev: { zh: "开发工具", en: "Dev" },
  notes: { zh: "笔记效率", en: "Notes" },
  office: { zh: "办公套件", en: "Office" },
  audio: { zh: "音频宿主", en: "Audio" },
  other: { zh: "其他", en: "Other" },
};

const PRESET_LABELS: Readonly<
  Record<StorePresetType, { readonly zh: string; readonly en: string }>
> = {
  official_default: { zh: "官方默认", en: "Official Default" },
  community_recommended: { zh: "社区推荐", en: "Community Pick" },
  personal: { zh: "个人方案", en: "Personal" },
};

function formatSourceLabel(
  sourceId: string,
  client: StoreClient,
  locale: "zh" | "en",
): string {
  const matched = client.sources.find((s) => s.id === sourceId);
  if (!matched) return sourceId;
  return locale === "en" ? matched.labelEn : matched.label;
}

export interface StoreViewProps {
  /** 可选注入的商店客户端（单测或自定义镜像使用，默认使用官方三源 HTTPS 客户端） */
  readonly storeClient?: StoreClient;
  readonly existingApps: readonly string[];
  readonly loadExistingApp: (fileName: string) => Promise<Keymap>;
  readonly onImportKeymap: (
    payload: StoreImportConfirmPayload,
  ) => Promise<string | null>;
  readonly deviceSettings?: DeviceSettings;
  /** 可选：本地已导入的自定义配列映射，用于在商店预览与导入时直接选用自定义配列 */
  readonly customLayouts?: Readonly<Record<string, KeyboardLayout>>;
  /** 可选：默认预览配列 ID（通常透传当前工作台正在使用的配列） */
  readonly defaultLayoutId?: string;
  /** 宿主可选传入的默认预设平台（避免在共享 UI 中调用 navigator 检测 OS），默认 "win" */
  readonly defaultPlatform?: StoreBasePlatform;
}

export function StoreView({
  storeClient: injectedClient,
  existingApps,
  loadExistingApp,
  onImportKeymap,
  deviceSettings,
  customLayouts,
  defaultLayoutId,
  defaultPlatform = "win",
}: StoreViewProps) {
  const locale = useLocale();
  const t = (zh: string, en: string) => pickText(locale, zh, en);

  const defaultClientRef = useRef<StoreClient | null>(null);
  const client = useMemo(() => {
    if (injectedClient) return injectedClient;
    if (!defaultClientRef.current) {
      defaultClientRef.current = createStoreClient();
    }
    return defaultClientRef.current;
  }, [injectedClient]);

  const initialCachedIndex = useMemo(() => client.readCachedIndex(), [client]);
  const [indexResult, setIndexResult] = useState<StoreIndexFetchResult | null>(
    () =>
      initialCachedIndex
        ? {
            index: initialCachedIndex.index,
            sourceId: initialCachedIndex.sourceId,
            fromCache: true,
            isStaleCache: false,
            cachedAt: initialCachedIndex.cachedAt,
            attempts: [],
          }
        : null,
  );
  const [indexData, setIndexData] = useState<StoreIndex | null>(
    () => initialCachedIndex?.index ?? null,
  );
  const [indexLoading, setIndexLoading] = useState(!initialCachedIndex);
  const [indexRefreshing, setIndexRefreshing] = useState(false);
  const [indexError, setIndexError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<
    StoreCategory | "all"
  >("all");
  const [previewPlatform, setPreviewPlatform] =
    useState<StoreBasePlatform>(defaultPlatform);

  const availableLayouts = useMemo(
    () => listLayouts(customLayouts),
    [customLayouts],
  );
  const layoutOptions = useMemo(
    () =>
      availableLayouts.map((item) => ({
        value: item.id,
        label: item.name,
      })),
    [availableLayouts],
  );
  const [selectedLayoutId, setSelectedLayoutId] = useState<string | null>(
    () => defaultLayoutId ?? null,
  );
  useEffect(() => {
    if (defaultLayoutId) {
      setSelectedLayoutId((prev) => prev ?? defaultLayoutId);
    }
  }, [defaultLayoutId]);
  const activePreviewLayoutId = useMemo(() => {
    if (
      selectedLayoutId &&
      availableLayouts.some((item) => item.id === selectedLayoutId)
    ) {
      return selectedLayoutId;
    }
    if (
      defaultLayoutId &&
      availableLayouts.some((item) => item.id === defaultLayoutId)
    ) {
      return defaultLayoutId;
    }
    return availableLayouts[0]?.id ?? "ansi-87";
  }, [availableLayouts, defaultLayoutId, selectedLayoutId]);

  const [selectedId, setSelectedId] = useState<string | null>(
    () => initialCachedIndex?.index.keymaps[0]?.id ?? null,
  );
  const [keymapResult, setKeymapResult] =
    useState<StoreKeymapFetchResult | null>(null);
  const [keymapLoading, setKeymapLoading] = useState(false);
  const [keymapError, setKeymapError] = useState<string | null>(null);
  const [importModalOpen, setImportModalOpen] = useState(false);

  const loadIndex = useCallback(
    async (forceRefresh = false) => {
      const hasExistingData = Boolean(client.readCachedIndex());
      if (!hasExistingData) {
        setIndexLoading(true);
      }
      setIndexRefreshing(true);
      setIndexError(null);
      try {
        const res = await client.fetchIndex({ forceRefresh });
        setIndexResult(res);
        setIndexData(res.index);
        setSelectedId((prev) => {
          if (prev && res.index.keymaps.some((k) => k.id === prev)) {
            return prev;
          }
          return res.index.keymaps[0]?.id ?? null;
        });
      } catch (error) {
        if (!hasExistingData) {
          const detail = error instanceof Error ? error.message : String(error);
          setIndexError(detail);
        }
      } finally {
        setIndexLoading(false);
        setIndexRefreshing(false);
      }
    },
    [client],
  );

  useEffect(() => {
    void loadIndex(false);
  }, [loadIndex]);

  const availableCategories = useMemo(() => {
    const present = new Set<StoreCategory>();
    for (const item of indexData?.keymaps ?? []) {
      present.add(item.category);
    }
    return STORE_CATEGORIES.filter((cat) => present.has(cat));
  }, [indexData]);

  const filteredEntries = useMemo(
    () =>
      filterStoreEntries(indexData?.keymaps ?? [], {
        query: searchQuery,
        category: selectedCategory,
      }),
    [indexData, searchQuery, selectedCategory],
  );

  const selectedEntry: StoreIndexEntry | null = useMemo(() => {
    if (!selectedId) return filteredEntries[0] ?? null;
    return (
      filteredEntries.find((item) => item.id === selectedId) ??
      indexData?.keymaps.find((item) => item.id === selectedId) ??
      filteredEntries[0] ??
      null
    );
  }, [filteredEntries, indexData, selectedId]);

  const loadSelectedKeymap = useCallback(
    async (entry: StoreIndexEntry, forceRefresh = false) => {
      setKeymapLoading(true);
      setKeymapError(null);
      try {
        const res = await client.fetchKeymap(entry, {
          preferredSourceId: indexResult?.sourceId,
          forceRefresh,
        });
        setKeymapResult(res);
        if (res.updatedIndex) {
          setIndexData(res.updatedIndex);
        }
      } catch (error) {
        const detail = error instanceof Error ? error.message : String(error);
        setKeymapResult(null);
        setKeymapError(detail);
      } finally {
        setKeymapLoading(false);
      }
    },
    [client, indexResult?.sourceId],
  );

  useEffect(() => {
    if (!selectedEntry) {
      setKeymapResult(null);
      setKeymapError(null);
      return;
    }
    let active = true;
    setKeymapLoading(true);
    setKeymapError(null);

    void client
      .fetchKeymap(selectedEntry, {
        preferredSourceId: indexResult?.sourceId,
      })
      .then((res) => {
        if (!active) return;
        setKeymapResult(res);
        if (res.updatedIndex) {
          setIndexData(res.updatedIndex);
        }
        setKeymapLoading(false);
      })
      .catch((error) => {
        if (!active) return;
        const detail = error instanceof Error ? error.message : String(error);
        setKeymapResult(null);
        setKeymapError(detail);
        setKeymapLoading(false);
      });

    return () => {
      active = false;
    };
  }, [client, selectedEntry, indexResult?.sourceId]);

  const previewKeymap = useMemo(() => {
    if (!keymapResult) return null;
    const resolved = resolveStoreKeymapForPlatform(
      keymapResult.document.keymap,
      keymapResult.document.meta,
      previewPlatform,
    );
    if (activePreviewLayoutId && activePreviewLayoutId !== resolved.layout) {
      return {
        ...resolved,
        layout: activePreviewLayoutId,
      };
    }
    return resolved;
  }, [activePreviewLayoutId, keymapResult, previewPlatform]);

  const isStaleActive = Boolean(
    indexResult?.isStaleCache || keymapResult?.isStaleCache,
  );
  const staleMessage =
    keymapResult?.staleReason ??
    indexResult?.staleReason ??
    t(
      "所有远程数据源均不可用，当前显示的是本地旧缓存",
      "All remote sources failed. Showing cached offline data.",
    );
  const staleCachedAt = keymapResult?.cachedAt ?? indexResult?.cachedAt ?? "";

  return (
    <div
      className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden"
      data-testid="store-view"
    >
      {/* Top Header */}
      <header className="qp-panel flex shrink-0 flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div className="flex min-w-0 flex-wrap items-center gap-2.5">
          <Store size={18} aria-hidden="true" />
          <h1 className="qp-page-title m-0">
            {t("快捷键商店", "Shortcut Store")}
          </h1>
          <QuietBadge tone="neutral">CC BY 4.0</QuietBadge>
          {indexResult ? (
            <QuietBadge
              tone={isStaleActive ? "warning" : "ready"}
              data-testid="store-source-badge"
            >
              {isStaleActive
                ? t("离线旧缓存", "Stale Cache")
                : formatSourceLabel(indexResult.sourceId, client, locale)}
            </QuietBadge>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <QuietButton
            size="sm"
            variant="secondary"
            disabled={indexLoading || indexRefreshing}
            icon={
              <RefreshCw
                size={13}
                aria-hidden="true"
                className={indexRefreshing ? "animate-spin" : undefined}
              />
            }
            onClick={() => void loadIndex(true)}
          >
            {indexLoading || indexRefreshing
              ? t("刷新中...", "Refreshing...")
              : t("刷新商店", "Refresh")}
          </QuietButton>
          <a
            href={KEYMAPS_REPOSITORY_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="qp-btn qp-btn-sm qp-btn-ghost no-underline"
          >
            <ExternalLink size={13} aria-hidden="true" />
            <span>{t("贡献键位 PR", "Contribute PR")}</span>
          </a>
        </div>
      </header>

      {/* Stale Cache Alert Banner */}
      {isStaleActive ? (
        <div
          role="alert"
          data-testid="store-stale-banner"
          className="qp-alert qp-alert-warning shrink-0"
        >
          <AlertTriangle size={15} aria-hidden="true" />
          <span className="min-w-0 flex-1">
            {staleMessage}
            {staleCachedAt
              ? t(
                  `（缓存时间：${staleCachedAt.slice(0, 19).replace("T", " ")} UTC）`,
                  ` (Cached at: ${staleCachedAt.slice(0, 19).replace("T", " ")} UTC)`,
                )
              : ""}
          </span>
          <QuietButton
            size="sm"
            variant="secondary"
            disabled={indexLoading}
            onClick={() => void loadIndex(true)}
          >
            {t("重试联网", "Retry Online")}
          </QuietButton>
        </div>
      ) : null}

      {/* Filter Toolbar */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2.5">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
          <div className="flex w-64 max-w-full items-center gap-1.5">
            <Search size={14} aria-hidden="true" className="shrink-0 opacity-70" />
            <QuietInput
              aria-label={t("搜索商店软件", "Search store keymaps")}
              className="min-w-0 flex-1"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t(
                "搜索软件名、别名（如 PR / PS / VSCode）...",
                "Search apps or aliases (PR, PS, VSCode)...",
              )}
            />
          </div>

          <div
            className="flex flex-wrap items-center gap-1.5"
            role="tablist"
            aria-label={t("软件分类筛选", "Category filter")}
          >
            {(["all", ...availableCategories] as const).map((cat) => {
              const active = selectedCategory === cat;
              const label = CATEGORY_LABELS[cat];
              return (
                <QuietButton
                  key={cat}
                  size="sm"
                  variant={active ? "primary" : "ghost"}
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSelectedCategory(cat)}
                >
                  {locale === "en" ? label.en : label.zh}
                </QuietButton>
              );
            })}
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {layoutOptions.length > 1 ? (
            <div className="flex items-center gap-1.5">
              <span className="qp-caption">{t("配列", "Layout")}</span>
              <QuietSelect
                className="qp-layout-select"
                ariaLabel={t("切换商店预览配列", "Switch store preview layout")}
                value={activePreviewLayoutId}
                options={layoutOptions}
                onChange={(nextId) => setSelectedLayoutId(nextId)}
              />
            </div>
          ) : null}
          <span className="qp-caption">{t("键位视图", "Platform")}</span>
          <QuietSegmented
            ariaLabel={t("切换预览平台键位", "Switch preview platform")}
            value={previewPlatform}
            onChange={(val) => setPreviewPlatform(val as StoreBasePlatform)}
            options={[
              { value: "win", label: "Windows" },
              { value: "mac", label: "macOS" },
            ]}
          />
        </div>
      </div>

      {/* Main Split Content */}
      {indexError && !indexData ? (
        <div
          role="alert"
          className="qp-panel flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center"
        >
          <AlertTriangle size={24} aria-hidden="true" />
          <p className="qp-body m-0">{indexError}</p>
          <QuietButton
            size="sm"
            variant="primary"
            onClick={() => void loadIndex(true)}
          >
            {t("重新加载", "Retry")}
          </QuietButton>
        </div>
      ) : (
        <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 overflow-hidden lg:grid-cols-[280px_minmax(0,1fr)]">
          {/* Left Catalog List */}
          <aside
            className="qp-panel flex min-h-0 flex-col gap-2 overflow-y-auto p-3"
            aria-label={t("快捷键包列表", "Store keymap catalog")}
          >
            {indexLoading && !indexData ? (
              <div className="qp-caption p-3">
                {t("正在加载商店索引...", "Loading store index...")}
              </div>
            ) : filteredEntries.length === 0 ? (
              <div className="qp-caption p-3">
                {t("没有匹配的快捷键包", "No matching keymaps")}
              </div>
            ) : (
              filteredEntries.map((entry) => {
                const isSelected = selectedEntry?.id === entry.id;
                const catLabel = CATEGORY_LABELS[entry.category];
                return (
                  <button
                    key={entry.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setSelectedId(entry.id)}
                    className={`qp-store-card ${
                      isSelected ? "qp-store-card-active" : ""
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="qp-body font-semibold">
                        {locale === "en" ? entry.nameEn : entry.name}
                      </span>
                      <QuietBadge tone="neutral">
                        {entry.entryCount}
                      </QuietBadge>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      <QuietBadge tone="neutral">
                        {locale === "en" ? catLabel.en : catLabel.zh}
                      </QuietBadge>
                      <span className="qp-caption">
                        v{entry.appVersion} · {entry.author}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </aside>

          {/* Right Preview & Action Panel */}
          <section className="qp-panel flex min-h-0 flex-col gap-3 overflow-y-auto p-4">
            {keymapLoading ? (
              <div className="qp-caption flex flex-1 items-center justify-center p-8">
                {t(
                  "正在下载并执行 SHA-256 校验...",
                  "Downloading and verifying SHA-256 checksum...",
                )}
              </div>
            ) : keymapError ? (
              <div
                role="alert"
                className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center"
              >
                <AlertTriangle size={20} aria-hidden="true" />
                <p className="qp-body m-0">{keymapError}</p>
                {selectedEntry ? (
                  <QuietButton
                    size="sm"
                    variant="secondary"
                    onClick={() => void loadSelectedKeymap(selectedEntry, true)}
                  >
                    {t("重新下载校验", "Retry Download")}
                  </QuietButton>
                ) : null}
              </div>
            ) : keymapResult && previewKeymap ? (
              <>
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--qp-border-subtle)] pb-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="qp-section-title m-0">
                        {locale === "en"
                          ? keymapResult.document.meta.nameEn
                          : keymapResult.document.meta.name}
                      </h2>
                      <QuietBadge tone="ready">
                        {locale === "en"
                          ? PRESET_LABELS[keymapResult.document.meta.presetType]
                              .en
                          : PRESET_LABELS[keymapResult.document.meta.presetType]
                              .zh}
                      </QuietBadge>
                      <QuietBadge tone="neutral">
                        <ShieldCheck size={11} aria-hidden="true" />
                        <span>SHA-256</span>
                      </QuietBadge>
                      {keymapResult.indexRefreshed ? (
                        <QuietBadge tone="ready">
                          <CheckCircle2 size={11} aria-hidden="true" />
                          <span>{t("已同步最新版本", "Synced latest")}</span>
                        </QuietBadge>
                      ) : null}
                    </div>
                    <p className="qp-caption mt-1 mb-0">
                      {locale === "en" && keymapResult.document.meta.sourceNoteEn
                        ? keymapResult.document.meta.sourceNoteEn
                        : keymapResult.document.meta.sourceNote}
                    </p>
                    <p className="qp-caption mt-1 mb-0">
                      {t(
                        `作者：${keymapResult.document.meta.author} · 修订 r${keymapResult.document.meta.revision} · 协议 ${keymapResult.document.meta.license} · 数据源：${formatSourceLabel(keymapResult.sourceId, client, locale)}`,
                        `Author: ${keymapResult.document.meta.author} · r${keymapResult.document.meta.revision} · ${keymapResult.document.meta.license} · Source: ${formatSourceLabel(keymapResult.sourceId, client, locale)}`,
                      )}
                    </p>
                  </div>

                  <QuietButton
                    size="md"
                    variant="primary"
                    icon={<Download size={15} aria-hidden="true" />}
                    onClick={() => setImportModalOpen(true)}
                  >
                    {t("导入到本地", "Import Locally")}
                  </QuietButton>
                </div>

                {/* Live Interactive Keyboard Preview & Practice */}
                <div className="qp-store-preview min-h-0 flex-1">
                  <StackedKeymapView
                    keymap={previewKeymap}
                    customLayouts={customLayouts}
                    mode="inline"
                    locale={locale}
                    fourCharMode={deviceSettings?.fourCharMode}
                    defaultCompactMode={deviceSettings?.compactMode}
                    sparseLayerCompact={deviceSettings?.sparseLayerCompact}
                    sparseLayerThreshold={deviceSettings?.sparseLayerThreshold}
                    compactList={deviceSettings?.compactList}
                    listColumns={deviceSettings?.listColumns}
                    omitModifierPrefix={deviceSettings?.omitModifierPrefix}
                    keycapStyle={deviceSettings?.keycapStyle}
                    boundKeyStyle={deviceSettings?.boundKeyStyle}
                    keycapRadius={deviceSettings?.keycapRadius}
                    keyGap={deviceSettings?.keyGap}
                    showCategoryDot={deviceSettings?.showCategoryDot}
                    showLayerCounts={deviceSettings?.showLayerCounts}
                    listItemStyle={deviceSettings?.listItemStyle}
                    keyLabelFont={deviceSettings?.keyLabelFont}
                    keyActionFont={deviceSettings?.keyActionFont}
                    listFont={deviceSettings?.listFont}
                    keyboardScale={deviceSettings?.keyboardScale}
                    keycapGrid={deviceSettings?.keycapGrid}
                    showSubLabels={deviceSettings?.showSubLabels}
                  />
                </div>
              </>
            ) : (
              <div className="qp-caption flex flex-1 items-center justify-center p-8">
                {t("请选择左侧软件查看快捷键详情", "Select an app on the left to preview shortcuts")}
              </div>
            )}
          </section>
        </div>
      )}

      {keymapResult && previewKeymap ? (
        <StoreImportModal
          open={importModalOpen}
          incomingKeymap={previewKeymap}
          meta={keymapResult.document.meta}
          existingApps={existingApps}
          loadExistingApp={loadExistingApp}
          onConfirmImport={onImportKeymap}
          onClose={() => setImportModalOpen(false)}
        />
      ) : null}
    </div>
  );
}
