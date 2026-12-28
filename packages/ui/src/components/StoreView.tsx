import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  Columns2,
  Download,
  ExternalLink,
  Info,
  LayoutGrid,
  List as ListIcon,
  MoreHorizontal,
  RefreshCw,
  Search,
  ShieldCheck,
  Store,
  X,
} from "lucide-react";
import {
  buildImportedAppSet,
  collectSortedLayers,
  countStoreCategories,
  createStoreClient,
  filterAndSortStoreEntries,
  formatLayerLabel,
  formatLayoutName,
  formatStorePlatformsShort,
  getBindingsForLayer,
  getLayerKey,
  getStoreEntryRepresentativeShortcuts,
  groupStoreEntriesByCategory,
  isStoreEntryImported,
  KEYMAPS_REPOSITORY_URL,
  listLayouts,
  pickFeaturedStoreEntries,
  resolveStoreKeymapForPlatform,
  STORE_CATEGORIES,
  type KeyboardLayout,
  type Keymap,
  type Modifier,
  type StoreBasePlatform,
  type StoreCategory,
  type StoreClient,
  type StoreImportFilter,
  type StoreIndex,
  type StoreIndexEntry,
  type StoreIndexFetchResult,
  type StoreKeymapFetchResult,
  type StorePresetType,
} from "@mamekeynote/core";
import {
  QuietBadge,
  QuietButton,
  QuietSegmented,
  QuietSelect,
  QuietTooltip,
} from "../shared/index.js";
import { pickText, useLocale } from "../i18n/index.js";
import type { DeviceSettings } from "../utils/deviceSettings.js";
import { StackedKeymapView } from "./StackedKeymapView.js";
import {
  loadStoreAppIconStyle,
  nextStoreAppIconStyle,
  saveStoreAppIconStyle,
  StoreAppIcon,
  type StoreAppIconStyle,
} from "./StoreAppIcon.js";
import {
  StoreImportModal,
  type StoreImportConfirmPayload,
} from "./StoreImportModal.js";

/**
 * 商店内容区自身宽度达到该值时，分栏视图展示「左列表 + 右预览」，卡片视图展示单行横滚分类标签；
 * 更窄时自动切为单栏「列表/卡片 → 详情页」与单选分类下拉。
 */
const WIDE_LAYOUT_MIN_WIDTH = 880;
const STORE_VIEW_MODE_STORAGE_KEY = "mamekeynote.store.view-mode.v1";

export type StoreViewMode = "split" | "cards" | "list";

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

function loadStoredViewMode(): StoreViewMode {
  if (typeof localStorage === "undefined") return "split";
  try {
    const raw = localStorage.getItem(STORE_VIEW_MODE_STORAGE_KEY);
    if (raw === "split" || raw === "cards" || raw === "list") return raw;
  } catch {
    // ignore storage errors
  }
  return "split";
}

function saveStoredViewMode(mode: StoreViewMode): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(STORE_VIEW_MODE_STORAGE_KEY, mode);
  } catch {
    // ignore storage errors
  }
}

/* ------------------------------------------------------------------ *
 * 键盘可达的单选分类下拉（选中后切换为带 × 的小标签）
 * ------------------------------------------------------------------ */
interface StoreCategoryDropdownProps {
  readonly value: StoreCategory | "all";
  readonly categories: readonly (StoreCategory | "all")[];
  readonly counts: Readonly<Record<StoreCategory | "all", number>>;
  readonly locale: "zh" | "en";
  readonly fullWidth?: boolean;
  readonly onChange: (next: StoreCategory | "all") => void;
}

function StoreCategoryDropdown({
  value,
  categories,
  counts,
  locale,
  fullWidth = false,
  onChange,
}: StoreCategoryDropdownProps) {
  const t = (zh: string, en: string) => pickText(locale, zh, en);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  const selectedIndex = Math.max(0, categories.indexOf(value));

  useEffect(() => {
    if (!open) return;
    setActiveIndex(selectedIndex);
    const onPointerDown = (event: PointerEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, selectedIndex]);

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (!open) {
        setOpen(true);
        setActiveIndex(selectedIndex);
      } else {
        setActiveIndex((prev) => (prev + 1) % categories.length);
      }
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) {
        setOpen(true);
        setActiveIndex(selectedIndex);
      } else {
        setActiveIndex(
          (prev) => (prev - 1 + categories.length) % categories.length,
        );
      }
    } else if (event.key === "Home" && open) {
      event.preventDefault();
      setActiveIndex(0);
    } else if (event.key === "End" && open) {
      event.preventDefault();
      setActiveIndex(categories.length - 1);
    } else if (event.key === "Enter" || event.key === " ") {
      if (open) {
        event.preventDefault();
        const picked = categories[activeIndex];
        if (picked) onChange(picked);
        setOpen(false);
      }
    } else if (event.key === "Escape" && open) {
      event.preventDefault();
      setOpen(false);
    }
  };

  const labelFor = (cat: StoreCategory | "all") =>
    locale === "en" ? CATEGORY_LABELS[cat].en : CATEGORY_LABELS[cat].zh;

  return (
    <div
      ref={containerRef}
      className={`relative inline-flex ${fullWidth ? "w-full min-w-0" : "shrink-0"}`}
    >
      {value === "all" ? (
        <button
          ref={triggerRef}
          type="button"
          role="combobox"
          aria-label={t("软件分类筛选", "Category filter")}
          aria-haspopup="listbox"
          aria-expanded={open}
          onClick={() => setOpen((prev) => !prev)}
          onKeyDown={handleKeyDown}
          className={`qp-store-cat-trigger ${fullWidth ? "w-full max-w-none justify-between" : ""}`}
        >
          <span className="truncate">
            {t("分类：全部", "Category: All")}
          </span>
          <ChevronDown size={13} aria-hidden="true" className="shrink-0 opacity-75" />
        </button>
      ) : (
        <div
          className={`qp-store-cat-active-chip ${fullWidth ? "w-full max-w-none justify-between" : ""}`}
        >
          <button
            ref={triggerRef}
            type="button"
            role="combobox"
            aria-label={t("软件分类筛选", "Category filter")}
            aria-haspopup="listbox"
            aria-expanded={open}
            onClick={() => setOpen((prev) => !prev)}
            onKeyDown={handleKeyDown}
            className="qp-store-cat-chip-btn"
          >
            <span className="truncate">
              {labelFor(value)} ({counts[value] ?? 0})
            </span>
          </button>
          <button
            type="button"
            aria-label={t("清除分类筛选", "Clear category filter")}
            onClick={() => {
              onChange("all");
              setOpen(false);
            }}
            className="qp-store-cat-chip-clear"
          >
            <X size={12} aria-hidden="true" />
          </button>
        </div>
      )}

      {open ? (
        <div
          role="listbox"
          aria-label={t("软件分类列表", "Categories")}
          className="qp-menu qp-menu-popover top-full left-0 mt-1 min-w-[172px]"
        >
          {categories.map((cat, idx) => {
            const isSelected = value === cat;
            const isActive = activeIndex === idx;
            return (
              <button
                key={cat}
                type="button"
                role="option"
                aria-selected={isSelected}
                onMouseEnter={() => setActiveIndex(idx)}
                onClick={() => {
                  onChange(cat);
                  setOpen(false);
                  triggerRef.current?.focus();
                }}
                className={`qp-menu-item justify-between ${
                  isActive ? "qp-menu-item-active" : ""
                }`}
              >
                <span className="flex min-w-0 items-center gap-1.5">
                  <span className="inline-flex w-3.5 shrink-0 justify-center">
                    {isSelected ? <Check size={12} aria-hidden="true" /> : null}
                  </span>
                  <span className="truncate">{labelFor(cat)}</span>
                </span>
                <span className="qp-caption shrink-0">{counts[cat] ?? 0}</span>
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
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
  /** 是否允许在线多源图标回退（仅桌面端/Web 开启，Obsidian 保持零外链） */
  readonly allowOnlineIconFallback?: boolean;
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
  allowOnlineIconFallback = false,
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

  const [viewMode, setViewMode] = useState<StoreViewMode>(() =>
    loadStoredViewMode(),
  );
  const handleChangeViewMode = useCallback((next: StoreViewMode) => {
    setViewMode(next);
    saveStoredViewMode(next);
    setDetailOpen(false);
  }, []);

  const [iconStyle, setIconStyle] = useState<StoreAppIconStyle>(() =>
    loadStoreAppIconStyle(),
  );
  const handleCycleIconStyle = useCallback(() => {
    setIconStyle((prev) => {
      const next = nextStoreAppIconStyle(prev);
      saveStoreAppIconStyle(next);
      return next;
    });
  }, []);
  const iconCycleTooltip = t(
    "点击切换图标样式",
    "Click to cycle icon style",
  );

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<
    StoreCategory | "all"
  >("all");
  const [importFilter, setImportFilter] = useState<StoreImportFilter>("all");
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

  /** 已加载/缓存的 Keymap 映射（供卡片和列表优先提取真实 3 条代表性快捷键） */
  const [loadedKeymapsById, setLoadedKeymapsById] = useState<
    Readonly<Record<string, Keymap>>
  >({});

  /** 预览区修饰层单层页签 & 展开全部层开关（默认关闭） */
  const [activePreviewLayerKey, setActivePreviewLayerKey] = useState<string>("");
  const [expandAllLayers, setExpandAllLayers] = useState(false);

  /* ------------------------------------------------------------------ *
   * 容器宽度监听（不看窗口宽度，按商店内容区自身宽度决定响应式行为）
   * ------------------------------------------------------------------ */
  const rootRef = useRef<HTMLDivElement | null>(null);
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

  const [detailOpen, setDetailOpen] = useState(false);
  const [detailExpanded, setDetailExpanded] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const moreMenuRef = useRef<HTMLDivElement | null>(null);
  const infoMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!moreOpen && !infoOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (
        moreOpen &&
        moreMenuRef.current &&
        !moreMenuRef.current.contains(target)
      ) {
        setMoreOpen(false);
      }
      if (
        infoOpen &&
        infoMenuRef.current &&
        !infoMenuRef.current.contains(target)
      ) {
        setInfoOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMoreOpen(false);
        setInfoOpen(false);
      }
    };
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [moreOpen, infoOpen]);

  /* ------------------------------------------------------------------ *
   * 卡片视图宽屏下的单行横向滚动分类标签 + 两端淡出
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

  const allEntries = useMemo(
    () => indexData?.keymaps ?? [],
    [indexData],
  );
  const importedAppSet = useMemo(
    () => buildImportedAppSet(existingApps),
    [existingApps],
  );

  const availableCategories = useMemo(() => {
    const present = new Set<StoreCategory>();
    for (const item of allEntries) {
      present.add(item.category);
    }
    return STORE_CATEGORIES.filter((cat) => present.has(cat));
  }, [allEntries]);

  const categoryKeys = useMemo(
    () => ["all", ...availableCategories] as const,
    [availableCategories],
  );

  const categoryCounts = useMemo(
    () =>
      countStoreCategories(
        allEntries,
        {
          query: searchQuery,
          importStatus: importFilter,
        },
        existingApps,
      ),
    [allEntries, existingApps, importFilter, searchQuery],
  );

  const filteredEntries = useMemo(
    () =>
      filterAndSortStoreEntries(
        allEntries,
        {
          query: searchQuery,
          category: selectedCategory,
          importStatus: importFilter,
        },
        existingApps,
      ),
    [allEntries, existingApps, importFilter, searchQuery, selectedCategory],
  );

  const isGroupedCardsView =
    viewMode === "cards" &&
    selectedCategory === "all" &&
    searchQuery.trim().length === 0 &&
    importFilter === "all";

  const featuredEntries = useMemo(
    () =>
      isGroupedCardsView
        ? pickFeaturedStoreEntries(filteredEntries, existingApps, 4)
        : [],
    [existingApps, filteredEntries, isGroupedCardsView],
  );

  const groupedCategories = useMemo(
    () =>
      isGroupedCardsView ? groupStoreEntriesByCategory(filteredEntries, 4) : [],
    [filteredEntries, isGroupedCardsView],
  );

  useEffect(() => {
    updateCatFade();
  }, [updateCatFade, categoryKeys, isWide, locale, viewMode]);

  const selectedEntry: StoreIndexEntry | null = useMemo(() => {
    if (!selectedId) return filteredEntries[0] ?? null;
    return (
      filteredEntries.find((item) => item.id === selectedId) ??
      allEntries.find((item) => item.id === selectedId) ??
      filteredEntries[0] ??
      null
    );
  }, [allEntries, filteredEntries, selectedId]);

  const handleSelectEntry = useCallback((id: string) => {
    setSelectedId(id);
    // 切换软件保持「详情」展开状态，不强行重置
    setDetailOpen(true);
    setActivePreviewLayerKey("");
  }, []);

  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    selectedCategory !== "all" ||
    importFilter !== "all";

  const handleClearFilters = useCallback(() => {
    setSearchQuery("");
    setSelectedCategory("all");
    setImportFilter("all");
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
        setLoadedKeymapsById((prev) => ({
          ...prev,
          [entry.id]: res.document.keymap,
        }));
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

  const shouldShowPreviewPane =
    (viewMode === "split" && isWide) || detailOpen;

  useEffect(() => {
    if (!selectedEntry || !shouldShowPreviewPane) {
      if (!selectedEntry) {
        setKeymapResult(null);
        setKeymapError(null);
      }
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
        setLoadedKeymapsById((prev) => ({
          ...prev,
          [selectedEntry.id]: res.document.keymap,
        }));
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
  }, [client, indexResult?.sourceId, selectedEntry, shouldShowPreviewPane]);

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

  const previewLayers = useMemo<readonly (readonly Modifier[])[]>(() => {
    if (!previewKeymap) return [];
    return collectSortedLayers(previewKeymap);
  }, [previewKeymap]);

  const activePreviewLayer: readonly Modifier[] | undefined = useMemo(() => {
    if (previewLayers.length === 0) return undefined;
    const found = previewLayers.find(
      (layer) => getLayerKey(layer) === activePreviewLayerKey,
    );
    return found ?? previewLayers[0];
  }, [activePreviewLayerKey, previewLayers]);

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

  const sourceBadgeText = indexResult
    ? isStaleActive
      ? t("离线旧缓存", "Stale Cache")
      : formatSourceLabel(indexResult.sourceId, client, locale)
    : "";

  const importFilterOptions = useMemo(
    () => [
      { value: "all", label: t("状态：全部", "Status: All") },
      { value: "imported", label: t("已导入", "Imported") },
      { value: "unimported", label: t("未导入", "Not Imported") },
    ],
    [locale],
  );

  const getCachedKeymapForEntry = useCallback(
    (entry: StoreIndexEntry): Keymap | null => {
      const mem = loadedKeymapsById[entry.id];
      if (mem) return mem;
      const disk = client.readCachedKeymap(entry.id);
      return disk?.document.keymap ?? null;
    },
    [client, loadedKeymapsById],
  );

  const emptyStateNode = (
    <div
      className="qp-store-empty flex flex-1 flex-col items-center justify-center gap-2.5 p-8 text-center"
      data-testid="store-empty-state"
    >
      <p className="qp-body m-0">
        {t("没有匹配的快捷键包", "No matching keymaps")}
      </p>
      <p className="qp-caption m-0">
        {t(
          "试试更换关键词，或清除当前分类与状态筛选",
          "Try another keyword or clear active filters",
        )}
      </p>
      {hasActiveFilters ? (
        <QuietButton
          size="sm"
          variant="secondary"
          onClick={handleClearFilters}
        >
          {t("清除筛选", "Clear filters")}
        </QuietButton>
      ) : null}
    </div>
  );

  /* ------------------------------------------------------------------ *
   * 卡片单元（整卡可点击、键盘可聚焦、无右下角预览按钮）
   * ------------------------------------------------------------------ */
  const renderGridCard = (entry: StoreIndexEntry, showCategoryHint: boolean) => {
    const imported = isStoreEntryImported(entry, importedAppSet);
    const displayName = locale === "en" ? entry.nameEn : entry.name;
    const catLabel =
      locale === "en"
        ? CATEGORY_LABELS[entry.category].en
        : CATEGORY_LABELS[entry.category].zh;
    const platformsText = formatStorePlatformsShort(entry.platforms);
    const chips = getStoreEntryRepresentativeShortcuts(
      entry,
      getCachedKeymapForEntry(entry),
      locale,
      3,
    );
    const hoverTags =
      locale === "en" && entry.tagsEn && entry.tagsEn.length > 0
        ? entry.tagsEn
        : entry.tags;
    const cardTitleTooltip =
      hoverTags.length > 0
        ? `${displayName}\n${hoverTags.map((tag) => `#${tag}`).join(" ")}`
        : displayName;

    return (
      <button
        key={entry.id}
        type="button"
        title={cardTitleTooltip}
        onClick={() => handleSelectEntry(entry.id)}
        className="qp-store-grid-card"
        data-testid={`store-card-${entry.id}`}
      >
        <div className="flex min-w-0 items-start gap-2.5">
          <StoreAppIcon
            id={entry.id}
            name={displayName}
            category={entry.category}
            homepage={entry.homepage}
            allowOnlineFallback={allowOnlineIconFallback}
            size="md"
            iconStyle={iconStyle}
            onCycleStyle={handleCycleIconStyle}
            cycleTooltip={iconCycleTooltip}
          />
          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 items-center justify-between gap-1.5">
              <span className="qp-body min-w-0 truncate font-semibold">
                {displayName}
              </span>
              <div className="flex shrink-0 items-center gap-1">
                {imported ? (
                  <QuietBadge tone="ready" className="shrink-0">
                    {t("已导入", "Imported")}
                  </QuietBadge>
                ) : null}
                <QuietBadge tone="neutral" className="shrink-0">
                  {entry.entryCount}
                </QuietBadge>
              </div>
            </div>
            <div className="qp-caption mt-0.5 min-w-0 truncate">
              {showCategoryHint ? `${catLabel} · ` : ""}v{entry.appVersion} ·{" "}
              {platformsText}
            </div>
          </div>
        </div>

        {chips.length > 0 ? (
          <div className="qp-store-shortcut-chips">
            {chips.map((chip, idx) => (
              <span
                key={`${entry.id}-chip-${idx}`}
                className="qp-store-shortcut-chip"
              >
                {chip.keys ? <kbd>{chip.keys}</kbd> : null}
                <span className="truncate">{chip.label}</span>
              </span>
            ))}
          </div>
        ) : null}
      </button>
    );
  };

  /* ------------------------------------------------------------------ *
   * 列表视图行（图标 + 名称 + 平台 + 3 个代表快捷键 + 条数）
   * ------------------------------------------------------------------ */
  const renderListRow = (entry: StoreIndexEntry) => {
    const imported = isStoreEntryImported(entry, importedAppSet);
    const displayName = locale === "en" ? entry.nameEn : entry.name;
    const platformsText = formatStorePlatformsShort(entry.platforms);
    const chips = getStoreEntryRepresentativeShortcuts(
      entry,
      getCachedKeymapForEntry(entry),
      locale,
      3,
    );

    return (
      <button
        key={entry.id}
        type="button"
        title={displayName}
        onClick={() => handleSelectEntry(entry.id)}
        className="qp-store-list-row"
        data-testid={`store-list-row-${entry.id}`}
      >
        <StoreAppIcon
          id={entry.id}
          name={displayName}
          category={entry.category}
          homepage={entry.homepage}
          allowOnlineFallback={allowOnlineIconFallback}
          size="sm"
          iconStyle={iconStyle}
          onCycleStyle={handleCycleIconStyle}
          cycleTooltip={iconCycleTooltip}
        />
        <div className="flex min-w-0 flex-1 items-center gap-1.5">
          <span className="qp-body min-w-0 truncate font-medium">
            {displayName}
          </span>
          {imported ? (
            <QuietBadge tone="ready" className="shrink-0">
              {t("已导入", "Imported")}
            </QuietBadge>
          ) : null}
        </div>
        <span className="qp-caption hidden shrink-0 sm:inline">
          {platformsText}
        </span>
        <div className="qp-store-list-chips hidden md:flex">
          {chips.map((chip, idx) => (
            <span
              key={`${entry.id}-lchip-${idx}`}
              className="qp-store-shortcut-chip"
            >
              {chip.keys ? <kbd>{chip.keys}</kbd> : null}
              <span className="truncate">{chip.label}</span>
            </span>
          ))}
        </div>
        <QuietBadge tone="neutral" className="shrink-0">
          {entry.entryCount}
        </QuietBadge>
      </button>
    );
  };

  /* ------------------------------------------------------------------ *
   * 筛选条（分栏/列表单行下拉；卡片宽屏横滚标签、窄屏自动用同款下拉）
   * ------------------------------------------------------------------ */
  const renderSearchBox = (compact: boolean) => (
    <div className="relative min-w-0 flex-1">
      <Search
        size={14}
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 opacity-60"
      />
      <input
        type="text"
        aria-label={t("搜索软件、别名、分类或标签", "Search apps, aliases, categories, or tags")}
        className="qp-input qp-input-with-icon qp-store-search-input w-full pr-7"
        value={searchQuery}
        onChange={(e) => setSearchQuery(e.target.value)}
        placeholder={
          compact
            ? t("搜索软件或别名...", "Search apps...")
            : t(
                "搜索软件、别名、分类或标签...",
                "Search apps, aliases, categories, or tags...",
              )
        }
      />
      {searchQuery ? (
        <button
          type="button"
          aria-label={t("清空搜索", "Clear search")}
          onClick={() => setSearchQuery("")}
          className="qp-store-search-clear"
        >
          <X size={12} aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );

  const splitCatalogControls = (
    <div className="flex flex-col gap-1.5">
      {renderSearchBox(true)}
      <div className="grid min-w-0 grid-cols-2 gap-1.5">
        <StoreCategoryDropdown
          value={selectedCategory}
          categories={categoryKeys}
          counts={categoryCounts}
          locale={locale}
          fullWidth
          onChange={setSelectedCategory}
        />
        <QuietSelect
          className="qp-store-filter-select w-full min-w-0"
          ariaLabel={t("按导入状态筛选", "Filter by import status")}
          value={importFilter}
          options={importFilterOptions}
          onChange={(next) => setImportFilter(next as StoreImportFilter)}
        />
      </div>
    </div>
  );

  const fullWidthFilterBar = (
    <div className="flex shrink-0 flex-col gap-2">
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        {renderSearchBox(false)}
        {viewMode === "list" || !isWide ? (
          <StoreCategoryDropdown
            value={selectedCategory}
            categories={categoryKeys}
            counts={categoryCounts}
            locale={locale}
            onChange={setSelectedCategory}
          />
        ) : null}
        <QuietSelect
          className="qp-store-filter-select w-[132px] shrink-0"
          ariaLabel={t("按导入状态筛选", "Filter by import status")}
          value={importFilter}
          options={importFilterOptions}
          onChange={(next) => setImportFilter(next as StoreImportFilter)}
        />
      </div>

      {viewMode === "cards" && isWide ? (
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
                  <span>{locale === "en" ? label.en : label.zh}</span>
                  <span className="ml-1 text-[11px] opacity-75">
                    {categoryCounts[cat] ?? 0}
                  </span>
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
      ) : null}
    </div>
  );

  /* ------------------------------------------------------------------ *
   * 分栏左栏列表
   * ------------------------------------------------------------------ */
  const splitCatalogList = (
    <div className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto">
      {indexLoading && !indexData ? (
        <div
          className="flex flex-col gap-1.5 p-1"
          data-testid="store-catalog-skeleton"
          aria-label={t("正在加载商店索引...", "Loading store index...")}
        >
          {[0, 1, 2, 3, 4, 5].map((n) => (
            <div key={n} className="qp-skeleton h-12 w-full rounded" />
          ))}
        </div>
      ) : filteredEntries.length === 0 ? (
        emptyStateNode
      ) : (
        filteredEntries.map((entry) => {
          const isSelected = selectedEntry?.id === entry.id;
          const imported = isStoreEntryImported(entry, importedAppSet);
          const displayName = locale === "en" ? entry.nameEn : entry.name;
          const platformsText = formatStorePlatformsShort(entry.platforms);
          return (
            <button
              key={entry.id}
              type="button"
              title={displayName}
              aria-pressed={isSelected}
              onClick={() => handleSelectEntry(entry.id)}
              className={`qp-store-card ${
                isSelected ? "qp-store-card-active" : ""
              }`}
            >
              <div className="flex min-w-0 items-center gap-2">
                <StoreAppIcon
                  id={entry.id}
                  name={displayName}
                  category={entry.category}
                  homepage={entry.homepage}
                  allowOnlineFallback={allowOnlineIconFallback}
                  size="sm"
                  iconStyle={iconStyle}
                  onCycleStyle={handleCycleIconStyle}
                  cycleTooltip={iconCycleTooltip}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex min-w-0 items-center justify-between gap-1.5">
                    <span className="qp-body min-w-0 truncate font-semibold">
                      {displayName}
                    </span>
                    <div className="flex shrink-0 items-center gap-1">
                      {imported ? (
                        <QuietBadge tone="ready" className="shrink-0">
                          {t("已导入", "Imported")}
                        </QuietBadge>
                      ) : null}
                      <QuietBadge tone="neutral" className="shrink-0">
                        {entry.entryCount}
                      </QuietBadge>
                    </div>
                  </div>
                  <div className="qp-caption mt-0.5 min-w-0 truncate">
                    v{entry.appVersion} · {platformsText}
                  </div>
                </div>
              </div>
            </button>
          );
        })
      )}
    </div>
  );

  /* ------------------------------------------------------------------ *
   * 预览区（固定两行头部 + 修饰层页签 + 自适应零横滚键盘）
   * ------------------------------------------------------------------ */
  const sourceNoteText =
    locale === "en" && keymapResult?.document.meta.sourceNoteEn
      ? keymapResult.document.meta.sourceNoteEn
      : (keymapResult?.document.meta.sourceNote ?? "");

  const previewTags =
    keymapResult &&
    locale === "en" &&
    keymapResult.document.meta.tagsEn &&
    keymapResult.document.meta.tagsEn.length > 0
      ? keymapResult.document.meta.tagsEn
      : (keymapResult?.document.meta.tags ?? []);

  const previewContent = keymapLoading ? (
    <div
      className="flex flex-1 flex-col gap-3 p-4"
      data-testid="store-preview-skeleton"
      aria-label={t(
        "正在下载并执行 SHA-256 校验...",
        "Downloading and verifying SHA-256 checksum...",
      )}
    >
      <div className="qp-skeleton h-8 w-56 rounded" />
      <div className="qp-skeleton h-5 w-80 rounded" />
      <div className="qp-skeleton h-48 w-full rounded" />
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
      {/* 固定两行吸顶头部 */}
      <div className="qp-store-preview-header relative z-20 shrink-0 border-b border-[var(--qp-border-subtle)] px-3 py-2.5">
        {/* 第一行：40px 图标 + 标题 + 徽章 + 导入按钮 */}
        <div className="flex min-w-0 items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <StoreAppIcon
              id={keymapResult.document.meta.id}
              name={
                locale === "en"
                  ? keymapResult.document.meta.nameEn
                  : keymapResult.document.meta.name
              }
              category={keymapResult.document.meta.category}
              homepage={keymapResult.document.meta.homepage}
              allowOnlineFallback={allowOnlineIconFallback}
              size="lg"
              iconStyle={iconStyle}
              onCycleStyle={handleCycleIconStyle}
              cycleTooltip={iconCycleTooltip}
            />
            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
              <h2 className="qp-section-title m-0 truncate">
                {locale === "en"
                  ? keymapResult.document.meta.nameEn
                  : keymapResult.document.meta.name}
              </h2>
              <QuietBadge tone="ready" className="shrink-0">
                {locale === "en"
                  ? PRESET_LABELS[keymapResult.document.meta.presetType].en
                  : PRESET_LABELS[keymapResult.document.meta.presetType].zh}
              </QuietBadge>
              <QuietBadge tone="neutral" className="shrink-0">
                <ShieldCheck size={11} aria-hidden="true" />
                <span>SHA-256</span>
              </QuietBadge>
              {keymapResult.indexRefreshed ? (
                <QuietBadge tone="ready" className="shrink-0">
                  <CheckCircle2 size={11} aria-hidden="true" />
                  <span>{t("已同步最新版本", "Synced latest")}</span>
                </QuietBadge>
              ) : null}
            </div>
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

        {/* 第二行：配列选择 + 键位视图（有 mac 映射时） + 简短说明 + 详情展开；禁用横向滚动容器以免裁切下拉菜单 */}
        <div className="qp-store-preview-row2 mt-2 flex min-w-0 flex-wrap items-center gap-2">
          {layoutOptions.length > 1 ? (
            <div className="flex shrink-0 items-center gap-1.5">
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
            <div className="flex shrink-0 items-center gap-1.5">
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

          <span
            className="qp-caption min-w-0 flex-1 truncate"
            title={sourceNoteText}
          >
            {sourceNoteText}
          </span>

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

        {/* 详情展开区：作者、标签、协议、数据源、完整说明 */}
        {detailExpanded ? (
          <div className="qp-store-meta">
            <p className="qp-caption m-0 whitespace-pre-wrap">
              {sourceNoteText}
            </p>
            {previewTags.length > 0 ? (
              <div className="mt-1.5 flex flex-wrap gap-1">
                {previewTags.map((tag) => (
                  <QuietBadge key={tag} tone="neutral">
                    #{tag}
                  </QuietBadge>
                ))}
              </div>
            ) : null}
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

      {/* 修饰层顶部页签 + 展开全部层开关 */}
      {previewLayers.length > 0 ? (
        <div className="qp-store-layer-bar shrink-0 border-b border-[var(--qp-border-subtle)] px-3 py-1.5">
          <div
            role="tablist"
            aria-label={t("修饰键层切换", "Modifier layers")}
            className="qp-store-layer-tabs"
          >
            {previewLayers.map((layer) => {
              const key = getLayerKey(layer);
              const label = formatLayerLabel(layer, locale);
              const count = getBindingsForLayer(previewKeymap, layer).length;
              const isActive =
                !expandAllLayers &&
                activePreviewLayer !== undefined &&
                getLayerKey(activePreviewLayer) === key;
              return (
                <button
                  key={key || "__default__"}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => {
                    setExpandAllLayers(false);
                    setActivePreviewLayerKey(key);
                  }}
                  className={`qp-store-layer-tab ${
                    isActive ? "qp-store-layer-tab-active" : ""
                  }`}
                >
                  <span>{label}</span>
                  <span className="qp-store-layer-tab-count">{count}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={expandAllLayers}
            onClick={() => setExpandAllLayers((prev) => !prev)}
            className={`qp-store-expand-toggle ${
              expandAllLayers ? "qp-store-expand-toggle-on" : ""
            }`}
          >
            <span>{t("展开全部层", "Expand all layers")}</span>
          </button>
        </div>
      ) : null}

      {/* 可滚动的自适应零横滚键盘预览 */}
      <div className="qp-store-preview min-h-0 flex-1 overflow-y-auto px-3 py-2">
        <StackedKeymapView
          keymap={previewKeymap}
          customLayouts={customLayouts}
          mode="inline"
          locale={locale}
          filterLayer={expandAllLayers ? undefined : activePreviewLayer}
          fitContainerWidth
          hideRadarAndPractice
          fourCharMode={deviceSettings?.fourCharMode}
          defaultCompactMode={deviceSettings?.compactMode}
          sparseLayerCompact={deviceSettings?.sparseLayerCompact}
          sparseLayerThreshold={deviceSettings?.sparseLayerThreshold}
          compactList={deviceSettings?.compactList}
          listColumns={deviceSettings?.listColumns}
          listViewOptions={deviceSettings?.listViewOptions}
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

  /* ------------------------------------------------------------------ *
   * 卡片视图主体（全部时分组 + 顶部常用软件；筛选后平铺）
   * ------------------------------------------------------------------ */
  const cardsViewBody =
    indexLoading && !indexData ? (
      <div
        className="qp-store-card-grid"
        data-testid="store-cards-skeleton"
        aria-label={t("正在加载商店索引...", "Loading store index...")}
      >
        {[0, 1, 2, 3, 4, 5, 6, 7].map((n) => (
          <div key={n} className="qp-skeleton h-28 w-full rounded-lg" />
        ))}
      </div>
    ) : filteredEntries.length === 0 ? (
      emptyStateNode
    ) : isGroupedCardsView ? (
      <div className="flex flex-col gap-5 pb-2">
        {featuredEntries.length > 0 ? (
          <section aria-label={t("常用软件", "Popular Apps")}>
            <div className="mb-2 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2 className="qp-section-title m-0">
                  {t("常用软件", "Popular Apps")}
                </h2>
                <QuietBadge tone="neutral">
                  {t("各领域精选", "Featured")}
                </QuietBadge>
              </div>
            </div>
            <div className="qp-store-card-grid">
              {featuredEntries.map((entry) => renderGridCard(entry, true))}
            </div>
          </section>
        ) : null}

        {groupedCategories.map((group) => {
          const catLabel =
            locale === "en"
              ? CATEGORY_LABELS[group.category].en
              : CATEGORY_LABELS[group.category].zh;
          return (
            <section key={group.category} aria-label={catLabel}>
              <div className="mb-2 flex items-center justify-between gap-2">
                <h2 className="qp-section-title m-0">{catLabel}</h2>
                <button
                  type="button"
                  onClick={() => setSelectedCategory(group.category)}
                  className="qp-store-group-more"
                >
                  <span>
                    {t(
                      `查看全部 ${group.totalCount} 款`,
                      `View all ${group.totalCount}`,
                    )}
                  </span>
                  <ArrowRight size={13} aria-hidden="true" />
                </button>
              </div>
              <div className="qp-store-card-grid">
                {group.entries.map((entry) => renderGridCard(entry, false))}
              </div>
            </section>
          );
        })}
      </div>
    ) : (
      <div className="qp-store-card-grid pb-2">
        {filteredEntries.map((entry) =>
          renderGridCard(entry, selectedCategory === "all"),
        )}
      </div>
    );

  /* ------------------------------------------------------------------ *
   * 列表视图主体
   * ------------------------------------------------------------------ */
  const listViewBody =
    indexLoading && !indexData ? (
      <div
        className="flex flex-col gap-1.5"
        data-testid="store-list-skeleton"
        aria-label={t("正在加载商店索引...", "Loading store index...")}
      >
        {[0, 1, 2, 3, 4, 5, 6].map((n) => (
          <div key={n} className="qp-skeleton h-11 w-full rounded" />
        ))}
      </div>
    ) : filteredEntries.length === 0 ? (
      emptyStateNode
    ) : (
      <div className="flex flex-col gap-1.5 pb-2">
        {filteredEntries.map((entry) => renderListRow(entry))}
      </div>
    );

  const countBadgeText = indexData
    ? t(
        `${filteredEntries.length} / ${allEntries.length} 款`,
        `${filteredEntries.length} / ${allEntries.length}`,
      )
    : "";

  return (
    <div
      ref={rootRef}
      className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden"
      data-testid="store-view"
    >
      {/* 精简页头：标题 + 当前结果/总数 + i 提示 + 正方形 SVG 视图切换 + 刷新 + 更多 */}
      <header className="qp-panel flex shrink-0 items-center justify-between gap-2 px-3 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <Store size={16} aria-hidden="true" className="shrink-0" />
          <h1 className="qp-page-title m-0 truncate">
            {t("快捷键商店", "Shortcut Store")}
          </h1>
          {countBadgeText ? (
            <QuietBadge
              tone="neutral"
              className="shrink-0"
              data-testid="store-count-badge"
            >
              {countBadgeText}
            </QuietBadge>
          ) : null}

          <div ref={infoMenuRef} className="relative inline-flex shrink-0">
            <QuietTooltip
              label={t("许可协议与数据源信息", "License & data source info")}
            >
              <button
                type="button"
                aria-label={t("许可协议与数据源信息", "License & data source info")}
                aria-expanded={infoOpen}
                onClick={() => setInfoOpen((prev) => !prev)}
                className="qp-store-info-btn"
              >
                <Info size={14} aria-hidden="true" />
              </button>
            </QuietTooltip>
            {infoOpen ? (
              <div
                role="dialog"
                aria-label={t("商店信息", "Store info")}
                className="qp-menu qp-menu-popover top-full left-0 mt-1 w-[240px] p-2.5"
              >
                <div className="qp-caption flex flex-col gap-1">
                  <div>
                    <strong className="text-[var(--qp-text-primary)]">
                      {t("数据协议：", "License: ")}
                    </strong>
                    CC BY 4.0
                  </div>
                  {sourceBadgeText ? (
                    <div>
                      <strong className="text-[var(--qp-text-primary)]">
                        {t("当前数据源：", "Source: ")}
                      </strong>
                      {sourceBadgeText}
                    </div>
                  ) : null}
                  <div>
                    {t(
                      "所有键位包均经过 SHA-256 完整性校验，不上传本地数据。",
                      "All packages are SHA-256 verified. No local data is uploaded.",
                    )}
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {/* 正方形 SVG 视图切换按钮组 */}
          <div
            className="qp-store-view-switch"
            role="group"
            aria-label={t("切换商店视图", "Switch store view")}
          >
            <QuietTooltip label={t("分栏视图", "Split view")}>
              <button
                type="button"
                aria-label={t("分栏视图", "Split view")}
                aria-pressed={viewMode === "split"}
                onClick={() => handleChangeViewMode("split")}
                className={`qp-store-view-btn ${
                  viewMode === "split" ? "qp-store-view-btn-active" : ""
                }`}
              >
                <Columns2 size={14} aria-hidden="true" />
              </button>
            </QuietTooltip>
            <QuietTooltip label={t("卡片视图", "Card view")}>
              <button
                type="button"
                aria-label={t("卡片视图", "Card view")}
                aria-pressed={viewMode === "cards"}
                onClick={() => handleChangeViewMode("cards")}
                className={`qp-store-view-btn ${
                  viewMode === "cards" ? "qp-store-view-btn-active" : ""
                }`}
              >
                <LayoutGrid size={14} aria-hidden="true" />
              </button>
            </QuietTooltip>
            <QuietTooltip label={t("列表视图", "List view")}>
              <button
                type="button"
                aria-label={t("列表视图", "List view")}
                aria-pressed={viewMode === "list"}
                onClick={() => handleChangeViewMode("list")}
                className={`qp-store-view-btn ${
                  viewMode === "list" ? "qp-store-view-btn-active" : ""
                }`}
              >
                <ListIcon size={14} aria-hidden="true" />
              </button>
            </QuietTooltip>
          </div>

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
                className="qp-menu qp-menu-popover top-full right-0 mt-1 w-max min-w-[152px]"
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

      {/* 主体 */}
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
      ) : viewMode === "split" && isWide ? (
        <div className="flex min-h-0 flex-1 gap-2 overflow-hidden">
          <aside
            className="qp-panel flex min-h-0 w-[308px] shrink-0 flex-col gap-2 overflow-hidden p-2.5"
            aria-label={t("快捷键包列表", "Store keymap catalog")}
          >
            {splitCatalogControls}
            {splitCatalogList}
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
      ) : viewMode === "cards" ? (
        <section
          className="qp-panel flex min-h-0 min-w-0 flex-1 flex-col gap-2.5 overflow-hidden p-3"
          aria-label={t("快捷键包卡片目录", "Store keymap cards")}
        >
          {fullWidthFilterBar}
          <div className="min-h-0 flex-1 overflow-y-auto">{cardsViewBody}</div>
        </section>
      ) : viewMode === "list" ? (
        <section
          className="qp-panel flex min-h-0 min-w-0 flex-1 flex-col gap-2.5 overflow-hidden p-3"
          aria-label={t("快捷键包列表", "Store keymap list")}
        >
          {fullWidthFilterBar}
          <div className="min-h-0 flex-1 overflow-y-auto">{listViewBody}</div>
        </section>
      ) : (
        <section
          className="qp-panel flex min-h-0 min-w-0 flex-1 flex-col gap-2 overflow-hidden p-2.5"
          aria-label={t("快捷键包列表", "Store keymap catalog")}
        >
          {splitCatalogControls}
          {splitCatalogList}
        </section>
      )}

      {/* 极简页脚：CC BY 4.0 与数据源状态 */}
      <footer className="qp-store-footer shrink-0">
        <span className="qp-caption">CC BY 4.0</span>
        {sourceBadgeText ? (
          <span
            className={`qp-caption ${
              isStaleActive ? "text-[var(--qp-status-warning)]" : ""
            }`}
            data-testid="store-source-badge"
          >
            {sourceBadgeText}
          </span>
        ) : null}
      </footer>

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
