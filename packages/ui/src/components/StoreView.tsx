import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Download,
  ExternalLink,
  MoreHorizontal,
  RefreshCw,
  Search,
  ShieldCheck,
  Store,
} from "lucide-react";
import {
  createStoreClient,
  filterStoreEntries,
  KEYMAPS_REPOSITORY_URL,
  formatLayoutName,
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
  QuietTooltip,
} from "../shared/index.js";
import { pickText, useLocale } from "../i18n/index.js";
import type { DeviceSettings } from "../utils/deviceSettings.js";
import { StackedKeymapView } from "./StackedKeymapView.js";
import {
  StoreImportModal,
  type StoreImportConfirmPayload,
} from "./StoreImportModal.js";

/**
 * 商店内容区自身宽度达到该值时使用「左列表 + 右预览」两栏；
 * 更窄时改为「列表页 → 详情页」单栏，避免上下堆叠与嵌套滚动。
 * 判断依据是商店内容区（容器）宽度，不是窗口宽度。
 */
const WIDE_LAYOUT_MIN_WIDTH = 880;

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
        label: formatLayoutName(item, locale),
      })),
    [availableLayouts, locale],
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

  /* ------------------------------------------------------------------ *
   * 布局：按商店内容区自身宽度（容器宽度）判断宽窄，不看窗口宽度
   * ------------------------------------------------------------------ */
  const rootRef = useRef<HTMLDivElement | null>(null);
  // 初始按宽屏渲染，ResizeObserver 首次回调会立刻纠正为真实容器宽度。
  const [isWide, setIsWide] = useState(true);
  useEffect(() => {
    const el = rootRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect.width;
      if (typeof width === "number") {
        setIsWide(width >= WIDE_LAYOUT_MIN_WIDTH);
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  /** 窄宽度下的「列表页 → 详情页」：点击列表项进入详情，顶部提供返回按钮 */
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailExpanded, setDetailExpanded] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const moreMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!moreOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      const node = moreMenuRef.current;
      if (node && !node.contains(event.target as Node)) {
        setMoreOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMoreOpen(false);
    };
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [moreOpen]);

  /* ------------------------------------------------------------------ *
   * 分类标签：单行横向滚动 + 两端淡出提示
   * ------------------------------------------------------------------ */
  const catScrollRef = useRef<HTMLDivElement | null>(null);
  const [catFade, setCatFade] = useState({ left: false, right: false });
  const updateCatFade = useCallback(() => {
    const el = catScrollRef.current;
    if (!el) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    setCatFade({
      left: el.scrollLeft > 2,
      right: maxScroll - el.scrollLeft > 2,
    });
  }, []);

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

  const categoryKeys = useMemo(
    () => ["all", ...availableCategories] as const,
    [availableCategories],
  );

  const categoryOptions = useMemo(
    () =>
      categoryKeys.map((cat) => ({
        value: cat as string,
        label: locale === "en" ? CATEGORY_LABELS[cat].en : CATEGORY_LABELS[cat].zh,
      })),
    [categoryKeys, locale],
  );

  useEffect(() => {
    updateCatFade();
  }, [updateCatFade, categoryKeys, isWide, locale]);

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

  const handleSelectEntry = useCallback((id: string) => {
    setSelectedId(id);
    setDetailExpanded(false);
    setDetailOpen(true);
  }, []);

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

  const previewMeta = keymapResult?.document.meta ?? null;

  /** 仅当该键位确实提供 macOS 映射（base=win 且存在 macEquivalents 白名单）时才允许切到 macOS */
  const hasMacMapping = Boolean(
    previewMeta &&
      previewMeta.basePlatform === "win" &&
      (previewMeta.macEquivalents?.length ?? 0) > 0,
  );
  const effectivePlatform: StoreBasePlatform = hasMacMapping
    ? previewPlatform
    : (previewMeta?.basePlatform ?? previewPlatform);

  const previewKeymap = useMemo(() => {
    if (!keymapResult) return null;
    const resolved = resolveStoreKeymapForPlatform(
      keymapResult.document.keymap,
      keymapResult.document.meta,
      effectivePlatform,
    );
    if (activePreviewLayoutId && activePreviewLayoutId !== resolved.layout) {
      return {
        ...resolved,
        layout: activePreviewLayoutId,
      };
    }
    return resolved;
  }, [activePreviewLayoutId, effectivePlatform, keymapResult]);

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

  /* ------------------------------------------------------------------ *
   * 片段：列表区（搜索 + 分类 + 列表）
   * ------------------------------------------------------------------ */
  const catalogControls = (
    <>
      <QuietTooltip
        label={t("示例：PR / PS / VS", "Examples: PR, PS, VS")}
        className="w-full"
      >
        <div className="flex w-full min-w-0 items-center gap-1.5">
          <Search
            size={14}
            aria-hidden="true"
            className="shrink-0 opacity-70"
          />
          <QuietInput
            aria-label={t("搜索软件或别名", "Search apps or aliases")}
            className="min-w-0 flex-1"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t("搜索软件或别名", "Search apps or aliases")}
          />
        </div>
      </QuietTooltip>

      {isWide ? (
        <div className="qp-store-cat-row">
          {catFade.left ? (
            <span
              className="qp-store-cat-fade qp-store-cat-fade-left"
              aria-hidden="true"
            />
          ) : null}
          <div
            ref={catScrollRef}
            onScroll={updateCatFade}
            role="tablist"
            aria-label={t("软件分类筛选", "Category filter")}
            className="qp-store-cat-scroll"
          >
            {categoryKeys.map((cat) => {
              const active = selectedCategory === cat;
              const label = CATEGORY_LABELS[cat];
              return (
                <QuietButton
                  key={cat}
                  size="sm"
                  variant={active ? "primary" : "ghost"}
                  role="tab"
                  aria-selected={active}
                  className="shrink-0 whitespace-nowrap"
                  onClick={() => setSelectedCategory(cat)}
                >
                  {locale === "en" ? label.en : label.zh}
                </QuietButton>
              );
            })}
          </div>
          {catFade.right ? (
            <span
              className="qp-store-cat-fade qp-store-cat-fade-right"
              aria-hidden="true"
            />
          ) : null}
        </div>
      ) : (
        <QuietSelect
          className="w-full"
          ariaLabel={t("软件分类筛选", "Category filter")}
          value={selectedCategory as string}
          options={categoryOptions}
          onChange={(next) =>
            setSelectedCategory(next as StoreCategory | "all")
          }
        />
      )}
    </>
  );

  const catalogList = (
    <div className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto">
      {indexLoading && !indexData ? (
        <div className="flex flex-col gap-1.5 p-1" data-testid="store-catalog-skeleton" aria-label={t("正在加载商店索引...", "Loading store index...")}>
          {[0, 1, 2, 3, 4].map((n) => (
            <div key={n} className="qp-skeleton h-12 w-full rounded" />
          ))}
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
              onClick={() => handleSelectEntry(entry.id)}
              className={`qp-store-card ${
                isSelected ? "qp-store-card-active" : ""
              }`}
            >
              <div className="flex min-w-0 items-center justify-between gap-2">
                <span className="qp-body min-w-0 truncate font-semibold">
                  {locale === "en" ? entry.nameEn : entry.name}
                </span>
                <QuietBadge tone="neutral" className="shrink-0">
                  {entry.entryCount}
                </QuietBadge>
              </div>
              <div className="qp-caption mt-0.5 min-w-0 truncate">
                {locale === "en" ? catLabel.en : catLabel.zh} · v
                {entry.appVersion}
              </div>
            </button>
          );
        })
      )}
    </div>
  );

  /* ------------------------------------------------------------------ *
   * 片段：预览区（固定头部 + 可滚动键盘预览）
   * ------------------------------------------------------------------ */
  const sourceNoteText =
    locale === "en" && keymapResult?.document.meta.sourceNoteEn
      ? keymapResult.document.meta.sourceNoteEn
      : (keymapResult?.document.meta.sourceNote ?? "");

  const metaSummaryLine = keymapResult
    ? t(
        `作者：${keymapResult.document.meta.author} · 修订 r${keymapResult.document.meta.revision} · 协议 ${keymapResult.document.meta.license} · 数据源：${formatSourceLabel(keymapResult.sourceId, client, locale)}`,
        `Author: ${keymapResult.document.meta.author} · r${keymapResult.document.meta.revision} · ${keymapResult.document.meta.license} · Source: ${formatSourceLabel(keymapResult.sourceId, client, locale)}`,
      )
    : "";

  const previewContent = keymapLoading ? (
    <div className="flex flex-1 flex-col gap-3 p-4" data-testid="store-preview-skeleton" aria-label={t("正在下载并执行 SHA-256 校验...", "Downloading and verifying SHA-256 checksum...")}>
      <div className="qp-skeleton h-7 w-48 rounded" />
      <div className="qp-skeleton h-4 w-72 rounded" />
      <div className="qp-skeleton h-44 w-full rounded" />
      <div className="qp-skeleton h-24 w-full rounded" />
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
      {/* 固定头部：滚动时「导入到本地」始终可见 */}
      <div className="shrink-0 border-b border-[var(--qp-border-subtle)] px-3 py-2">
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            <h2 className="qp-section-title m-0 truncate">
              {locale === "en"
                ? keymapResult.document.meta.nameEn
                : keymapResult.document.meta.name}
            </h2>
            <QuietBadge tone="ready">
              {locale === "en"
                ? PRESET_LABELS[keymapResult.document.meta.presetType].en
                : PRESET_LABELS[keymapResult.document.meta.presetType].zh}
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

          <QuietButton
            size="sm"
            variant="primary"
            className="shrink-0"
            icon={<Download size={14} aria-hidden="true" />}
            onClick={() => setImportModalOpen(true)}
          >
            {t("导入到本地", "Import Locally")}
          </QuietButton>
        </div>

        {/* 配列与键位视图只在预览里出现 */}
        {layoutOptions.length > 1 || hasMacMapping ? (
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1.5">
            {layoutOptions.length > 1 ? (
              <div className="flex min-w-0 items-center gap-1.5">
                <span className="qp-caption shrink-0">
                  {t("配列", "Layout")}
                </span>
                <QuietSelect
                  className="qp-layout-select"
                  ariaLabel={t("切换商店预览配列", "Switch store preview layout")}
                  value={activePreviewLayoutId}
                  options={layoutOptions}
                  onChange={(nextId) => setSelectedLayoutId(nextId)}
                />
              </div>
            ) : null}
            {hasMacMapping ? (
              <div className="flex min-w-0 items-center gap-1.5">
                <span className="qp-caption shrink-0">
                  {t("键位视图", "Platform")}
                </span>
                <QuietSegmented
                  ariaLabel={t("切换预览平台键位", "Switch preview platform")}
                  value={effectivePlatform}
                  onChange={(val) =>
                    setPreviewPlatform(val as StoreBasePlatform)
                  }
                  options={[
                    { value: "win", label: "Windows" },
                    { value: "mac", label: "macOS" },
                  ]}
                />
              </div>
            ) : null}
          </div>
        ) : null}

        {/* 说明 + 作者/修订/协议/数据源：最多两行小字，其余收进「详情」 */}
        <p className="qp-caption mt-1.5 mb-0 truncate">{sourceNoteText}</p>
        <div className="mt-0.5 flex items-center gap-2">
          <p className="qp-caption m-0 min-w-0 flex-1 truncate">
            {metaSummaryLine}
          </p>
          <QuietButton
            size="sm"
            variant="ghost"
            className="shrink-0"
            aria-expanded={detailExpanded}
            onClick={() => setDetailExpanded((prev) => !prev)}
          >
            {detailExpanded ? t("收起", "Collapse") : t("详情", "Details")}
          </QuietButton>
        </div>

        {detailExpanded ? (
          <div className="qp-store-meta">
            <p className="qp-caption m-0 whitespace-pre-wrap">
              {sourceNoteText}
            </p>
            <dl className="qp-store-meta-grid">
              <div className="flex min-w-0 items-baseline gap-1.5">
                <dt className="shrink-0">{t("作者", "Author")}</dt>
                <dd className="m-0 min-w-0 truncate">
                  {keymapResult.document.meta.author}
                </dd>
              </div>
              <div className="flex min-w-0 items-baseline gap-1.5">
                <dt className="shrink-0">{t("修订", "Revision")}</dt>
                <dd className="m-0 min-w-0 truncate">
                  r{keymapResult.document.meta.revision}
                </dd>
              </div>
              <div className="flex min-w-0 items-baseline gap-1.5">
                <dt className="shrink-0">{t("协议", "License")}</dt>
                <dd className="m-0 min-w-0 truncate">
                  {keymapResult.document.meta.license}
                </dd>
              </div>
              <div className="flex min-w-0 items-baseline gap-1.5">
                <dt className="shrink-0">{t("数据源", "Source")}</dt>
                <dd className="m-0 min-w-0 truncate">
                  {formatSourceLabel(keymapResult.sourceId, client, locale)}
                </dd>
              </div>
              <div className="flex min-w-0 items-baseline gap-1.5">
                <dt className="shrink-0">{t("更新时间", "Updated")}</dt>
                <dd className="m-0 min-w-0 truncate">
                  {keymapResult.document.meta.updatedAt.slice(0, 10)}
                </dd>
              </div>
              <div className="flex min-w-0 items-baseline gap-1.5">
                <dt className="shrink-0">{t("条数", "Shortcuts")}</dt>
                <dd className="m-0 min-w-0 truncate">
                  {keymapResult.document.keymap.bindings.length}
                </dd>
              </div>
              {keymapResult.document.meta.keyboardLayoutNote ? (
                <div className="col-span-full flex min-w-0 items-baseline gap-1.5">
                  <dt className="shrink-0">{t("配列说明", "Layout note")}</dt>
                  <dd className="m-0 min-w-0">
                    {keymapResult.document.meta.keyboardLayoutNote}
                  </dd>
                </div>
              ) : null}
            </dl>
          </div>
        ) : null}
      </div>

      {/* 可滚动的键盘预览 */}
      <div className="qp-store-preview min-h-0 flex-1 overflow-y-auto px-3 py-2">
        <StackedKeymapView
          keymap={previewKeymap}
          customLayouts={customLayouts}
          mode="inline"
          locale={locale}
          hideRadarAndPractice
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
          showTransparentBindings={deviceSettings?.showTransparentBindings}
          showMouseIcons={deviceSettings?.showMouseIcons}
        />
      </div>
    </>
  ) : (
    <div className="qp-caption flex flex-1 items-center justify-center p-8">
      {t(
        "请选择一个软件查看快捷键详情",
        "Select an app to preview its shortcuts",
      )}
    </div>
  );

  return (
    <div
      ref={rootRef}
      className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden"
      data-testid="store-view"
    >
      {/* 顶部：标题 / 徽章 / 刷新 / 贡献 PR 同一行 */}
      <header className="qp-panel flex shrink-0 items-center justify-between gap-2 px-3 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <Store size={16} aria-hidden="true" className="shrink-0" />
          <h1 className="qp-page-title m-0 truncate">
            {t("快捷键商店", "Shortcut Store")}
          </h1>
          <QuietBadge tone="neutral" className="shrink-0">
            CC BY 4.0
          </QuietBadge>
          {indexResult ? (
            <QuietBadge
              tone={isStaleActive ? "warning" : "ready"}
              className="shrink-0"
              data-testid="store-source-badge"
            >
              {isStaleActive
                ? t("离线旧缓存", "Stale Cache")
                : formatSourceLabel(indexResult.sourceId, client, locale)}
            </QuietBadge>
          ) : null}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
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
          {isWide ? (
            <a
              href={KEYMAPS_REPOSITORY_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="qp-btn qp-btn-sm qp-btn-ghost no-underline"
            >
              <ExternalLink size={13} aria-hidden="true" />
              <span>{t("贡献键位 PR", "Contribute PR")}</span>
            </a>
          ) : (
            <div ref={moreMenuRef} className="relative inline-flex">
              <QuietButton
                size="sm"
                variant="ghost"
                aria-haspopup="menu"
                aria-expanded={moreOpen}
                icon={<MoreHorizontal size={14} aria-hidden="true" />}
                onClick={() => setMoreOpen((prev) => !prev)}
              >
                {t("更多", "More")}
              </QuietButton>
              {moreOpen ? (
                <div
                  role="menu"
                  aria-label={t("更多操作", "More actions")}
                  className="qp-menu qp-menu-popover top-full right-0 mt-1 w-max min-w-[150px]"
                >
                  <a
                    role="menuitem"
                    href={KEYMAPS_REPOSITORY_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="qp-menu-item no-underline"
                    onClick={() => setMoreOpen(false)}
                  >
                    <span className="qp-menu-item-icon" aria-hidden="true">
                      <ExternalLink size={13} />
                    </span>
                    <span className="min-w-0 truncate">
                      {t("贡献键位 PR", "Contribute PR")}
                    </span>
                  </a>
                </div>
              ) : null}
            </div>
          )}
        </div>
      </header>

      {/* 离线旧缓存提示 */}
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

      {/* 主体：两栏或「列表页 → 详情页」 */}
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
      ) : isWide ? (
        <div className="flex min-h-0 flex-1 gap-2 overflow-hidden">
          <aside
            className="qp-panel flex min-h-0 w-[300px] shrink-0 flex-col gap-2 overflow-hidden p-2.5"
            aria-label={t("快捷键包列表", "Store keymap catalog")}
          >
            {catalogControls}
            {catalogList}
          </aside>

          <section
            className="qp-panel flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
            aria-label={t("键位预览", "Keymap preview")}
          >
            {previewContent}
          </section>
        </div>
      ) : detailOpen ? (
        <section
          className="qp-panel flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
          aria-label={t("键位预览", "Keymap preview")}
        >
          <div className="shrink-0 border-b border-[var(--qp-border-subtle)] px-2 py-1.5">
            <QuietButton
              size="sm"
              variant="ghost"
              icon={<ArrowLeft size={14} aria-hidden="true" />}
              onClick={() => setDetailOpen(false)}
            >
              {t("返回列表", "Back to list")}
            </QuietButton>
          </div>
          {previewContent}
        </section>
      ) : (
        <section
          className="qp-panel flex min-h-0 min-w-0 flex-1 flex-col gap-2 overflow-hidden p-2.5"
          aria-label={t("快捷键包列表", "Store keymap catalog")}
        >
          {catalogControls}
          {catalogList}
        </section>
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
