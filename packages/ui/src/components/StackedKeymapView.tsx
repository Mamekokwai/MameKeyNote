import { MouseActionIcon } from "../shared/index.js";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  ChevronDown,
  ChevronRight,
  Copy,
  Image as ImageIcon,
  List,
  Maximize2,
  Minimize2,
  Radio,
  Search,
  Settings,
  Target,
  X,
} from "lucide-react";
import {
  clampKeycapRadius,
  clampKeyGap,
  computeKeycapInnerWidthPx,
  clampListColumns,
  collectCustomModifiers,
  collectReachableLayoutLayers,
  collectSortedLayers,
  DEFAULT_KEYCAP_GRID_CONFIG,
  DEFAULT_LAYER_LIST_VIEW_OPTIONS,
  DEFAULT_LIST_COLUMNS,
  DEFAULT_SPARSE_LAYER_THRESHOLD,
  findBinding,
  findKeyDef,
  fitKeycapActionText,
  formatAccessPathLabel,
  formatKeycapActionLines,
  formatLayerLabel,
  formatLayerShortcut,
  formatLayerSwitchMode,
  formatLayerSwitchState,
  formatModifierLabel,
  formatMouseActionLabel,
  formatShortcut,
  getBindingsForLayer,
  getLayerKey,
  isKeyHeldAsModifier,
  isMouseActionCode,
  isValidHexColor,
  normalizeModifiers,
  organizeLayerBindings,
  projectLayoutForLayer,
  renderKeymapSvg,
  resolveBindingDisplayAction,
  resolveBindingFullAction,
  resolveBindingInLayout,
  resolveBindingNote,
  resolveCategoryLabel,
  resolveEffectiveGridBoxes,
  resolveKeyboardUnitPx,
  resolveKeycapActionLines,
  resolveKeymapLayout,
  resolveLayerDisplayPlan,
  resolveWidthRuleForKey,
  searchBindings,
  sortLayers,
  type Binding,
  type BoundKeyVisualStyle,
  type ExportSvgTheme,
  type GridHAlign,
  type GridVAlign,
  type KeycapGridConfig,
  type KeyboardLayout,
  type KeyboardScalePreset,
  type KeycapVisualStyle,
  type KeyDef,
  type Keymap,
  type LayerListViewOptions,
  type ListItemVisualStyle,
  type Modifier,
  type ResolvedLocale,
  type SearchMatch,
} from "@mamekeynote/core";
import { pickText, useLocale } from "../i18n/index.js";
import {
  allocateCategorySlots,
  getCategoryColorVars,
} from "../utils/categoryColor.js";
import {
  formatCssFontStack,
  resolveExportTheme,
  type DefaultEmbedView,
  type ExportImageScale,
  type ExportImageTheme,
  type FontSetting,
} from "../utils/deviceSettings.js";
import {
  blobToUint8Array,
  copyPngBlobToClipboard,
  getBrowserTextMeasurer,
  svgToPngBlob,
} from "../utils/imageExport.js";
import {
  extractPhysicalCombo,
  isEditableEventTarget,
} from "../utils/practiceEngine.js";
import { usePracticeSession } from "../hooks/usePracticeSession.js";
import { PracticeSessionBar } from "./PracticeSessionBar.js";
import {
  KeycapHoverTooltip,
  type KeycapHoverTooltipData,
} from "../shared/KeycapHoverTooltip.js";

type AlignValue = "flex-start" | "center" | "flex-end";

const H_ALIGN: Record<GridHAlign, AlignValue> = {
  left: "flex-start",
  center: "center",
  right: "flex-end",
};

const V_ALIGN: Record<GridVAlign, AlignValue> = {
  top: "flex-start",
  middle: "center",
  bottom: "flex-end",
};

export interface StackedKeyClickContext {
  readonly layer: readonly Modifier[];
  readonly keyDef: KeyDef;
  readonly binding: Binding | undefined;
  readonly anchorEl: HTMLButtonElement;
}

export interface StackedKeymapViewProps {
  readonly keymap: Keymap;
  readonly mode: "reference" | "inline";
  /** 可选过滤层：传入时仅显示该层，未传入时堆叠显示全部有绑定的层 */
  readonly filterLayer?: readonly Modifier[];
  /** 可选额外空层（“添加组合”功能使用） */
  readonly extraLayers?: readonly (readonly Modifier[])[];
  /** 可选点击按键回调（引用模式用于直接弹出编辑窗；内嵌模式留空显示简短提示） */
  readonly onKeyClick?: (ctx: StackedKeyClickContext) => void;
  /** 可选顶栏右侧附加操作区（如“添加组合”按钮） */
  readonly headerActions?: React.ReactNode;
  /** 隐藏内嵌顶部标题与工具栏（用于工作台「展开全部层」模式，避免与主界面重复） */
  readonly hideHeader?: boolean;
  /** 可选：首层标题行右侧对齐插槽（用于工作台「展开全部层」承接舞台工具条，避免多出一行空行） */
  readonly firstLayerRightSlot?: React.ReactNode;
  /** 工作台模式：即使某修饰层在非默认配列层尚无快捷键，仍显示全部已定义的非默认配列层入口 */
  readonly showAllLayoutLayers?: boolean;
  /** 外部受控搜索状态（用于工作台「展开全部层」复用顶部搜索的高亮与降淡效果） */
  readonly externalSearchActive?: boolean;
  readonly externalSearchMatches?: readonly SearchMatch[];
  /** 外部受控分类筛选（用于工作台「展开全部层」复用分类降淡效果且不加搜索强调边框） */
  readonly selectedCategories?: readonly string[];
  /** 默认视图模式（跟随设备设置） */
  readonly defaultView?: DefaultEmbedView;
  /** 默认紧凑模式（跟随设备设置） */
  readonly defaultCompactMode?: boolean;
  /** 少量快捷键时紧凑显示开关（默认 true） */
  readonly sparseLayerCompact?: boolean;
  /** 稀疏层判定阈值（1–12，默认 6） */
  readonly sparseLayerThreshold?: number;
  /** 紧凑列表：默认开启流式排布；关闭时按 listColumns 等宽列对齐 */
  readonly compactList?: boolean;
  /** 列对齐模式下的列数（1–6，默认 2） */
  readonly listColumns?: number;
  /** 列表分组与排序设置（同步设备设置，默认按分类 + 添加顺序正序） */
  readonly listViewOptions?: LayerListViewOptions;
  /** 默认导出倍率 */
  readonly defaultExportScale?: ExportImageScale;
  /** 默认导出背景 */
  readonly defaultExportTheme?: ExportImageTheme;
  /** 导出列表是否附带备注 */
  readonly showNotes?: boolean;
  /** 四字描述模式：键帽仅展示前 4 字（上2下2 / 上2下1 / 底部对齐） */
  readonly fourCharMode?: boolean;
  /** 搜索时键帽右上角跨层修饰键徽标是否简化为首字母（默认开启 true） */
  readonly compactModifierBadge?: boolean;
  /** 是否显示键帽副符号（如 ! @ #），默认隐藏。 */
  readonly showSubLabels?: boolean;
  readonly showTransparentBindings?: boolean;
  readonly showMouseIcons?: boolean;
  /** 可选显示语言（默认继承上下文，Obsidian 端随设备设置） */
  readonly locale?: ResolvedLocale;
  /** 可选默认最多展开层数（未传时默认全部展开，不影响插件默认行为） */
  readonly defaultMaxExpandedLayers?: number;
  /** 可选复制提示自动消失毫秒数（未传时常驻直至手动关闭） */
  readonly statusAutoHideMs?: number;
  /** 自定义配列映射（含内嵌自带 customLayout 与 layouts/ 目录加载结果） */
  readonly customLayouts?: Readonly<Record<string, KeyboardLayout>>;
  /** 自定义配列损坏错误信息映射 */
  readonly corruptedLayoutErrors?: Readonly<Record<string, string>>;
  /** 三处字体与字号设置（阶段 4） */
  readonly keyLabelFont?: FontSetting;
  readonly keyActionFont?: FontSetting;
  readonly listFont?: FontSetting;
  /** 个性化外观选项 */
  readonly omitModifierPrefix?: boolean;
  readonly keycapStyle?: KeycapVisualStyle;
  readonly boundKeyStyle?: BoundKeyVisualStyle;
  readonly keycapRadius?: number;
  readonly keyGap?: number;
  /** 固定 1u 基准像素尺寸预设（small: 44 / medium: 54 / large: 64） */
  readonly keyboardScale?: KeyboardScalePreset;
  /** 键帽 N×N 等分网格配置（未传时回退 DEFAULT_KEYCAP_GRID_CONFIG） */
  readonly keycapGrid?: KeycapGridConfig;
  readonly listItemStyle?: ListItemVisualStyle;
  readonly showCategoryDot?: boolean;
  /** 是否按默认 12 档分类色板着色键帽（默认 true，与桌面端工作台一致） */
  readonly showCategoryColors?: boolean;
  readonly showLayerCounts?: boolean;
  readonly hostThemeVariant?: ExportSvgTheme;
  /** 是否在工具栏隐藏「按键反查」与「练习」（仅 Obsidian 等易受宿主快捷键拦截的环境） */
  readonly hideRadarAndPractice?: boolean;
  /** 是否按容器宽度自动缩放键盘以避免横向滚动条（用于商店预览等受限容器） */
  readonly fitContainerWidth?: boolean;
  /** 右上角纯图标设置按钮回调（阶段 4） */
  readonly onOpenSettings?: () => void;
  /** 剪贴板写入 PNG 不可用时的降级保存回调（如 Obsidian 写入仓库文件） */
  readonly onSaveImageFallback?: (
    pngBytes: Uint8Array,
    suggestedFileName: string,
  ) => Promise<string | null>;
  /** 可选导出偏好变更回调（持久化到设备设置） */
  readonly onExportPrefsChange?: (prefs: {
    exportScale: ExportImageScale;
    exportTheme: ExportImageTheme;
  }) => void;
}

export function StackedKeymapView({
  keymap,
  mode,
  filterLayer,
  extraLayers = [],
  onKeyClick,
  headerActions,
  hideHeader = false,
  firstLayerRightSlot,
  showAllLayoutLayers = false,
  externalSearchActive,
  externalSearchMatches,
  selectedCategories,
  defaultView = "keyboard-and-list",
  defaultCompactMode = true,
  sparseLayerCompact = true,
  sparseLayerThreshold = DEFAULT_SPARSE_LAYER_THRESHOLD,
  compactList = true,
  listColumns = DEFAULT_LIST_COLUMNS,
  listViewOptions = DEFAULT_LAYER_LIST_VIEW_OPTIONS,
  defaultExportScale = 2,
  defaultExportTheme = "auto",
  showNotes = true,
  fourCharMode = true,
  compactModifierBadge = true,
  showSubLabels = false,
  showTransparentBindings = false,
  showMouseIcons = true,
  locale: localeProp,
  defaultMaxExpandedLayers,
  statusAutoHideMs,
  customLayouts,
  corruptedLayoutErrors,
  keyLabelFont,
  keyActionFont,
  listFont,
  omitModifierPrefix = true,
  keycapStyle = "flat",
  boundKeyStyle = "solid",
  keycapRadius,
  keyGap,
  keyboardScale,
  keycapGrid,
  listItemStyle = "card",
  showCategoryDot = true,
  showCategoryColors = true,
  showLayerCounts = true,
  hostThemeVariant,
  hideRadarAndPractice = false,
  fitContainerWidth = false,
  onOpenSettings,
  onSaveImageFallback,
  onExportPrefsChange,
}: StackedKeymapViewProps) {
  const contextLocale = useLocale();
  const locale = localeProp ?? contextLocale;
  const t = (zh: string, en: string) => pickText(locale, zh, en);

  const [compactMode, setCompactMode] = useState(defaultCompactMode);
  const [showList, setShowList] = useState(defaultView !== "keyboard-only");
  const categorySlotMap = useMemo(
    () =>
      allocateCategorySlots(
        keymap.bindings.map((b) => b.category),
        keymap.app,
      ),
    [keymap.app, keymap.bindings],
  );

  const [searchQuery, setSearchQuery] = useState("");
  const [collapsedLayers, setCollapsedLayers] = useState<Set<string>>(() => {
    if (
      defaultMaxExpandedLayers === undefined ||
      filterLayer !== undefined
    ) {
      return new Set();
    }
    const base = collectSortedLayers(keymap);
    const initial =
      extraLayers.length > 0 ? sortLayers([...base, ...extraLayers]) : base;
    const collapsed = new Set<string>();
    initial.forEach((layer, idx) => {
      if (idx >= defaultMaxExpandedLayers) {
        collapsed.add(getLayerKey(layer));
      }
    });
    return collapsed;
  });
  const [exportOpen, setExportOpen] = useState(false);
  const [exportScale, setExportScale] =
    useState<ExportImageScale>(defaultExportScale);
  const [exportTheme, setExportTheme] =
    useState<ExportImageTheme>(defaultExportTheme);
  const [exportBusy, setExportBusy] = useState(false);
  const [exportStatus, setExportStatus] = useState<string | null>(null);

  useEffect(() => {
    if (!exportStatus || !statusAutoHideMs || statusAutoHideMs <= 0) return;
    const timer = window.setTimeout(() => {
      setExportStatus(null);
    }, statusAutoHideMs);
    return () => window.clearTimeout(timer);
  }, [exportStatus, statusAutoHideMs]);
  const [highlighted, setHighlighted] = useState<{
    layerKey: string;
    code: string;
  } | null>(null);
  const [inspected, setInspected] = useState<{
    layer: Modifier[];
    keyDef: KeyDef;
    binding?: Binding;
  } | null>(null);
  const [radarActive, setRadarActive] = useState(false);
  const [radarHit, setRadarHit] = useState<{
    layerKey: string;
    code: string;
    shortcutText: string;
    action: string | null;
    category: string;
    note: string;
  } | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const heldCustomModsRef = useRef<Set<string>>(new Set());
  const spaceHeldRef = useRef(false);
  const panRef = useRef({
    active: false,
    startX: 0,
    startY: 0,
    scrollLeft: 0,
    scrollTop: 0,
  });
  const [hoverTip, setHoverTip] = useState<KeycapHoverTooltipData | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === "Space" && !isEditableEventTarget(e.target)) {
        spaceHeldRef.current = true;
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === "Space") spaceHeldRef.current = false;
    };
    const onBlur = () => {
      spaceHeldRef.current = false;
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
    };
  }, []);

  const unitPx = resolveKeyboardUnitPx(keyboardScale);
  const [fitContainerPx, setFitContainerPx] = useState(0);

  useEffect(() => {
    if (!fitContainerWidth) {
      setFitContainerPx(0);
      return;
    }
    const el = rootRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;

    // 防止外层 overflow-y: auto 滚动条出现/消失导致容器宽度在 [W-14, W] 之间来回乒乓振荡：
    // 1. 通过 rAF 合并同一帧内多次 ResizeObserver 回调；
    // 2. 若短时间内检测到小幅（<=24px）A -> B -> A 往复，则锁定在较窄且安全的一侧，
    //    直到出现 >24px 的真实窗口缩放再解锁。
    const OSCILLATION_MAX_DELTA_PX = 24;
    const OSCILLATION_WINDOW_MS = 500;
    let lastWidth = 0;
    let prevWidth = 0;
    let lastChangeAt = 0;
    let lockedWidth: number | null = null;
    let rafId: number | null = null;

    const commitWidth = (rawWidth: number) => {
      const next = Math.floor(rawWidth);
      if (next <= 0 || next === lastWidth) return;

      if (lockedWidth !== null) {
        if (Math.abs(next - lockedWidth) <= OSCILLATION_MAX_DELTA_PX) {
          return;
        }
        lockedWidth = null;
      }

      const now = typeof performance !== "undefined" ? performance.now() : Date.now();
      const delta = Math.abs(next - lastWidth);
      if (
        prevWidth > 0 &&
        next === prevWidth &&
        delta <= OSCILLATION_MAX_DELTA_PX &&
        now - lastChangeAt <= OSCILLATION_WINDOW_MS
      ) {
        const stableNarrow = Math.min(lastWidth, next);
        lockedWidth = stableNarrow;
        prevWidth = lastWidth;
        lastWidth = stableNarrow;
        lastChangeAt = now;
        setFitContainerPx(stableNarrow);
        return;
      }

      prevWidth = lastWidth;
      lastWidth = next;
      lastChangeAt = now;
      setFitContainerPx(next);
    };

    const scheduleMeasure = (width: number) => {
      if (typeof requestAnimationFrame !== "function") {
        commitWidth(width);
        return;
      }
      if (rafId !== null) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        rafId = null;
        commitWidth(width);
      });
    };

    commitWidth(el.clientWidth);
    const observer = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect.width;
      if (typeof width === "number" && width > 0) {
        scheduleMeasure(width);
      }
    });
    observer.observe(el);
    return () => {
      if (rafId !== null && typeof cancelAnimationFrame === "function") {
        cancelAnimationFrame(rafId);
      }
      observer.disconnect();
    };
  }, [fitContainerWidth]);

  const effectiveGrid = useMemo<KeycapGridConfig>(() => {
    if (keycapGrid) {
      return keycapGrid;
    }
    const base = DEFAULT_KEYCAP_GRID_CONFIG;
    const label = { ...base.elements.label };
    const action = { ...base.elements.action };
    if (keyLabelFont?.family) label.family = keyLabelFont.family;
    if (keyLabelFont?.sizePx) label.sizePx = keyLabelFont.sizePx;
    if (keyActionFont?.family) action.family = keyActionFont.family;
    if (keyActionFont?.sizePx) action.sizePx = keyActionFont.sizePx;
    return { ...base, elements: { ...base.elements, label, action } };
  }, [keycapGrid, keyLabelFont, keyActionFont]);

  const resolvedLayout = useMemo(
    () =>
      resolveKeymapLayout(keymap.layout, customLayouts, corruptedLayoutErrors),
    [corruptedLayoutErrors, customLayouts, keymap.layout],
  );
  const layout = resolvedLayout.layout;

  // 每个修饰键层卡片独立记录当前选中的配列层（默认 0 基础层）
  const [layoutLayerByModKey, setLayoutLayerByModKey] = useState<
    Record<string, number>
  >({});

  useEffect(() => {
    setLayoutLayerByModKey({});
  }, [layout.id, keymap.app]);

  const revealLayerByMods = useCallback((mods: readonly Modifier[]) => {
    const key = getLayerKey(mods);
    setCollapsedLayers((prev) => {
      if (!prev.has(key)) return prev;
      const next = new Set(prev);
      next.delete(key);
      return next;
    });
  }, []);

  const revealLayoutLayerForPractice = useCallback(
    (layerIndex: number) => {
      const activeModKey = filterLayer ? getLayerKey(filterLayer) : "";
      setLayoutLayerByModKey((prev) => {
        if (layerIndex <= 0) {
          return Object.keys(prev).length === 0 ? prev : {};
        }
        return { ...prev, [activeModKey]: layerIndex };
      });
    },
    [filterLayer],
  );

  const practice = usePracticeSession({
    keymap,
    layout,
    activeMods: filterLayer ?? [],
    locale,
    defaultScope: filterLayer ? "current" : "all",
    onRevealLayer: revealLayerByMods,
    onRevealLayoutLayer: revealLayoutLayerForPractice,
  });

  useEffect(() => {
    if (!hideRadarAndPractice) return;
    setRadarActive(false);
    setRadarHit(null);
    if (practice.active) {
      practice.stop();
    }
  }, [hideRadarAndPractice, practice.active, practice.stop]);

  // 实体键盘实时雷达：开启后按下任意物理组合键，自动展开并高亮对应层键帽与操作说明
  useEffect(() => {
    if (!radarActive || practice.active) return;
    const customModSet = new Set(collectCustomModifiers(keymap));

    const onKeyDown = (e: KeyboardEvent) => {
      if (isEditableEventTarget(e.target)) return;
      if (e.code === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        setRadarActive(false);
        setRadarHit(null);
        return;
      }
      if (e.code === "AltLeft" || e.code === "AltRight") {
        e.preventDefault();
        return;
      }
      if (customModSet.has(e.code)) {
        heldCustomModsRef.current.add(e.code);
        return;
      }
      const combo = extractPhysicalCombo(e, heldCustomModsRef.current);
      if (!combo) return;
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();

      const binding = findBinding(keymap, combo.mods, combo.code);
      const keyDef = findKeyDef(layout, combo.code);
      const shortcutText = formatShortcut(
        combo.mods,
        keyDef?.label ?? combo.code,
        layout,
      );
      revealLayerByMods(combo.mods);
      const bindingRes = resolveBindingInLayout(layout, combo.code, combo.mods);
      if (bindingRes.status === "layered") {
        setLayoutLayerByModKey((prev) => ({
          ...prev,
          [combo.layerKey]: bindingRes.primary.targetLayer,
        }));
      } else if (bindingRes.status === "direct") {
        setLayoutLayerByModKey((prev) => {
          if (!prev[combo.layerKey]) return prev;
          const next = { ...prev };
          delete next[combo.layerKey];
          return next;
        });
      }
      setHighlighted({ layerKey: combo.layerKey, code: combo.code });
      setRadarHit({
        layerKey: combo.layerKey,
        code: combo.code,
        shortcutText,
        action: binding ? resolveBindingFullAction(binding, locale) : null,
        category: binding
          ? resolveCategoryLabel(binding.category, locale, keymap.categoryLabels)
          : "",
        note: binding ? resolveBindingNote(binding, locale, keymap) : "",
      });
      const layerAttr = combo.layerKey || "default";
      const targetSection = rootRef.current?.querySelector<HTMLElement>(
        `section[data-layer-key="${layerAttr}"]`,
      );
      targetSection?.scrollIntoView?.({ block: "nearest" });
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if ((e.code === "AltLeft" || e.code === "AltRight") && !isEditableEventTarget(e.target)) {
        e.preventDefault();
      }
      if (customModSet.has(e.code)) {
        heldCustomModsRef.current.delete(e.code);
      }
    };

    const onBlur = () => {
      heldCustomModsRef.current.clear();
    };

    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("keyup", onKeyUp, true);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("keyup", onKeyUp, true);
      window.removeEventListener("blur", onBlur);
    };
  }, [keymap, layout, practice.active, radarActive, revealLayerByMods]);

  const allLayers = useMemo(() => {
    if (filterLayer !== undefined) {
      return [normalizeModifiers(filterLayer)];
    }
    const baseLayers = collectSortedLayers(keymap);
    if (extraLayers.length === 0) {
      return baseLayers;
    }
    return sortLayers([...baseLayers, ...extraLayers]);
  }, [extraLayers, filterLayer, keymap]);

  const internalSearchMatches = useMemo(
    () =>
      externalSearchActive !== undefined
        ? []
        : searchBindings(keymap, searchQuery, layout),
    [externalSearchActive, keymap, layout, searchQuery],
  );

  const hasQuery =
    externalSearchActive !== undefined
      ? externalSearchActive
      : searchQuery.trim().length > 0;

  const activeSearchMatches =
    externalSearchActive !== undefined
      ? (externalSearchMatches ?? [])
      : internalSearchMatches;

  const hasCategoryFilter = (selectedCategories?.length ?? 0) > 0;
  const selectedCategorySet = useMemo(
    () => new Set(selectedCategories ?? []),
    [selectedCategories],
  );

  const matchedCodesByLayer = useMemo(() => {
    const map = new Map<string, Set<string>>();
    for (const match of activeSearchMatches) {
      const lk = getLayerKey(match.binding.mods);
      let set = map.get(lk);
      if (!set) {
        set = new Set<string>();
        map.set(lk, set);
      }
      set.add(match.binding.code);
    }
    return map;
  }, [activeSearchMatches]);

  const otherMatchLayersByLayerAndCode = useMemo(() => {
    const map = new Map<string, Map<string, string[]>>();
    if (!hasQuery || activeSearchMatches.length === 0) return map;
    for (const match of activeSearchMatches) {
      const matchLayerKey = getLayerKey(match.binding.mods);
      for (const layer of allLayers) {
        const lk = getLayerKey(layer);
        if (lk === matchLayerKey) continue;
        let byCode = map.get(lk);
        if (!byCode) {
          byCode = new Map<string, string[]>();
          map.set(lk, byCode);
        }
        const existing = byCode.get(match.binding.code) ?? [];
        if (!existing.includes(match.layerLabel)) {
          existing.push(match.layerLabel);
          byCode.set(match.binding.code, existing);
        }
      }
    }
    return map;
  }, [activeSearchMatches, allLayers, hasQuery]);

  const categoryMatchedCodesByLayer = useMemo(() => {
    const map = new Map<string, Set<string>>();
    if (!hasCategoryFilter) return map;
    for (const binding of keymap.bindings) {
      if (!selectedCategorySet.has(binding.category.trim())) continue;
      const lk = getLayerKey(binding.mods);
      let set = map.get(lk);
      if (!set) {
        set = new Set<string>();
        map.set(lk, set);
      }
      set.add(binding.code);
    }
    return map;
  }, [hasCategoryFilter, keymap.bindings, selectedCategorySet]);

  const visibleLayers = useMemo(() => {
    if (hasQuery) {
      return allLayers.filter((layer) => {
        const key = getLayerKey(layer);
        return (matchedCodesByLayer.get(key)?.size ?? 0) > 0;
      });
    }
    if (hasCategoryFilter) {
      return allLayers.filter((layer) => {
        const key = getLayerKey(layer);
        return (categoryMatchedCodesByLayer.get(key)?.size ?? 0) > 0;
      });
    }
    return allLayers;
  }, [
    allLayers,
    categoryMatchedCodesByLayer,
    hasCategoryFilter,
    hasQuery,
    matchedCodesByLayer,
  ]);

  const toggleCollapse = (layerKey: string) => {
    setCollapsedLayers((prev) => {
      const next = new Set(prev);
      if (next.has(layerKey)) {
        next.delete(layerKey);
      } else {
        next.add(layerKey);
      }
      return next;
    });
  };

  const handleCopyImage = async () => {
    if (exportBusy) return;
    const expandedLayers = visibleLayers.filter(
      (layer) => !collapsedLayers.has(getLayerKey(layer)),
    );
    if (expandedLayers.length === 0) {
      setExportStatus(
        t(
          "当前没有展开的修饰键层，请至少展开一个层后再复制图片",
          "No expanded modifier layers. Expand at least one layer before copying.",
        ),
      );
      return;
    }

    setExportBusy(true);
    setExportStatus(null);
    onExportPrefsChange?.({ exportScale, exportTheme });

    try {
      const resolvedSvgTheme = resolveExportTheme(exportTheme, hostThemeVariant);
      const rendered = renderKeymapSvg({
        keymap,
        layout,
        layers: expandedLayers,
        compactMode,
        sparseLayerCompact,
        sparseLayerThreshold,
        includeList: showList,
        compactList,
        listColumns: clampListColumns(listColumns),
        listViewOptions,
        showNotes,
        fourCharMode,
        showSubLabels,
        showTransparentBindings,
        showMouseIcons,
        locale,
        theme: resolvedSvgTheme,
        omitModifierPrefix,
        keycapStyle,
        boundKeyStyle,
        keycapRadius,
        keyGap,
        listItemStyle,
        showCategoryDot,
        showCategoryColors,
        keyboardScale,
        keycapGrid: effectiveGrid,
        fonts: {
          keyLabel: keyLabelFont,
          keyAction: keyActionFont,
          list: listFont,
        },
        measureTextWidth: getBrowserTextMeasurer(),
      });
      const pngBlob = await svgToPngBlob(
        rendered.svg,
        rendered.width,
        rendered.height,
        exportScale,
      );
      const copied = await copyPngBlobToClipboard(pngBlob);
      if (copied) {
        setExportStatus(
          locale === "en"
            ? `Copied image to clipboard (${rendered.layerCount} ${
                rendered.layerCount === 1 ? "layer" : "layers"
              } · ${exportScale}x · ${resolvedSvgTheme})`
            : `已复制图片到剪贴板（${rendered.layerCount} 层 · ${exportScale}x · ${
                resolvedSvgTheme === "dark" ? "深色" : "浅色"
              }）`,
        );
        setExportOpen(false);
        return;
      }

      if (onSaveImageFallback) {
        const bytes = await blobToUint8Array(pngBlob);
        const safeApp = keymap.app.replace(/[\\/:*?"<>|]/g, "_").trim() || "keymap";
        const savedPath = await onSaveImageFallback(
          bytes,
          `${safeApp}-${exportScale}x.png`,
        );
        if (savedPath) {
          setExportStatus(
            locale === "en"
              ? `Clipboard image unavailable; saved to vault: ${savedPath}`
              : `当前环境不支持剪贴板图片，已保存到仓库：${savedPath}`,
          );
          setExportOpen(false);
          return;
        }
      }

      setExportStatus(
        t(
          "当前环境不支持剪贴板图片写入，也未配置仓库保存回退",
          "Clipboard image copy is not supported in this environment.",
        ),
      );
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      setExportStatus(
        locale === "en"
          ? `Failed to render image: ${detail}`
          : `生成图片失败：${detail}`,
      );
    } finally {
      setExportBusy(false);
    }
  };

  const embedFontVars = useMemo((): CSSProperties => {
    const vars: CSSProperties & Record<string, string> = {};
    vars["--mkn-key-radius"] = `${clampKeycapRadius(keycapRadius)}px`;
    vars["--mkn-key-gap"] = `${clampKeyGap(keyGap) * 0.75}px`;
    if (keyLabelFont?.family) {
      vars["--mkn-font-key-label"] = formatCssFontStack(
        keyLabelFont.family,
        "var(--font-monospace, Consolas, monospace)",
      );
    }
    if (keyLabelFont?.sizePx) {
      vars["--mkn-size-key-label"] = `${Math.min(keyLabelFont.sizePx, 16)}px`;
    }
    if (keyActionFont?.family) {
      vars["--mkn-font-key-action"] = formatCssFontStack(
        keyActionFont.family,
        "var(--font-interface, inherit)",
      );
    }
    if (keyActionFont?.sizePx) {
      vars["--mkn-size-key-action"] = `${Math.min(keyActionFont.sizePx, 15)}px`;
    }
    if (listFont?.family) {
      vars["--mkn-font-list"] = formatCssFontStack(
        listFont.family,
        "var(--font-interface, inherit)",
      );
    }
    if (listFont?.sizePx) {
      vars["--mkn-size-list"] = `${listFont.sizePx}px`;
    }
    return vars;
  }, [keyActionFont, keyGap, keyLabelFont, keycapRadius, listFont]);

  const handleStagePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    const isMiddle = e.button === 1;
    const isSpaceLeft = e.button === 0 && spaceHeldRef.current;
    if (!isMiddle && !isSpaceLeft) return;
    const el = e.currentTarget;
    e.preventDefault();
    panRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      scrollLeft: el.scrollLeft,
      scrollTop: el.scrollTop,
    };
    el.setPointerCapture(e.pointerId);
  };

  const handleStagePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!panRef.current.active) return;
    const el = e.currentTarget;
    const dx = e.clientX - panRef.current.startX;
    const dy = e.clientY - panRef.current.startY;
    el.scrollLeft = panRef.current.scrollLeft - dx;
    el.scrollTop = panRef.current.scrollTop - dy;
  };

  const handleStagePointerEnd = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!panRef.current.active) return;
    panRef.current.active = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  return (
    <div
      ref={rootRef}
      className={`mkn-embed-root${hideHeader ? " mkn-embed-frameless" : ""}`}
      data-keycap-style={keycapStyle}
      data-bound-style={boundKeyStyle}
      data-list-style={listItemStyle}
      style={embedFontVars}
      onMouseDown={(e) => {
        // 阻止点击可视化内部时把 Obsidian 实时预览切回源码模式
        e.stopPropagation();
      }}
      onClick={(e) => {
        e.stopPropagation();
      }}
    >
      {/* Embed Header: App title, Search (flex, zero overlap), Compact/Full toggle, Actions, Inline badge */}
      {!hideHeader ? (
      <div className="mkn-embed-header">
        <div className="mkn-embed-title-group">
          <span className="mkn-embed-app-name">{keymap.app}</span>
          <span className="mkn-embed-count">
            {locale === "en"
              ? `${keymap.bindings.length} shortcuts`
              : `共 ${keymap.bindings.length} 条`}
          </span>
        </div>

        <div className="mkn-embed-controls">
          <div className="mkn-embed-search-wrap">
            <Search
              size={13}
              className="mkn-embed-search-icon"
              aria-hidden="true"
            />
            <input
              type="text"
              role="searchbox"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t("搜索快捷键...", "Search shortcuts...")}
              aria-label={t("搜索嵌入键盘快捷键", "Search embedded shortcuts")}
              className="mkn-embed-search-input"
            />
            {hasQuery ? (
              <button
                type="button"
                aria-label={t("清空嵌入搜索", "Clear search")}
                onClick={() => setSearchQuery("")}
                className="mkn-embed-search-clear"
              >
                <X size={12} aria-hidden="true" />
              </button>
            ) : null}
          </div>

          <button
            type="button"
            className="mkn-embed-btn"
            aria-pressed={!compactMode}
            onClick={() => setCompactMode((prev) => !prev)}
            title={
              compactMode
                ? t(
                    "当前为紧凑模式（已隐藏无绑定的功能/导航/方向区），点击切换完整键盘",
                    "Compact mode (unused F/nav/arrow zones hidden). Click for full keyboard.",
                  )
                : t(
                    "当前为完整 ANSI-87 键盘，点击切换紧凑模式",
                    "Full keyboard. Click for compact mode.",
                  )
            }
          >
            {compactMode ? (
              <>
                <Maximize2 size={12} aria-hidden="true" />
                <span>{t("完整键盘", "Full keyboard")}</span>
              </>
            ) : (
              <>
                <Minimize2 size={12} aria-hidden="true" />
                <span>{t("紧凑模式", "Compact")}</span>
              </>
            )}
          </button>

          <button
            type="button"
            className="mkn-embed-btn"
            aria-pressed={showList}
            onClick={() => setShowList((prev) => !prev)}
            title={
              showList
                ? t(
                    "当前显示键盘下方列表，点击切换仅键盘",
                    "Showing list below keyboard. Click to hide list.",
                  )
                : t(
                    "当前仅显示键盘，点击显示下方列表",
                    "Keyboard only. Click to show list.",
                  )
            }
          >
            <List size={12} aria-hidden="true" />
            <span>
              {showList
                ? t("隐藏列表", "Hide list")
                : t("显示列表", "Show list")}
            </span>
          </button>

          {!hideRadarAndPractice ? (
            <>
              <button
                type="button"
                className={`mkn-embed-btn ${
                  radarActive ? "mkn-embed-btn-primary" : ""
                }`}
                aria-pressed={radarActive}
                onClick={() => {
                  if (!radarActive && practice.active) {
                    practice.stop();
                  }
                  setRadarActive((prev) => {
                    if (prev) setRadarHit(null);
                    return !prev;
                  });
                }}
                title={t(
                  "开启按键反查：按下任意实体键盘组合键，自动定位高亮对应按键与操作说明（Esc 退出）",
                  "Toggle Key Radar: press any physical shortcut combo to locate and inspect it (Esc exits)",
                )}
              >
                <Radio size={12} aria-hidden="true" />
                <span>{t("按键反查", "Key radar")}</span>
              </button>

              {keymap.bindings.length > 0 ? (
                <button
                  type="button"
                  className={`mkn-embed-btn ${
                    practice.active ? "mkn-embed-btn-primary" : ""
                  }`}
                  aria-pressed={practice.active}
                  onClick={() => {
                    if (practice.active) {
                      practice.stop();
                    } else {
                      setRadarActive(false);
                      setRadarHit(null);
                      setExportOpen(false);
                      practice.start(filterLayer ? "current" : "all");
                    }
                  }}
                  title={t(
                    "开启肌肉记忆互动练习：隐藏键帽答案，直接敲击物理键盘作答并统计连击与耗时",
                    "Start muscle-memory practice: hides answers and tests your physical shortcut recall",
                  )}
                >
                  <Target size={12} aria-hidden="true" />
                  <span>{t("练习", "Practice")}</span>
                </button>
              ) : null}
            </>
          ) : null}

          <button
            type="button"
            className="mkn-embed-btn mkn-embed-quick-copy-btn"
            disabled={exportBusy}
            aria-label={t(
              "按默认参数一键复制键位图",
              "Quick copy keymap image with default settings",
            )}
            title={t(
              "按默认参数一键复制键位图",
              "Quick copy keymap image with default settings",
            )}
            onClick={() => void handleCopyImage()}
          >
            <Copy size={13} aria-hidden="true" />
          </button>

          <button
            type="button"
            className="mkn-embed-btn"
            aria-expanded={exportOpen}
            onClick={() => setExportOpen((prev) => !prev)}
            title={t(
              "复制当前展开层为 PNG 图片（不支持剪贴板时自动保存到仓库）",
              "Copy expanded layers as PNG image (falls back to saving in vault).",
            )}
          >
            <ImageIcon size={12} aria-hidden="true" />
            <span>{t("复制图片", "Copy image")}</span>
          </button>

          {headerActions}

          {mode === "inline" ? (
            <span className="mkn-embed-badge" data-testid="inline-badge">
              {t("内嵌", "Inline")}
            </span>
          ) : null}

          {onOpenSettings ? (
            <button
              type="button"
              className="mkn-embed-icon-btn"
              aria-label={t("打开插件设置", "Open plugin settings")}
              title={t("打开插件设置", "Open plugin settings")}
              onClick={onOpenSettings}
            >
              <Settings size={14} aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </div>
      ) : null}

      {resolvedLayout.fallbackWarning ? (
        <div
          className="mkn-embed-error"
          role="alert"
          style={{ marginBottom: 8 }}
        >
          {resolvedLayout.fallbackWarning}
        </div>
      ) : null}

      {exportOpen ? (
        <div
          className="mkn-embed-add-layer-bar"
          role="region"
          aria-label={t("复制图片选项", "Copy image options")}
          style={{ marginBottom: 8 }}
        >
          <span>{t("倍率：", "Scale:")}</span>
          {([1, 2, 3] as const).map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={exportScale === s}
              onClick={() => setExportScale(s)}
              className={`mkn-embed-mod-chip ${
                exportScale === s ? "mkn-embed-mod-chip-active" : ""
              }`}
            >
              {s}x
            </button>
          ))}
          <span style={{ marginLeft: 4 }}>{t("背景：", "Theme:")}</span>
          {(
            [
              ["auto", t("自动", "Auto")],
              ["light", t("浅色", "Light")],
              ["dark", t("深色", "Dark")],
            ] as const
          ).map(([th, label]) => (
            <button
              key={th}
              type="button"
              aria-pressed={exportTheme === th}
              onClick={() => setExportTheme(th)}
              className={`mkn-embed-mod-chip ${
                exportTheme === th ? "mkn-embed-mod-chip-active" : ""
              }`}
            >
              {label}
            </button>
          ))}
          <button
            type="button"
            disabled={exportBusy}
            className="mkn-embed-btn mkn-embed-btn-primary"
            onClick={() => void handleCopyImage()}
          >
            {exportBusy ? t("生成中...", "Rendering...") : t("立即复制", "Copy PNG")}
          </button>
          <button
            type="button"
            disabled={exportBusy}
            className="mkn-embed-btn"
            onClick={() => setExportOpen(false)}
          >
            {t("取消", "Cancel")}
          </button>
        </div>
      ) : null}

      {exportStatus ? (
        <div
          className="mkn-embed-detail"
          role="status"
          style={{ marginBottom: 8 }}
        >
          <div className="mkn-embed-detail-main">
            <span className="mkn-embed-detail-action">{exportStatus}</span>
          </div>
          <button
            type="button"
            aria-label="关闭图片提示"
            onClick={() => setExportStatus(null)}
            className="mkn-embed-icon-btn"
          >
            <X size={14} aria-hidden="true" />
          </button>
        </div>
      ) : null}

      {practice.active ? (
        <PracticeSessionBar
          variant="embed"
          locale={locale}
          totalCount={practice.deck.length}
          currentIndex={practice.currentIndex}
          currentItem={practice.currentItem}
          completed={practice.completed}
          streak={practice.streak}
          bestStreak={practice.bestStreak}
          correctCount={practice.correctCount}
          attemptCount={practice.attemptCount}
          avgMs={practice.avgMs}
          missedCount={practice.missedCount}
          hintShown={practice.hintShown}
          feedback={practice.feedback}
          onHint={practice.requestHint}
          onSkip={practice.skipCurrent}
          onRestart={practice.restart}
          onRetryMissed={practice.retryMissed}
          onExit={practice.stop}
        />
      ) : null}

      {radarActive && !practice.active ? (
        <div
          className="mkn-embed-detail mkn-radar-banner"
          role="status"
          data-testid="embed-radar-banner"
        >
          <div className="mkn-embed-detail-main">
            <Radio size={13} aria-hidden="true" className="qp-practice-icon" />
            {radarHit ? (
              <>
                <strong className="mkn-embed-detail-shortcut">
                  {radarHit.shortcutText}
                </strong>
                {radarHit.action ? (
                  <>
                    <span className="mkn-embed-detail-action">
                      {radarHit.action}
                    </span>
                    {radarHit.category ? (
                      <span className="mkn-embed-badge">
                        {radarHit.category}
                      </span>
                    ) : null}
                    {radarHit.note ? (
                      <span className="mkn-embed-detail-note">
                        {radarHit.note}
                      </span>
                    ) : null}
                  </>
                ) : (
                  <span className="mkn-embed-detail-note">
                    {t("当前软件未绑定此组合键", "Not bound in this keymap")}
                  </span>
                )}
              </>
            ) : (
              <span className="mkn-embed-detail-note">
                {t(
                  "实体键盘雷达监听中：按下任意物理组合键立即定位（Esc 退出）",
                  "Key Radar active: press any physical shortcut combo to locate (Esc exits)",
                )}
              </span>
            )}
          </div>
          <button
            type="button"
            aria-label={t("关闭按键反查", "Close key radar")}
            onClick={() => {
              setRadarActive(false);
              setRadarHit(null);
            }}
            className="mkn-embed-icon-btn"
          >
            <X size={14} aria-hidden="true" />
          </button>
        </div>
      ) : null}

      {/* Inline-only compact detail strip when user clicks a key */}
      {!practice.active && !radarActive && !onKeyClick && inspected ? (
        <div className="mkn-embed-detail" role="region" aria-label="按键详情">
          <div className="mkn-embed-detail-main">
            <strong className="mkn-embed-detail-shortcut">
              {formatShortcut(inspected.layer, inspected.keyDef.label)}
            </strong>
            {inspected.binding ? (
              <>
                <span className="mkn-embed-detail-action">
                  {resolveBindingFullAction(inspected.binding, locale) ||
                    t("（未命名操作）", "(Untitled)")}
                </span>
                {inspected.binding.category ? (
                  <span className="mkn-embed-badge">
                    {resolveCategoryLabel(
                      inspected.binding.category,
                      locale,
                      keymap.categoryLabels,
                    )}
                  </span>
                ) : null}
                {resolveBindingNote(inspected.binding, locale, keymap).trim() ? (
                  <span className="mkn-embed-detail-note">
                    {resolveBindingNote(inspected.binding, locale, keymap).trim()}
                  </span>
                ) : null}
              </>
            ) : (
              <span className="mkn-embed-detail-note">
                {t("未绑定", "Unbound")}
              </span>
            )}
          </div>
          <button
            type="button"
            aria-label="关闭按键详情"
            onClick={() => setInspected(null)}
            className="mkn-embed-icon-btn"
          >
            <X size={14} aria-hidden="true" />
          </button>
        </div>
      ) : null}

      {/* Stacked Keyboards */}
      {visibleLayers.length === 0 ? (
        <div className="mkn-embed-empty">
          没有匹配「{searchQuery.trim()}」的快捷键
        </div>
      ) : (() => {
        const effectiveFullKeyboard =
          !compactMode || practice.active || radarActive;
        const plannedLayers = visibleLayers.map((layer) => {
          const layerKey = getLayerKey(layer);
          const layerBindings = getBindingsForLayer(keymap, layer);
          const isCollapsed = collapsedLayers.has(layerKey);
          const reachableLayoutLayers = (() => {
            const populated = collectReachableLayoutLayers(layout, layerBindings);
            if (!showAllLayoutLayers || !layout.layers || layout.layers.length <= 1) {
              return populated;
            }
            const countByIndex = new Map(
              populated.map((item) => [item.layerIndex, item.count]),
            );
            return layout.layers
              .filter((l) => l.index > 0)
              .sort((a, b) => a.index - b.index)
              .map((l) => ({
                layerIndex: l.index,
                name: l.name?.trim() || `L${l.index}`,
                count: countByIndex.get(l.index) ?? 0,
              }));
          })();
          const rawSelectedLayer = layoutLayerByModKey[layerKey] ?? 0;
          const activeLayoutLayer =
            rawSelectedLayer > 0 &&
            (practice.active ||
              reachableLayoutLayers.some(
                (l) => l.layerIndex === rawSelectedLayer,
              ))
              ? rawSelectedLayer
              : 0;
          const projectedView = projectLayoutForLayer(layout, activeLayoutLayer);
          const effectiveLayout = projectedView.layout;
          const planBindings =
            projectedView.activeLayerIndex > 0 && !effectiveFullKeyboard
              ? (() => {
                  const nativeCodes = new Set<string>();
                  for (const k of effectiveLayout.keys) {
                    if (k.d === true) continue;
                    if (
                      k.id &&
                      (projectedView.transparentKeyIds.has(k.id) ||
                        projectedView.blockedKeyIds.has(k.id) ||
                        k.id in projectedView.triggerKeyStates)
                    ) {
                      continue;
                    }
                    nativeCodes.add(k.code);
                  }
                  return layerBindings.filter((b) => nativeCodes.has(b.code));
                })()
              : layerBindings;
          const plan = resolveLayerDisplayPlan(
            effectiveLayout,
            layer,
            planBindings,
            {
              fullKeyboard: effectiveFullKeyboard,
              sparseLayerCompact,
              sparseLayerThreshold,
            },
          );
          return {
            layer,
            layerKey,
            layerBindings,
            isCollapsed,
            reachableLayoutLayers,
            activeLayoutLayer,
            projectedView,
            effectiveLayout,
            plan,
          };
        });

        const hasTrimmedExpandedLayer = plannedLayers.some(
          (item) => !item.isCollapsed && item.plan.mode !== "full",
        );

        return (
          <div className="mkn-embed-stack">
            {plannedLayers.map((item) => {
              const {
                layer,
                layerKey,
                layerBindings,
                isCollapsed,
                reachableLayoutLayers,
                activeLayoutLayer,
                projectedView,
                effectiveLayout,
                plan,
              } = item;
              const isSparse = plan.mode === "sparse";
              const layerLabel = formatLayerLabel(layer, locale);
              const heldModSet = new Set<Modifier>(layer);
              const matchedCodes = matchedCodesByLayer.get(layerKey);
              const catMatchedCodes = categoryMatchedCodesByLayer.get(layerKey);
              const otherMatchByCode = otherMatchLayersByLayerAndCode.get(layerKey);

              const bindingByCode = new Map<string, Binding>();
              for (const b of layerBindings) {
                bindingByCode.set(b.code, b);
              }

              const sparseTriggerKeys =
                projectedView.activeLayerIndex > 0
                  ? effectiveLayout.keys.filter(
                      (k) =>
                        Boolean(k.id) && k.id! in projectedView.triggerKeyStates,
                    )
                  : [];

              return (
                <section
                  key={layerKey || "__default__"}
                  className={`mkn-embed-layer-section ${
                    isSparse ? "mkn-embed-layer-section-sparse" : ""
                  }`}
                  data-layer-key={layerKey || "default"}
                  data-compact={compactMode ? "true" : "false"}
                  data-display-mode={plan.mode}
                  aria-label={`${layerLabel}键盘`}
                >
              <div className="mkn-embed-layer-header-row">
                <button
                  type="button"
                  className="mkn-embed-layer-heading"
                  aria-expanded={!isCollapsed}
                  onClick={() => toggleCollapse(layerKey)}
                >
                  <span className="mkn-embed-layer-title">
                    {isCollapsed ? (
                      <ChevronRight size={13} aria-hidden="true" />
                    ) : (
                      <ChevronDown size={13} aria-hidden="true" />
                    )}
                    <span>
                      {showLayerCounts
                        ? locale === "en"
                          ? `${layerLabel} · ${layerBindings.length}`
                          : `${layerLabel} · ${layerBindings.length} 条`
                        : layerLabel}
                    </span>
                  </span>
                  {hasQuery && matchedCodes ? (
                    <span className="mkn-embed-match-count">
                      {locale === "en"
                        ? `${matchedCodes.size} matched`
                        : `命中 ${matchedCodes.size} 项`}
                    </span>
                  ) : null}
                </button>
                {!isCollapsed &&
                reachableLayoutLayers.length > 0 &&
                !practice.active ? (
                  <div
                    role="tablist"
                    aria-label={t("配列层切换", "Layout layer")}
                    data-testid={`embed-layout-layer-switcher-${layerKey || "default"}`}
                    className="mkn-embed-layer-seg"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={activeLayoutLayer === 0}
                      className={`mkn-embed-layer-seg-btn ${
                        activeLayoutLayer === 0
                          ? "mkn-embed-layer-seg-btn-active"
                          : ""
                      }`}
                      onClick={() =>
                        setLayoutLayerByModKey((prev) => ({
                          ...prev,
                          [layerKey]: 0,
                        }))
                      }
                    >
                      {t("默认层", "Default layer")}
                    </button>
                    {reachableLayoutLayers.map((rl) => (
                      <button
                        key={rl.layerIndex}
                        type="button"
                        role="tab"
                        aria-selected={activeLayoutLayer === rl.layerIndex}
                        className={`mkn-embed-layer-seg-btn ${
                          activeLayoutLayer === rl.layerIndex
                            ? "mkn-embed-layer-seg-btn-active"
                            : ""
                        }`}
                        onClick={() =>
                          setLayoutLayerByModKey((prev) => ({
                            ...prev,
                            [layerKey]: rl.layerIndex,
                          }))
                        }
                      >
                        <span>{rl.name}</span>
                        {rl.count > 0 ? (
                          <span className="mkn-embed-layer-seg-count">
                            {rl.count}
                          </span>
                        ) : null}
                      </button>
                    ))}
                  </div>
                ) : null}
                {firstLayerRightSlot &&
                visibleLayers[0] &&
                layerKey === getLayerKey(visibleLayers[0]) ? (
                  <div className="ml-auto flex shrink-0 items-center whitespace-nowrap">
                    {firstLayerRightSlot}
                  </div>
                ) : null}
              </div>

              {!isCollapsed ? (
                <>
                  {plan.mode === "mouse-only" ? (
                    <div className="mkn-embed-stage mkn-embed-sparse-stage">
                      <div className="mkn-embed-sparse-strip">
                        {layer.length > 0 ? (
                          <div
                            className="mkn-embed-sparse-mod-group"
                            aria-hidden="true"
                          >
                            {layer.map((mod) => (
                              <span key={mod} className="mkn-embed-sparse-mod">
                                {formatModifierLabel(mod, layout)}
                              </span>
                            ))}
                            <span className="mkn-embed-sparse-plus">+</span>
                          </div>
                        ) : null}
                      </div>
                    </div>
                  ) : plan.mode === "sparse" ? (
                    <div className="mkn-embed-stage mkn-embed-sparse-stage">
                      <div className="mkn-embed-sparse-strip">
                        {layer.length > 0 ? (
                          <div
                            className="mkn-embed-sparse-mod-group"
                            aria-hidden="true"
                          >
                            {layer.map((mod) => (
                              <span key={mod} className="mkn-embed-sparse-mod">
                                {formatModifierLabel(mod, layout)}
                              </span>
                            ))}
                            <span className="mkn-embed-sparse-plus">+</span>
                          </div>
                        ) : null}

                        {sparseTriggerKeys.map((trigKey) => {
                          const trigKind = trigKey.id
                            ? projectedView.triggerKeyStates[trigKey.id]
                            : undefined;
                          const stateText = trigKind
                            ? formatLayerSwitchState(trigKind, locale)
                            : "";
                          return (
                            <div
                              key={`trig-${trigKey.id ?? trigKey.code}`}
                              className="mkn-embed-key mkn-embed-sparse-key mkn-embed-key-layer-switch"
                              data-layer-switch-active="true"
                            >
                              <span className="mkn-embed-key-label">
                                {trigKey.label}
                              </span>
                              {stateText ? (
                                <span className="mkn-embed-sparse-action">
                                  {stateText}
                                </span>
                              ) : null}
                            </div>
                          );
                        })}

                        {plan.sparseItems.map(({ keyDef, binding }) => {
                          const hideActions = practice.active;
                          const catColors = !hideActions
                            ? getCategoryColorVars(
                                binding.category,
                                keymap.categoryColors,
                                hostThemeVariant ?? "light",
                                categorySlotMap[binding.category.trim()],
                              )
                            : null;
                          const hasCustomHex = Boolean(
                            catColors?.isExplicit || catColors?.customHex,
                          );
                          const useCatColor = Boolean(
                            catColors &&
                              (hasCustomHex ||
                                (showCategoryColors &&
                                  binding.category.trim().length > 0)),
                          );
                          const boundCustomStyle: CSSProperties | undefined =
                            useCatColor && catColors
                              ? boundKeyStyle === "accent-bar"
                                ? ({
                                    "--mkn-key-bar-color":
                                      catColors.customHex ?? catColors.fgVar,
                                    "--mkn-key-cat-bg": catColors.bgVar,
                                    "--mkn-key-cat-fg":
                                      catColors.customHex ?? catColors.fgVar,
                                  } as CSSProperties)
                                : ({
                                    "--mkn-key-cat-bg": catColors.bgVar,
                                    "--mkn-key-cat-fg":
                                      catColors.customHex ?? catColors.fgVar,
                                    backgroundColor: catColors.bgVar,
                                    color: catColors.fgVar,
                                  } as CSSProperties)
                              : undefined;
                          const isMatched =
                            !hideActions &&
                            hasQuery &&
                            Boolean(matchedCodes?.has(keyDef.code));
                          const isCatMatched =
                            !hideActions &&
                            hasCategoryFilter &&
                            Boolean(catMatchedCodes?.has(keyDef.code));
                          const isHighlighted =
                            !hideActions &&
                            ((highlighted?.layerKey === layerKey &&
                              highlighted.code === keyDef.code) ||
                              (inspected &&
                                getLayerKey(inspected.layer) === layerKey &&
                                inspected.keyDef.code === keyDef.code));

                          const classes = [
                            "mkn-embed-key",
                            "mkn-embed-sparse-key",
                          ];
                          if (!hideActions) {
                            classes.push("mkn-embed-key-bound");
                          }
                          if (isMatched) {
                            classes.push("mkn-embed-key-match");
                          } else if (isHighlighted) {
                            classes.push("mkn-embed-key-highlighted");
                          }

                          const fullAction = resolveBindingFullAction(
                            binding,
                            locale,
                          );
                          const fullNote = resolveBindingNote(
                            binding,
                            locale,
                            keymap,
                          ).trim();
                          const fullCat = binding.category
                            ? resolveCategoryLabel(
                                binding.category,
                                locale,
                                keymap.categoryLabels,
                              )
                            : "";
                          const shortcutStr = formatShortcut(layer, keyDef.label, layout);

                          return (
                            <button
                              key={keyDef.code}
                              type="button"
                              data-key-code={keyDef.code}
                              data-held-modifier="false"
                              data-has-binding="true"
                              data-has-category-color={
                                useCatColor ? "true" : undefined
                              }
                              data-highlighted={isHighlighted ? "true" : "false"}
                              data-search-match={isMatched ? "true" : "false"}
                              aria-label={
                                !hideActions && fullAction
                                  ? `${shortcutStr} ${fullAction}`
                                  : shortcutStr
                              }
                              className={classes.join(" ")}
                              style={boundCustomStyle}
                              onMouseEnter={(e) =>
                                setHoverTip({
                                  anchorEl: e.currentTarget,
                                  shortcut: shortcutStr,
                                  code: keyDef.code,
                                  action: !hideActions
                                    ? fullAction || t("（未命名操作）", "(Untitled)")
                                    : undefined,
                                  category: !hideActions ? fullCat || undefined : undefined,
                                  note: !hideActions ? fullNote || undefined : undefined,
                                })
                              }
                              onMouseLeave={() => setHoverTip(null)}
                              onBlur={() => setHoverTip(null)}
                              onClick={(e) => {
                                setHighlighted({
                                  layerKey,
                                  code: keyDef.code,
                                });
                                if (onKeyClick) {
                                  onKeyClick({
                                    layer,
                                    keyDef,
                                    binding,
                                    anchorEl: e.currentTarget,
                                  });
                                } else {
                                  setInspected({
                                    layer: [...layer],
                                    keyDef:
                                      findKeyDef(layout, keyDef.code) ?? keyDef,
                                    binding,
                                  });
                                }
                              }}
                            >
                              <span className="mkn-embed-key-label">
                                {keyDef.label}
                              </span>
                              {!hideActions ? (
                                <span className="mkn-embed-sparse-action">
                                  {fullAction || t("（未命名）", "(Untitled)")}
                                </span>
                              ) : null}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ) : (() => {
                    const stageUnitPx =
                      fitContainerWidth && fitContainerPx > 0
                        ? Math.min(
                            unitPx,
                            Math.max(
                              22,
                              Math.floor(
                                (fitContainerPx - 36) /
                                  Math.max(1, plan.widthUnits),
                              ),
                            ),
                          )
                        : unitPx;
                    return (
                    <div
                      className="mkn-embed-stage"
                      onPointerDown={handleStagePointerDown}
                      onPointerMove={handleStagePointerMove}
                      onPointerUp={handleStagePointerEnd}
                      onPointerCancel={handleStagePointerEnd}
                    >
                      <div
                        className="mkn-embed-canvas"
                        style={{
                          width: `${Math.round(plan.widthUnits * stageUnitPx)}px`,
                          height: `${Math.round(plan.heightUnits * stageUnitPx)}px`,
                          margin: "0 auto",
                          position: "relative",
                        }}
                      >
                        {plan.visibleKeys.map((keyDef) => {
                          const triggerKind = keyDef.id
                            ? projectedView.triggerKeyStates[keyDef.id]
                            : undefined;
                          const isLayerTrigger = Boolean(triggerKind);
                          const isTransparentKey =
                            Boolean(keyDef.id) &&
                            projectedView.transparentKeyIds.has(keyDef.id!);
                          const isBlockedKey =
                            Boolean(keyDef.id) &&
                            projectedView.blockedKeyIds.has(keyDef.id!);
                          const isHeldMod = isKeyHeldAsModifier(
                            keyDef,
                            heldModSet,
                          );
                          const suppressTransparentBinding =
                            projectedView.activeLayerIndex > 0 &&
                            isTransparentKey &&
                            !showTransparentBindings;
                          const binding =
                            isHeldMod ||
                            isBlockedKey ||
                            suppressTransparentBinding
                              ? undefined
                              : bindingByCode.get(keyDef.code);
                          const hideActions = practice.active;
                          const catColors =
                            binding && !hideActions
                              ? getCategoryColorVars(
                                  binding.category,
                                  keymap.categoryColors,
                                  hostThemeVariant ?? "light",
                                  categorySlotMap[binding.category.trim()],
                                )
                              : null;
                          const hasCustomHex = Boolean(
                            catColors?.isExplicit || catColors?.customHex,
                          );
                          const useCatColor = Boolean(
                            binding &&
                              catColors &&
                              (hasCustomHex ||
                                (showCategoryColors &&
                                  binding.category.trim().length > 0)),
                          );
                          const boundCustomStyle: CSSProperties | undefined =
                            useCatColor && catColors
                              ? boundKeyStyle === "accent-bar"
                                ? ({
                                    "--mkn-key-bar-color":
                                      catColors.customHex ?? catColors.fgVar,
                                    "--mkn-key-cat-bg": catColors.bgVar,
                                    "--mkn-key-cat-fg":
                                      catColors.customHex ?? catColors.fgVar,
                                  } as CSSProperties)
                                : ({
                                    "--mkn-key-cat-bg": catColors.bgVar,
                                    "--mkn-key-cat-fg":
                                      catColors.customHex ?? catColors.fgVar,
                                    backgroundColor: catColors.bgVar,
                                    color: catColors.fgVar,
                                  } as CSSProperties)
                              : undefined;
                          const isMatched =
                            !hideActions &&
                            hasQuery &&
                            Boolean(matchedCodes?.has(keyDef.code));
                          const otherMatchLayers =
                            !hideActions && hasQuery
                              ? otherMatchByCode?.get(keyDef.code)
                              : undefined;
                          const isOtherMatch = Boolean(
                            otherMatchLayers && otherMatchLayers.length > 0,
                          );
                          const isCatMatched =
                            !hideActions &&
                            hasCategoryFilter &&
                            Boolean(catMatchedCodes?.has(keyDef.code));
                          const isRadarKey =
                            radarActive &&
                            radarHit?.layerKey === layerKey &&
                            radarHit?.code === keyDef.code;
                          const isHintKey =
                            practice.active &&
                            practice.hintKey?.layerKey === layerKey &&
                            practice.hintKey?.code === keyDef.code;
                          const isWrongKey =
                            practice.active &&
                            practice.wrongKey?.layerKey === layerKey &&
                            practice.wrongKey?.code === keyDef.code;
                          const isHighlighted =
                            !hideActions &&
                            ((highlighted?.layerKey === layerKey &&
                              highlighted.code === keyDef.code) ||
                              (inspected &&
                                getLayerKey(inspected.layer) === layerKey &&
                                inspected.keyDef.code === keyDef.code));

                          const classes = ["mkn-embed-key"];
                          if (isBlockedKey) {
                            classes.push("mkn-embed-key-layer-blocked");
                          } else if (isHeldMod) {
                            classes.push("mkn-embed-key-held");
                          } else if (binding && !hideActions) {
                            classes.push("mkn-embed-key-bound");
                            if (isLayerTrigger) {
                              classes.push("mkn-embed-key-layer-switch");
                            }
                          } else if (isLayerTrigger) {
                            classes.push("mkn-embed-key-layer-switch");
                          }
                          if (
                            isTransparentKey &&
                            !binding &&
                            !isHeldMod &&
                            !isLayerTrigger
                          ) {
                            classes.push("mkn-embed-key-layer-transparent");
                          }
                          if (isWrongKey) {
                            classes.push("mkn-embed-key-wrong");
                          } else if (isHintKey) {
                            classes.push("mkn-embed-key-hint");
                          } else if (isRadarKey) {
                            classes.push("mkn-embed-key-radar");
                          } else if (isMatched) {
                            classes.push("qp-keycap-match-current");
                          } else if (
                            (hasQuery || (hasCategoryFilter && !isCatMatched)) &&
                            !practice.active &&
                            !isHeldMod
                          ) {
                            classes.push(
                              hasQuery && isOtherMatch
                                ? "qp-keycap-search-other"
                                : "qp-search-dimmed",
                            );
                          } else if (isHighlighted) {
                            classes.push("mkn-embed-key-highlighted");
                          }

                          const shortcutStr = formatShortcut(layer, keyDef.label, layout);
                          const fullAction =
                            binding && !hideActions
                              ? resolveBindingFullAction(binding, locale)
                              : "";
                          const fullCat =
                            binding && !hideActions && binding.category
                              ? resolveCategoryLabel(
                                  binding.category,
                                  locale,
                                  keymap.categoryLabels,
                                )
                              : "";
                          const fullNote =
                            binding && !hideActions
                              ? resolveBindingNote(binding, locale, keymap).trim()
                              : "";

                          const hasSymbol = Boolean(
                            showSubLabels && keyDef.subLabel,
                          );
                          const triggerStateText = triggerKind
                            ? formatLayerSwitchState(triggerKind, locale, {
                                compact: keyDef.w <= 1.25,
                              })
                            : "";
                          const hasAction = Boolean(
                            (binding && !hideActions) || triggerStateText,
                          );

                          let actionLines: readonly string[] = [];
                          let actionTwoLine = false;
                          if (binding && !hideActions) {
                            if (fourCharMode === false) {
                              const la = formatKeycapActionLines(
                                resolveBindingDisplayAction(binding, locale, false),
                                false,
                              );
                              actionLines = la.lines;
                              actionTwoLine = la.twoLine;
                            } else {
                              const la = resolveKeycapActionLines(binding, locale);
                              actionLines = la.lines;
                              actionTwoLine = la.twoLine;
                            }
                          } else if (triggerStateText) {
                            actionLines = [triggerStateText];
                            actionTwoLine = false;
                          }

                          const rule = resolveWidthRuleForKey(effectiveGrid, keyDef.w);
                          const boxes = resolveEffectiveGridBoxes(rule, {
                            hasSymbol,
                            hasAction,
                          });

                          const isDecal = keyDef.d === true;
                          const hasRot =
                            typeof keyDef.r === "number" && keyDef.r !== 0;
                          const originX =
                            hasRot && keyDef.rx !== undefined
                              ? `${((keyDef.rx - keyDef.x) / keyDef.w) * 100}%`
                              : "0%";
                          const originY =
                            hasRot && keyDef.ry !== undefined
                              ? `${((keyDef.ry - keyDef.y) / keyDef.h) * 100}%`
                              : "0%";

                          return (
                            <div
                              key={`${keyDef.code}-${keyDef.x}-${keyDef.y}`}
                              className="mkn-embed-key-slot"
                              style={{
                                left: `${((keyDef.x - plan.xOffsetUnits) / plan.widthUnits) * 100}%`,
                                top: `${((keyDef.y - plan.yOffsetUnits) / plan.heightUnits) * 100}%`,
                                width: `${(keyDef.w / plan.widthUnits) * 100}%`,
                                height: `${(keyDef.h / plan.heightUnits) * 100}%`,
                                transform: hasRot
                                  ? `rotate(${keyDef.r}deg)`
                                  : undefined,
                                transformOrigin: hasRot
                                  ? `${originX} ${originY}`
                                  : undefined,
                              }}
                            >
                              {isDecal ? (
                                <div
                                  className="mkn-embed-key"
                                  aria-hidden="true"
                                  style={{
                                    borderStyle: "dashed",
                                    opacity: 0.55,
                                    pointerEvents: "none",
                                  }}
                                >
                                  <span className="mkn-embed-key-label">
                                    {keyDef.label}
                                  </span>
                                </div>
                              ) : (
                              <button
                                type="button"
                                disabled={isHeldMod || isBlockedKey}
                                data-key-code={keyDef.code}
                                data-held-modifier={isHeldMod ? "true" : "false"}
                                data-has-binding={binding ? "true" : "false"}
                                data-has-category-color={
                                  useCatColor ? "true" : undefined
                                }
                                data-layer-switch-active={
                                  isLayerTrigger ? "true" : undefined
                                }
                                data-layer-transparent={
                                  isTransparentKey ? "true" : undefined
                                }
                                data-layer-blocked={
                                  isBlockedKey ? "true" : undefined
                                }
                                data-highlighted={
                                  isHighlighted ? "true" : "false"
                                }
                                data-search-match={
                                  isMatched ? "current" : isOtherMatch ? "other" : "none"
                                }
                                aria-label={
                                  binding && !hideActions && fullAction
                                    ? `${shortcutStr} ${fullAction}`
                                    : shortcutStr
                                }
                                className={classes.join(" ")}
                                style={boundCustomStyle}
                                onMouseEnter={(e) =>
                                  setHoverTip({
                                    anchorEl: e.currentTarget,
                                    shortcut: isHeldMod ? keyDef.label : shortcutStr,
                                    code: keyDef.code,
                                    action:
                                      binding && !hideActions
                                        ? fullAction || t("（未命名操作）", "(Untitled)")
                                        : undefined,
                                    category: fullCat || undefined,
                                    note: fullNote || undefined,
                                    statusHint: isHeldMod
                                      ? t("当前层修饰键", "Active modifier")
                                      : !binding && !hideActions
                                        ? t("未绑定", "Unbound")
                                        : undefined,
                                  })
                                }
                                onMouseLeave={() => setHoverTip(null)}
                                onBlur={() => setHoverTip(null)}
                                onClick={(e) => {
                                  if (isHeldMod || isLayerTrigger || isBlockedKey) return;
                                  if (practice.active) {
                                    practice.submitCombo(layer, keyDef.code);
                                    return;
                                  }
                                  setHighlighted({
                                    layerKey,
                                    code: keyDef.code,
                                  });
                                  if (onKeyClick) {
                                    onKeyClick({
                                      layer,
                                      keyDef,
                                      binding,
                                      anchorEl: e.currentTarget,
                                    });
                                  } else {
                                    setInspected({
                                      layer: [...layer],
                                      keyDef:
                                        findKeyDef(layout, keyDef.code) ??
                                        keyDef,
                                      binding,
                                    });
                                  }
                                }}
                              >
                                <span className="mkn-embed-key-grid-inner">
                                  {boxes.map((box) => {
                                    const typo = effectiveGrid.elements[box.kind];
                                    const isTwoLineAction =
                                      box.kind === "action" &&
                                      actionTwoLine &&
                                      actionLines.length >= 2;
                                    const boxStyle: CSSProperties = {
                                      position: "absolute",
                                      left: `${box.leftPct}%`,
                                      top: `${box.topPct}%`,
                                      width: `${box.widthPct}%`,
                                      height: `${box.heightPct}%`,
                                      display: "flex",
                                      fontWeight: typo.weight,
                                      fontSize: `${typo.sizePx}px`,
                                    };
                                    if (isTwoLineAction) {
                                      boxStyle.flexDirection = "column";
                                      boxStyle.justifyContent = V_ALIGN[box.vAlign];
                                      boxStyle.alignItems = H_ALIGN[box.hAlign];
                                    } else {
                                      boxStyle.justifyContent = H_ALIGN[box.hAlign];
                                      boxStyle.alignItems = V_ALIGN[box.vAlign];
                                    }
                                    boxStyle.fontFamily = formatCssFontStack(
                                      typo.family,
                                      box.kind === "action"
                                        ? "var(--font-interface, var(--qp-font-sans, sans-serif))"
                                        : "var(--font-monospace, Consolas, monospace)",
                                    );

                                    if (box.kind === "label") {
                                      return (
                                        <span
                                          key={box.id}
                                          className="mkn-embed-key-label"
                                          style={boxStyle}
                                        >
                                          {keyDef.label}
                                        </span>
                                      );
                                    }
                                    if (box.kind === "symbol") {
                                      return (
                                        <span
                                          key={box.id}
                                          className="mkn-embed-key-sublabel"
                                          style={boxStyle}
                                        >
                                          {keyDef.subLabel}
                                        </span>
                                      );
                                    }
                                    const innerWidthPx = computeKeycapInnerWidthPx(
                                      keyDef.w,
                                      stageUnitPx,
                                      clampKeyGap(keyGap),
                                    );
                                    const boxWidthPx = Math.max(
                                      10,
                                      innerWidthPx * (box.widthPct / 100),
                                    );
                                    const measureText = getBrowserTextMeasurer();
                                    const fitted = fitKeycapActionText({
                                      initialLines: actionLines,
                                      initialTwoLine: actionTwoLine && actionLines.length >= 2,
                                      maxWidthPx: boxWidthPx,
                                      baseFontSizePx: typo.sizePx,
                                      minFontSizePx: 8,
                                      fontFamily: String(boxStyle.fontFamily ?? "sans-serif"),
                                      measureTextWidth: measureText,
                                      ellipsis: ".",
                                    });
                                    const fittedStyle: CSSProperties = {
                                      ...boxStyle,
                                      fontSize: `${fitted.fontSizePx}px`,
                                      ...(fitted.twoLine && fitted.lines.length >= 2
                                        ? { flexDirection: "column", justifyContent: V_ALIGN[box.vAlign], alignItems: H_ALIGN[box.hAlign] }
                                        : {}),
                                    };
                                    if (fitted.twoLine && fitted.lines.length >= 2) {
                                      return (
                                        <span key={box.id} className="mkn-embed-key-action mkn-embed-key-action-two-line" style={fittedStyle}>
                                          <span>{fitted.lines[0] ?? ""}</span>
                                          <span>{fitted.lines[1] ?? ""}</span>
                                        </span>
                                      );
                                    }
                                    return (
                                      <span key={box.id} className="mkn-embed-key-action" style={fittedStyle}>
                                        <span className="mkn-embed-key-action-text">{fitted.lines[0] ?? ""}</span>
                                      </span>
                                    );
                                  })}
                                </span>
                                {isOtherMatch && otherMatchLayers ? (
                                  <span
                                    className={`qp-keycap-other-badge${compactModifierBadge ? " qp-keycap-other-badge-compact" : ""}`}
                                    title={otherMatchLayers.join("、")}
                                  >
                                    {compactModifierBadge
                                      ? (otherMatchLayers[0] ?? "")
                                          .split("+")
                                          .map((part) => {
                                            const trimmed = part.trim();
                                            if (trimmed === "默认层" || trimmed === "默认") return "默";
                                            if (trimmed.toLowerCase() === "default") return "D";
                                            const first = Array.from(trimmed)[0] ?? "";
                                            return /[a-z]/i.test(first)
                                              ? first.toUpperCase()
                                              : first;
                                          })
                                          .filter(Boolean)
                                          .join("+")
                                      : otherMatchLayers[0]}
                                  </span>
                                ) : null}
                              </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                    );
                  })()}

                  {/* Per-layer full shortcut list below keyboard: hidden during practice so answers stay secret */}
                    {(() => {
                      const orderedLayerBindings = organizeLayerBindings({
                        bindings: layerBindings,
                        layout,
                        activeMods: layer,
                        options: listViewOptions,
                        locale,
                      }).orderedAllBindings;
                      const visibleListBindings = hasQuery
                        ? orderedLayerBindings.filter((b) =>
                            matchedCodes?.has(b.code),
                          )
                        : hasCategoryFilter
                          ? orderedLayerBindings.filter((b) =>
                              catMatchedCodes?.has(b.code),
                            )
                          : orderedLayerBindings;
                      return showList && !practice.active && visibleListBindings.length > 0 ? (
                      <div
                        className={`mkn-embed-layer-list ${
                          compactList ? "" : "mkn-embed-layer-list-grid"
                        }`}
                        style={
                          compactList
                            ? undefined
                            : ({
                                "--mkn-list-cols": String(
                                  clampListColumns(listColumns),
                                ),
                              } as CSSProperties)
                        }
                        role="list"
                        aria-label={`${layerLabel}快捷键列表`}
                      >
                        {visibleListBindings.map((binding) => {
                          const isMouse = isMouseActionCode(binding.code);
                          const keyDef = isMouse ? undefined : findKeyDef(layout, binding.code);
                          const bindingRes = isMouse
                            ? ({ status: "direct" } as const)
                            : resolveBindingInLayout(
                                layout,
                                binding.code,
                                binding.mods,
                              );
                          const isMissing = !isMouse && bindingRes.status === "missing";
                          const isModUnavailable =
                            !isMouse && bindingRes.status === "modifier-unavailable";
                          const isLayered = !isMouse && bindingRes.status === "layered";
                          const pathLabel = isLayered
                            ? formatAccessPathLabel(bindingRes.primary)
                            : null;
                          const modUnavailableText = isModUnavailable
                            ? t(
                                `切层时无法同时按 ${bindingRes.unavailableModifiers.join("+")}`,
                                `Cannot hold ${bindingRes.unavailableModifiers.join("+")} on this layer`,
                              )
                            : null;
                          const keyLabel = isMouse
                            ? formatMouseActionLabel(binding.code, locale)
                            : (keyDef?.label ?? binding.code);
                          const fullShortcutText = formatShortcut(
                            layer,
                            keyLabel,
                            layout,
                          );
                          const shortcutText = formatLayerShortcut(
                            layer,
                            keyLabel,
                            omitModifierPrefix,
                            layout,
                          );
                          const customHex =
                            keymap.categoryColors?.[binding.category.trim()];
                          const dotColor = isMissing
                            ? "var(--qp-status-danger)"
                            : isModUnavailable
                              ? "var(--qp-status-warning)"
                              : customHex && isValidHexColor(customHex)
                                ? customHex
                                : "var(--mkn-accent)";
                          const isItemActive =
                            highlighted?.layerKey === layerKey &&
                            highlighted.code === binding.code;
                          const listActionText =
                            resolveBindingDisplayAction(
                              binding,
                              locale,
                              fourCharMode,
                            ) || t("（未命名操作）", "(Untitled)");
                          const fullActionText =
                            resolveBindingFullAction(binding, locale) ||
                            t("（未命名操作）", "(Untitled)");
                          const fullNoteText = resolveBindingNote(
                            binding,
                            locale,
                            keymap,
                          ).trim();
                          const fullCatText = resolveCategoryLabel(
                            binding.category,
                            locale,
                            keymap.categoryLabels,
                          );
                          const pathHover = isLayered
                            ? ` [${
                                bindingRes.primary.triggers[0]
                                  ? `${formatLayerSwitchMode(bindingRes.primary.triggers[0].kind, locale)} `
                                  : ""
                              }⟨${pathLabel}⟩ · L${bindingRes.primary.targetLayer}]`
                            : isModUnavailable
                              ? ` [${modUnavailableText}]`
                              : isMissing
                                ? t(" [当前配列没有这个键]", " [Key not on this layout]")
                                : "";
                          const listHoverTitle = `${fullShortcutText} — ${fullActionText}${pathHover}${
                            fullCatText ? ` [${fullCatText}]` : ""
                          }${fullNoteText ? `\n${fullNoteText}` : ""}`;
                          return (
                            <button
                              key={binding.code}
                              type="button"
                              title={listHoverTitle}
                              className={`mkn-embed-list-item ${
                                isMissing ? "mkn-embed-list-item-orphan" : ""
                              } ${
                                isModUnavailable
                                  ? "mkn-embed-list-item-mod-unavail"
                                  : ""
                              } ${
                                isItemActive ? "mkn-embed-list-item-active" : ""
                              }`}
                              onClick={() => {
                                setHighlighted({
                                  layerKey,
                                  code: binding.code,
                                });
                                if (isLayered) {
                                  setLayoutLayerByModKey((prev) => ({
                                    ...prev,
                                    [layerKey]: bindingRes.primary.targetLayer,
                                  }));
                                } else if (bindingRes.status === "direct") {
                                  setLayoutLayerByModKey((prev) => ({
                                    ...prev,
                                    [layerKey]: 0,
                                  }));
                                }
                                if (!onKeyClick) {
                                  setInspected({
                                    layer: [...layer],
                                    keyDef:
                                      keyDef ?? {
                                        code: binding.code,
                                        label: keyLabel,
                                        x: 0,
                                        y: 0,
                                        w: 1,
                                        h: 1,
                                      },
                                    binding,
                                  });
                                }
                              }}
                            >
                              {showCategoryDot ? (
                                <span
                                  className="mkn-embed-list-dot"
                                  style={{ backgroundColor: dotColor }}
                                  aria-hidden="true"
                                />
                              ) : null}
                              <kbd className="mkn-embed-list-key">
                                {showMouseIcons && isMouse && isMouseActionCode(binding.code) ? (
                                  <span className="inline-flex items-center gap-1" data-testid={`embed-mouse-icon-${binding.code}`}>
                                    {layer.length > 0 ? (<span>{omitModifierPrefix ? "+" : `${formatLayerLabel(layer, locale, layout)} +`}</span>) : null}
                                    <MouseActionIcon code={binding.code} size={13} />
                                  </span>
                                ) : shortcutText}
                              </kbd>
                              <span className="mkn-embed-list-action">
                                {listActionText}
                                {!fourCharMode && showNotes && fullNoteText
                                  ? ` · ${fullNoteText}`
                                  : ""}
                              </span>
                              {pathLabel ? (
                                <span
                                  className="mkn-embed-path-badge"
                                  data-testid={`embed-path-badge-${binding.code}`}
                                >
                                  {`⟨${pathLabel}⟩`}
                                </span>
                              ) : null}
                              {isModUnavailable ? (
                                <span
                                  className="mkn-embed-badge mkn-embed-badge-mod-unavail"
                                  data-testid={`embed-mod-unavail-badge-${binding.code}`}
                                >
                                  {modUnavailableText}
                                </span>
                              ) : null}
                              {isMissing ? (
                                <span
                                  className="mkn-embed-badge mkn-embed-badge-orphan"
                                  data-testid={`embed-missing-badge-${binding.code}`}
                                >
                                  {t("当前配列没有这个键", "Key not on this layout")}
                                </span>
                              ) : null}
                            </button>
                          );
                        })}
                      </div>
                    ) : null;
                    })()}
                </>
              ) : null}
            </section>
              );
            })}
          </div>
        );
      })()}

      <KeycapHoverTooltip data={hoverTip} />
    </div>
  );
}
