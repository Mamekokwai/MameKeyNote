import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
} from "react";
import {
  Copy,
  History,
  Info,
  Keyboard,
  Layers,
  List,
  Moon,
  Mouse,
  PanelLeft,
  Pencil,
  Plus,
  Radio,
  Search,
  Settings,
  SlidersHorizontal,
  Store,
  Sun,
  Target,
  Trash2,
  X,
} from "lucide-react";
import {
  APP_BRAND_NAME,
  addCustomModifier,
  applyBindingLocalePatch,
  canRedoKeymap,
  canUndoKeymap,
  createKeymapHistory,
  GlobalSearchIndex,
  pushKeymapHistory,
  redoKeymapHistory,
  undoKeymapHistory,
  type GlobalSearchAppResult,
  type GlobalSearchBindingResult,
  type KeyboardScalePreset,
  type KeymapHistoryState,
  DEFAULT_REFERENCE_HOTKEY,
  REFERENCE_HOTKEY_CANDIDATES,
  findHotkeyConflicts,
  formatHotkeyConflictMessage,
  clampReferenceWindowScale,
  collectCustomModifiers,
  collectReachableLayoutLayers,
  collectSortedLayers,
  countLegacyFirmwarePlaceholderKeys,
  createEmptyKeymap,
  createStoreClient,
  duplicateKeymap,
  ensureLayoutKeyIds,
  findBinding,
  findKeyDef,
  formatAccessPathLabel,
  formatCompactKeycapLabel,
  formatLayerLabel,
  formatMouseActionLabel,
  formatShortcut,
  generateInlineCodeBlock,
  getBindingsForLayer,
  getLayerKey,
  isMouseActionCode,
  formatLayoutName,
  listLayouts,
  normalizeModifiers,
  removeBinding,
  removeCustomModifier,
  resolveBaseFieldLocale,
  resolveBindingFullAction,
  resolveBindingInLayout,
  renderKeymapSvg,
  resolveKeymapLayout,
  parseKeymapJson,
  resolveUniqueFileName,
  sanitizeAppFileName,
  searchBindings,
  setCategoryColor,
  setCategoryLabel,
  upsertBinding,
  validateNewAppName,
  type KeyboardLayout,
  type Keymap,
  type KeymapSnapshotMeta,
  type ManualKeyMapping,
  type Modifier,
  type ResolvedLocale,
  type SearchMatch,
  type SnapshotReason,
  type StandardModifier,
  type Storage,
  type StoreClient,
  type StoreIndexEntry,
} from "@mamekeynote/core";
import {
  BindingSidebar,
  type BindingLocaleEditPatch,
  type UnrecognizedLayerKeySelection,
} from "./BindingSidebar.js";
import {
  CategoryFilterBar,
  type CategoryFilterChip,
} from "./CategoryFilterBar.js";
import { HistorySnapshotModal } from "./HistorySnapshotModal.js";
import { KeyboardView, type ProjectedKeySelection } from "./KeyboardView.js";
import { LayerOverviewPanel } from "./LayerOverviewPanel.js";
import type {
  PopoverSavePayload,
  PopoverSaveResult,
} from "./KeyBindingPopover.js";
import { StackedKeymapView } from "./StackedKeymapView.js";
import { ModifierBar } from "./ModifierBar.js";
import { MouseActionStrip } from "./MouseActionStrip.js";
import { PracticeSessionBar } from "./PracticeSessionBar.js";
import { TopBar, type CopyCodeBlockMode } from "./TopBar.js";

const LazyAboutView = /*#__PURE__*/ lazy(() =>
  import("./AboutView.js").then((mod) => ({ default: mod.AboutView })),
);
const LazyStoreView = /*#__PURE__*/ lazy(() =>
  import("./StoreView.js").then((mod) => ({ default: mod.StoreView })),
);
const LazyHistoryView = /*#__PURE__*/ lazy(() =>
  import("./HistoryView.js").then((mod) => ({ default: mod.HistoryView })),
);
const LazySettingsView = /*#__PURE__*/ lazy(() =>
  import("./SettingsView.js").then((mod) => ({ default: mod.SettingsView })),
);
const LazyExportImageModal = /*#__PURE__*/ lazy(() =>
  import("./ExportImageModal.js").then((mod) => ({
    default: mod.ExportImageModal,
  })),
);
const LazyKleImportModal = /*#__PURE__*/ lazy(() =>
  import("./KleImportModal.js").then((mod) => ({
    default: mod.KleImportModal,
  })),
);
const LazyGlobalSearchModal = /*#__PURE__*/ lazy(() =>
  import("./GlobalSearchModal.js").then((mod) => ({
    default: mod.GlobalSearchModal,
  })),
);
import {
  QuietButton,
  QuietContextMenu,
  QuietMenu,
  QuietSelect,
  QuietSwitch,
  type QuietContextMenuItem,
  QuietTooltip,
} from "../shared/index.js";
import {
  applyGlobalUiTypography,
  applyThemePreferences,
  applyUiMotionPreference,
  loadThemePreferences,
  resolveThemeVariant,
  saveThemePreferences,
  subscribeSystemThemeChange,
  type ThemePreferences,
} from "../theme/themeController.js";
import { hoverIcons, isUiMotionReduced } from "../utils/iconMotion.js";
import { useSlidingIndicator } from "../hooks/useSlidingIndicator.js";
import type {
  ColorScheme,
  ThemeVariant,
  ThemeVariantPreference,
} from "../theme/presets.js";
import { getResolvedLocale, LocaleContext, pickText } from "../i18n/index.js";
import {
  applyDeviceSettingsPatch,
  loadDeviceSettings,
  resetDeviceSettings,
  saveDeviceSettings,
  type DeviceSettings,
  type ReferenceLayerGlass,
} from "../utils/deviceSettings.js";
import {
  findSettingsCatalogItem,
  normalizeSettingsSection,
  type SettingsSection,
} from "../utils/settingsCatalog.js";
import { allocateCategorySlots } from "../utils/categoryColor.js";
import {
  buildBuiltinSelfKeymap,
  BUILTIN_SELF_APP_ID,
  isBuiltinSelfApp,
  useShortcuts,
} from "../utils/shortcutStore.js";
import { useAppShortcuts } from "../hooks/useAppShortcuts.js";
import { usePracticeSession, type PracticeAnswerEvent } from "../hooks/usePracticeSession.js";
import {
  buildPracticeDeck,
  extractActiveModifiers,
  extractPhysicalCombo,
  isEditableEventTarget,
  STANDARD_MODIFIER_CODES,
} from "../utils/practiceEngine.js";
import {
  useImageExportActions,
  type AppNotice,
} from "../hooks/useImageExportActions.js";
import { useKeymapPersistence } from "../hooks/useKeymapPersistence.js";
import type {
  UpdateChannelConfig,
  UpdateCheckResult,
  UpdateInstaller,
} from "../utils/updateService.js";
import {
  buildAppMatchRulesFromLocalAndStore,
  buildSuggestedPracticePlan,
  canUndoActivityEvent,
  clearKeypressStatsInStats,
  isValidKeypressCode,
  markAppShortcutsOrphaned,
  matchForegroundApp,
  normalizeProcessExeName,
  recordEditInStats,
  recordKeypressBatchInStats,
  recordPracticeAnswerInStats,
  recordPracticeSessionCompletedInStats,
  recordSnapshotCreatedInStats,
  recordStoreImportInStats,
  setKeypressTrackingEnabledInStats,
  type ProcessMatchCandidate,
} from "@mamekeynote/core";
import type { AboutDiagnosticsContext } from "./AboutView.js";
import {
  loadOnboardingCompleted,
  OnboardingModal,
} from "./OnboardingModal.js";
import {
  ReferenceModeView,
  type AmbiguousCandidateItem,
  type ReferenceBounds,
  type ReferenceModeController,
} from "./ReferenceModeView.js";
import { loadActivityHistory, recordActivityEvent, type ActivityEvent } from "../utils/activityHistory.js";
import { initActivityStatsStore, updateActivityStats, getActivityStatsSnapshot, subscribeActivityStats } from "../utils/activityStatsStore.js";

import { type StoreImportConfirmPayload } from "./StoreImportModal.js";

export type AppViewTab = "workbench" | "store" | "history" | "settings" | "about";

export type ResolveObsidianPathResult =
  | { readonly ok: true; readonly relativePath: string }
  | { readonly ok: false; readonly reason: string };

export interface SaveToVaultOptions {
  readonly dirPath?: string;
  readonly conflictPolicy?: "check" | "overwrite" | "rename";
}

export type SaveToVaultResult =
  | { readonly ok: true; readonly relativePath: string }
  | {
      readonly ok: false;
      readonly reason: string;
      readonly conflictDir?: string;
    };

export interface PortableStatus {
  readonly isPortable: boolean;
  readonly dataRoot: string | null;
  readonly readOnlyFallback: boolean;
  readonly canMigrateFromSystem: boolean;
  readonly legacyKeymapCount: number;
  readonly legacySourceDir: string | null;
}

export interface MigratePortableResult {
  readonly copiedKeymaps: number;
  readonly copiedLayouts: number;
}

export interface KeypressTrackerBridge {
  setEnabled(enabled: boolean): Promise<boolean>;
  drainCounts(): Promise<Record<string, number>>;
}

export interface AutostartStatus {
  readonly enabled: boolean;
  readonly silent: boolean;
  readonly supported: boolean;
}

export interface AutostartBridge {
  getStatus(): Promise<AutostartStatus>;
  setConfig(enabled: boolean, silent: boolean): Promise<AutostartStatus>;
}

export interface AppShellProps {
  storage: Storage;
  autoSaveDelayMs?: number;
  /** 可选顶部标题栏插槽（桌面端用于无边框自定义标题栏，Obsidian 插件可留空） */
  titleBar?: ReactNode;
  /** 桌面端专有能力：查找当前文件相对于 Obsidian 仓库根的路径 */
  resolveObsidianPath?: (fileName: string) => Promise<ResolveObsidianPathResult>;
  /** 桌面端专有能力：弹窗选择仓库内目录并写入当前软件 JSON，返回仓库相对路径 */
  saveToPickedVaultDir?: (
    fileName: string,
    keymap: Keymap,
    options?: SaveToVaultOptions,
  ) => Promise<SaveToVaultResult | null>;
  /** 桌面端专有能力：导出当前软件 JSON 到任意位置 */
  exportKeymapToFile?: (
    fileName: string,
    keymap: Keymap,
  ) => Promise<string | null>;
  /** 桌面端专有能力：导出 PNG 文件到任意位置 */
  exportPngToFile?: (
    fileName: string,
    pngBytes: Uint8Array,
  ) => Promise<string | null>;
  /** 桌面端专有能力：导出 SVG 文件到任意位置 */
  exportSvgToFile?: (
    fileName: string,
    svgText: string,
  ) => Promise<string | null>;
  /** 读取数据目录 layouts/ 子目录下的自定义配列 */
  loadCustomLayouts?: () => Promise<{
    readonly layouts: Record<string, KeyboardLayout>;
    readonly errors: Record<string, string>;
  }>;
  /** 保存自定义 KLE 配列到 layouts/ 子目录 */
  saveCustomLayout?: (layout: KeyboardLayout) => Promise<void>;
  /** 删除自定义 KLE 配列（移入回收站） */
  deleteCustomLayout?: (layoutId: string) => Promise<void>;
  /** 可选系统字体列表读取函数（桌面端通过 Rust + 浏览器 API 读取） */
  listSystemFonts?: () => Promise<string[]>;
  /** 可选自定义更新检查器（默认使用 GitHub Releases fetch 检查） */
  onCheckUpdate?: (config: UpdateChannelConfig) => Promise<UpdateCheckResult>;
  /** 桌面端注入的应用内安装器；未注入时只显示下载链接 */
  installer?: UpdateInstaller;
  /** 桌面端便携模式状态（检测到 exe 同级 Data 文件夹时生效） */
  portableStatus?: PortableStatus | null;
  /** 将本机系统目录旧数据安全复制（绝不剪切）到便携目录 */
  onMigratePortableData?: () => Promise<MigratePortableResult>;
  /** 跳过便携模式旧数据迁移提示（从空白开始） */
  onDismissPortableMigration?: () => Promise<void>;
  /** 可选注入的外部链接打开器（桌面端使用系统浏览器打开 https:// 链接） */
  onOpenExternalUrl?: (url: string) => Promise<void> | void;
  /** 桌面端专有能力：在系统文件管理器中打开数据目录 */
  onOpenDataDir?: () => Promise<void> | void;
  /** 可选宿主运行时诊断上下文（系统版本、WebView2 版本等） */
  diagnosticsContext?: AboutDiagnosticsContext;
  /** 可选桌面端查阅模式控制器（单窗口双状态、前台进程识别、全局唤起快捷键） */
  referenceController?: ReferenceModeController;
  /** 可选桌面端全局按键按压次数采集桥（未注入时退化为窗口内 keydown 统计） */
  keypressTracker?: KeypressTrackerBridge;
  /** 外部触发进入查阅模式的递增信号（例如主标题栏按钮） */
  enterReferenceSignal?: number;
  /** 桌面端：外部触发关闭窗口（标题栏叉叉或系统 Alt+F4）的递增信号 */
  closeRequestSignal?: number;
  /** 桌面端：将主窗口缩小隐藏到系统托盘 */
  onHideToTray?: () => Promise<void> | void;
  /** 桌面端：真正退出应用程序 */
  onQuitApp?: () => Promise<void> | void;
  /** 桌面端：开机自启动桥接（含静默启动到托盘） */
  autostartBridge?: AutostartBridge;
  /** 桌面端：开关编辑主窗口系统阴影与 Win11 边框 */
  onSetEditorWindowShadow?: (enabled: boolean) => Promise<void> | void;
  /** 是否在全新安装首次启动时自动弹出 4 步首次启动引导（默认 false，桌面端显式开启） */
  showOnboardingOnFirstRun?: boolean;
  /** 可选注入的快捷键商店客户端（默认使用三源 HTTPS 官方源） */
  storeClient?: StoreClient;
  /**
   * 供宿主壳（如 Tauri 桌面端）注册窗口关闭前的落盘钩子。
   * 返回 true 表示可安全关闭，返回 false 表示保存失败或冲突需阻止关闭。
   */
  onRegisterBeforeClose?: (
    flush: () => Promise<boolean>,
  ) => (() => void) | void;
  /**
   * 供桌面端存储注册自动三方合并回传：自动合并完成后同步更新界面状态。
   */
  onRegisterAutoMerged?: (
    handler: (fileName: string, merged: Keymap) => void,
  ) => (() => void) | void;
}

export function AppShell({
  storage,
  autoSaveDelayMs = 400,
  titleBar,
  resolveObsidianPath,
  saveToPickedVaultDir,
  exportKeymapToFile,
  exportPngToFile,
  exportSvgToFile,
  loadCustomLayouts,
  saveCustomLayout,
  deleteCustomLayout,
  listSystemFonts,
  onCheckUpdate,
  installer,
  portableStatus = null,
  onMigratePortableData,
  onDismissPortableMigration,
  onOpenExternalUrl,
  onOpenDataDir,
  diagnosticsContext,
  referenceController,
  keypressTracker,
  enterReferenceSignal = 0,
  closeRequestSignal = 0,
  onHideToTray,
  onQuitApp,
  autostartBridge,
  onSetEditorWindowShadow,
  showOnboardingOnFirstRun = false,
  storeClient,
  onRegisterBeforeClose,
  onRegisterAutoMerged,
}: AppShellProps) {
  const [activeTab, setActiveTab] = useState<AppViewTab>("workbench");
  const [themePrefs, setThemePrefs] = useState<ThemePreferences>(() =>
    loadThemePreferences(),
  );
  const [resolvedThemeVariant, setResolvedThemeVariant] = useState<ThemeVariant>(
    () => resolveThemeVariant(loadThemePreferences().variant),
  );
  const shortcuts = useShortcuts();

  const [activeMods, setActiveMods] = useState<Modifier[]>([]);
  const [activeLayoutLayer, setActiveLayoutLayer] = useState<number>(0);
  const [selectedCode, setSelectedCode] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [isCreatingApp, setIsCreatingApp] = useState(false);
  const [windowMode, setWindowMode] = useState<"editor" | "reference">("editor");
  const [referenceLocked, setReferenceLocked] = useState(false);
  const defaultStoreClientRef = useRef<StoreClient | null>(null);
  const effectiveStoreClient = useMemo(() => {
    if (storeClient) return storeClient;
    if (!defaultStoreClientRef.current) {
      defaultStoreClientRef.current = createStoreClient();
    }
    return defaultStoreClientRef.current;
  }, [storeClient]);
  const [referenceStoreEntries, setReferenceStoreEntries] = useState<
    readonly StoreIndexEntry[]
  >(() => effectiveStoreClient.readCachedIndex()?.index.keymaps ?? []);
  const [referenceStoreKeymap, setReferenceStoreKeymap] = useState<Keymap | null>(
    null,
  );
  const [referenceStoreEntryId, setReferenceStoreEntryId] = useState<string | null>(
    null,
  );
  const [referenceAppIconDataUrl, setReferenceAppIconDataUrl] = useState<string | null>(
    null,
  );
  const referenceIconCacheRef = useRef<Map<string, string>>(new Map());
  const referenceStoreKeymapCacheRef = useRef<Map<string, Keymap>>(new Map());
  const [referenceOpacity, setReferenceOpacity] = useState<number>(() => {
    try {
      const raw = localStorage.getItem("mamekeynote.reference.opacity.v1");
      const n = raw ? Number(raw) : 94;
      return Number.isFinite(n) ? Math.min(100, Math.max(50, n)) : 94;
    } catch {
      return 94;
    }
  });
  const [referenceClickThrough, setReferenceClickThrough] = useState(false);
  const [referenceLiveMods, setReferenceLiveMods] = useState<Modifier[]>([]);
  const [referenceLivePressedCodes, setReferenceLivePressedCodes] = useState<string[]>([]);
  const [referenceLiveHitCode, setReferenceLiveHitCode] = useState<string | null>(null);
  const [referenceLiveLayer, setReferenceLiveLayer] = useState<number | null>(null);
  const referenceLiveHitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [referenceWindowScale, setReferenceWindowScale] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem("mamekeynote.reference.scale.v1"));
      if (Number.isFinite(saved) && saved >= 70 && saved <= 100) {
        return clampReferenceWindowScale(saved);
      }
    } catch {
      // ignore storage error
    }
    return 100;
  });
  const [referenceIdleCollapse, setReferenceIdleCollapse] = useState<boolean>(() => {
    try {
      return localStorage.getItem("mamekeynote.reference.idleCollapse.v1") === "1";
    } catch {
      return false;
    }
  });
  const [referenceAutoSwitch, setReferenceAutoSwitch] = useState<boolean>(() => {
    try {
      return localStorage.getItem("mamekeynote.reference.autoSwitch.v1") !== "0";
    } catch {
      return true;
    }
  });
  const [referenceHotkey, setReferenceHotkey] = useState<string>(() => {
    try {
      return (
        localStorage.getItem("mamekeynote.reference.hotkey.v1") ??
        DEFAULT_REFERENCE_HOTKEY
      );
    } catch {
      return DEFAULT_REFERENCE_HOTKEY;
    }
  });
  const [referenceHotkeyError, setReferenceHotkeyError] = useState<string | null>(
    null,
  );
  const [referenceHotkeyConflict, setReferenceHotkeyConflict] = useState<
    string | null
  >(null);
  const [referenceUnmatchedExe, setReferenceUnmatchedExe] = useState<
    string | null
  >(null);
  const [referenceUnmatchedStatus, setReferenceUnmatchedStatus] = useState<
    "unmatched" | "ambiguous" | null
  >(null);
  const [referenceAmbiguousCandidates, setReferenceAmbiguousCandidates] =
    useState<readonly AmbiguousCandidateItem[]>([]);
  const [referenceLastFgExe, setReferenceLastFgExe] = useState<string | null>(
    null,
  );
  const [referenceLastMatchReason, setReferenceLastMatchReason] = useState<
    string | null
  >(null);
  const [referenceFocusSearchSignal, setReferenceFocusSearchSignal] = useState(0);
  const savedEditorRef = useRef<{
    fileName: string | null;
    tab: AppViewTab;
  }>({ fileName: null, tab: "workbench" });
  const [onboardingOpen, setOnboardingOpen] = useState<boolean>(
    () => showOnboardingOnFirstRun && !loadOnboardingCompleted(),
  );
  const [portableMigrationBusy, setPortableMigrationBusy] = useState(false);
  const [portableMigrationDismissedLocal, setPortableMigrationDismissedLocal] =
    useState(false);
  const [portableReadOnlyDismissed, setPortableReadOnlyDismissed] =
    useState(false);
  const [radarActive, setRadarActive] = useState(false);
  const [radarHighlightCode, setRadarHighlightCode] = useState<string | null>(
    null,
  );
  const radarTimerRef = useRef<number | null>(null);
  const radarHeldCustomModsRef = useRef<Set<string>>(new Set());
  const radarComboTriggeredRef = useRef(false);

  const [copyNotice, setCopyNotice] = useState<AppNotice | null>(null);
  const [exportImageOpen, setExportImageOpen] = useState(false);
  useEffect(() => {
    if (!copyNotice || copyNotice.tone === "danger") return;
    const timer = window.setTimeout(() => {
      setCopyNotice((prev) => (prev === copyNotice ? null : prev));
    }, 3500);
    return () => window.clearTimeout(timer);
  }, [copyNotice]);
  const inspectorPinnedNarrowRef = useRef(false);
  const [inspectorOpen, setInspectorOpen] = useState<boolean>(() => {
    try {
      if (window.localStorage.getItem("mamekeynote.inspector-open.v1") === "false") return false;
    } catch { /* ignore */ }
    if (typeof window !== "undefined" && window.innerWidth <= 1080) return false;
    return true;
  });
  const handleToggleInspector = useCallback(() => {
    setInspectorOpen((prev) => {
      const next = !prev;
      inspectorPinnedNarrowRef.current = next;
      try {
        window.localStorage.setItem("mamekeynote.inspector-open.v1", String(next));
      } catch { /* ignore */ }
      return next;
    });
  }, []);
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [showOverviewList, setShowOverviewList] = useState(true);
  const [expandAllLayers, setExpandAllLayers] = useState(false);
  const [scrollToCategoryRequest, setScrollToCategoryRequest] = useState<{
    readonly key: string;
    readonly seq: number;
  } | null>(null);
  const handleToggleCategory = useCallback((categoryKey: string) => {
    setSelectedCategories((prev) => {
      if (prev.includes(categoryKey)) {
        return prev.filter((k) => k !== categoryKey);
      }
      setScrollToCategoryRequest((cur) => ({
        key: categoryKey,
        seq: (cur?.seq ?? 0) + 1,
      }));
      return [...prev, categoryKey];
    });
  }, []);
  const handleClearCategories = useCallback(() => {
    setSelectedCategories([]);
  }, []);
  const handleToggleSelectKey = useCallback((code: string) => {
    setSelectedCode((prev) => {
      const next = prev === code ? null : code;
      if (next !== null) setInspectorOpen(true);
      else if (typeof window !== "undefined" && window.innerWidth <= 1080 && !inspectorPinnedNarrowRef.current) setInspectorOpen(false);
      return next;
    });
  }, []);
  const modifierRowRef = useRef<HTMLDivElement | null>(null);
  const modifierBarWrapRef = useRef<HTMLDivElement | null>(null);
  const layoutSelectWrapRef = useRef<HTMLDivElement | null>(null);
  const categoryBarHostRef = useRef<HTMLDivElement | null>(null);
  const [categoryDockFits, setCategoryDockFits] = useState(true);
  const [narrowAutoCollapsed, setNarrowAutoCollapsed] = useState<boolean>(() =>
    typeof window !== "undefined" ? window.innerWidth < 1180 : false,
  );
  const [railLockedCompact, setRailLockedCompact] = useState<boolean>(() =>
    typeof window !== "undefined" ? window.innerWidth <= 1080 : false,
  );
  const [manualNavOverride, setManualNavOverride] = useState<boolean | null>(
    null,
  );
  const pendingNavExpandRef = useRef(false);
  useEffect(() => {
    const onResize = () => {
      const isNarrow = window.innerWidth < 1180;
      const isLocked = window.innerWidth <= 1080;
      setNarrowAutoCollapsed(isNarrow);
      setRailLockedCompact(isLocked);
      if (!isLocked && pendingNavExpandRef.current) {
        pendingNavExpandRef.current = false;
        setCopyNotice(null);
        setManualNavOverride(isNarrow ? true : null);
        setDeviceSettings((prev) => {
          if (prev.navExpanded) return prev;
          const next = { ...prev, navExpanded: true };
          saveDeviceSettings(next, "desktop");
          return next;
        });
        return;
      }
      if (!isNarrow) setManualNavOverride(null);
      if (!isLocked) {
        inspectorPinnedNarrowRef.current = false;
        try {
          if (window.localStorage.getItem("mamekeynote.inspector-open.v1") !== "false") setInspectorOpen(true);
        } catch { setInspectorOpen(true); }
      }
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  const [pendingLegacyLocaleEdit, setPendingLegacyLocaleEdit] = useState<{
    readonly fileName: string;
    readonly patch: BindingLocaleEditPatch;
  } | null>(null);
  const skippedLegacyLocaleFilesRef = useRef<Set<string>>(new Set());
  const [globalSearchOpen, setGlobalSearchOpen] = useState(false);
  const [globalSearchSection, setGlobalSearchSection] =
    useState<SettingsSection>("appearance");
  const [highlightedSettingId, setHighlightedSettingId] = useState<
    string | null
  >(null);
  const globalSearchIndexRef = useRef<GlobalSearchIndex | null>(null);
  if (!globalSearchIndexRef.current) {
    globalSearchIndexRef.current = new GlobalSearchIndex(storage);
  }
  const openGlobalSearch = useCallback(() => {
    void globalSearchIndexRef.current?.ensureBuilt();
    setGlobalSearchOpen(true);
  }, []);

  // 全局搜索关闭且未处于查阅模式时，60 秒后自动释放跨软件索引缓存，降低常驻内存
  useEffect(() => {
    if (globalSearchOpen || windowMode === "reference") return;
    const timer = window.setTimeout(() => {
      globalSearchIndexRef.current?.invalidate();
    }, 60_000);
    return () => window.clearTimeout(timer);
  }, [globalSearchOpen, windowMode]);
  const resetSelection = useCallback(() => {
    setSelectedCode(null);
    setSearchQuery("");
  }, []);

  const [deviceSettings, setDeviceSettings] = useState<DeviceSettings>(() =>
    loadDeviceSettings("desktop"),
  );
  const resolvedLocale = useMemo(
    () => getResolvedLocale(deviceSettings.locale),
    [deviceSettings.locale],
  );

  const hasUnsnapshottedChangesRef = useRef(false);
  const lastSnapshotTimeByAppRef = useRef<Map<string, number>>(new Map());
  const snapshotContextRef = useRef<{
    fileName: string | null;
    keymap: Keymap | null;
    enabled: boolean;
    maxCount: number;
    maxTotalMb: number;
  }>({
    fileName: null,
    keymap: null,
    enabled: deviceSettings.autoSnapshotEnabled,
    maxCount: deviceSettings.autoSnapshotMaxCount,
    maxTotalMb: deviceSettings.autoSnapshotMaxTotalMb,
  });

  const saveSnapshotSafe = useCallback(
    async (
      fileName: string,
      data: Keymap,
      reason: SnapshotReason,
      options?: { throttleMs?: number; bypassEnabled?: boolean },
    ): Promise<KeymapSnapshotMeta | null> => {
      if (typeof storage.saveSnapshot !== "function") return null;
      const ctx = snapshotContextRef.current;
      if (!options?.bypassEnabled && !ctx.enabled) return null;
      if (options?.throttleMs && options.throttleMs > 0) {
        const lastTs = lastSnapshotTimeByAppRef.current.get(fileName) ?? 0;
        if (Date.now() - lastTs < options.throttleMs) {
          return null;
        }
      }
      try {
        const meta = await storage.saveSnapshot(fileName, data, {
          reason,
          maxCount: ctx.maxCount,
          maxTotalBytes: ctx.maxTotalMb * 1024 * 1024,
        });
        if (meta) {
          lastSnapshotTimeByAppRef.current.set(fileName, Date.now());
          if (snapshotContextRef.current.fileName === fileName) {
            hasUnsnapshottedChangesRef.current = false;
          }
          updateActivityStats((prev) => recordSnapshotCreatedInStats(prev, meta.createdAt));
        }
        return meta;
      } catch {
        return null;
      }
    },
    [storage],
  );

  const registerBeforeCloseWithSnapshot = useCallback(
    (flush: () => Promise<boolean>) => {
      if (!onRegisterBeforeClose) return undefined;
      return onRegisterBeforeClose(async () => {
        const ctx = snapshotContextRef.current;
        if (hasUnsnapshottedChangesRef.current && ctx.fileName && ctx.keymap) {
          await saveSnapshotSafe(ctx.fileName, ctx.keymap, "before-exit");
        }
        return flush();
      });
    },
    [onRegisterBeforeClose, saveSnapshotSafe],
  );

  const {
    apps,
    setApps,
    currentAppFile,
    setCurrentAppFile,
    keymap: persistedKeymap,
    setKeymap,
    isLoadingFile,
    dataDir,
    setDataDir,
    saveStatus,
    setSaveStatus,
    loadError,
    setLoadError,
    saveError,
    setSaveError,
    conflictMessage,
    setConflictMessage,
    pendingSaveRef,
    isCorruptedRef,
    clearDebounceTimer,
    flushPendingSave,
    scheduleAutoSave,
    loadAppFile,
    refreshDirectoryAndApps,
    handleResolveConflictReload,
    handleResolveConflictOverwrite,
    handleRetrySave,
  } = useKeymapPersistence({
    storage,
    autoSaveDelayMs,
    globalSearchIndexRef,
    onResetSelection: resetSelection,
    onNotice: setCopyNotice,
    onRegisterBeforeClose: onRegisterBeforeClose
      ? registerBeforeCloseWithSnapshot
      : undefined,
    onRegisterAutoMerged,
    locale: resolvedLocale,
  });

  const [activityStatsRev, setActivityStatsRev] = useState(0);
  const keypressBufferRef = useRef<Record<string, number>>({});
  useEffect(() => {
    const adapter =
      typeof storage.listActivityFiles === "function" &&
      typeof storage.readActivityFile === "function" &&
      typeof storage.writeActivityFile === "function" &&
      typeof storage.renameActivityFile === "function"
        ? {
            getDataDir: () => storage.getDataDir?.() ?? Promise.resolve(""),
            listActivityFiles: () => storage.listActivityFiles!(),
            readActivityFile: (fn: string) => storage.readActivityFile!(fn),
            writeActivityFile: (fn: string, content: string) => storage.writeActivityFile!(fn, content),
            renameActivityFile: (from: string, to: string) => storage.renameActivityFile!(from, to),
          }
        : null;
    void initActivityStatsStore(adapter);
    return subscribeActivityStats(() => setActivityStatsRev((n) => n + 1));
  }, [dataDir, storage]);

  const keypressTrackingEnabled = useMemo(() => {
    void activityStatsRev;
    return Boolean(getActivityStatsSnapshot().stats.keypressTrackingEnabled);
  }, [activityStatsRev]);

  const flushKeypressCounts = useCallback(async () => {
    if (keypressTracker) {
      try {
        const counts = await keypressTracker.drainCounts();
        if (counts && Object.keys(counts).length > 0) {
          updateActivityStats((prev) => recordKeypressBatchInStats(prev, counts));
        }
      } catch {
        // 忽略偶发 IPC 错误，下一轮继续刷新
      }
      return;
    }
    const buf = keypressBufferRef.current;
    if (Object.keys(buf).length === 0) return;
    keypressBufferRef.current = {};
    updateActivityStats((prev) => recordKeypressBatchInStats(prev, buf));
  }, [keypressTracker]);

  useEffect(() => {
    if (!keypressTrackingEnabled) {
      if (keypressTracker) {
        void keypressTracker.setEnabled(false).catch(() => {});
      }
      return;
    }
    if (keypressTracker) {
      void keypressTracker.setEnabled(true).catch(() => {});
    }
    const onKeyDown = keypressTracker
      ? null
      : (e: KeyboardEvent) => {
          if (e.repeat || e.isComposing) return;
          if (!isValidKeypressCode(e.code)) return;
          const buf = keypressBufferRef.current;
          buf[e.code] = (buf[e.code] ?? 0) + 1;
        };
    if (onKeyDown) {
      window.addEventListener("keydown", onKeyDown, true);
    }
    const onVisChange = () => {
      if (document.visibilityState === "hidden") void flushKeypressCounts();
    };
    const onBeforeUnload = () => {
      void flushKeypressCounts();
    };
    document.addEventListener("visibilitychange", onVisChange);
    window.addEventListener("beforeunload", onBeforeUnload);
    const timer = window.setInterval(() => {
      void flushKeypressCounts();
    }, 4000);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisChange);
      window.removeEventListener("beforeunload", onBeforeUnload);
      if (onKeyDown) {
        window.removeEventListener("keydown", onKeyDown, true);
      }
    };
  }, [flushKeypressCounts, keypressTracker, keypressTrackingEnabled]);

  useEffect(() => {
    if (activeTab === "history" && keypressTrackingEnabled) {
      void flushKeypressCounts();
    }
  }, [activeTab, flushKeypressCounts, keypressTrackingEnabled]);

  const handleToggleKeypressTracking = useCallback(
    async (enabled: boolean) => {
      if (!enabled) {
        await flushKeypressCounts();
        if (keypressTracker) {
          try {
            await keypressTracker.setEnabled(false);
          } catch {
            // ignore
          }
        }
      }
      updateActivityStats((prev) => setKeypressTrackingEnabledInStats(prev, enabled));
    },
    [flushKeypressCounts, keypressTracker],
  );

  const handleClearKeypressStats = useCallback(async () => {
    keypressBufferRef.current = {};
    if (keypressTracker) {
      try {
        await keypressTracker.drainCounts();
      } catch {
        // ignore
      }
    }
    updateActivityStats((prev) => clearKeypressStatsInStats(prev));
  }, [keypressTracker]);

  const [selfAppLayoutId, setSelfAppLayoutId] = useState<string>("ansi-87");
  const isViewingSelfApp = isBuiltinSelfApp(currentAppFile);
  const keymap = useMemo(
    () =>
      isViewingSelfApp
        ? buildBuiltinSelfKeymap(shortcuts, selfAppLayoutId)
        : persistedKeymap,
    [isViewingSelfApp, shortcuts, selfAppLayoutId, persistedKeymap],
  );
  const topBarApps = useMemo(
    () => [BUILTIN_SELF_APP_ID, ...apps],
    [apps],
  );
  const handleOpenBuiltinShortcutSettings = useCallback(() => {
    setActiveTab("settings");
    setGlobalSearchSection("shortcuts");
  }, []);

  snapshotContextRef.current = {
    fileName: isViewingSelfApp ? null : currentAppFile,
    keymap: isViewingSelfApp ? null : persistedKeymap,
    enabled: deviceSettings.autoSnapshotEnabled,
    maxCount: deviceSettings.autoSnapshotMaxCount,
    maxTotalMb: deviceSettings.autoSnapshotMaxTotalMb,
  };

  // 定时自动历史快照（每 10 分钟，仅在存在未快照改动时落盘）
  useEffect(() => {
    if (
      !deviceSettings.autoSnapshotEnabled ||
      typeof storage.saveSnapshot !== "function"
    ) {
      return;
    }
    const timer = window.setInterval(() => {
      const ctx = snapshotContextRef.current;
      if (hasUnsnapshottedChangesRef.current && ctx.fileName && ctx.keymap) {
        void saveSnapshotSafe(ctx.fileName, ctx.keymap, "periodic");
      }
    }, 10 * 60 * 1000);
    return () => window.clearInterval(timer);
  }, [deviceSettings.autoSnapshotEnabled, saveSnapshotSafe, storage]);

  // 通知条自动消失（用于删除后的 8 秒「已删除 · 撤销」提示）
  useEffect(() => {
    if (!copyNotice?.autoDismissMs) return;
    const active = copyNotice;
    const timer = window.setTimeout(() => {
      setCopyNotice((cur) => (cur === active ? null : cur));
    }, active.autoDismissMs);
    return () => window.clearTimeout(timer);
  }, [copyNotice]);

  const handleUpdateDeviceSettings = useCallback(
    (patch: Partial<DeviceSettings>) => {
      setDeviceSettings((prev) => {
        const next = applyDeviceSettingsPatch(prev, patch);
        saveDeviceSettings(next, "desktop");
        return next;
      });
    },
    [],
  );

  const handleResetDeviceSettings = useCallback(() => {
    const next = resetDeviceSettings("desktop");
    setDeviceSettings(next);
  }, []);

  // Argus 撤销/重做栈（50 步）：绑定当前软件文件名并在异步切换窗口期冻结，杜绝跨软件串档。
  const [historySlot, setHistorySlot] = useState<{
    readonly fileName: string | null;
    readonly state: KeymapHistoryState;
  }>(() => ({
    fileName: null,
    state: createKeymapHistory(createEmptyKeymap("")),
  }));
  const lastMutationRef = useRef<{
    readonly fileName: string | null;
    readonly keymap: Keymap | null;
  }>({ fileName: null, keymap: null });

  useEffect(() => {
    if (isLoadingFile || !keymap || !currentAppFile) return;
    if (
      lastMutationRef.current.fileName === currentAppFile &&
      lastMutationRef.current.keymap === keymap &&
      historySlot.fileName === currentAppFile
    ) {
      return;
    }
    if (
      historySlot.fileName === currentAppFile &&
      historySlot.state.present === keymap
    ) {
      return;
    }
    setHistorySlot({
      fileName: currentAppFile,
      state: createKeymapHistory(keymap),
    });
  }, [
    currentAppFile,
    historySlot.fileName,
    historySlot.state.present,
    isLoadingFile,
    keymap,
  ]);

  const isHistoryBound = Boolean(
    !isLoadingFile &&
      keymap &&
      currentAppFile &&
      historySlot.fileName === currentAppFile,
  );

  const commitKeymapMutation = useCallback(
    (nextKeymap: Keymap, coalesceKey?: string) => {
      if (isLoadingFile) return;
      lastMutationRef.current = {
        fileName: currentAppFile,
        keymap: nextKeymap,
      };
      setHistorySlot((prev) => ({
        fileName: currentAppFile,
        state:
          prev.fileName === currentAppFile
            ? pushKeymapHistory(prev.state, nextKeymap, { coalesceKey })
            : pushKeymapHistory(
                createKeymapHistory(keymap ?? nextKeymap),
                nextKeymap,
                { coalesceKey },
              ),
      }));
      setKeymap(nextKeymap);
      hasUnsnapshottedChangesRef.current = true;
      if (currentAppFile) {
        scheduleAutoSave(currentAppFile, nextKeymap);
      }
    },
    [currentAppFile, isLoadingFile, keymap, scheduleAutoSave, setKeymap],
  );

  const handleUndo = useCallback(() => {
    if (
      !isHistoryBound ||
      !currentAppFile ||
      !canUndoKeymap(historySlot.state)
    ) {
      return;
    }
    const nextState = undoKeymapHistory(historySlot.state);
    lastMutationRef.current = {
      fileName: currentAppFile,
      keymap: nextState.present,
    };
    setHistorySlot({ fileName: currentAppFile, state: nextState });
    setKeymap(nextState.present);
    hasUnsnapshottedChangesRef.current = true;
    scheduleAutoSave(currentAppFile, nextState.present);
  }, [
    currentAppFile,
    historySlot.state,
    isHistoryBound,
    scheduleAutoSave,
    setKeymap,
  ]);

  const handleUndoRef = useRef(handleUndo);
  handleUndoRef.current = handleUndo;
  const layoutRef = useRef<KeyboardLayout | undefined>(undefined);

  const handleRedo = useCallback(() => {
    if (
      !isHistoryBound ||
      !currentAppFile ||
      !canRedoKeymap(historySlot.state)
    ) {
      return;
    }
    const nextState = redoKeymapHistory(historySlot.state);
    lastMutationRef.current = {
      fileName: currentAppFile,
      keymap: nextState.present,
    };
    setHistorySlot({ fileName: currentAppFile, state: nextState });
    setKeymap(nextState.present);
    scheduleAutoSave(currentAppFile, nextState.present);
  }, [
    currentAppFile,
    historySlot.state,
    isHistoryBound,
    scheduleAutoSave,
    setKeymap,
  ]);

  const [kleImportOpen, setKleImportOpen] = useState(false);
  const [editingCustomLayout, setEditingCustomLayout] =
    useState<KeyboardLayout | null>(null);
  const [deletingCustomLayout, setDeletingCustomLayout] =
    useState<KeyboardLayout | null>(null);
  const [deletingCustomLayoutBusy, setDeletingCustomLayoutBusy] =
    useState(false);
  const [kleImportBusy, setKleImportBusy] = useState(false);
  const [customLayouts, setCustomLayouts] = useState<
    Record<string, KeyboardLayout>
  >({});
  const [corruptedLayoutErrors, setCorruptedLayoutErrors] = useState<
    Record<string, string>
  >({});

  const refreshCustomLayouts = useCallback(async () => {
    if (!loadCustomLayouts) return;
    try {
      const loaded = await loadCustomLayouts();
      setCustomLayouts(loaded.layouts);
      setCorruptedLayoutErrors(loaded.errors);
    } catch {
      // 忽略读取异常，保持现有状态
    }
  }, [loadCustomLayouts]);

  useEffect(() => {
    void refreshCustomLayouts();
  }, [refreshCustomLayouts, dataDir]);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const newAppButtonRef = useRef<HTMLButtonElement | null>(null);
  const [builtinEditHintOpen, setBuiltinEditHintOpen] = useState(false);
  const builtinEditHintTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );

  const handleAttemptEditBuiltinApp = useCallback(() => {
    setBuiltinEditHintOpen(true);
    newAppButtonRef.current?.focus();
    if (builtinEditHintTimerRef.current) {
      clearTimeout(builtinEditHintTimerRef.current);
    }
    builtinEditHintTimerRef.current = setTimeout(() => {
      setBuiltinEditHintOpen(false);
      builtinEditHintTimerRef.current = null;
    }, 5000);
  }, []);

  useEffect(() => {
    if (!isViewingSelfApp) {
      setBuiltinEditHintOpen(false);
      if (builtinEditHintTimerRef.current) {
        clearTimeout(builtinEditHintTimerRef.current);
        builtinEditHintTimerRef.current = null;
      }
    }
  }, [isViewingSelfApp]);

  useEffect(() => {
    return () => {
      if (builtinEditHintTimerRef.current) {
        clearTimeout(builtinEditHintTimerRef.current);
      }
    };
  }, []);
  const importJsonInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const resolved = applyThemePreferences(themePrefs);
    setResolvedThemeVariant(resolved);
    saveThemePreferences(themePrefs);
    if (themePrefs.variant !== "auto") return;
    return subscribeSystemThemeChange(() => {
      const nextResolved = applyThemePreferences(themePrefs);
      setResolvedThemeVariant(nextResolved);
    });
  }, [themePrefs]);

  // 全局界面字体、基础字号与缩放实时生效（对齐 Argus 外观引擎）。
  useEffect(() => {
    applyGlobalUiTypography({
      uiFontFamily: deviceSettings.uiFontFamily,
      monoFontFamily: deviceSettings.monoFontFamily,
      uiFontSize: deviceSettings.uiFontSize,
      uiScale: deviceSettings.uiScale,
    });
  }, [
    deviceSettings.uiFontFamily,
    deviceSettings.monoFontFamily,
    deviceSettings.uiFontSize,
    deviceSettings.uiScale,
    resolvedThemeVariant,
    themePrefs.scheme,
  ]);

  // 界面动画开关实时生效（auto 模式下跟随系统 prefers-reduced-motion 变化）
  useEffect(() => {
    applyUiMotionPreference(deviceSettings.uiMotion);
    if (
      deviceSettings.uiMotion !== "auto" ||
      typeof window === "undefined" ||
      typeof window.matchMedia !== "function"
    ) {
      return;
    }
    try {
      const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
      const onChange = () => applyUiMotionPreference("auto");
      if (typeof mq.addEventListener === "function") {
        mq.addEventListener("change", onChange);
        return () => mq.removeEventListener("change", onChange);
      }
    } catch {
      // ignore matchMedia errors in restricted hosts
    }
  }, [deviceSettings.uiMotion]);

  const navRailRef = useRef<HTMLElement | null>(null);
  useSlidingIndicator(navRailRef, activeTab, "y", ".qp-nav-btn-active");

  // 方向感知页面切换动效（对标 Argus widgets.rs PAGE_ENTER = 250ms ease_enter，不淡入、按导航方向纯位移）
  const pageStageRef = useRef<HTMLDivElement | null>(null);
  const prevTabRef = useRef<AppViewTab>(activeTab);
  useEffect(() => {
    const prev = prevTabRef.current;
    prevTabRef.current = activeTab;
    if (prev === activeTab || isUiMotionReduced()) return;
    const el = pageStageRef.current;
    if (!el || typeof el.animate !== "function") return;
    const order: readonly AppViewTab[] = ["workbench", "store", "history", "settings", "about"];
    const dir = order.indexOf(activeTab) >= order.indexOf(prev) ? 1 : -1;
    const fromTransform =
      deviceSettings.navPosition === "top"
        ? `translateX(${dir * 32}px)`
        : `translateY(${dir * 24}px)`;
    el.animate(
      [{ transform: fromTransform }, { transform: "translate(0px, 0px)" }],
      { duration: 250, easing: "cubic-bezier(0.33, 1, 0.68, 1)" },
    );
  }, [activeTab, deviceSettings.navPosition]);

  const handleChangeVariant = useCallback((variant: ThemeVariantPreference) => {
    setThemePrefs((prev) => ({ ...prev, variant }));
  }, []);

  const handleChangeScheme = useCallback((scheme: ColorScheme) => {
    setThemePrefs((prev) => ({ ...prev, scheme }));
  }, []);

  const handleToggleMod = useCallback((mod: Modifier) => {
    setActiveMods((prev) =>
      prev.includes(mod)
        ? prev.filter((item) => item !== mod)
        : normalizeModifiers([...prev, mod]),
    );
  }, []);

  const handleAddCustomModifier = useCallback(
    (code: string) => {
      if (!keymap || !currentAppFile) return;
      const nextKeymap = addCustomModifier(keymap, code);
      if (nextKeymap === keymap) return;
      setActiveMods(normalizeModifiers([code]));
      commitKeymapMutation(nextKeymap);
    },
    [commitKeymapMutation, currentAppFile, keymap],
  );

  const handleRemoveCustomModifier = useCallback(
    (code: string) => {
      if (!keymap || !currentAppFile) return;
      const nextKeymap = removeCustomModifier(keymap, code);
      if (nextKeymap === keymap) return;
      setActiveMods((prev) => prev.filter((m) => m !== code));
      commitKeymapMutation(nextKeymap);
    },
    [commitKeymapMutation, currentAppFile, keymap],
  );

  const handleChangeCategoryColor = useCallback(
    (category: string, hexColor: string | null) => {
      if (!keymap || !currentAppFile) return;
      const nextKeymap = setCategoryColor(keymap, category, hexColor);
      if (nextKeymap === keymap) return;
      commitKeymapMutation(nextKeymap);
    },
    [commitKeymapMutation, currentAppFile, keymap],
  );

  const handleDeleteBinding = useCallback(() => {
    if (!keymap || !currentAppFile || !selectedCode || isCorruptedRef.current) {
      return;
    }
    const nextKeymap = removeBinding(keymap, activeMods, selectedCode);
    if (nextKeymap === keymap) return;
    void saveSnapshotSafe(currentAppFile, keymap, "before-delete", {
      throttleMs: 60_000,
    });
    const currentLayout = layoutRef.current;
    const keyLabel = isMouseActionCode(selectedCode)
      ? formatMouseActionLabel(selectedCode, resolvedLocale)
      : (currentLayout
          ? (findKeyDef(currentLayout, selectedCode)?.label ?? selectedCode)
          : selectedCode);
    const shortcutText = formatShortcut(activeMods, keyLabel, currentLayout);
    const deletedBinding = findBinding(keymap, activeMods, selectedCode) ?? null;
    commitKeymapMutation(nextKeymap);
    if (!isViewingSelfApp && deletedBinding) {
      const layerKey = getLayerKey(activeMods);
      recordActivityEvent({
        kind: "keymap_edit", editSubtype: "binding", layerKey, code: selectedCode,
        title: `删除了 ${shortcutText}「${deletedBinding.action || selectedCode}」`,
        titleEn: `Deleted ${shortcutText} (${deletedBinding.action || selectedCode})`,
        appFile: currentAppFile, appName: keymap.app,
        undoPatch: { layerKey, mods: [...activeMods], code: selectedCode, before: deletedBinding, after: null },
      });
      updateActivityStats((prev) => recordEditInStats(prev, { appId: currentAppFile, kind: "removed", mods: activeMods, code: selectedCode }));
    }
    setCopyNotice({
      tone: "ready",
      message: pickText(
        resolvedLocale,
        `已删除「${shortcutText}」`,
        `Deleted "${shortcutText}"`,
      ),
      actionLabel: pickText(resolvedLocale, "撤销", "Undo"),
      onAction: () => handleUndoRef.current(),
      autoDismissMs: 15000,
    });
  }, [
    activeMods,
    commitKeymapMutation,
    currentAppFile,
    isCorruptedRef,
    keymap,
    resolvedLocale,
    saveSnapshotSafe,
    selectedCode,
  ]);

  const handleDeleteLayer = useCallback(
    (targetMods: Modifier[]) => {
      if (!keymap || !currentAppFile || isCorruptedRef.current) {
        return;
      }
      const targetKey = getLayerKey(targetMods);
      const nextBindings = keymap.bindings.filter(
        (b) => getLayerKey(b.mods) !== targetKey,
      );
      const removedCount = keymap.bindings.length - nextBindings.length;
      if (getLayerKey(activeMods) === targetKey) {
        setActiveMods([]);
        setSelectedCode(null);
      }
      if (removedCount === 0) {
        return;
      }
      void saveSnapshotSafe(currentAppFile, keymap, "before-clear-layer", {
        throttleMs: 60_000,
      });
      const nextKeymap: Keymap = {
        ...keymap,
        bindings: nextBindings,
      };
      commitKeymapMutation(nextKeymap);
      recordActivityEvent({
        kind: "keymap_edit", editSubtype: "clear-layer", layerKey: targetKey,
        title: `清空了「${formatLayerLabel(targetMods, resolvedLocale, layoutRef.current)}」层（${removedCount} 条）`,
        titleEn: `Cleared layer "${formatLayerLabel(targetMods, resolvedLocale, layoutRef.current)}" (${removedCount} keys)`,
        appFile: currentAppFile, appName: keymap.app,
      });
      const layerLabel = formatLayerLabel(
        targetMods,
        resolvedLocale,
        layoutRef.current,
      );
      setCopyNotice({
        tone: "ready",
        message: pickText(
          resolvedLocale,
          `已删除「${layerLabel}」层的 ${removedCount} 条快捷键`,
          `Deleted ${removedCount} shortcuts in "${layerLabel}"`,
        ),
        actionLabel: pickText(resolvedLocale, "撤销", "Undo"),
        onAction: () => handleUndoRef.current(),
        autoDismissMs: 15000,
      });
    },
    [
      activeMods,
      commitKeymapMutation,
      currentAppFile,
      isCorruptedRef,
      keymap,
      resolvedLocale,
      saveSnapshotSafe,
    ],
  );

  const handleSelectSingleMod = useCallback((mod: Modifier) => {
    setActiveMods((prev) =>
      prev.length === 1 && prev[0] === mod ? [] : [mod],
    );
  }, []);

  const handleToggleThemeVariant = useCallback(() => {
    setThemePrefs((prev) => ({
      ...prev,
      variant: resolveThemeVariant(prev.variant) === "light" ? "dark" : "light",
    }));
  }, []);
  const handleOpenWorkbenchTab = useCallback(() => setActiveTab("workbench"), []);
  const handleOpenSettingsTab = useCallback(() => setActiveTab("settings"), []);
  const handleCloseGlobalSearch = useCallback(() => setGlobalSearchOpen(false), []);
  const handleStartCreateApp = useCallback(() => setIsCreatingApp(true), []);
  const handleClearActiveMods = useCallback(() => setActiveMods([]), []);
  const handleSaveNowShortcut = useCallback(() => {
    void flushPendingSave();
  }, [flushPendingSave]);

  useAppShortcuts({
    shortcuts,
    globalSearchOpen,
    searchInputRef,
    onSaveNow: handleSaveNowShortcut,
    onOpenWorkbench: handleOpenWorkbenchTab,
    onOpenSettings: handleOpenSettingsTab,
    onOpenGlobalSearch: openGlobalSearch,
    onCloseGlobalSearch: handleCloseGlobalSearch,
    onToggleTheme: handleToggleThemeVariant,
    onStartCreateApp: handleStartCreateApp,
    onClearLayer: handleClearActiveMods,
    onToggleMod: handleToggleMod,
    onSelectSingleMod: handleSelectSingleMod,
    onDeleteBinding: handleDeleteBinding,
    onUndo: handleUndo,
    onRedo: handleRedo,
  });

  const handleSelectApp = useCallback(
    async (nextFileName: string) => {
      if (nextFileName === currentAppFile) {
        return;
      }
      if (
        !isViewingSelfApp &&
        hasUnsnapshottedChangesRef.current &&
        currentAppFile &&
        keymap
      ) {
        await saveSnapshotSafe(currentAppFile, keymap, "before-switch");
      }
      const ok = await flushPendingSave();
      if (!ok) {
        return;
      }
      hasUnsnapshottedChangesRef.current = false;
      if (isBuiltinSelfApp(nextFileName)) {
        setCurrentAppFile(BUILTIN_SELF_APP_ID);
        setActiveMods([]);
        setSelectedCode(null);
        setSelectedPhysicalKeyId(null);
        setSearchQuery("");
        setLoadError(null);
        setSaveError(null);
        return;
      }
      await loadAppFile(nextFileName);
    },
    [
      currentAppFile,
      flushPendingSave,
      isViewingSelfApp,
      keymap,
      loadAppFile,
      saveSnapshotSafe,
      setCurrentAppFile,
      setLoadError,
      setSaveError,
    ],
  );

  const handleLoadAppForStore = useCallback(
    async (fileName: string): Promise<Keymap> => {
      if (fileName === currentAppFile && keymap) {
        return keymap;
      }
      return storage.load(fileName);
    },
    [currentAppFile, keymap, storage],
  );

  const handleImportFromStore = useCallback(
    async (payload: StoreImportConfirmPayload): Promise<string | null> => {
      const flushed = await flushPendingSave();
      if (!flushed) {
        return "当前文件尚未成功保存，请先处理保存错误或冲突后再导入";
      }

      if (payload.mode === "merge") {
        try {
          const existing =
            payload.fileName === currentAppFile && keymap
              ? keymap
              : await storage.load(payload.fileName);
          await saveSnapshotSafe(payload.fileName, existing, "before-import");
        } catch {
          // ignore snapshot error before import
        }
      }

      try {
        await storage.save(payload.fileName, payload.keymap);
      } catch (error) {
        const detail = error instanceof Error ? error.message : String(error);
        return `写入本地失败：${detail}`;
      }

      globalSearchIndexRef.current?.upsertApp(payload.fileName, payload.keymap);

      recordActivityEvent({
        kind: "store_import",
        title:
          payload.mode === "merge"
            ? `合并商店键位：${payload.keymap.app}`
            : `导入商店键位：${payload.keymap.app}`,
        titleEn:
          payload.mode === "merge"
            ? `Merged store keymap: ${payload.keymap.app}`
            : `Imported store keymap: ${payload.keymap.app}`,
        detail: `共 ${payload.keymap.bindings.length} 条快捷键`,
        detailEn: `${payload.keymap.bindings.length} shortcuts total`,
        appFile: payload.fileName,
        appName: payload.keymap.app,
        ...(payload.mode === "merge" && payload.overwrittenCount > 0 ? { editSubtype: "store-overwrite-merge" as const } : {}),
      });
      if (payload.storeMeta) {
        const sm = payload.storeMeta;
        updateActivityStats((prev) =>
          recordStoreImportInStats(prev, {
            appFile: payload.fileName,
            appName: payload.keymap.app,
            storeId: sm.storeId,
            appId: sm.appId,
            appVersion: sm.appVersion,
            revision: sm.revision,
            updatedAt: sm.updatedAt,
            importedAt: new Date().toISOString(),
            bindingCount: payload.keymap.bindings.length,
          }),
        );
      }

      setApps((prev) => {
        if (prev.includes(payload.fileName)) return prev;
        return [...prev, payload.fileName].sort((a, b) =>
          a.localeCompare(b, "zh-Hans-CN"),
        );
      });
      isCorruptedRef.current = false;
      setCurrentAppFile(payload.fileName);
      setKeymap(payload.keymap);
      setActiveMods([]);
      setSelectedCode(null);
      setSearchQuery("");
      setLoadError(null);
      setSaveError(null);
      setConflictMessage(null);
      setSaveStatus("saved");
      setActiveTab("workbench");

      const activeLocale = getResolvedLocale(deviceSettings.locale);
      if (payload.mode === "create") {
        setCopyNotice({
          tone: "ready",
          message: pickText(
            activeLocale,
            `已从商店导入「${payload.fileName}」（共 ${payload.addedCount} 条快捷键）`,
            `Imported "${payload.fileName}" from Store (${payload.addedCount} shortcuts)`,
          ),
        });
      } else {
        setCopyNotice({
          tone: "ready",
          message: pickText(
            activeLocale,
            `已合并到「${payload.fileName}」：新增 ${payload.addedCount} 条，保留本地冲突 ${payload.keptLocalCount} 条${payload.overwrittenCount > 0 ? `，覆盖 ${payload.overwrittenCount} 条` : ""}`,
            `Merged into "${payload.fileName}": +${payload.addedCount} added, ${payload.keptLocalCount} local conflicts kept${payload.overwrittenCount > 0 ? `, ${payload.overwrittenCount} overwritten` : ""}`,
          ),
        });
      }
      return null;
    },
    [
      deviceSettings.locale,
      flushPendingSave,
      globalSearchIndexRef,
      isCorruptedRef,
      setApps,
      setConflictMessage,
      setCurrentAppFile,
      setKeymap,
      setLoadError,
      setSaveError,
      setSaveStatus,
      storage,
    ],
  );

  const handleCreateApp = useCallback(
    async (rawName: string): Promise<string | null> => {
      const validation = validateNewAppName(rawName, apps);
      if (!validation.ok) {
        return validation.error;
      }

      const flushed = await flushPendingSave();
      if (!flushed) {
        return "当前文件尚未成功保存，请先处理保存错误或冲突后再新建软件";
      }

      const nextKeymap = createEmptyKeymap(
        validation.appName,
        undefined,
        getResolvedLocale(deviceSettings.locale),
      );
      try {
        await storage.save(validation.fileName, nextKeymap);
      } catch (error) {
        const detail = error instanceof Error ? error.message : String(error);
        return `创建软件失败：${detail}`;
      }
      globalSearchIndexRef.current?.upsertApp(validation.fileName, nextKeymap);

      const updatedApps = [...apps, validation.fileName].sort((a, b) =>
        a.localeCompare(b, "zh-Hans-CN"),
      );
      setApps(updatedApps);
      isCorruptedRef.current = false;
      setCurrentAppFile(validation.fileName);
      setKeymap(nextKeymap);
      setActiveMods([]);
      setSelectedCode(null);
      setSearchQuery("");
      setLoadError(null);
      setSaveError(null);
      setConflictMessage(null);
      setSaveStatus("saved");
      return null;
    },
    [apps, flushPendingSave, storage],
  );

  const handleRenameApp = useCallback(
    async (oldFileName: string, rawNewName: string): Promise<string | null> => {
      if (isBuiltinSelfApp(oldFileName)) {
        return "内置软件档案不可重命名";
      }
      if (!storage.rename) {
        return "当前存储不支持重命名软件";
      }
      const otherApps = apps.filter((item) => item !== oldFileName);
      const validation = validateNewAppName(rawNewName, otherApps);
      if (!validation.ok) {
        return validation.error;
      }

      const flushed = await flushPendingSave();
      if (!flushed) {
        return "当前文件尚未成功保存，请先处理保存错误或冲突后再重命名";
      }

      let sourceKeymap: Keymap;
      try {
        sourceKeymap =
          oldFileName === currentAppFile && keymap
            ? keymap
            : await storage.load(oldFileName);
      } catch (error) {
        const detail = error instanceof Error ? error.message : String(error);
        return `读取原软件文件失败，无法重命名：${detail}`;
      }

      const updatedKeymap: Keymap = {
        ...sourceKeymap,
        app: validation.appName,
      };

      try {
        await storage.rename(oldFileName, validation.fileName, updatedKeymap);
      } catch (error) {
        const detail = error instanceof Error ? error.message : String(error);
        return `重命名失败：${detail}`;
      }
      globalSearchIndexRef.current?.renameApp(
        oldFileName,
        validation.fileName,
        updatedKeymap,
      );

      const updatedApps = [...otherApps, validation.fileName].sort((a, b) =>
        a.localeCompare(b, "zh-Hans-CN"),
      );
      setApps(updatedApps);

      if (oldFileName === currentAppFile) {
        setCurrentAppFile(validation.fileName);
        setKeymap(updatedKeymap);
        setSaveStatus("saved");
      }
      return null;
    },
    [apps, currentAppFile, flushPendingSave, keymap, storage],
  );

  const handleDuplicateApp = useCallback(
    async (sourceFileName: string): Promise<string | null> => {
      const flushed = await flushPendingSave();
      if (!flushed) {
        setSaveError("当前文件尚未成功保存，请先处理保存错误或冲突后再复制软件");
        return "保存未完成";
      }

      let sourceKeymap: Keymap;
      try {
        sourceKeymap =
          sourceFileName === currentAppFile && keymap
            ? keymap
            : await storage.load(sourceFileName);
      } catch (error) {
        const detail = error instanceof Error ? error.message : String(error);
        setSaveError(`读取原软件文件失败，无法复制：${detail}`);
        return detail;
      }

      const newFileName = resolveUniqueFileName(sourceFileName, apps);
      const copied = duplicateKeymap(sourceKeymap, newFileName);
      try {
        await storage.save(newFileName, copied);
      } catch (error) {
        const detail = error instanceof Error ? error.message : String(error);
        const msg = pickText(
          resolvedLocale,
          `复制软件失败：${detail}`,
          `Failed to duplicate app: ${detail}`,
        );
        setSaveError(msg);
        return detail;
      }
      globalSearchIndexRef.current?.upsertApp(newFileName, copied);

      const updatedApps = [...apps, newFileName].sort((a, b) =>
        a.localeCompare(b, "zh-Hans-CN"),
      );
      setApps(updatedApps);
      isCorruptedRef.current = false;
      setCurrentAppFile(newFileName);
      setKeymap(copied);
      setSelectedCode(null);
      setSearchQuery("");
      setLoadError(null);
      setSaveError(null);
      setConflictMessage(null);
      setSaveStatus("saved");
      setCopyNotice({
        tone: "ready",
        message: pickText(
          resolvedLocale,
          `已复制软件为「${newFileName}」`,
          `Duplicated app as "${newFileName}"`,
        ),
      });
      return null;
    },
    [apps, currentAppFile, flushPendingSave, keymap, resolvedLocale, storage],
  );

  const handleDeleteApp = useCallback(
    async (fileName: string): Promise<string | null> => {
      if (isBuiltinSelfApp(fileName)) {
        return "内置软件档案不可删除";
      }
      if (!storage.remove) {
        return "当前存储不支持删除软件";
      }

      if (fileName === currentAppFile) {
        clearDebounceTimer();
        pendingSaveRef.current = null;
      } else {
        const flushed = await flushPendingSave();
        if (!flushed) {
          return "当前文件尚未成功保存，请先处理保存错误或冲突后再删除";
        }
      }

      try {
        const toArchive =
          fileName === currentAppFile && keymap
            ? keymap
            : await storage.load(fileName);
        await saveSnapshotSafe(fileName, toArchive, "before-delete-app");
      } catch {
        // ignore snapshot error before app deletion
      }

      try {
        await storage.remove(fileName);
      } catch (error) {
        const detail = error instanceof Error ? error.message : String(error);
        return `删除失败：${detail}`;
      }
      globalSearchIndexRef.current?.removeApp(fileName);
      updateActivityStats((prev) => markAppShortcutsOrphaned(prev, fileName, false));

      const nextApps = apps.filter((item) => item !== fileName);
      setApps(nextApps);

      if (fileName === currentAppFile) {
        if (nextApps.length > 0 && nextApps[0]) {
          await loadAppFile(nextApps[0]);
        } else {
          isCorruptedRef.current = false;
          setCurrentAppFile(null);
          setKeymap(null);
          setSelectedCode(null);
          setSearchQuery("");
          setLoadError(null);
          setSaveError(null);
          setConflictMessage(null);
          setSaveStatus("idle");
        }
      }
      return null;
    },
    [
      apps,
      clearDebounceTimer,
      currentAppFile,
      flushPendingSave,
      loadAppFile,
      storage,
    ],
  );

  const handleChooseDataDir = useCallback(async () => {
    if (!storage.chooseDataDir) {
      return;
    }
    const ok = await flushPendingSave();
    if (!ok) {
      return;
    }
    try {
      const chosen = await storage.chooseDataDir();
      if (chosen) {
        setDataDir(chosen);
        await refreshDirectoryAndApps();
      }
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      setSaveError(`切换数据目录失败：${detail}`);
    }
  }, [flushPendingSave, refreshDirectoryAndApps, storage]);

  const handleResetDataDir = useCallback(async () => {
    if (!storage.resetDataDir) {
      return;
    }
    const ok = await flushPendingSave();
    if (!ok) {
      return;
    }
    try {
      const dir = await storage.resetDataDir();
      setDataDir(dir);
      await refreshDirectoryAndApps();
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      setSaveError(`恢复默认目录失败：${detail}`);
    }
  }, [flushPendingSave, refreshDirectoryAndApps, storage]);

  const commitBindingPatch = useCallback(
    (
      targetKeymap: Keymap,
      fileName: string,
      mods: readonly Modifier[],
      code: string,
      patch: BindingLocaleEditPatch,
      defaultLocaleOverride?: ResolvedLocale,
    ) => {
      let workingKeymap: Keymap =
        defaultLocaleOverride && !targetKeymap.defaultLocale
          ? { ...targetKeymap, defaultLocale: defaultLocaleOverride }
          : targetKeymap;

      if (patch.categoryLabel) {
        workingKeymap = setCategoryLabel(
          workingKeymap,
          patch.categoryLabel.category,
          patch.categoryLabel.locale,
          patch.categoryLabel.label,
        );
      }

      const existing = findBinding(workingKeymap, mods, code);
      const nextBinding = applyBindingLocalePatch(
        workingKeymap,
        existing,
        mods,
        code,
        {
          locale: patch.locale,
          action: patch.action,
          short: patch.short,
          note: patch.note,
          category: patch.category,
        },
      );
      const nextKeymap = upsertBinding(workingKeymap, nextBinding);
      lastMutationRef.current = { fileName, keymap: nextKeymap };
      setHistorySlot((prev) => ({
        fileName,
        state:
          prev.fileName === fileName
            ? pushKeymapHistory(prev.state, nextKeymap, {
                coalesceKey: `edit:${getLayerKey(mods)}:${code}`,
              })
            : pushKeymapHistory(createKeymapHistory(workingKeymap), nextKeymap, {
                coalesceKey: `edit:${getLayerKey(mods)}:${code}`,
              }),
      }));
      setKeymap(nextKeymap);
      scheduleAutoSave(fileName, nextKeymap);
      if (fileName && !isBuiltinSelfApp(fileName)) {
        const layerKey = getLayerKey(mods);
        const editKind = existing ? "updated" : "added";
        const actionLabel = resolveBindingFullAction(nextBinding, patch.locale);
        updateActivityStats((prev) =>
          recordEditInStats(prev, { appId: fileName, kind: editKind, mods, code, actionLabel }),
        );
        if (existing?.action !== nextBinding.action) {
          recordActivityEvent({
            kind: "keymap_edit", editSubtype: "binding", layerKey, code,
            title: `${editKind === "added" ? "新增了" : "修改了"} ${formatShortcut(mods, code)}「${actionLabel || code}」`,
            titleEn: `${editKind === "added" ? "Added" : "Edited"} ${formatShortcut(mods, code)} (${actionLabel || code})`,
            detail: existing ? `原操作名「${existing.action}」→「${nextBinding.action}」` : undefined,
            appFile: fileName, appName: workingKeymap.app,
            undoPatch: { layerKey, mods: [...mods], code, before: existing ?? null, after: nextBinding },
          });
        }
      }
    },
    [scheduleAutoSave, setKeymap],
  );

  const handleChangeBinding = useCallback(
    (patch: BindingLocaleEditPatch) => {
      if (
        isViewingSelfApp ||
        !keymap ||
        !currentAppFile ||
        !selectedCode ||
        isCorruptedRef.current
      ) {
        return;
      }
      const existing = findBinding(keymap, activeMods, selectedCode);
      const hasNonEmptyBase = Boolean(
        existing &&
          (existing.action.trim().length > 0 || existing.note.trim().length > 0),
      );
      const baseLocale = existing
        ? resolveBaseFieldLocale(keymap, existing)
        : null;

      if (
        existing &&
        !keymap.defaultLocale &&
        baseLocale === null &&
        hasNonEmptyBase &&
        !skippedLegacyLocaleFilesRef.current.has(currentAppFile)
      ) {
        setPendingLegacyLocaleEdit({ fileName: currentAppFile, patch });
        return;
      }

      commitBindingPatch(keymap, currentAppFile, activeMods, selectedCode, patch);
    },
    [
      activeMods,
      commitBindingPatch,
      currentAppFile,
      isCorruptedRef,
      keymap,
      selectedCode,
    ],
  );

  const handleResolveLegacyLocale = useCallback(
    (choice: ResolvedLocale | "skip") => {
      const pending = pendingLegacyLocaleEdit;
      setPendingLegacyLocaleEdit(null);
      if (!pending || !keymap || !selectedCode) return;
      if (choice === "skip") {
        skippedLegacyLocaleFilesRef.current.add(pending.fileName);
        commitBindingPatch(
          keymap,
          pending.fileName,
          activeMods,
          selectedCode,
          pending.patch,
        );
      } else {
        commitBindingPatch(
          keymap,
          pending.fileName,
          activeMods,
          selectedCode,
          pending.patch,
          choice,
        );
      }
    },
    [activeMods, commitBindingPatch, keymap, pendingLegacyLocaleEdit, selectedCode],
  );

  const handleSelectSearchMatch = useCallback((match: SearchMatch) => {
    setActiveMods(normalizeModifiers(match.binding.mods));
    setSelectedCode(match.binding.code);
    setActiveLayoutLayer(match.accessLayerIndex ?? 0);
  }, []);

  const writeClipboardText = useCallback(async (text: string) => {
    if (
      typeof navigator === "undefined" ||
      !navigator.clipboard ||
      typeof navigator.clipboard.writeText !== "function"
    ) {
      throw new Error("当前环境不支持剪贴板写入接口");
    }
    await navigator.clipboard.writeText(text);
  }, []);

  const handleExportKeymapJson = useCallback(async () => {
    if (!currentAppFile || !keymap || !exportKeymapToFile) return;
    try {
      const savedPath = await exportKeymapToFile(currentAppFile, keymap);
      if (savedPath) setCopyNotice({ tone: "ready", message: pickText(resolvedLocale, `已导出 JSON 文件：${savedPath}`, `Exported JSON file: ${savedPath}`) });
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      setCopyNotice({ tone: "danger", message: pickText(resolvedLocale, `导出 JSON 失败：${detail}`, `Export JSON failed: ${detail}`) });
    }
  }, [currentAppFile, exportKeymapToFile, keymap, resolvedLocale]);

  const handleImportKeymapJsonFile = useCallback(async (e: ChangeEvent<HTMLInputElement>) => {
    const input = e.currentTarget;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseKeymapJson(text);
      const rawStem = file.name.replace(/\.(?:json|mamekey)$/i, "").trim() || parsed.app;
      const sanitized = sanitizeAppFileName(rawStem) || "Imported";
      const targetFileName = resolveUniqueFileName(sanitized, apps);
      await flushPendingSave();
      await storage.save(targetFileName, parsed);
      globalSearchIndexRef.current?.invalidate();
      const nextList = await storage.list();
      setApps(nextList);
      await loadAppFile(targetFileName);
      setCopyNotice({ tone: "ready", message: pickText(resolvedLocale, `已导入「${targetFileName}.json」`, `Imported "${targetFileName}.json"`) });
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      setCopyNotice({ tone: "danger", message: pickText(resolvedLocale, `导入 JSON 失败：${detail}`, `Import JSON failed: ${detail}`) });
    }
  }, [apps, flushPendingSave, loadAppFile, resolvedLocale, setApps, storage]);

  const handleCopyCodeBlock = useCallback(
    async (_mode: CopyCodeBlockMode, currentLayerOnly: boolean) => {
      if (!keymap) {
        return;
      }
      setCopyNotice(null);

      try {
        // 内嵌写法直接使用界面最新数据（若使用自定义配列则一并带上）
        const activeCustomLayout =
          keymap.layout !== "ansi-87"
            ? customLayouts[keymap.layout]
            : undefined;
        const codeBlock = generateInlineCodeBlock(keymap, {
          layer: currentLayerOnly ? activeMods : undefined,
          customLayout: activeCustomLayout,
        });
        await writeClipboardText(codeBlock);
        setCopyNotice({
          tone: "ready",
          message: `已复制内嵌代码块（${keymap.app}${
            currentLayerOnly ? " · 仅当前层" : ""
          }）到剪贴板`,
        });
      } catch (error) {
        const detail = error instanceof Error ? error.message : String(error);
        setCopyNotice({
          tone: "danger",
          message: `复制代码块失败：${detail}`,
        });
      }
    },
    [activeMods, customLayouts, keymap, writeClipboardText],
  );

  const resolvedLayout = useMemo(
    () =>
      resolveKeymapLayout(
        keymap?.layout ?? "ansi-87",
        customLayouts,
        corruptedLayoutErrors,
      ),
    [corruptedLayoutErrors, customLayouts, keymap?.layout],
  );
  const layout = resolvedLayout.layout;
  layoutRef.current = layout;
  const availableLayouts = useMemo(
    () => listLayouts(customLayouts),
    [customLayouts],
  );

  const [pendingLayoutSwitch, setPendingLayoutSwitch] = useState<{
    readonly layoutId: string;
    readonly layoutName: string;
    readonly mismatchCount: number;
  } | null>(null);
  const applyLayoutSwitch = useCallback(
    (nextLayoutId: string) => {
      if (isViewingSelfApp) {
        setPendingLayoutSwitch(null);
        setSelfAppLayoutId(nextLayoutId);
        return;
      }
      if (!keymap || !currentAppFile || isCorruptedRef.current || keymap.layout === nextLayoutId) return;
      setPendingLayoutSwitch(null);
      commitKeymapMutation({ ...keymap, layout: nextLayoutId });
      recordActivityEvent({
        kind: "layout_change",
        title: `切换键盘配列为「${nextLayoutId}」`,
        titleEn: `Switched layout to "${nextLayoutId}"`,
        appFile: currentAppFile, appName: keymap.app,
      });
    },
    [commitKeymapMutation, currentAppFile, isCorruptedRef, isViewingSelfApp, keymap],
  );

  const handleSwitchLayout = useCallback(
    (nextLayoutId: string) => {
      if (isViewingSelfApp) {
        setSelfAppLayoutId(nextLayoutId);
        return;
      }
      if (!keymap || !currentAppFile || isCorruptedRef.current || keymap.layout === nextLayoutId) return;
      const nextLayout =
        availableLayouts.find((i) => i.id === nextLayoutId) ??
        resolveKeymapLayout(nextLayoutId, customLayouts, corruptedLayoutErrors).layout;
      let mismatchCount = 0;
      let newlyMismatched = 0;
      for (const b of keymap.bindings) {
        if (isMouseActionCode(b.code)) continue;
        const nr = resolveBindingInLayout(nextLayout, b.code, b.mods);
        if (nr.status === "missing" || nr.status === "modifier-unavailable") {
          mismatchCount += 1;
          const cr = resolveBindingInLayout(layout, b.code, b.mods);
          if (cr.status !== "missing" && cr.status !== "modifier-unavailable") newlyMismatched += 1;
        }
      }
      if (newlyMismatched > 0) {
        setPendingLayoutSwitch({ layoutId: nextLayoutId, layoutName: nextLayout.name, mismatchCount });
        return;
      }
      applyLayoutSwitch(nextLayoutId);
    },
    [
      applyLayoutSwitch,
      availableLayouts,
      corruptedLayoutErrors,
      currentAppFile,
      customLayouts,
      isCorruptedRef,
      isViewingSelfApp,
      keymap,
      layout,
    ],
  );

  const handleCleanupOrphanBindings = useCallback(
    (orphanCodes: readonly string[]) => {
      if (isViewingSelfApp || !keymap || !currentAppFile || isCorruptedRef.current || orphanCodes.length === 0) return;
      const codeSet = new Set(orphanCodes);
      const layerKey = getLayerKey(activeMods);
      const nextBindings = keymap.bindings.filter(
        (b) => !(getLayerKey(b.mods) === layerKey && codeSet.has(b.code)),
      );
      const removed = keymap.bindings.length - nextBindings.length;
      if (removed <= 0) return;
      void saveSnapshotSafe(currentAppFile, keymap, "before-delete");
      commitKeymapMutation({ ...keymap, bindings: nextBindings });
      recordActivityEvent({
        kind: "keymap_edit", editSubtype: "cleanup-orphans", layerKey,
        affectedKeys: orphanCodes.map((c) => `${layerKey}::${c}`),
        title: `一键清理了 ${removed} 条当前配列不可用快捷键`,
        titleEn: `Cleaned up ${removed} unavailable shortcuts`,
        appFile: currentAppFile, appName: keymap.app,
      });
      if (selectedCode && codeSet.has(selectedCode)) setSelectedCode(null);
      setCopyNotice({
        tone: "ready",
        message: pickText(
          resolvedLocale,
          `已清理 ${removed} 条当前配列不可用的快捷键（可按 Ctrl+Z 撤销）`,
          `Cleaned up ${removed} unavailable shortcut(s) (Ctrl+Z to undo)`,
        ),
      });
    },
    [
      activeMods,
      commitKeymapMutation,
      currentAppFile,
      isCorruptedRef,
      isViewingSelfApp,
      keymap,
      resolvedLocale,
      saveSnapshotSafe,
      selectedCode,
    ],
  );

  const layerBindings = useMemo(
    () => (keymap ? getBindingsForLayer(keymap, activeMods) : []),
    [activeMods, keymap],
  );

  const reachableLayoutLayers = useMemo(
    () => collectReachableLayoutLayers(layout, layerBindings),
    [layout, layerBindings],
  );

  // 工作台可编辑模式：保留所有已定义的非基础配列层入口（即使当前 0 条绑定也允许切入录入，打破先有鸡先有蛋死锁）
  const workbenchLayoutLayers = useMemo(() => {
    const map = new Map<number, { name: string; count: number }>();
    for (const item of reachableLayoutLayers) {
      map.set(item.layerIndex, { name: item.name, count: item.count });
    }
    for (const layerDef of layout.layers ?? []) {
      if (layerDef.index > 0 && !map.has(layerDef.index)) {
        map.set(layerDef.index, {
          name: layerDef.name?.trim() || `L${layerDef.index}`,
          count: 0,
        });
      }
    }
    return Array.from(map.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([layerIndex, meta]) => ({
        layerIndex,
        name: meta.name,
        count: meta.count,
      }));
  }, [layout.layers, reachableLayoutLayers]);

  const [unrecognizedKeySelection, setUnrecognizedKeySelection] =
    useState<UnrecognizedLayerKeySelection | null>(null);
  const [selectedPhysicalKeyId, setSelectedPhysicalKeyId] = useState<string | null>(null);
  const [keyOutputEditorSignal, setKeyOutputEditorSignal] = useState<{
    readonly open: boolean;
    readonly seq: number;
  }>({ open: false, seq: 0 });

  const legacyPlaceholderCount = useMemo(
    () => countLegacyFirmwarePlaceholderKeys(layout),
    [layout],
  );
  const [dismissedLegacyNoticeLayouts, setDismissedLegacyNoticeLayouts] =
    useState<Record<string, true>>({});
  const [legacyDismissMenuOpen, setLegacyDismissMenuOpen] = useState(false);
  const legacyDismissMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!legacyDismissMenuOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      if (
        legacyDismissMenuRef.current &&
        !legacyDismissMenuRef.current.contains(e.target as Node)
      ) {
        setLegacyDismissMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setLegacyDismissMenuOpen(false);
      }
    };
    window.addEventListener("mousedown", onMouseDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("mousedown", onMouseDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [legacyDismissMenuOpen]);

  // 防止配列层状态卡死：切换软件或配列后重置回基础层 0
  useEffect(() => {
    setActiveLayoutLayer(0);
    setUnrecognizedKeySelection(null);
    setSelectedPhysicalKeyId(null);
  }, [currentAppFile, layout.id]);

  const handleSelectProjectedKey = useCallback(
    (selection: ProjectedKeySelection) => {
      if (selection.unrecognized && selection.keyId) {
        setSelectedCode(null);
        setSelectedPhysicalKeyId(selection.keyId);
        setUnrecognizedKeySelection({
          layerIndex: activeLayoutLayer,
          keyId: selection.keyId,
          rawToken: selection.rawToken,
          label: selection.label,
        });
        if (!inspectorOpen) {
          setInspectorOpen(true);
        }
        return;
      }
      setUnrecognizedKeySelection(null);
      setSelectedPhysicalKeyId(selection.keyId ?? null);
      if (selection.mods && selection.mods.length > 0) {
        setActiveMods(normalizeModifiers(selection.mods));
      }
      setSelectedCode(selection.code);
      if (!inspectorOpen) {
        setInspectorOpen(true);
      }
    },
    [activeLayoutLayer, inspectorOpen, setSelectedCode],
  );

  const handleAssignLayerKeyOutput = useCallback(
    async (payload: {
      readonly layerIndex: number;
      readonly keyId: string;
      readonly code: string;
      readonly mods: readonly StandardModifier[];
      readonly label?: string;
    }) => {
      if (layout.id === "ansi-87") return;
      const baseLayout = ensureLayoutKeyIds(customLayouts[layout.id] ?? layout);
      const prevLayers = baseLayout.layers ?? [];
      const customLabel = payload.label?.trim();
      const nextLabel =
        customLabel || formatCompactKeycapLabel(payload.code, payload.mods);
      const updatedAction = {
        code: payload.code,
        ...(payload.mods.length > 0 ? { mods: payload.mods } : {}),
        label: nextLabel,
      };

      const inferStdModifier = (code: string): StandardModifier | undefined => {
        if (code === "ControlLeft" || code === "ControlRight") return "Ctrl";
        if (code === "ShiftLeft" || code === "ShiftRight") return "Shift";
        if (code === "AltLeft" || code === "AltRight") return "Alt";
        if (code === "MetaLeft" || code === "MetaRight") return "Meta";
        return undefined;
      };

      const nextKeys =
        payload.layerIndex === 0
          ? baseLayout.keys.map((k) => {
              if (k.id !== payload.keyId) return k;
              const mod =
                payload.mods.length === 0 ? inferStdModifier(payload.code) : undefined;
              const updatedKey = {
                ...k,
                code: payload.code,
                label: nextLabel,
              };
              if (mod) {
                updatedKey.isModifier = true;
                updatedKey.modifier = mod;
              } else {
                delete updatedKey.isModifier;
                delete updatedKey.modifier;
              }
              return updatedKey;
            })
          : baseLayout.keys;

      const shouldWriteLayer =
        payload.layerIndex > 0 || prevLayers.length > 0 || payload.mods.length > 0;
      const hasLayer = prevLayers.some((l) => l.index === payload.layerIndex);
      const nextLayers = shouldWriteLayer
        ? hasLayer
          ? prevLayers.map((l) =>
              l.index === payload.layerIndex
                ? {
                    ...l,
                    keys: {
                      ...l.keys,
                      [payload.keyId]: updatedAction,
                    },
                  }
                : l,
            )
          : [
              ...prevLayers,
              {
                index: payload.layerIndex,
                name: payload.layerIndex === 0 ? "Base" : `L${payload.layerIndex}`,
                keys: { [payload.keyId]: updatedAction },
              },
            ]
        : undefined;
      const updatedLayout: KeyboardLayout = {
        ...baseLayout,
        keys: nextKeys,
        ...(nextLayers ? { layers: nextLayers } : {}),
      };
      if (saveCustomLayout) {
        await saveCustomLayout(updatedLayout);
      }
      setCustomLayouts((prev) => ({
        ...prev,
        [updatedLayout.id]: updatedLayout,
      }));
      setUnrecognizedKeySelection(null);
      setSelectedPhysicalKeyId(payload.keyId);
      if (payload.mods.length > 0) {
        setActiveMods(normalizeModifiers(payload.mods));
      }
      setSelectedCode(payload.code);
      setCopyNotice({
        tone: "ready",
        message: pickText(
          resolvedLocale,
          `已将 ${payload.layerIndex === 0 ? "默认层" : `L${payload.layerIndex}`} 按键输出修改为「${nextLabel}」（仅写入当前配列）`,
          `Updated ${payload.layerIndex === 0 ? "Base" : `L${payload.layerIndex}`} key output to "${nextLabel}" (layout only)`,
        ),
      });
    },
    [customLayouts, layout, resolvedLocale, saveCustomLayout, setSelectedCode],
  );

  const handleAddManualMapping = useCallback(
    async (mapping: ManualKeyMapping) => {
      if (layout.id === "ansi-87") return;
      const baseLayout = ensureLayoutKeyIds(customLayouts[layout.id] ?? layout);
      const prevMappings = baseLayout.manualMappings ?? [];
      const nextMappings = [
        ...prevMappings.filter((m) => m.code !== mapping.code),
        mapping,
      ];
      const updatedLayout: KeyboardLayout = {
        ...baseLayout,
        manualMappings: nextMappings,
      };
      if (saveCustomLayout) {
        await saveCustomLayout(updatedLayout);
      }
      setCustomLayouts((prev) => ({
        ...prev,
        [updatedLayout.id]: updatedLayout,
      }));
      setCopyNotice({
        tone: "ready",
        message: pickText(
          resolvedLocale,
          `已将「${mapping.code}」的换层映射保存到当前配列`,
          `Saved layer mapping for "${mapping.code}" to current layout`,
        ),
      });
    },
    [customLayouts, layout, resolvedLocale, saveCustomLayout],
  );

  const handleRemoveManualMapping = useCallback(
    async (code: string) => {
      if (layout.id === "ansi-87") return;
      const baseLayout = ensureLayoutKeyIds(customLayouts[layout.id] ?? layout);
      const prevMappings = baseLayout.manualMappings ?? [];
      const nextMappings = prevMappings.filter((m) => m.code !== code);
      if (nextMappings.length === prevMappings.length) return;
      const updatedLayout: KeyboardLayout = {
        ...baseLayout,
        ...(nextMappings.length > 0 ? { manualMappings: nextMappings } : {}),
      };
      if (nextMappings.length === 0) {
        delete updatedLayout.manualMappings;
      }
      if (saveCustomLayout) {
        await saveCustomLayout(updatedLayout);
      }
      setCustomLayouts((prev) => ({
        ...prev,
        [updatedLayout.id]: updatedLayout,
      }));
      setCopyNotice({
        tone: "ready",
        message: pickText(
          resolvedLocale,
          `已从当前配列移除「${code}」的手动映射`,
          `Removed manual mapping for "${code}" from current layout`,
        ),
      });
    },
    [customLayouts, layout, resolvedLocale, saveCustomLayout],
  );

  const searchMatches = useMemo(
    () =>
      keymap
        ? searchBindings(keymap, searchQuery, layout, {
            scopes: deviceSettings.searchScopes,
            locale: resolvedLocale,
          })
        : [],
    [deviceSettings.searchScopes, keymap, layout, resolvedLocale, searchQuery],
  );
  const activeLayerKeyStr = useMemo(() => getLayerKey(activeMods), [activeMods]);

  const selectedKey = useMemo(
    () => (selectedCode ? findKeyDef(layout, selectedCode) ?? null : null),
    [layout, selectedCode],
  );

  const selectedBinding = useMemo(
    () =>
      keymap && selectedCode
        ? findBinding(keymap, activeMods, selectedCode)
        : undefined,
    [activeMods, keymap, selectedCode],
  );

  const t = (zh: string, en: string) => pickText(resolvedLocale, zh, en);
  const existingCategories = useMemo(() => {
    if (!keymap) return [];
    const seen = new Set<string>();
    const list: string[] = [];
    for (const b of keymap.bindings) {
      const c = b.category.trim();
      if (c && !seen.has(c)) {
        seen.add(c);
        list.push(c);
      }
    }
    return list;
  }, [keymap]);

  const categorySlotMap = useMemo(() => {
    if (!keymap || existingCategories.length === 0) return undefined;
    return allocateCategorySlots(existingCategories, keymap.app);
  }, [existingCategories, keymap]);
  const layoutOptions = useMemo(
    () =>
      availableLayouts.map((item) => ({
        value: item.id,
        label:
          item.id === "ansi-87"
            ? t("ANSI 87 键 (TKL)", "ANSI 87-Key (TKL)")
            : item.name,
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- t 由 resolvedLocale 决定，显式依赖 locale 避免闭包缓存旧文案
    [availableLayouts, resolvedLocale],
  );

  const handleOpenBindingResult = useCallback(
    async (result: GlobalSearchBindingResult) => {
      const ok = await flushPendingSave();
      if (!ok) return;
      await handleSelectApp(result.appFile);
      setActiveTab("workbench");
      setActiveMods(normalizeModifiers(result.mods));
      setSelectedCode(result.code);
      setSearchQuery("");
    },
    [flushPendingSave, handleSelectApp],
  );

  const handleOpenAppResult = useCallback(
    async (result: GlobalSearchAppResult) => {
      const ok = await flushPendingSave();
      if (!ok) return;
      await handleSelectApp(result.fileName);
      setActiveTab("workbench");
    },
    [flushPendingSave, handleSelectApp],
  );

  const handleOpenSetting = useCallback((id: string) => {
    const item = findSettingsCatalogItem(id);
    if (!item) return;
    setActiveTab("settings");
    setGlobalSearchSection(item.section);
    setHighlightedSettingId(null);
    window.setTimeout(() => setHighlightedSettingId(id), 0);
  }, []);

  const handleRunCommand = useCallback(
    (id: string) => {
      switch (id) {
        case "command.newApp":
          setActiveTab("workbench");
          setSearchQuery("");
          setIsCreatingApp(true);
          break;
        case "command.exportImage":
          setExportImageOpen(true);
          break;
        case "command.copyInlineAll":
          void handleCopyCodeBlock("inline", false);
          break;
        case "command.copyInlineCurrent":
          void handleCopyCodeBlock("inline", true);
          break;
        case "command.toggleTheme":
          setThemePrefs((prev) => ({
            ...prev,
            variant:
              resolveThemeVariant(prev.variant) === "light" ? "dark" : "light",
          }));
          break;
        case "command.toggleLocale":
          handleUpdateDeviceSettings({
            locale: resolvedLocale === "en" ? "zh" : "en",
          });
          break;
        case "command.importKle":
          setActiveTab("workbench");
          setEditingCustomLayout(null);
          setKleImportOpen(true);
          break;
        case "command.checkUpdate":
          setActiveTab("about");
          break;
        default:
          break;
      }
    },
    [handleCopyCodeBlock, handleUpdateDeviceSettings, resolvedLocale],
  );

  const handleOpenPage = useCallback((id: string) => {
    if (id === "page.workbench") {
      setActiveTab("workbench");
      return;
    }
    if (id === "page.about") {
      setActiveTab("about");
      return;
    }
    if (id.startsWith("page.settings.")) {
      const raw = id.replace("page.settings.", "");
      setGlobalSearchSection(normalizeSettingsSection(raw));
      setHighlightedSettingId(null);
      setActiveTab("settings");
    }
  }, []);

  const isInteractionDisabled = !keymap || Boolean(loadError);

  const revealPracticeLayer = useCallback((mods: readonly Modifier[]) => {
    setActiveMods(normalizeModifiers(mods));
  }, []);

  const handlePracticeAnswer = useCallback(
    (ev: PracticeAnswerEvent) => {
      if (!keymap || !currentAppFile || isViewingSelfApp) return;
      updateActivityStats((prev) =>
        recordPracticeAnswerInStats(prev, {
          appId: currentAppFile,
          appName: keymap.app,
          mods: ev.item.binding.mods,
          code: ev.item.binding.code,
          layoutLayerIndex: ev.item.accessLayerIndex,
          actionLabel: ev.item.actionText,
          correct: ev.correct,
        }),
      );
    },
    [currentAppFile, isViewingSelfApp, keymap],
  );

  const practice = usePracticeSession({
    keymap: activeTab === "workbench" ? keymap : null,
    layout,
    activeMods,
    locale: resolvedLocale,
    defaultScope: "current",
    onRevealLayer: revealPracticeLayer,
    onRevealLayoutLayer: setActiveLayoutLayer,
    onAnswer: handlePracticeAnswer,
  });

  const prevPracticeCompletedRef = useRef(false);
  useEffect(() => {
    const isCompleted = Boolean(practice.active && practice.completed);
    if (isCompleted && !prevPracticeCompletedRef.current && keymap) {
      const total = practice.deck.length;
      const correct = practice.correctCount;
      const accuracyPct =
        practice.attemptCount > 0
          ? Math.round((correct / practice.attemptCount) * 100)
          : total > 0
            ? Math.round((Math.max(0, total - practice.missedCount) / total) * 100)
            : 100;
      const avgPartZh =
        practice.avgMs !== null ? ` · 平均 ${(practice.avgMs / 1000).toFixed(1)}s` : "";
      const avgPartEn =
        practice.avgMs !== null ? ` · avg ${(practice.avgMs / 1000).toFixed(1)}s` : "";
      recordActivityEvent({
        kind: "practice",
        title: `完成快捷键练习：${keymap.app}`,
        titleEn: `Completed practice: ${keymap.app}`,
        detail: `完成 ${correct}/${total} 题（正确率 ${accuracyPct}%，错题 ${practice.missedCount} 道${avgPartZh}）`,
        detailEn: `Scored ${correct}/${total} (${accuracyPct}% accuracy, ${practice.missedCount} missed${avgPartEn})`,
        appFile: currentAppFile ?? undefined,
        appName: keymap.app,
        practice: {
          total,
          correct,
          accuracyPct,
        },
      });
      updateActivityStats((prev) => recordPracticeSessionCompletedInStats(prev, {}));
    }
    prevPracticeCompletedRef.current = isCompleted;
  }, [
    currentAppFile,
    keymap,
    practice.active,
    practice.attemptCount,
    practice.avgMs,
    practice.completed,
    practice.correctCount,
    practice.deck.length,
    practice.missedCount,
  ]);

  const isSearchActive = searchQuery.trim().length > 0 && !practice.active;
  const isCategoryFilterActive =
    selectedCategories.length > 0 && !practice.active;

  const effectiveSearchMatches = useMemo(() => {
    if (!isSearchActive) return searchMatches;
    if (!isCategoryFilterActive) return searchMatches;
    const catSet = new Set(selectedCategories);
    return searchMatches.filter((m) => catSet.has(m.binding.category.trim()));
  }, [isCategoryFilterActive, isSearchActive, searchMatches, selectedCategories]);

  const categoryMatches = useMemo<SearchMatch[]>(() => {
    if (!isCategoryFilterActive || !keymap) return [];
    const catSet = new Set(selectedCategories);
    const orderedLayers = collectSortedLayers(keymap);
    const matches: SearchMatch[] = [];
    for (const layerMods of orderedLayers) {
      const layerKey = getLayerKey(layerMods);
      const layerLabel = formatLayerLabel(layerMods, resolvedLocale, layout);
      const bindingsInLayer = getBindingsForLayer(keymap, layerMods);
      for (const binding of bindingsInLayer) {
        if (!catSet.has(binding.category.trim())) continue;
        const isMouse = isMouseActionCode(binding.code);
        const keyDef = isMouse ? undefined : findKeyDef(layout, binding.code);
        const keyLabel = isMouse
          ? formatMouseActionLabel(binding.code, resolvedLocale)
          : (keyDef?.label ?? binding.code);
        let accessPathLabel: string | undefined;
        let accessLayerIndex: number | undefined;
        if (!isMouse) {
          const res = resolveBindingInLayout(layout, binding.code, binding.mods);
          if (res.status === "layered") {
            accessPathLabel = formatAccessPathLabel(res.primary);
            accessLayerIndex = res.primary.targetLayer;
          }
        }
        matches.push({
          binding,
          layerKey,
          layerLabel,
          keyLabel,
          matchedFields: ["category"],
          accessPathLabel,
          accessLayerIndex,
        });
      }
    }
    return matches;
  }, [isCategoryFilterActive, keymap, layout, resolvedLocale, selectedCategories]);

  const { matchedLayerKeys, currentLayerMatchCodes, matchedLayoutLayerCounts } =
    useMemo(() => {
      const layerMap = new Map<string, number>();
      const curCodes = new Set<string>();
      const layoutLayerMap = new Map<number, number>();
      const activeMatches = isSearchActive
        ? effectiveSearchMatches
        : isCategoryFilterActive
          ? categoryMatches
          : null;
      if (!activeMatches) {
        return {
          matchedLayerKeys: layerMap,
          currentLayerMatchCodes: curCodes,
          matchedLayoutLayerCounts: layoutLayerMap,
        };
      }
      for (const match of activeMatches) {
        layerMap.set(match.layerKey, (layerMap.get(match.layerKey) ?? 0) + 1);
        if (match.layerKey === activeLayerKeyStr) {
          curCodes.add(match.binding.code);
        }
        const hitLayers = new Set<number>([match.accessLayerIndex ?? 0]);
        if (layout.layers && layout.layers.length > 1) {
          const bindingModSet = new Set(match.binding.mods);
          for (let li = 1; li < layout.layers.length; li += 1) {
            const layerDef = layout.layers[li];
            if (!layerDef) continue;
            for (const act of Object.values(layerDef.keys)) {
              if (!act || act.transparent || !act.code) continue;
              if (act.code !== match.binding.code) continue;
              if (act.mods && act.mods.length > 0) {
                if (act.mods.every((m) => bindingModSet.has(m))) {
                  hitLayers.add(li);
                  break;
                }
              } else {
                hitLayers.add(li);
                break;
              }
            }
          }
        }
        for (const li of hitLayers) {
          layoutLayerMap.set(li, (layoutLayerMap.get(li) ?? 0) + 1);
        }
      }
      return {
        matchedLayerKeys: layerMap,
        currentLayerMatchCodes: curCodes,
        matchedLayoutLayerCounts: layoutLayerMap,
      };
    }, [
      activeLayerKeyStr,
      categoryMatches,
      effectiveSearchMatches,
      isCategoryFilterActive,
      isSearchActive,
      layout.layers,
    ]);

  // 切换配列后，若当前配列层已不存在于当前配列可用层列表中，自动重置回基础层 0
  useEffect(() => {
    if (
      activeLayoutLayer > 0 &&
      !practice.active &&
      !workbenchLayoutLayers.some((l) => l.layerIndex === activeLayoutLayer)
    ) {
      setActiveLayoutLayer(0);
    }
  }, [activeLayoutLayer, practice.active, workbenchLayoutLayers]);

  // 切换标签页或软件时清理实体键雷达高亮
  useEffect(() => {
    if (activeTab !== "workbench") {
      setRadarActive(false);
      setRadarHighlightCode(null);
    }
  }, [activeTab]);

  // 实体键盘实时雷达（工作台模式）：按住物理修饰键实时切层预览，按下按键瞬间选中键帽可立即编辑
  useEffect(() => {
    if (
      !radarActive ||
      activeTab !== "workbench" ||
      practice.active ||
      globalSearchOpen ||
      exportImageOpen ||
      kleImportOpen ||
      Boolean(deletingCustomLayout) ||
      isCreatingApp ||
      !keymap ||
      Boolean(loadError)
    ) {
      return;
    }

    const customModSet = new Set(collectCustomModifiers(keymap));

    const onKeyDown = (e: KeyboardEvent) => {
      if (isEditableEventTarget(e.target)) return;
      if (e.code === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        setRadarActive(false);
        setRadarHighlightCode(null);
        return;
      }
      if (STANDARD_MODIFIER_CODES.has(e.code) || customModSet.has(e.code)) {
        if (e.code === "AltLeft" || e.code === "AltRight") {
          e.preventDefault();
        }
        if (customModSet.has(e.code)) {
          radarHeldCustomModsRef.current.add(e.code);
        }
        radarComboTriggeredRef.current = false;
        setActiveMods(extractActiveModifiers(e, radarHeldCustomModsRef.current));
        return;
      }
      // 放行应用级全局快捷键（Ctrl+K/Z/Y/N、Alt+0~4），避免雷达吞掉全局操作
      const isGlobalShortcut =
        ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && ["KeyK", "KeyZ", "KeyY", "KeyN"].includes(e.code)) ||
        (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && /^Digit[0-4]$/.test(e.code));
      if (isGlobalShortcut) return;
      const combo = extractPhysicalCombo(e, radarHeldCustomModsRef.current);
      if (!combo) return;
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      radarComboTriggeredRef.current = true;
      setActiveMods(combo.mods);
      setSelectedCode(combo.code);
      setRadarHighlightCode(combo.code);
      const res = resolveBindingInLayout(layout, combo.code, combo.mods);
      if (res.status === "layered") {
        setActiveLayoutLayer(res.primary.targetLayer);
      } else if (res.status === "direct") {
        setActiveLayoutLayer(0);
      }
      if (radarTimerRef.current !== null) {
        window.clearTimeout(radarTimerRef.current);
      }
      radarTimerRef.current = window.setTimeout(() => {
        setRadarHighlightCode(null);
      }, 800);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if ((e.code === "AltLeft" || e.code === "AltRight") && !isEditableEventTarget(e.target)) {
        e.preventDefault();
      }
      if (customModSet.has(e.code)) {
        radarHeldCustomModsRef.current.delete(e.code);
      }
      if (
        (STANDARD_MODIFIER_CODES.has(e.code) || customModSet.has(e.code)) &&
        !radarComboTriggeredRef.current
      ) {
        setActiveMods(extractActiveModifiers(e, radarHeldCustomModsRef.current));
      }
    };

    const onBlur = () => {
      radarHeldCustomModsRef.current.clear();
    };

    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("keyup", onKeyUp, true);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("keyup", onKeyUp, true);
      window.removeEventListener("blur", onBlur);
    };
  }, [
    activeTab,
    exportImageOpen,
    globalSearchOpen,
    isCreatingApp,
    keymap,
    kleImportOpen,
    deletingCustomLayout,
    layout,
    loadError,
    practice.active,
    radarActive,
  ]);

  useEffect(
    () => () => {
      if (radarTimerRef.current !== null) {
        window.clearTimeout(radarTimerRef.current);
      }
    },
    [],
  );

  const handleCloseExportImageModal = useCallback(
    () => setExportImageOpen(false),
    [],
  );
  const { exportImageBusy, handleCopyPng, handleExportPng, handleExportSvg } =
    useImageExportActions({
      keymap,
      currentAppFile,
      layout,
      activeMods,
      activeLayoutLayer,
      deviceSettings,
      resolvedLocale,
      resolvedThemeVariant,
      exportPngToFile,
      exportSvgToFile,
      onUpdateDeviceSettings: handleUpdateDeviceSettings,
      onNotice: setCopyNotice,
      onCloseModal: handleCloseExportImageModal,
    });

  const [mouseStripOpen, setMouseStripOpen] = useState(false);
  const [keyContextMenu, setKeyContextMenu] = useState<{
    readonly x: number;
    readonly y: number;
    readonly code: string;
    readonly keyId?: string;
  } | null>(null);

  const layerMouseBindingCount = useMemo(
    () => layerBindings.filter((b) => isMouseActionCode(b.code)).length,
    [layerBindings],
  );

  const showMouseStrip =
    !practice.active &&
    (mouseStripOpen ||
      layerMouseBindingCount > 0 ||
      Boolean(selectedCode && isMouseActionCode(selectedCode)));

  const handleKeyContextMenu = useCallback(
    (code: string, event: ReactMouseEvent, keyId?: string) => {
      if (isInteractionDisabled || practice.active) return;
      event.preventDefault();
      event.stopPropagation();
      setKeyContextMenu({
        x: event.clientX,
        y: event.clientY,
        code,
        keyId,
      });
    },
    [isInteractionDisabled, practice.active],
  );

  const keyContextMenuItems = useMemo<QuietContextMenuItem[]>(() => {
    if (!keyContextMenu || !keymap) return [];
    const { code, keyId } = keyContextMenu;
    const existing = findBinding(keymap, activeMods, code);
    const keyLabel = isMouseActionCode(code)
      ? formatMouseActionLabel(code, resolvedLocale)
      : (findKeyDef(layout, code)?.label ?? code);
    const shortcutText = formatShortcut(activeMods, keyLabel, layout);
    const editLayoutKeyItem: QuietContextMenuItem | null =
      !isMouseActionCode(code) && layout.id !== "ansi-87"
        ? {
            id: "edit-layout-key-output",
            label: pickText(resolvedLocale, "编辑属性", "Edit properties"),
            title: pickText(
              resolvedLocale,
              "修改此键输出（仅当前配列）",
              "Edit key output (layout only)",
            ),
            icon: <SlidersHorizontal size={13} />,
            separatorBefore: true,
            onSelect: () => {
              setUnrecognizedKeySelection(null);
              setSelectedPhysicalKeyId(keyId ?? null);
              setSelectedCode(code);
              if (!inspectorOpen) setInspectorOpen(true);
              setKeyOutputEditorSignal((prev) => ({
                open: true,
                seq: prev.seq + 1,
              }));
            },
          }
        : null;

    if (!existing) {
      return [
        {
          id: "add-binding",
          label: pickText(resolvedLocale, "编辑快捷键", "Edit shortcut"),
          title: pickText(
            resolvedLocale,
            `添加快捷键（${shortcutText}）`,
            `Add shortcut (${shortcutText})`,
          ),
          icon: <Plus size={13} />,
          onSelect: () => {
            setSelectedPhysicalKeyId(keyId ?? null);
            setSelectedCode(code);
            if (!inspectorOpen) setInspectorOpen(true);
            setKeyOutputEditorSignal((prev) => ({
              open: false,
              seq: prev.seq + 1,
            }));
          },
        },
        ...(editLayoutKeyItem ? [editLayoutKeyItem] : []),
      ];
    }

    const actionText = resolveBindingFullAction(existing, resolvedLocale);

    return [
      {
        id: "edit-binding",
        label: pickText(resolvedLocale, "编辑快捷键", "Edit shortcut"),
        icon: <Plus size={13} />,
        onSelect: () => {
          setSelectedPhysicalKeyId(keyId ?? null);
          setSelectedCode(code);
          if (!inspectorOpen) setInspectorOpen(true);
          setKeyOutputEditorSignal((prev) => ({
            open: false,
            seq: prev.seq + 1,
          }));
        },
      },
      {
        id: "copy-binding",
        label: pickText(resolvedLocale, "复制快捷键文本", "Copy shortcut text"),
        icon: <Copy size={13} />,
        onSelect: () => {
          const text = actionText ? `${shortcutText}：${actionText}` : shortcutText;
          void navigator.clipboard?.writeText(text).then(
            () => {
              setCopyNotice({
                tone: "ready",
                message: pickText(
                  resolvedLocale,
                  `已复制：${text}`,
                  `Copied: ${text}`,
                ),
              });
            },
            () => {
              // ignore clipboard permission errors
            },
          );
        },
      },
      ...(editLayoutKeyItem ? [editLayoutKeyItem] : []),
      {
        id: "delete-binding",
        label: pickText(resolvedLocale, "删除此绑定", "Delete binding"),
        icon: <Trash2 size={13} />,
        danger: true,
        separatorBefore: true,
        onSelect: () => {
          if (!currentAppFile || isCorruptedRef.current) return;
          const nextKeymap = removeBinding(keymap, activeMods, code);
          if (nextKeymap === keymap) return;
          void saveSnapshotSafe(currentAppFile, keymap, "before-delete", {
            throttleMs: 60_000,
          });
          commitKeymapMutation(nextKeymap);
          if (selectedCode === code) {
            setSelectedCode(null);
          }
          setCopyNotice({
            tone: "ready",
            message: pickText(
              resolvedLocale,
              `已删除「${shortcutText}」`,
              `Deleted "${shortcutText}"`,
            ),
            actionLabel: pickText(resolvedLocale, "撤销", "Undo"),
            onAction: () => handleUndoRef.current(),
            autoDismissMs: 15000,
          });
        },
      },
    ];
  }, [
    activeMods,
    commitKeymapMutation,
    currentAppFile,
    inspectorOpen,
    isCorruptedRef,
    keyContextMenu,
    keymap,
    layout,
    resolvedLocale,
    saveSnapshotSafe,
    selectedCode,
  ]);

  const [historyModalOpen, setHistoryModalOpen] = useState(false);
  const [historySnapshots, setHistorySnapshots] = useState<KeymapSnapshotMeta[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [historyRestoringId, setHistoryRestoringId] = useState<string | null>(null);


  const historySuggestedSummary = useMemo(() => {
    void activityStatsRev;
    if (!keymap || !currentAppFile || isViewingSelfApp) return null;
    const plan = buildSuggestedPracticePlan(keymap, currentAppFile, getActivityStatsSnapshot().stats, { locale: resolvedLocale });
    if (plan.items.length === 0) return null;
    return {
      appFile: currentAppFile,
      appName: keymap.app,
      totalCount: plan.items.length,
      recentMissCount: plan.recentMissCount,
      dueCount: plan.dueCount,
      newCount: plan.newCount,
      isFirstTimeApp: plan.isFirstTimeApp,
    };
  }, [activityStatsRev, currentAppFile, isViewingSelfApp, keymap, resolvedLocale]);

  const handleRestoreSnapshotToApp = useCallback(
    async (targetFile: string, snapshotId: string) => {
      if (typeof storage.loadSnapshot !== "function") return;
      await flushPendingSave();
      const curTarget = targetFile === currentAppFile && keymap ? keymap : await storage.load(targetFile);
      await saveSnapshotSafe(targetFile, curTarget, "before-restore", { bypassEnabled: true });
      const restored = await storage.loadSnapshot(targetFile, snapshotId);
      if (targetFile === currentAppFile) {
        commitKeymapMutation(restored);
      } else {
        await storage.save(targetFile, restored);
      }
      recordActivityEvent({
        kind: "system", editSubtype: "restore",
        title: `恢复了历史版本（共 ${restored.bindings.length} 条快捷键）`,
        titleEn: `Restored snapshot (${restored.bindings.length} shortcuts)`,
        appFile: targetFile, appName: restored.app,
      });
    },
    [commitKeymapMutation, currentAppFile, flushPendingSave, keymap, saveSnapshotSafe, storage],
  );

  const handleUndoActivityEvent = useCallback(
    async (ev: ActivityEvent): Promise<boolean> => {
      if (!ev.appFile || !ev.undoPatch) return false;
      const check = canUndoActivityEvent(ev, loadActivityHistory(), { existingApps: apps });
      if (!check.allowed) return false;
      const targetKm = ev.appFile === currentAppFile && keymap ? keymap : await storage.load(ev.appFile);
      await saveSnapshotSafe(ev.appFile, targetKm, "before-restore", { bypassEnabled: true });
      const patch = ev.undoPatch;
      const nextKm = patch.before ? upsertBinding(targetKm, patch.before) : removeBinding(targetKm, [...patch.mods], patch.code);
      if (ev.appFile === currentAppFile) commitKeymapMutation(nextKm);
      else await storage.save(ev.appFile, nextKm);
      recordActivityEvent({
        kind: "keymap_edit", editSubtype: "binding", layerKey: patch.layerKey, code: patch.code,
        title: `撤销了之前的编辑：${formatShortcut([...patch.mods], patch.code)}`,
        titleEn: `Undid earlier edit: ${formatShortcut([...patch.mods], patch.code)}`,
        appFile: ev.appFile, appName: targetKm.app,
      });
      return true;
    },
    [apps, commitKeymapMutation, currentAppFile, keymap, saveSnapshotSafe, storage],
  );

  const handleStartSuggestedFromHistory = useCallback(
    (fileName: string) => {
      void (async () => {
        if (fileName !== currentAppFile) {
          await handleSelectApp(fileName);
          setActiveTab("workbench");
          return;
        }
        if (!keymap) return;
        const plan = buildSuggestedPracticePlan(keymap, fileName, getActivityStatsSnapshot().stats, { locale: resolvedLocale });
        const fullDeck = buildPracticeDeck(keymap, layout, { scope: "all", locale: resolvedLocale, shuffle: false });
        const byKey = new Map(fullDeck.map((it) => [`${it.layerKey}::${it.binding.code}`, it]));
        const deck = plan.items.map((it) => byKey.get(`${it.layerKey}::${it.binding.code}`)).filter((it): it is NonNullable<typeof it> => Boolean(it));
        setActiveTab("workbench");
        if (deck.length > 0) practice.start("all", deck);
        else practice.start("current");
      })();
    },
    [currentAppFile, handleSelectApp, keymap, layout, practice, resolvedLocale],
  );

  const handlePracticeMissedKeyFromHistory = useCallback(
    (fileName: string, layerKey: string, code: string) => {
      void (async () => {
        if (fileName !== currentAppFile) {
          await handleSelectApp(fileName);
          setActiveTab("workbench");
          return;
        }
        if (!keymap) return;
        const fullDeck = buildPracticeDeck(keymap, layout, { scope: "all", locale: resolvedLocale, shuffle: false });
        const target = fullDeck.find((it) => it.layerKey === layerKey && it.binding.code === code);
        setActiveTab("workbench");
        if (target) practice.start("all", [target]);
        else practice.start("current");
      })();
    },
    [currentAppFile, handleSelectApp, keymap, layout, practice, resolvedLocale],
  );

  const handleRetryPracticeFromHistory = useCallback(
    (fileName: string) => {
      void (async () => {
        if (fileName !== currentAppFile) await handleSelectApp(fileName);
        setActiveTab("workbench");
        if (fileName === currentAppFile && keymap) practice.start("current");
      })();
    },
    [currentAppFile, handleSelectApp, keymap, practice],
  );

  const handleOpenHistorySnapshots = useCallback(async () => {
    if (!currentAppFile || typeof storage.listSnapshots !== "function") return;
    setHistoryModalOpen(true);
    setHistoryLoading(true);
    setHistoryError(null);
    try {
      const list = await storage.listSnapshots(currentAppFile);
      setHistorySnapshots(list);
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      setHistoryError(detail);
    } finally {
      setHistoryLoading(false);
    }
  }, [currentAppFile, storage]);

  const handleRestoreSnapshot = useCallback(
    async (snapshotId: string) => {
      if (
        !currentAppFile ||
        !keymap ||
        typeof storage.loadSnapshot !== "function"
      ) {
        return;
      }
      setHistoryRestoringId(snapshotId);
      setHistoryError(null);
      try {
        await flushPendingSave();
        // 恢复前强制为当前状态额外打一份安全快照，保证恢复本身可逆
        await saveSnapshotSafe(currentAppFile, keymap, "before-restore", {
          bypassEnabled: true,
        });
        const restored = await storage.loadSnapshot(currentAppFile, snapshotId);
        commitKeymapMutation(restored);
        setHistoryModalOpen(false);
        setCopyNotice({
          tone: "ready",
          message: pickText(
            resolvedLocale,
            `已恢复历史版本（共 ${restored.bindings.length} 条快捷键）`,
            `Restored snapshot (${restored.bindings.length} shortcuts)`,
          ),
          actionLabel: pickText(resolvedLocale, "撤销", "Undo"),
          onAction: () => handleUndoRef.current(),
          autoDismissMs: 15000,
        });
      } catch (error) {
        const detail = error instanceof Error ? error.message : String(error);
        setHistoryError(detail);
      } finally {
        setHistoryRestoringId(null);
      }
    },
    [
      commitKeymapMutation,
      currentAppFile,
      flushPendingSave,
      keymap,
      resolvedLocale,
      saveSnapshotSafe,
      storage,
    ],
  );

  const keyboardStageToolbar = useMemo(
    () => (
      <div className="flex w-full flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
        {workbenchLayoutLayers.length > 0 && !practice.active && !expandAllLayers ? (
          <div
            role="tablist"
            aria-label={pickText(resolvedLocale, "配列层切换", "Layout layer")}
            data-testid="workbench-layout-layer-switcher"
            className="qp-layer-seg"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeLayoutLayer === 0}
              data-search-layout-layer={
                isSearchActive
                  ? (matchedLayoutLayerCounts.get(0) ?? 0) > 0
                    ? "hit"
                    : "dim"
                  : undefined
              }
              className={`qp-layer-seg-btn ${
                activeLayoutLayer === 0 ? "qp-layer-seg-btn-active" : ""
              } ${
                isSearchActive
                  ? (matchedLayoutLayerCounts.get(0) ?? 0) > 0
                    ? "qp-search-hit"
                    : "qp-search-dimmed"
                  : ""
              }`}
              onClick={() => setActiveLayoutLayer(0)}
            >
              {pickText(resolvedLocale, "默认层", "Default layer")}
            </button>
            {workbenchLayoutLayers.map((item) => {
              const searchHitCount = isSearchActive
                ? (matchedLayoutLayerCounts.get(item.layerIndex) ?? 0)
                : 0;
              const hasSearchHit = searchHitCount > 0;
              const displayCount = isSearchActive ? searchHitCount : item.count;
              return (
              <button
                key={item.layerIndex}
                type="button"
                role="tab"
                aria-selected={activeLayoutLayer === item.layerIndex}
                data-search-layout-layer={
                  isSearchActive ? (hasSearchHit ? "hit" : "dim") : undefined
                }
                className={`qp-layer-seg-btn ${
                  activeLayoutLayer === item.layerIndex
                    ? "qp-layer-seg-btn-active"
                    : ""
                } ${
                  isSearchActive
                    ? hasSearchHit
                      ? "qp-search-hit"
                      : "qp-search-dimmed"
                    : ""
                }`}
                onClick={() => setActiveLayoutLayer(item.layerIndex)}
              >
                <span>{item.name}</span>
                {displayCount > 0 ? (
                  <span className="qp-layer-seg-count">{displayCount}</span>
                ) : null}
              </button>
              );
            })}
          </div>
        ) : null}
        </div>

        <div className="ml-auto flex flex-wrap items-center gap-2">
        {!practice.active ? (
          <QuietTooltip
            label={pickText(
              resolvedLocale,
              showOverviewList
                ? "隐藏下方本层快捷键列表"
                : "显示下方本层快捷键列表",
              showOverviewList
                ? "Hide bottom shortcut list"
                : "Show bottom shortcut list",
            )}
          >
            <QuietButton
              size="sm"
              variant={showOverviewList ? "secondary" : "ghost"}
              disabled={isInteractionDisabled}
              aria-pressed={showOverviewList}
              data-testid="toggle-overview-list-btn"
              icon={<List size={13} aria-hidden="true" />}
              onClick={() => setShowOverviewList((prev) => !prev)}
            >
              {pickText(resolvedLocale, "列表", "List")}
            </QuietButton>
          </QuietTooltip>
        ) : null}

        <QuietTooltip
          label={pickText(
            resolvedLocale,
            expandAllLayers
              ? "需收起单层才能使用实体键跟随"
              : "实体键跟随：按住物理修饰键实时切层预览，按下按键瞬间选中键帽（Esc 退出）",
            expandAllLayers
              ? "Collapse to single-layer view to use Key Radar"
              : "Key Radar: hold physical modifiers to preview layers and press keys to select instantly (Esc exits)",
          )}
        >
          <QuietButton
            size="sm"
            variant={radarActive && !expandAllLayers ? "secondary" : "ghost"}
            disabled={isInteractionDisabled || expandAllLayers}
            aria-pressed={radarActive && !expandAllLayers}
            icon={<Radio size={13} aria-hidden="true" />}
            onClick={() => {
              if (expandAllLayers) return;
              if (!radarActive) {
                setExpandAllLayers(false);
                if (practice.active) {
                  practice.stop();
                }
              }
              setRadarActive((prev) => {
                if (prev) setRadarHighlightCode(null);
                return !prev;
              });
            }}
          >
            {pickText(resolvedLocale, "实体键跟随", "Key radar")}
          </QuietButton>
        </QuietTooltip>

        <QuietTooltip
          label={pickText(
            resolvedLocale,
            "肌肉记忆练习：隐藏键帽答案，直接敲击物理键盘组合键检验记忆并统计连击与均速",
            "Practice Mode: hides answers so you can drill shortcuts with your physical keyboard",
          )}
        >
          <QuietButton
            size="sm"
            variant={practice.active ? "primary" : "ghost"}
            disabled={isInteractionDisabled || (keymap?.bindings.length ?? 0) === 0}
            aria-pressed={practice.active}
            icon={<Target size={13} aria-hidden="true" />}
            onClick={() => {
              if (practice.active) {
                practice.stop();
              } else {
                setExpandAllLayers(false);
                setRadarActive(false);
                setRadarHighlightCode(null);
                practice.start("all");
              }
            }}
          >
            {pickText(resolvedLocale, "练习", "Practice")}
          </QuietButton>
        </QuietTooltip>

        {!practice.active ? (
          <QuietTooltip
            label={pickText(
              resolvedLocale,
              "展开/收起鼠标按键区，支持绑定左键、右键、中键、滚轮与侧键（如 Shift + 鼠标右键）",
              "Toggle mouse action keys (Left/Right/Middle click, Wheel, Side buttons)",
            )}
          >
            <QuietButton
              size="sm"
              variant={showMouseStrip ? "primary" : "ghost"}
              disabled={isInteractionDisabled}
              aria-pressed={showMouseStrip}
              data-testid="toggle-mouse-strip-btn"
              icon={<Mouse size={13} aria-hidden="true" />}
              onClick={() => setMouseStripOpen((prev) => !prev)}
            >
              <span>{pickText(resolvedLocale, "鼠标", "Mouse")}</span>
              {layerMouseBindingCount > 0 ? (
                <span className="qp-mono opacity-80">
                  {layerMouseBindingCount}
                </span>
              ) : null}
            </QuietButton>
          </QuietTooltip>
        ) : null}

        <QuietTooltip
          label={pickText(
            resolvedLocale,
            "显示完整键盘配列（包含未绑定的功能键、导航与方向键区）",
            "Show the full keyboard layout including unused function, nav, and arrow keys",
          )}
        >
          <span className="flex items-center gap-1.5">
            <span className="qp-keyboard-toolbar-label">
              {pickText(resolvedLocale, "完整键盘", "Full keyboard")}
            </span>
            <QuietSwitch
              checked={!deviceSettings.compactMode}
              disabled={isInteractionDisabled}
              label={pickText(resolvedLocale, "完整键盘", "Full keyboard")}
              onChange={(next) =>
                handleUpdateDeviceSettings({ compactMode: !next })
              }
            />
          </span>
        </QuietTooltip>
        </div>
      </div>
    ),
    [
      activeLayoutLayer,
      expandAllLayers,
      isSearchActive,
      matchedLayoutLayerCounts,
      workbenchLayoutLayers,
      resolvedLocale,
      radarActive,
      practice,
      keymap?.bindings.length,
      layerMouseBindingCount,
      showMouseStrip,
      showOverviewList,
      deviceSettings.compactMode,
      isInteractionDisabled,
      handleUpdateDeviceSettings,
    ],
  );

  useEffect(() => {
    if (activeTab !== "workbench" || !selectedCode || practice.active) return;
    const onPointerDown = (e: MouseEvent) => {
      if (e.button !== 0) return;
      const target = e.target as Element | null;
      if (!target) return;
      if (
        target.closest(
          'button[data-key-code], .qp-overview-bubble, .qp-overview-row, .qp-inspector-rail, [data-testid="toggle-inspector-btn"], [role="dialog"], [role="menu"], [role="listbox"], .qp-menu-popover',
        )
      ) {
        return;
      }
      setSelectedCode(null);
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [activeTab, practice.active, selectedCode, setSelectedCode]);

  useLayoutEffect(() => {
    if (activeTab !== "workbench" || !deviceSettings.categoryBarCollapsed) {
      return;
    }
    const measure = () => {
      const rowEl = modifierRowRef.current;
      const modItemsEl = modifierBarWrapRef.current?.querySelector<HTMLElement>(
        "[data-modifier-items]",
      );
      const layoutEl = layoutSelectWrapRef.current;
      const catToggleEl = categoryBarHostRef.current?.querySelector<HTMLElement>(
        '[data-testid="category-bar-toggle"]',
      );
      if (!rowEl || !modItemsEl || !layoutEl || !catToggleEl) return;

      const rowWidth = rowEl.clientWidth;
      const layoutWidth = layoutEl.offsetWidth;
      const catWidth = catToggleEl.offsetWidth;
      if (rowWidth <= 0 || layoutWidth <= 0 || catWidth <= 0) return;

      const children = Array.from(modItemsEl.children) as HTMLElement[];
      let modSingleLineWidth = 0;
      for (let i = 0; i < children.length; i += 1) {
        modSingleLineWidth += children[i]!.offsetWidth;
        if (i > 0) modSingleLineWidth += 6; // gap-1.5
      }
      // 两处 gap-2 (16px) + 8px 余量，空间不足时优先把收起态分类栏下移，避免挤压修饰键换行
      const fits = rowWidth >= modSingleLineWidth + catWidth + layoutWidth + 24;
      setCategoryDockFits((prev) => (prev === fits ? prev : fits));
    };

    measure();
    const rowEl = modifierRowRef.current;
    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined" && rowEl) {
      observer = new ResizeObserver(measure);
      observer.observe(rowEl);
    }
    window.addEventListener("resize", measure);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [
    activeTab,
    deviceSettings.categoryBarCollapsed,
    deviceSettings.uiFontSize,
    deviceSettings.uiScale,
    deviceSettings.navExpanded,
    inspectorOpen,
    keymap,
    activeMods,
    resolvedLocale,
  ]);

  useEffect(() => {
    if (selectedCode || unrecognizedKeySelection) {
      if (!radarActive) {
        setInspectorOpen(true);
      }
    } else if (railLockedCompact && !inspectorPinnedNarrowRef.current) {
      setInspectorOpen(false);
    }
  }, [radarActive, railLockedCompact, selectedCode, unrecognizedKeySelection]);

  const handleSelectOverviewKey = useCallback(
    (code: string, targetLayer?: number) => {
      if (targetLayer !== undefined && targetLayer !== activeLayoutLayer) {
        setActiveLayoutLayer(targetLayer);
        setSelectedCode(code);
        setInspectorOpen(true);
        return;
      }
      setSelectedCode((prev) => {
        const next = prev === code ? null : code;
        if (next !== null) setInspectorOpen(true);
        else if (typeof window !== "undefined" && window.innerWidth <= 1080 && !inspectorPinnedNarrowRef.current) setInspectorOpen(false);
        return next;
      });
    },
    [activeLayoutLayer, setSelectedCode],
  );

  const handleEnterReferenceMode = useCallback(async () => {
    if (windowMode === "reference") return;
    const flushed = await flushPendingSave();
    if (!flushed) return;
    savedEditorRef.current = { fileName: currentAppFile, tab: activeTab };
    setReferenceFocusSearchSignal(0);
    setReferenceClickThrough(false);
    setReferenceUnmatchedExe(null);
    setReferenceUnmatchedStatus(null);
    setReferenceAmbiguousCandidates([]);
    // 继承编辑态当前选中的非内置软件到查阅模式，避免首屏回退到内置 MameKeyNote
    if (currentAppFile && !isViewingSelfApp && keymap) {
      setReferenceStoreKeymap(null);
      setReferenceStoreEntryId(null);
      setReferenceAppIconDataUrl(null);
      setReferenceLastMatchReason(`${keymap.app} · 本地（继承编辑态）`);
    }
    let savedBounds: ReferenceBounds | null = null;
    try {
      const raw = localStorage.getItem("mamekeynote.reference.bounds.v1");
      if (raw) savedBounds = JSON.parse(raw) as ReferenceBounds;
    } catch {
      savedBounds = null;
    }
    void globalSearchIndexRef.current?.ensureBuilt();
    // 先等待宿主进入查阅态并设置 WINDOW_MODE，再挂载 ReferenceModeView，
    // 避免首帧 resize_reference_window 因竞态被丢弃或被旧 DPI 的 savedBounds 覆写导致右侧裁切。
    if (referenceController) {
      await referenceController.enterReferenceMode({
        bounds: savedBounds,
        opacity: referenceOpacity,
        autoSwitch: referenceAutoSwitch,
      });
    }
    setWindowMode("reference");
  }, [
    activeTab,
    currentAppFile,
    flushPendingSave,
    isViewingSelfApp,
    keymap,
    referenceAutoSwitch,
    referenceController,
    referenceOpacity,
    windowMode,
  ]);

  const handleExitReferenceMode = useCallback(async () => {
    if (windowMode !== "reference") return;
    setReferenceFocusSearchSignal(0);
    setReferenceClickThrough(false);
    setReferenceUnmatchedExe(null);
    setReferenceUnmatchedStatus(null);
    setReferenceStoreKeymap(null);
    setReferenceStoreEntryId(null);
    setReferenceAppIconDataUrl(null);
    if (referenceController) {
      const lastBounds = await referenceController.exitReferenceMode();
      if (lastBounds) {
        try {
          localStorage.setItem(
            "mamekeynote.reference.bounds.v1",
            JSON.stringify(lastBounds),
          );
        } catch {
          // ignore storage quota
        }
      }
    }
    setWindowMode("editor");
    setActiveTab(savedEditorRef.current.tab);
    const prevFile = savedEditorRef.current.fileName;
    if (prevFile && prevFile !== currentAppFile) {
      await handleSelectApp(prevFile);
    }
  }, [currentAppFile, handleSelectApp, referenceController, windowMode]);

  const handleReferenceRequestFocus = useCallback(() => {
    void referenceController?.requestFocus?.();
  }, [referenceController]);

  const handleReferenceReleaseFocus = useCallback(() => {
    void referenceController?.releaseFocus();
  }, [referenceController]);

  const handleChangeReferenceHotkey = useCallback(
    async (nextCombo: string) => {
      setReferenceHotkey(nextCombo);
      try {
        localStorage.setItem("mamekeynote.reference.hotkey.v1", nextCombo);
      } catch {
        // ignore storage quota
      }
      // 检索当前聚焦软件及所有已导入本地软件的键位冲突（提示但允许继续使用）
      const sources: { appName: string; keymap: Keymap }[] = [];
      if (keymap) {
        sources.push({ appName: keymap.app, keymap });
      }
      for (const appFile of apps) {
        if (appFile === currentAppFile) continue;
        try {
          const loaded = await storage.load(appFile);
          sources.push({ appName: loaded.app || appFile, keymap: loaded });
        } catch {
          // 跳过损坏或不可读文件
        }
      }
      const conflicts = findHotkeyConflicts(nextCombo, sources, resolvedLocale);
      setReferenceHotkeyConflict(
        formatHotkeyConflictMessage(conflicts, resolvedLocale),
      );

      if (!referenceController) return;
      const res = await referenceController.registerHotkey(nextCombo);
      setReferenceHotkeyError(
        res.ok
          ? null
          : res.conflict
            ? resolvedLocale === "en"
              ? `${nextCombo} is already occupied by another app. Please choose another combination.`
              : `${nextCombo} 已被其他软件占用，请选择其他组合`
            : res.message ||
              (resolvedLocale === "en"
                ? `Failed to register ${nextCombo}. Please choose another combination.`
                : `${nextCombo} 已被其他软件占用，请选择其他组合`),
      );
    },
    [apps, currentAppFile, keymap, referenceController, resolvedLocale, storage],
  );

  const handleChangeReferenceAutoSwitch = useCallback(
    (enabled: boolean) => {
      setReferenceAutoSwitch(enabled);
      try {
        localStorage.setItem(
          "mamekeynote.reference.autoSwitch.v1",
          enabled ? "1" : "0",
        );
      } catch {
        // ignore storage quota
      }
      if (!enabled) {
        setReferenceUnmatchedExe(null);
        setReferenceUnmatchedStatus(null);
      }
      void referenceController?.setAutoSwitch(enabled);
    },
    [referenceController],
  );

  useEffect(() => {
    if (!referenceController) return;
    let cancelled = false;
    void (async () => {
      const first = await referenceController.registerHotkey(referenceHotkey);
      if (cancelled) return;
      if (first.ok) {
        setReferenceHotkeyError(null);
        return;
      }
      // 首次注册被占用时，自动顺位尝试下一个候选组合，尽量开箱即用
      if (first.conflict) {
        for (const cand of REFERENCE_HOTKEY_CANDIDATES) {
          if (cand.combo === referenceHotkey) continue;
          const retry = await referenceController.registerHotkey(cand.combo);
          if (cancelled) return;
          if (retry.ok) {
            setReferenceHotkey(cand.combo);
            try {
              localStorage.setItem("mamekeynote.reference.hotkey.v1", cand.combo);
            } catch {
              // ignore storage quota
            }
            setReferenceHotkeyError(null);
            return;
          }
        }
      }
      setReferenceHotkeyError(
        first.conflict
          ? resolvedLocale === "en"
            ? `${referenceHotkey} is already occupied by another app. Please choose another combination.`
            : `${referenceHotkey} 已被其他软件占用，请选择其他组合`
          : first.message,
      );
    })();
    return () => {
      cancelled = true;
    };
    // 仅在挂载时按初始快捷键注册一次
    // eslint-disable-next-line react-hooks/exhaustive-deps -- register initial global hotkey on mount only
  }, [referenceController]);

  const lastEnterRefSignalRef = useRef(enterReferenceSignal);
  useEffect(() => {
    if (enterReferenceSignal > lastEnterRefSignalRef.current) {
      lastEnterRefSignalRef.current = enterReferenceSignal;
      void handleEnterReferenceMode();
    }
  }, [enterReferenceSignal, handleEnterReferenceMode]);

  useEffect(() => {
    if (windowMode !== "editor" || !onSetEditorWindowShadow) return;
    void onSetEditorWindowShadow(deviceSettings.editorWindowShadow);
  }, [deviceSettings.editorWindowShadow, onSetEditorWindowShadow, windowMode]);

  // 桌面端开机自启动真实状态与修改
  const [autostartStatus, setAutostartStatus] = useState<AutostartStatus | null>(
    null,
  );
  const [autostartBusy, setAutostartBusy] = useState(false);
  const [autostartError, setAutostartError] = useState<string | null>(null);

  useEffect(() => {
    if (!autostartBridge) return;
    let active = true;
    void autostartBridge
      .getStatus()
      .then((status) => {
        if (active) setAutostartStatus(status);
      })
      .catch(() => {
        if (active) {
          setAutostartStatus({ enabled: false, silent: false, supported: false });
        }
      });
    return () => {
      active = false;
    };
  }, [autostartBridge]);

  const handleChangeAutostart = useCallback(
    (enabled: boolean, silent: boolean) => {
      if (!autostartBridge || autostartBusy) return;
      setAutostartBusy(true);
      setAutostartError(null);
      void autostartBridge
        .setConfig(enabled, silent)
        .then((next) => {
          setAutostartStatus(next);
        })
        .catch((error) => {
          setAutostartError(
            error instanceof Error ? error.message : String(error),
          );
        })
        .finally(() => {
          setAutostartBusy(false);
        });
    },
    [autostartBridge, autostartBusy],
  );

  // 桌面端关闭窗口策略：首次默认弹窗选择「最小化到托盘」或「直接退出」，支持「不再询问」
  const [closeDialogOpen, setCloseDialogOpen] = useState(false);
  const [closeDialogDontAsk, setCloseDialogDontAsk] = useState(false);
  const closeBusyRef = useRef(false);

  const executeCloseAction = useCallback(
    async (action: "tray" | "exit") => {
      if (closeBusyRef.current) return;
      closeBusyRef.current = true;
      try {
        const savedOk = await flushPendingSave();
        if (!savedOk) return;
        if (action === "tray" && onHideToTray) {
          await onHideToTray();
        } else if (onQuitApp) {
          await onQuitApp();
        }
      } finally {
        closeBusyRef.current = false;
      }
    },
    [flushPendingSave, onHideToTray, onQuitApp],
  );

  const lastCloseSignalRef = useRef(closeRequestSignal);
  useEffect(() => {
    if (closeRequestSignal <= lastCloseSignalRef.current) return;
    lastCloseSignalRef.current = closeRequestSignal;
    if (windowMode === "reference") {
      // 查阅态关闭仅退回编辑窗口，不触发退出/托盘弹窗
      return;
    }
    if (!onHideToTray) {
      void executeCloseAction("exit");
      return;
    }
    const behavior = deviceSettings.closeWindowBehavior;
    if (behavior === "tray") {
      void executeCloseAction("tray");
      return;
    }
    if (behavior === "exit") {
      void executeCloseAction("exit");
      return;
    }
    setCloseDialogDontAsk(false);
    setCloseDialogOpen(true);
  }, [
    closeRequestSignal,
    deviceSettings.closeWindowBehavior,
    executeCloseAction,
    onHideToTray,
    windowMode,
  ]);

  useEffect(() => {
    if (!closeDialogOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setCloseDialogOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [closeDialogOpen]);

  const handleConfirmCloseDialog = useCallback(
    (choice: "tray" | "exit") => {
      if (closeDialogDontAsk) {
        handleUpdateDeviceSettings({ closeWindowBehavior: choice });
      }
      setCloseDialogOpen(false);
      void executeCloseAction(choice);
    },
    [closeDialogDontAsk, executeCloseAction, handleUpdateDeviceSettings],
  );

  // 进入查阅模式时刷新商店索引，确保商店更新或刚缓存的新 keymap 无需重启即可参与自动切表
  useEffect(() => {
    if (windowMode !== "reference") return;
    let cancelled = false;
    const cached = effectiveStoreClient.readCachedIndex()?.index.keymaps;
    if (cached && cached.length > 0) {
      setReferenceStoreEntries(cached);
    }
    void effectiveStoreClient
      .fetchIndex()
      .then((res) => {
        if (!cancelled && res.index?.keymaps) {
          setReferenceStoreEntries(res.index.keymaps);
        }
      })
      .catch(() => {
        // 离线或商店不可达时静默降级，仅使用本地键位表匹配
      });
    return () => {
      cancelled = true;
    };
  }, [effectiveStoreClient, windowMode]);

  const handleReferenceSaveBinding = useCallback(
    async (
      layer: readonly Modifier[],
      code: string,
      payload: PopoverSavePayload,
    ): Promise<PopoverSaveResult> => {
      if (!keymap || !currentAppFile || isViewingSelfApp) {
        return { ok: false, kind: "error", message: "当前软件不可编辑" };
      }
      const targetDefaultLocale =
        payload.defaultLocaleChoice ??
        keymap.defaultLocale ??
        payload.locale;
      let workingKeymap: Keymap = keymap.defaultLocale
        ? keymap
        : { ...keymap, defaultLocale: targetDefaultLocale };
      if (
        payload.otherCategoryLabel &&
        payload.otherLocale &&
        payload.category.trim()
      ) {
        workingKeymap = setCategoryLabel(
          workingKeymap,
          payload.category.trim(),
          payload.otherLocale,
          payload.otherCategoryLabel,
        );
      }
      const mods = normalizeModifiers(layer);
      const prevBinding = findBinding(workingKeymap, mods, code);
      let updatedBinding = applyBindingLocalePatch(
        workingKeymap,
        prevBinding,
        mods,
        code,
        {
          locale: payload.locale,
          action: payload.action,
          short: payload.short,
          category: payload.category,
          note: payload.note,
        },
      );
      if (payload.otherEdited && payload.otherLocale) {
        updatedBinding = applyBindingLocalePatch(
          workingKeymap,
          updatedBinding,
          mods,
          code,
          {
            locale: payload.otherLocale,
            action: payload.otherAction ?? "",
            short: payload.otherShort ?? "",
            category: payload.category,
            note: payload.otherNote ?? "",
          },
        );
      }
      const nextKm = upsertBinding(workingKeymap, updatedBinding);
      const serialized = `${JSON.stringify(nextKm, null, 2)}\n`;
      // 写入前自动留存历史快照并推入撤销栈（回到编辑窗口可 Ctrl+Z 撤销）
      void saveSnapshotSafe(currentAppFile, keymap, "periodic", {
        bypassEnabled: true,
      });
      try {
        if (referenceController?.saveKeymapEdit) {
          await referenceController.saveKeymapEdit(currentAppFile, serialized);
        } else {
          await storage.save(currentAppFile, nextKm);
        }
      } catch (error) {
        return {
          ok: false,
          kind: "error",
          message: error instanceof Error ? error.message : String(error),
        };
      }
      setHistorySlot((prev) => ({
        fileName: currentAppFile,
        state: pushKeymapHistory(
          prev.fileName === currentAppFile
            ? prev.state
            : createKeymapHistory(keymap),
          nextKm,
        ),
      }));
      setKeymap(nextKm);
      globalSearchIndexRef.current?.upsertApp(currentAppFile, nextKm);
      setCopyNotice({
        tone: "ready",
        message:
          resolvedLocale === "en"
            ? "Saved single binding (snapshot saved; Ctrl+Z in editor to undo)"
            : "已保存单条修改（已留存历史快照，返回编辑窗可 Ctrl+Z 撤销）",
      });
      return { ok: true };
    },
    [
      keymap,
      currentAppFile,
      isViewingSelfApp,
      referenceController,
      resolvedLocale,
      saveSnapshotSafe,
      storage,
    ],
  );

  const handleReferenceDeleteBinding = useCallback(
    async (
      layer: readonly Modifier[],
      code: string,
    ): Promise<PopoverSaveResult> => {
      if (!keymap || !currentAppFile || isViewingSelfApp) {
        return { ok: false, kind: "error", message: "当前软件不可编辑" };
      }
      const nextKm = removeBinding(keymap, layer, code);
      const serialized = `${JSON.stringify(nextKm, null, 2)}\n`;
      void saveSnapshotSafe(currentAppFile, keymap, "before-delete", {
        bypassEnabled: true,
      });
      try {
        if (referenceController?.saveKeymapEdit) {
          await referenceController.saveKeymapEdit(currentAppFile, serialized);
        } else {
          await storage.save(currentAppFile, nextKm);
        }
      } catch (error) {
        return {
          ok: false,
          kind: "error",
          message: error instanceof Error ? error.message : String(error),
        };
      }
      setHistorySlot((prev) => ({
        fileName: currentAppFile,
        state: pushKeymapHistory(
          prev.fileName === currentAppFile
            ? prev.state
            : createKeymapHistory(keymap),
          nextKm,
        ),
      }));
      setKeymap(nextKm);
      globalSearchIndexRef.current?.upsertApp(currentAppFile, nextKm);
      setCopyNotice({
        tone: "ready",
        message:
          resolvedLocale === "en"
            ? "Deleted binding (snapshot saved; Ctrl+Z in editor to undo)"
            : "已删除该绑定（已留存历史快照，返回编辑窗可 Ctrl+Z 撤销）",
      });
      return { ok: true };
    },
    [
      keymap,
      currentAppFile,
      isViewingSelfApp,
      referenceController,
      resolvedLocale,
      saveSnapshotSafe,
      storage,
    ],
  );

  const referenceHandlersRef = useRef<{
    onForegroundProcess: (exeName: string, iconDataUrl?: string | null) => void;
    onFocusSearch: () => void;
    onExitRequested: () => void;
    onToggleRequested: () => void;
    onPassthroughDisabled: () => void;
    onLiveMods: (mods: string[]) => void;
    onLiveKeyHit: (code: string, mods: string[]) => void;
    onLiveKeys: (codes: string[]) => void;
    onLiveLayer: (layer: number) => void;
    onPopoverSave: (
      layer: readonly Modifier[],
      code: string,
      payload: PopoverSavePayload,
    ) => void;
    onPopoverDelete: (layer: readonly Modifier[], code: string) => void;
    onPopoverCategoryColor: (category: string, hexColor: string | null) => void;
    onPopoverCategoryLabel: (
      category: string,
      targetLocale: ResolvedLocale,
      label: string,
    ) => void;
    onPopoverAppearance: (patch: {
      readonly scope?: "global" | "app";
      readonly appName?: string;
      readonly headerOpacity?: number;
      readonly containerOpacity?: number;
      readonly keycapOpacity?: number;
      readonly unboundKeycapMinOpacity?: number;
      readonly boundKeycapMinOpacity?: number;
      readonly globalOpacity?: number;
      readonly windowScale?: number;
      readonly keyboardScale?: KeyboardScalePreset;
      readonly showFrame?: boolean;
      readonly windowEffect?: "none" | "acrylic";
      readonly frostStrength?: number;
      readonly frostOpacity?: number;
      readonly blurRadius?: number;
      readonly frostStyle?: "acrylic" | "blur";
      readonly frostTint?: "auto" | "light" | "dark";
      readonly frostCorner?: "round" | "small" | "square";
      readonly headerGlass?: ReferenceLayerGlass;
      readonly keycapGlass?: ReferenceLayerGlass;
      readonly liveKeyPress?: boolean;
      readonly themeVariant?: "light" | "dark";
      readonly colorScheme?: ColorScheme;
    }) => void;
    onPopoverSelectCandidate: (
      exeName: string,
      candidate: AmbiguousCandidateItem,
    ) => void;
    onPopoverClose: () => void;
  }>({
    onForegroundProcess: () => {},
    onFocusSearch: () => {},
    onExitRequested: () => {},
    onToggleRequested: () => {},
    onPassthroughDisabled: () => {},
    onLiveMods: () => {},
    onLiveKeyHit: () => {},
    onLiveKeys: () => {},
    onLiveLayer: () => {},
    onPopoverSave: () => {},
    onPopoverDelete: () => {},
    onPopoverCategoryColor: () => {},
    onPopoverCategoryLabel: () => {},
    onPopoverAppearance: () => {},
    onPopoverSelectCandidate: () => {},
    onPopoverClose: () => {},
  });

  referenceHandlersRef.current = {
    onForegroundProcess: (exeName, iconDataUrl) => {
      if (windowMode !== "reference" || !referenceAutoSwitch) return;
      if (referenceLocked) return;
      const normExe = normalizeProcessExeName(exeName);
      if (!normExe) return;
      if (
        normExe === "mamekeynote.exe" ||
        normExe === "mamekeynote-desktop.exe"
      ) {
        setReferenceUnmatchedExe(null);
        setReferenceUnmatchedStatus(null);
        return;
      }
      if (iconDataUrl) {
        referenceIconCacheRef.current.set(normExe, iconDataUrl);
      }
      const resolvedIcon =
        iconDataUrl ?? referenceIconCacheRef.current.get(normExe) ?? null;
      setReferenceLastFgExe(normExe);
      const indexedByFile = new Map(
        (globalSearchIndexRef.current?.apps ?? []).map((entry) => [
          entry.fileName,
          entry.keymap,
        ]),
      );
      const localCandidates: ProcessMatchCandidate[] = apps.map((fileName) => {
        const cached =
          fileName === currentAppFile && keymap
            ? keymap
            : indexedByFile.get(fileName);
        return {
          fileName,
          app: cached?.app ?? fileName.replace(/\.json$/i, ""),
          matchProcesses: cached?.matchProcesses,
        };
      });
      const rules = buildAppMatchRulesFromLocalAndStore(
        localCandidates,
        referenceStoreEntries,
        deviceSettings.referenceProcessPreferences,
      );
      const decision = matchForegroundApp({ processName: normExe }, rules);

      if (decision.autoSwitch && decision.rule) {
        setReferenceUnmatchedExe(null);
        setReferenceUnmatchedStatus(null);
        setReferenceAmbiguousCandidates([]);
        setReferenceAppIconDataUrl(resolvedIcon);
        setReferenceLastMatchReason(
          decision.source === "store"
            ? `${decision.rule.name} · 商店`
            : `${decision.rule.name} · 本地`,
        );
        if (decision.source === "local" && decision.rule.fileName) {
          setReferenceStoreKeymap(null);
          setReferenceStoreEntryId(null);
          if (decision.rule.fileName !== currentAppFile) {
            void handleSelectApp(decision.rule.fileName);
          }
          return;
        }
        if (decision.source === "store" && decision.rule.storeEntryId) {
          const entryId = decision.rule.storeEntryId;
          setReferenceStoreEntryId(entryId);
          const cachedStoreKm = referenceStoreKeymapCacheRef.current.get(entryId);
          if (cachedStoreKm) {
            setReferenceStoreKeymap(cachedStoreKm);
            return;
          }
          const entry = referenceStoreEntries.find((e) => e.id === entryId);
          if (entry) {
            void effectiveStoreClient
              .fetchKeymap(entry)
              .then((res) => {
                const storeKm = res.document.keymap;
                referenceStoreKeymapCacheRef.current.set(entryId, storeKm);
                setReferenceStoreKeymap(storeKm);
              })
              .catch(() => {
                setReferenceUnmatchedExe(normExe);
                setReferenceUnmatchedStatus("unmatched");
                setReferenceLastMatchReason(decision.reason || "未匹配");
              });
            return;
          }
        }
      }
      setReferenceUnmatchedExe(normExe);
      setReferenceUnmatchedStatus(
        decision.status === "ambiguous" ? "ambiguous" : "unmatched",
      );
      if (decision.status === "ambiguous" && decision.candidates.length > 0) {
        const storeById = new Map(referenceStoreEntries.map((e) => [e.id, e]));
        const items: AmbiguousCandidateItem[] = decision.candidates.map((c) => {
          const localKm = c.rule.fileName
            ? c.rule.fileName === currentAppFile && keymap
              ? keymap
              : indexedByFile.get(c.rule.fileName)
            : undefined;
          const storeEntry = c.rule.storeEntryId
            ? storeById.get(c.rule.storeEntryId)
            : undefined;
          return {
            id: c.rule.appId,
            name: c.rule.name,
            source: c.rule.source,
            fileName: c.rule.fileName,
            storeEntryId: c.rule.storeEntryId,
            shortcutCount: localKm
              ? localKm.bindings.length
              : storeEntry?.entryCount,
          };
        });
        setReferenceAmbiguousCandidates(items);
      } else {
        setReferenceAmbiguousCandidates([]);
      }
      setReferenceLastMatchReason(decision.reason || "未匹配");
    },
    onFocusSearch: () => {
      setReferenceFocusSearchSignal((n) => n + 1);
    },
    onExitRequested: () => {
      void handleExitReferenceMode();
    },
    onToggleRequested: () => {
      if (windowMode === "reference") {
        void handleExitReferenceMode();
      } else {
        void handleEnterReferenceMode();
      }
    },
    onPassthroughDisabled: () => {
      setReferenceClickThrough(false);
    },
    onLiveMods: (mods) => {
      if (windowMode !== "reference") return;
      const normalized = normalizeModifiers(mods as Modifier[]);
      setReferenceLiveMods(normalized);
    },
    onLiveKeyHit: (code, mods) => {
      if (windowMode !== "reference") return;
      const normalized = normalizeModifiers(mods as Modifier[]);
      setReferenceLiveMods(normalized);
      setReferenceLiveHitCode(code);
      if (referenceLiveHitTimerRef.current) {
        clearTimeout(referenceLiveHitTimerRef.current);
      }
      referenceLiveHitTimerRef.current = setTimeout(() => {
        setReferenceLiveHitCode(null);
        referenceLiveHitTimerRef.current = null;
      }, 850);
    },
    onLiveKeys: (codes) => {
      if (windowMode !== "reference") return;
      setReferenceLivePressedCodes(codes);
    },
    onLiveLayer: (layer) => {
      if (windowMode === "reference") {
        setReferenceLiveLayer(layer);
        return;
      }
      // 编辑模式下也响应 QMK Raw HID 换层上报（如 TT 切换），自动同步当前配列层
      if (layer >= 0 && layer <= 16) {
        setActiveLayoutLayer(layer);
      }
    },
    onPopoverSave: (layer, code, payload) => {
      if (windowMode !== "reference") return;
      void handleReferenceSaveBinding(layer, code, payload);
    },
    onPopoverDelete: (layer, code) => {
      if (windowMode !== "reference") return;
      void handleReferenceDeleteBinding(layer, code);
    },
    onPopoverCategoryColor: (category, hexColor) => {
      if (windowMode !== "reference" || !keymap || !currentAppFile || isViewingSelfApp) return;
      const nextKm = setCategoryColor(keymap, category, hexColor);
      setKeymap(nextKm);
      globalSearchIndexRef.current?.upsertApp(currentAppFile, nextKm);
      const serialized = `${JSON.stringify(nextKm, null, 2)}\n`;
      if (referenceController?.saveKeymapEdit) {
        void referenceController.saveKeymapEdit(currentAppFile, serialized);
      } else {
        void storage.save(currentAppFile, nextKm);
      }
    },
    onPopoverCategoryLabel: (category, targetLocale, label) => {
      if (windowMode !== "reference" || !keymap || !currentAppFile || isViewingSelfApp) return;
      const nextKm = setCategoryLabel(keymap, category, targetLocale, label);
      setKeymap(nextKm);
      globalSearchIndexRef.current?.upsertApp(currentAppFile, nextKm);
      const serialized = `${JSON.stringify(nextKm, null, 2)}\n`;
      if (referenceController?.saveKeymapEdit) {
        void referenceController.saveKeymapEdit(currentAppFile, serialized);
      } else {
        void storage.save(currentAppFile, nextKm);
      }
    },
    onPopoverAppearance: (patch) => {
      const targetApp = (patch.appName ?? referenceStoreKeymap?.app ?? keymap?.app ?? "").trim();
      if (patch.scope === "app" && targetApp) {
        const cur = deviceSettings.referencePerAppAppearance[targetApp] ?? {
          globalOpacity: referenceOpacity,
          headerOpacity: deviceSettings.referenceHeaderOpacity,
          containerOpacity: deviceSettings.referenceContainerOpacity,
          keycapOpacity: deviceSettings.referenceKeycapOpacity,
          windowScale: referenceWindowScale,
          showFrame: deviceSettings.referenceShowFrame,
        };
        const nextOverride = {
          globalOpacity:
            typeof patch.globalOpacity === "number"
              ? Math.min(100, Math.max(25, Math.round(patch.globalOpacity)))
              : cur.globalOpacity,
          headerOpacity:
            typeof patch.headerOpacity === "number"
              ? patch.headerOpacity
              : cur.headerOpacity,
          containerOpacity:
            typeof patch.containerOpacity === "number"
              ? patch.containerOpacity
              : cur.containerOpacity,
          keycapOpacity:
            typeof patch.keycapOpacity === "number"
              ? patch.keycapOpacity
              : cur.keycapOpacity,
          windowScale:
            typeof patch.windowScale === "number"
              ? clampReferenceWindowScale(patch.windowScale)
              : cur.windowScale,
          showFrame:
            typeof patch.showFrame === "boolean" ? patch.showFrame : cur.showFrame,
        };
        handleUpdateDeviceSettings({
          referencePerAppAppearance: {
            ...deviceSettings.referencePerAppAppearance,
            [targetApp]: nextOverride,
          },
          ...(patch.windowEffect ? { referenceWindowEffect: patch.windowEffect } : {}),
          ...(typeof patch.frostStrength === "number"
            ? { referenceFrostStrength: patch.frostStrength }
            : {}),
          ...(typeof patch.frostOpacity === "number"
            ? { referenceFrostOpacity: patch.frostOpacity }
            : {}),
          ...(typeof patch.blurRadius === "number"
            ? { referenceFrostBlurRadius: patch.blurRadius }
            : {}),
          ...(patch.keyboardScale ? { keyboardScale: patch.keyboardScale } : {}),
          ...(patch.frostStyle ? { referenceFrostStyle: patch.frostStyle } : {}),
          ...(patch.frostTint ? { referenceFrostTint: patch.frostTint } : {}),
          ...(patch.frostCorner ? { referenceFrostCorner: patch.frostCorner } : {}),
          ...(typeof patch.unboundKeycapMinOpacity === "number"
            ? { referenceUnboundKeycapMinOpacity: patch.unboundKeycapMinOpacity }
            : {}),
          ...(typeof patch.boundKeycapMinOpacity === "number"
            ? { referenceBoundKeycapMinOpacity: patch.boundKeycapMinOpacity }
            : {}),
          ...(patch.headerGlass ? { referenceHeaderGlass: patch.headerGlass } : {}),
          ...(patch.keycapGlass ? { referenceKeycapGlass: patch.keycapGlass } : {}),
          ...(typeof patch.liveKeyPress === "boolean"
            ? { referenceLiveKeyPress: patch.liveKeyPress }
            : {}),
        });
      } else {
        const dsPatch: Partial<DeviceSettings> = {
          ...(typeof patch.headerOpacity === "number"
            ? { referenceHeaderOpacity: patch.headerOpacity }
            : {}),
          ...(typeof patch.containerOpacity === "number"
            ? { referenceContainerOpacity: patch.containerOpacity }
            : {}),
          ...(typeof patch.keycapOpacity === "number"
            ? { referenceKeycapOpacity: patch.keycapOpacity }
            : {}),
          ...(typeof patch.unboundKeycapMinOpacity === "number"
            ? { referenceUnboundKeycapMinOpacity: patch.unboundKeycapMinOpacity }
            : {}),
          ...(typeof patch.boundKeycapMinOpacity === "number"
            ? { referenceBoundKeycapMinOpacity: patch.boundKeycapMinOpacity }
            : {}),
          ...(typeof patch.showFrame === "boolean"
            ? { referenceShowFrame: patch.showFrame }
            : {}),
          ...(patch.windowEffect
            ? { referenceWindowEffect: patch.windowEffect }
            : {}),
          ...(typeof patch.frostStrength === "number"
            ? { referenceFrostStrength: patch.frostStrength }
            : {}),
          ...(typeof patch.frostOpacity === "number"
            ? { referenceFrostOpacity: patch.frostOpacity }
            : {}),
          ...(typeof patch.blurRadius === "number"
            ? { referenceFrostBlurRadius: patch.blurRadius }
            : {}),
          ...(patch.keyboardScale ? { keyboardScale: patch.keyboardScale } : {}),
          ...(patch.frostStyle ? { referenceFrostStyle: patch.frostStyle } : {}),
          ...(patch.frostTint ? { referenceFrostTint: patch.frostTint } : {}),
          ...(patch.frostCorner ? { referenceFrostCorner: patch.frostCorner } : {}),
          ...(patch.headerGlass ? { referenceHeaderGlass: patch.headerGlass } : {}),
          ...(patch.keycapGlass ? { referenceKeycapGlass: patch.keycapGlass } : {}),
          ...(typeof patch.liveKeyPress === "boolean"
            ? { referenceLiveKeyPress: patch.liveKeyPress }
            : {}),
        };
        if (targetApp && patch.scope === "global" && targetApp in deviceSettings.referencePerAppAppearance) {
          const rest = { ...deviceSettings.referencePerAppAppearance };
          delete rest[targetApp];
          handleUpdateDeviceSettings({
            ...dsPatch,
            referencePerAppAppearance: rest,
          });
        } else if (Object.keys(dsPatch).length > 0) {
          handleUpdateDeviceSettings(dsPatch);
        }
        if (typeof patch.globalOpacity === "number") {
          const clamped = Math.min(100, Math.max(25, Math.round(patch.globalOpacity)));
          setReferenceOpacity(clamped);
          try {
            localStorage.setItem("mamekeynote.reference.opacity.v1", String(clamped));
          } catch {
            // ignore storage quota
          }
          void referenceController?.setOpacity(clamped);
        }
        if (typeof patch.windowScale === "number") {
          const clampedScale = clampReferenceWindowScale(patch.windowScale);
          setReferenceWindowScale(clampedScale);
          try {
            localStorage.setItem("mamekeynote.reference.scale.v1", String(clampedScale));
          } catch {
            // ignore storage quota
          }
        }
      }
      if (patch.themeVariant) {
        handleChangeVariant(patch.themeVariant);
      }
      if (patch.colorScheme) {
        handleChangeScheme(patch.colorScheme);
      }
    },
    onPopoverSelectCandidate: (exeName, candidate) => {
      const normExe = normalizeProcessExeName(exeName);
      if (!normExe) return;
      const targetId =
        candidate.source === "local"
          ? candidate.fileName ?? ""
          : candidate.storeEntryId ?? "";
      if (!targetId) return;

      handleUpdateDeviceSettings({
        referenceProcessPreferences: {
          ...deviceSettings.referenceProcessPreferences,
          [normExe]: {
            source: candidate.source,
            targetId,
            name: candidate.name,
          },
        },
      });

      setReferenceUnmatchedExe(null);
      setReferenceUnmatchedStatus(null);
      setReferenceAmbiguousCandidates([]);
      setReferenceLastMatchReason(
        candidate.source === "store"
          ? `${candidate.name} · 商店（已记住）`
          : `${candidate.name} · 本地（已记住）`,
      );

      if (candidate.source === "local" && candidate.fileName) {
        setReferenceStoreKeymap(null);
        setReferenceStoreEntryId(null);
        if (candidate.fileName !== currentAppFile) {
          void handleSelectApp(candidate.fileName);
        }
        return;
      }
      if (candidate.source === "store" && candidate.storeEntryId) {
        const entryId = candidate.storeEntryId;
        setReferenceStoreEntryId(entryId);
        const cachedStoreKm = referenceStoreKeymapCacheRef.current.get(entryId);
        if (cachedStoreKm) {
          setReferenceStoreKeymap(cachedStoreKm);
          return;
        }
        const entry = referenceStoreEntries.find((e) => e.id === entryId);
        if (entry) {
          void effectiveStoreClient
            .fetchKeymap(entry)
            .then((res) => {
              const storeKm = res.document.keymap;
              referenceStoreKeymapCacheRef.current.set(entryId, storeKm);
              setReferenceStoreKeymap(storeKm);
            })
            .catch(() => {});
        }
      }
    },
    onPopoverClose: () => {},
  };

  useEffect(() => {
    if (!referenceController) return;
    return referenceController.subscribeEvents({
      onForegroundProcess: (exeName) =>
        referenceHandlersRef.current.onForegroundProcess(exeName),
      onFocusSearch: () => referenceHandlersRef.current.onFocusSearch(),
      onExitRequested: () => referenceHandlersRef.current.onExitRequested(),
      onToggleRequested: () => referenceHandlersRef.current.onToggleRequested(),
      onPassthroughDisabled: () =>
        referenceHandlersRef.current.onPassthroughDisabled(),
      onLiveMods: (mods) => referenceHandlersRef.current.onLiveMods(mods),
      onLiveKeyHit: (code, mods) =>
        referenceHandlersRef.current.onLiveKeyHit(code, mods),
      onLiveKeys: (codes) => referenceHandlersRef.current.onLiveKeys(codes),
      onLiveLayer: (layer) => referenceHandlersRef.current.onLiveLayer(layer),
      onPopoverSave: (layer, code, payload) =>
        referenceHandlersRef.current.onPopoverSave(layer, code, payload),
      onPopoverDelete: (layer, code) =>
        referenceHandlersRef.current.onPopoverDelete(layer, code),
      onPopoverCategoryColor: (category, hexColor) =>
        referenceHandlersRef.current.onPopoverCategoryColor(category, hexColor),
      onPopoverCategoryLabel: (category, targetLocale, label) =>
        referenceHandlersRef.current.onPopoverCategoryLabel(
          category,
          targetLocale,
          label,
        ),
      onPopoverAppearance: (patch) =>
        referenceHandlersRef.current.onPopoverAppearance(patch),
      onPopoverSelectCandidate: (exeName, candidate) =>
        referenceHandlersRef.current.onPopoverSelectCandidate(exeName, candidate),
      onPopoverClose: () => referenceHandlersRef.current.onPopoverClose(),
    });
  }, [referenceController]);

  // 查阅模式下强制开启实体追踪：同步当前键位表的白名单键码到 Rust 监听层
  useEffect(() => {
    if (windowMode !== "reference") {
      setReferenceLiveHitCode(null);
      setReferenceLiveMods([]);
      setReferenceLivePressedCodes([]);
      setReferenceLiveLayer(null);
      return;
    }
    const activeRefKeymap = referenceStoreKeymap ?? keymap;
    const codes = activeRefKeymap
      ? Array.from(new Set(activeRefKeymap.bindings.map((b) => b.code)))
      : [];
    void referenceController?.updateTrackingWhitelist?.(codes);
  }, [keymap, referenceController, referenceStoreKeymap, windowMode]);

  useEffect(() => {
    const enabled =
      windowMode === "reference" && Boolean(deviceSettings.referenceLiveKeyPress);
    if (!enabled) {
      setReferenceLivePressedCodes([]);
    }
    void referenceController?.setLiveKeyPress?.(enabled);
  }, [deviceSettings.referenceLiveKeyPress, referenceController, windowMode]);

  useEffect(() => {
    return () => {
      if (referenceLiveHitTimerRef.current) {
        clearTimeout(referenceLiveHitTimerRef.current);
      }
    };
  }, []);

  if (windowMode === "reference") {
    return (
      <LocaleContext.Provider value={resolvedLocale}>
        <div
          className="mkn-root flex h-screen w-screen max-w-full flex-col overflow-hidden"
          data-theme={resolvedThemeVariant}
          style={{ backgroundColor: "transparent" }}
        >
          <ReferenceModeView
            keymap={referenceStoreKeymap ?? keymap}
            isStorePreview={Boolean(referenceStoreKeymap)}
            appIconDataUrl={referenceAppIconDataUrl}
            storeEntryId={referenceStoreEntryId}
            storeHomepage={
              referenceStoreEntryId
                ? (referenceStoreEntries.find((e) => e.id === referenceStoreEntryId)
                    ?.homepage ?? null)
                : null
            }
            allowOnlineIconFallback={Boolean(referenceController)}
            onImportStorePreview={
              referenceStoreKeymap
                ? async () => {
                    // 查阅模式一键原地新建本地键位表（白名单只建不覆写，不跳回编辑界面）
                    const fileName = resolveUniqueFileName(
                      referenceStoreKeymap.app,
                      apps,
                    );
                    const targetKm: Keymap = {
                      ...referenceStoreKeymap,
                      layout: layout.id,
                    };
                    const serialized = `${JSON.stringify(targetKm, null, 2)}\n`;
                    if (referenceController?.importNewKeymap) {
                      await referenceController.importNewKeymap(
                        fileName,
                        serialized,
                      );
                    } else {
                      await storage.save(fileName, targetKm);
                    }

                    globalSearchIndexRef.current?.upsertApp(fileName, targetKm);
                    recordActivityEvent({
                      kind: "store_import",
                      title: `导入商店键位：${targetKm.app}`,
                      titleEn: `Imported store keymap: ${targetKm.app}`,
                      detail: `共 ${targetKm.bindings.length} 条快捷键`,
                      detailEn: `${targetKm.bindings.length} shortcuts total`,
                      appFile: fileName,
                      appName: targetKm.app,
                    });
                    const storeEntry = referenceStoreEntryId
                      ? referenceStoreEntries.find(
                          (e) => e.id === referenceStoreEntryId,
                        )
                      : undefined;
                    if (storeEntry) {
                      updateActivityStats((prev) =>
                        recordStoreImportInStats(prev, {
                          appFile: fileName,
                          appName: targetKm.app,
                          storeId: storeEntry.id,
                          appId: storeEntry.appId,
                          appVersion: storeEntry.appVersion,
                          revision: storeEntry.revision,
                          updatedAt: storeEntry.updatedAt,
                          importedAt: new Date().toISOString(),
                          bindingCount: targetKm.bindings.length,
                        }),
                      );
                    }

                    setApps((prev) => {
                      if (prev.includes(fileName)) return prev;
                      return [...prev, fileName].sort((a, b) =>
                        a.localeCompare(b, "zh-Hans-CN"),
                      );
                    });
                    setCurrentAppFile(fileName);
                    setKeymap(targetKm);
                    setReferenceStoreKeymap(null);
                    setReferenceStoreEntryId(null);

                    if (referenceLastFgExe) {
                      handleUpdateDeviceSettings({
                        referenceProcessPreferences: {
                          ...deviceSettings.referenceProcessPreferences,
                          [referenceLastFgExe]: {
                            source: "local",
                            targetId: fileName,
                            name: targetKm.app,
                          },
                        },
                      });
                      setReferenceLastMatchReason(`${targetKm.app} · 本地`);
                    }
                  }
                : undefined
            }
            readOnlyEditing={isViewingSelfApp}
            existingCategories={existingCategories}
            onChangeCategoryColor={(category, hexColor) => {
              if (!keymap || !currentAppFile || isViewingSelfApp) return;
              const nextKm = setCategoryColor(keymap, category, hexColor);
              setKeymap(nextKm);
              globalSearchIndexRef.current?.upsertApp(currentAppFile, nextKm);
              const serialized = `${JSON.stringify(nextKm, null, 2)}\n`;
              if (referenceController?.saveKeymapEdit) {
                void referenceController.saveKeymapEdit(currentAppFile, serialized);
              } else {
                void storage.save(currentAppFile, nextKm);
              }
            }}
            onChangeCategoryLabel={(category, targetLocale, label) => {
              if (!keymap || !currentAppFile || isViewingSelfApp) return;
              const nextKm = setCategoryLabel(keymap, category, targetLocale, label);
              setKeymap(nextKm);
              globalSearchIndexRef.current?.upsertApp(currentAppFile, nextKm);
              const serialized = `${JSON.stringify(nextKm, null, 2)}\n`;
              if (referenceController?.saveKeymapEdit) {
                void referenceController.saveKeymapEdit(currentAppFile, serialized);
              } else {
                void storage.save(currentAppFile, nextKm);
              }
            }}
            onSaveBinding={handleReferenceSaveBinding}
            onDeleteBinding={handleReferenceDeleteBinding}
            onEditBindingViaPopover={
              referenceController?.openBindingPopover
                ? (req) => referenceController.openBindingPopover?.(req)
                : undefined
            }
            onOpenAppearancePopover={
              referenceController?.openAppearancePopover
                ? (req) => referenceController.openAppearancePopover?.(req)
                : undefined
            }
            layout={layout}
            activeMods={activeMods}
            liveMods={referenceLiveMods}
            livePressedCodes={referenceLivePressedCodes}
            liveLayoutLayer={referenceLiveLayer}
            onChangeMods={(mods) => setActiveMods(normalizeModifiers(mods))}
            themeVariant={resolvedThemeVariant}
            colorScheme={themePrefs.scheme}
            deviceSettings={deviceSettings}
            categorySlots={categorySlotMap}
            locked={referenceLocked || referenceAutoSwitch === false}
            onToggleLock={() => setReferenceLocked((v) => !v)}
            opacity={referenceOpacity}
            windowScale={referenceWindowScale}
            onChangeWindowScale={(nextScale) => {
              const clamped = clampReferenceWindowScale(nextScale);
              setReferenceWindowScale(clamped);
              try {
                localStorage.setItem(
                  "mamekeynote.reference.scale.v1",
                  String(clamped),
                );
              } catch {
                // ignore storage quota
              }
            }}
            idleCollapse={referenceIdleCollapse}
            edgeDock={deviceSettings.referenceEdgeDock}
            edgeDockStyle={deviceSettings.referenceEdgeDockStyle}
            onChangeOpacity={(next) => {
              const clamped = Math.min(100, Math.max(25, Math.round(next)));
              setReferenceOpacity(clamped);
              try {
                localStorage.setItem(
                  "mamekeynote.reference.opacity.v1",
                  String(clamped),
                );
              } catch {
                // ignore storage quota
              }
              void referenceController?.setOpacity(clamped);
            }}
            onCycleOpacity={() => {
              const steps = [94, 82, 70, 100];
              const idx = steps.indexOf(referenceOpacity);
              const next = steps[(idx + 1) % steps.length] ?? 94;
              setReferenceOpacity(next);
              try {
                localStorage.setItem(
                  "mamekeynote.reference.opacity.v1",
                  String(next),
                );
              } catch {
                // ignore storage quota
              }
              void referenceController?.setOpacity(next);
            }}
            clickThrough={referenceClickThrough}
            hotkeyLabel={referenceHotkey}
            liveHitCode={referenceLiveHitCode}
            onRequestResizeWindow={(w, h, anchorEdge) => {
              void referenceController?.resizeWindow?.(w, h, anchorEdge);
            }}
            onQueryEdgeDockSide={
              referenceController?.getEdgeDockSide
                ? () => referenceController.getEdgeDockSide!()
                : undefined
            }
            onRequestSetShadow={(enabled) => {
              void referenceController?.setShadow?.(enabled);
            }}
            onRequestSetWindowEffect={(effect, options) => {
              void referenceController?.setWindowEffect?.(effect, options);
            }}
            onToggleClickThrough={() => {
              const next = !referenceClickThrough;
              setReferenceClickThrough(next);
              void referenceController?.setClickThrough(next);
            }}
            autoSwitch={referenceAutoSwitch}
            onEnableAutoSwitch={() => handleChangeReferenceAutoSwitch(true)}
            onDisableAutoSwitch={() => handleChangeReferenceAutoSwitch(false)}
            unmatchedExe={referenceUnmatchedExe}
            unmatchedStatus={referenceUnmatchedStatus}
            ambiguousCandidates={referenceAmbiguousCandidates}
            onOpenCandidatesPopover={
              referenceController?.openCandidatesPopover
                ? (req) => {
                    const indexedByFile = new Map(
                      (globalSearchIndexRef.current?.apps ?? []).map((entry) => [
                        entry.fileName,
                        entry.keymap,
                      ]),
                    );
                    const localItems: AmbiguousCandidateItem[] = apps.map(
                      (fileName) => {
                        const km =
                          fileName === currentAppFile && keymap
                            ? keymap
                            : indexedByFile.get(fileName);
                        return {
                          id: `local:${fileName}`,
                          name: km?.app ?? fileName.replace(/\.json$/i, ""),
                          source: "local",
                          fileName,
                          shortcutCount: km?.bindings.length,
                        };
                      },
                    );
                    const storeItems: AmbiguousCandidateItem[] =
                      referenceStoreEntries.map((entry) => ({
                        id: `store:${entry.id}`,
                        name: entry.app || entry.name,
                        nameEn: entry.nameEn,
                        aliases: entry.aliases,
                        source: "store",
                        storeEntryId: entry.id,
                        shortcutCount: entry.entryCount,
                      }));
                    const isStoreActive = Boolean(
                      referenceStoreKeymap && referenceStoreEntryId,
                    );
                    const currentMatchedId = isStoreActive
                      ? `store:${referenceStoreEntryId}`
                      : currentAppFile
                        ? `local:${currentAppFile}`
                        : undefined;
                    const currentMatchedName = (
                      referenceStoreKeymap ?? keymap
                    )?.app;
                    const currentMatchedSource: "local" | "store" | undefined =
                      isStoreActive
                        ? "store"
                        : currentAppFile
                          ? "local"
                          : undefined;
                    referenceController.openCandidatesPopover?.({
                      ...req,
                      currentMatchedId,
                      currentMatchedName,
                      currentMatchedSource,
                      allOptions: [...localItems, ...storeItems],
                    });
                  }
                : undefined
            }
            onSelectAmbiguousCandidate={(exeName, candidate) =>
              referenceHandlersRef.current.onPopoverSelectCandidate(
                exeName,
                candidate,
              )
            }
            lastForegroundExe={referenceLastFgExe}
            lastMatchReason={referenceLastMatchReason}
            focusSearchSignal={referenceFocusSearchSignal}
            onRequestFocus={handleReferenceRequestFocus}
            onReleaseFocus={handleReferenceReleaseFocus}
            onExitReferenceMode={() => void handleExitReferenceMode()}
          />
        </div>
      </LocaleContext.Provider>
    );
  }

  return (
    <LocaleContext.Provider value={resolvedLocale}>
    <div
      className={`mkn-root flex h-screen min-h-[600px] flex-col overflow-hidden${onSetEditorWindowShadow ? " qp-editor-window" : ""}`}
      data-theme={resolvedThemeVariant}
      data-editor-shadow={
        onSetEditorWindowShadow
          ? deviceSettings.editorWindowShadow
            ? "on"
            : "off"
          : undefined
      }
      onPointerOver={hoverIcons}
    >
      {titleBar}

      {deviceSettings.navPosition === "top" ? (
        <nav
          className="qp-top-nav"
          aria-label={t("主导航", "Main navigation")}
        >
          <div className="flex min-w-0 items-center gap-1 overflow-x-auto">
            {(
              [
                ["workbench", t("工作台", "Workbench"), <Keyboard size={16} aria-hidden="true" />, "app.openWorkbench"],
                ["store", t("商店", "Store"), <Store size={16} aria-hidden="true" />, undefined],
                ["history", t("历史", "History"), <History size={16} aria-hidden="true" />, undefined],
                ["settings", t("设置", "Settings"), <Settings size={16} aria-hidden="true" />, "app.openSettings"],
                ["about", t("关于", "About"), <Info size={16} aria-hidden="true" />, undefined],
              ] as const
            ).map(([tabId, tabLabel, tabIcon, actionId]) => (
              <QuietTooltip
                key={tabId}
                label={tabLabel}
                actionId={actionId}
                placement="bottom"
              >
                <button
                  type="button"
                  aria-current={activeTab === tabId ? "page" : undefined}
                  onClick={() => setActiveTab(tabId)}
                  className={`qp-top-nav-btn ${
                    activeTab === tabId ? "qp-top-nav-btn-active" : ""
                  }`}
                >
                  {tabIcon}
                  <span>{tabLabel}</span>
                </button>
              </QuietTooltip>
            ))}
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <QuietTooltip
              label={t("打开全局搜索", "Open global search")}
              actionId="app.globalSearch"
              placement="bottom"
            >
              <button
                type="button"
                aria-label={t("打开全局搜索", "Open global search")}
                onClick={openGlobalSearch}
                className="qp-top-nav-btn"
              >
                <Search size={15} aria-hidden="true" />
                <span>{t("搜索", "Search")}</span>
              </button>
            </QuietTooltip>

            <QuietTooltip
              label={
                resolvedThemeVariant === "light"
                  ? t("切换到深色模式", "Switch to dark mode")
                  : t("切换到浅色模式", "Switch to light mode")
              }
              actionId="app.toggleTheme"
              placement="bottom"
            >
              <button
                type="button"
                aria-label={t("切换浅色或深色外观", "Toggle light or dark appearance")}
                onClick={() =>
                  handleChangeVariant(
                    resolvedThemeVariant === "light" ? "dark" : "light",
                  )
                }
                className="qp-top-nav-btn"
              >
                {resolvedThemeVariant === "light" ? (
                  <Moon size={15} aria-hidden="true" />
                ) : (
                  <Sun size={15} aria-hidden="true" />
                )}
                <span>
                  {resolvedThemeVariant === "light"
                    ? t("深色", "Dark")
                    : t("浅色", "Light")}
                </span>
              </button>
            </QuietTooltip>
          </div>
        </nav>
      ) : null}

      <div className="flex min-h-0 flex-1 overflow-hidden">
        {deviceSettings.navPosition !== "top" ? (() => {
          const effectiveNavExpanded = railLockedCompact
            ? false
            : manualNavOverride !== null
              ? manualNavOverride
              : narrowAutoCollapsed
                ? false
                : deviceSettings.navExpanded;
          const navToggleLabel = railLockedCompact
            ? t(
                "空间不足，请尝试拉大窗口",
                "Not enough space — try widening the window",
              )
            : effectiveNavExpanded
              ? t("收起侧边导航栏", "Collapse navigation rail")
              : t("展开侧边导航栏", "Expand navigation rail");
          return (
          <nav
            ref={navRailRef}
            className="qp-nav-rail"
            data-expanded={effectiveNavExpanded ? "true" : "false"}
            aria-label={t("主导航", "Main navigation")}
          >
            <div className="flex w-full items-center justify-between px-1 pb-1">
              <QuietTooltip
                label={navToggleLabel}
                placement="right"
              >
                <button
                  type="button"
                  aria-label={navToggleLabel}
                  aria-expanded={effectiveNavExpanded}
                  onClick={() => {
                    if (railLockedCompact) {
                      pendingNavExpandRef.current = true;
                      setCopyNotice({
                        tone: "warning",
                        message: t(
                          "空间不足，请尝试拉大窗口",
                          "Not enough space — try widening the window",
                        ),
                      });
                      return;
                    }
                    pendingNavExpandRef.current = false;
                    const next = !effectiveNavExpanded;
                    setManualNavOverride(narrowAutoCollapsed ? next : null);
                    handleUpdateDeviceSettings({ navExpanded: next });
                  }}
                  className="qp-nav-toggle-btn"
                >
                  <PanelLeft size={16} aria-hidden="true" />
                </button>
              </QuietTooltip>
            </div>

            <QuietTooltip
              label={t("打开全局搜索", "Open global search")}
              actionId="app.globalSearch"
              placement="right"
            >
              <button
                type="button"
                aria-label={t("打开全局搜索", "Open global search")}
                onClick={openGlobalSearch}
                className="qp-nav-btn"
              >
                <Search size={17} aria-hidden="true" />
                <span>{t("搜索", "Search")}</span>
              </button>
            </QuietTooltip>

            <QuietTooltip
              label={t("键盘工作台", "Keyboard workbench")}
              actionId="app.openWorkbench"
              placement="right"
            >
              <button
                type="button"
                aria-current={activeTab === "workbench" ? "page" : undefined}
                onClick={() => setActiveTab("workbench")}
                className={`qp-nav-btn ${
                  activeTab === "workbench" ? "qp-nav-btn-active" : ""
                }`}
              >
                <Keyboard size={17} aria-hidden="true" />
                <span>{t("工作台", "Workbench")}</span>
              </button>
            </QuietTooltip>

            <QuietTooltip
              label={t("快捷键商店", "Shortcut Store")}
              placement="right"
            >
              <button
                type="button"
                aria-current={activeTab === "store" ? "page" : undefined}
                onClick={() => setActiveTab("store")}
                className={`qp-nav-btn ${
                  activeTab === "store" ? "qp-nav-btn-active" : ""
                }`}
              >
                <Store size={17} aria-hidden="true" />
                <span>{t("商店", "Store")}</span>
              </button>
            </QuietTooltip>

            <QuietTooltip
              label={t("活动历史", "Activity History")}
              placement="right"
            >
              <button
                type="button"
                aria-current={activeTab === "history" ? "page" : undefined}
                onClick={() => setActiveTab("history")}
                className={`qp-nav-btn ${
                  activeTab === "history" ? "qp-nav-btn-active" : ""
                }`}
              >
                <History size={17} aria-hidden="true" />
                <span>{t("历史", "History")}</span>
              </button>
            </QuietTooltip>

            <QuietTooltip
              label={t("设置与主题", "Settings & Theme")}
              actionId="app.openSettings"
              placement="right"
            >
              <button
                type="button"
                aria-current={activeTab === "settings" ? "page" : undefined}
                onClick={() => setActiveTab("settings")}
                className={`qp-nav-btn ${
                  activeTab === "settings" ? "qp-nav-btn-active" : ""
                }`}
              >
                <Settings size={17} aria-hidden="true" />
                <span>{t("设置", "Settings")}</span>
              </button>
            </QuietTooltip>

            <QuietTooltip label={t("关于与更新", "About & Updates")} placement="right">
              <button
                type="button"
                aria-current={activeTab === "about" ? "page" : undefined}
                onClick={() => setActiveTab("about")}
                className={`qp-nav-btn ${
                  activeTab === "about" ? "qp-nav-btn-active" : ""
                }`}
              >
                <Info size={17} aria-hidden="true" />
                <span>{t("关于", "About")}</span>
              </button>
            </QuietTooltip>

            <div className="mt-auto w-full">
              <QuietTooltip
                label={
                  resolvedThemeVariant === "light"
                    ? t("切换到深色模式", "Switch to dark mode")
                    : t("切换到浅色模式", "Switch to light mode")
                }
                actionId="app.toggleTheme"
                placement="right"
              >
                <button
                  type="button"
                  aria-label={t("切换浅色或深色外观", "Toggle light or dark appearance")}
                  onClick={() =>
                    handleChangeVariant(
                      resolvedThemeVariant === "light" ? "dark" : "light",
                    )
                  }
                  className="qp-nav-btn"
                >
                  {resolvedThemeVariant === "light" ? (
                    <Moon size={16} aria-hidden="true" />
                  ) : (
                    <Sun size={16} aria-hidden="true" />
                  )}
                  <span>
                    {resolvedThemeVariant === "light"
                      ? t("深色", "Dark")
                      : t("浅色", "Light")}
                  </span>
                </button>
              </QuietTooltip>
            </div>
          </nav>
          );
        })() : null}

        {activeTab === "workbench" ? (
          <>
            {/* Center Adaptive Workbench Column */}
            <main className="flex min-h-0 min-w-0 flex-1 flex-col gap-3 overflow-hidden px-5 py-3.5">
              <TopBar
                apps={topBarApps}
                currentAppFile={currentAppFile}
                searchQuery={searchQuery}
                searchMatches={searchMatches}
                searchScopes={deviceSettings.searchScopes}
                onToggleSearchScope={(scope) =>
                  handleUpdateDeviceSettings({
                    searchScopes: {
                      ...deviceSettings.searchScopes,
                      [scope]: !deviceSettings.searchScopes[scope],
                    },
                  })
                }
                searchDisabled={isInteractionDisabled}
                searchInputRef={searchInputRef}
                newAppButtonRef={newAppButtonRef}
                highlightNewApp={builtinEditHintOpen}
                newAppHintText={
                  builtinEditHintOpen
                    ? t(
                        "「MameKeyNote」为内置只读软件，如需记录或编辑快捷键，请先点击「新建软件」",
                        "MameKeyNote is a built-in read-only app. Click \"New App\" first to record or edit shortcuts.",
                      )
                    : null
                }
                onDismissNewAppHint={() => setBuiltinEditHintOpen(false)}
                isCreating={isCreatingApp}
                canRenameApp={typeof storage.rename === "function"}
                canDuplicateApp={true}
                canDeleteApp={typeof storage.remove === "function"}
                canCopyCodeBlock={Boolean(keymap)}
                canUndo={isHistoryBound && canUndoKeymap(historySlot.state)}
                canRedo={isHistoryBound && canRedoKeymap(historySlot.state)}
                onUndo={handleUndo}
                onRedo={handleRedo}
                onToggleCreating={setIsCreatingApp}
                onSelectApp={(name) => void handleSelectApp(name)}
                onCreateApp={handleCreateApp}
                onRenameApp={handleRenameApp}
                onDuplicateApp={handleDuplicateApp}
                onDeleteApp={handleDeleteApp}
                onCopyCodeBlock={handleCopyCodeBlock}
                onOpenHistorySnapshots={
                  typeof storage.listSnapshots === "function" &&
                  currentAppFile &&
                  !isViewingSelfApp
                    ? () => void handleOpenHistorySnapshots()
                    : undefined
                }
                currentMatchProcesses={
                  !isViewingSelfApp ? keymap?.matchProcesses : undefined
                }
                onUpdateMatchProcesses={
                  currentAppFile && keymap && !isViewingSelfApp
                    ? (rawList) => {
                        const normalized = Array.from(
                          new Set(
                            rawList
                              .map((p) => normalizeProcessExeName(p))
                              .filter(Boolean),
                          ),
                        );
                        const nextKeymap: Keymap = {
                          ...keymap,
                          matchProcesses:
                            normalized.length > 0 ? normalized : undefined,
                        };
                        commitKeymapMutation(nextKeymap);
                      }
                    : undefined
                }
                onExportKeymapJson={
                  exportKeymapToFile && currentAppFile && keymap
                    ? () => void handleExportKeymapJson()
                    : undefined
                }
                onImportKeymapJson={() => importJsonInputRef.current?.click()}
                onOpenExportImage={() => setExportImageOpen(true)}
                onQuickCopyImage={() =>
                  handleCopyPng({
                    scale: deviceSettings.exportScale,
                    theme: deviceSettings.exportTheme,
                    scope: "all-bound",
                    includeList: true,
                    compactMode: deviceSettings.compactMode,
                  })
                }
                inspectorOpen={inspectorOpen}
                onToggleInspector={handleToggleInspector}
                onSearchQueryChange={setSearchQuery}
                onSelectSearchMatch={handleSelectSearchMatch}
              />
              <input ref={importJsonInputRef} type="file" accept=".json,.mamekey,application/json" className="hidden" data-testid="import-keymap-json-input" aria-hidden="true" tabIndex={-1} onChange={(e) => void handleImportKeymapJsonFile(e)} />

              {loadError ? (
                <div role="alert" className="qp-alert qp-alert-danger">
                  <span className="min-w-0 flex-1">{loadError}</span>
                  {currentAppFile ? (
                    <QuietButton
                      size="sm"
                      variant="secondary"
                      onClick={() => void loadAppFile(currentAppFile)}
                    >
                      {t("重新读取", "Reload")}
                    </QuietButton>
                  ) : null}
                </div>
              ) : null}

              {conflictMessage ? (
                <div role="alert" className="qp-alert qp-alert-warning">
                  <span className="min-w-0 flex-1">{conflictMessage}</span>
                  <div className="flex shrink-0 items-center gap-2">
                    <QuietButton
                      size="sm"
                      variant="secondary"
                      onClick={() => void handleResolveConflictReload()}
                    >
                      {t("重新载入", "Reload")}
                    </QuietButton>
                    <QuietButton
                      size="sm"
                      variant="danger"
                      title={t("用当前内存内容覆盖磁盘上的外部修改（建议先重新载入）", "Overwrite external disk changes with in-memory edits (Reload recommended)")}
                      onClick={() => void handleResolveConflictOverwrite()}
                    >
                      {t("覆盖保存", "Overwrite")}
                    </QuietButton>
                  </div>
                </div>
              ) : null}

              {pendingLayoutSwitch ? (
                <div role="alert" data-testid="layout-switch-mismatch-banner" className="qp-alert qp-alert-warning">
                  <span className="min-w-0 flex-1">
                    {t(
                      `切换到「${pendingLayoutSwitch.layoutName}」后，有 ${pendingLayoutSwitch.mismatchCount} 条快捷键在当前配列下无法直接按下（可随时切回或稍后清理）。`,
                      `Switching to "${pendingLayoutSwitch.layoutName}" leaves ${pendingLayoutSwitch.mismatchCount} shortcut(s) unavailable on that layout (you can switch back or clean them up later).`,
                    )}
                  </span>
                  <div className="flex shrink-0 items-center gap-2">
                    <QuietButton size="sm" variant="secondary" onClick={() => setPendingLayoutSwitch(null)}>
                      {t("取消", "Cancel")}
                    </QuietButton>
                    <QuietButton size="sm" variant="primary" onClick={() => applyLayoutSwitch(pendingLayoutSwitch.layoutId)}>
                      {t("继续切换", "Continue Switch")}
                    </QuietButton>
                  </div>
                </div>
              ) : null}

              {saveError ? (
                <div role="alert" className="qp-alert qp-alert-danger">
                  <span className="min-w-0 flex-1">{saveError}</span>
                  <QuietButton
                    size="sm"
                    variant="danger"
                    onClick={() => void handleRetrySave()}
                  >
                    {t("重试保存", "Retry Save")}
                  </QuietButton>
                </div>
              ) : null}

              {resolvedLayout.fallbackWarning ? (
                <div role="alert" className="qp-alert qp-alert-warning">
                  <span className="min-w-0 flex-1">
                    {resolvedLayout.fallbackWarning}
                  </span>
                </div>
              ) : null}

              {legacyPlaceholderCount > 0 &&
              layout.id !== "ansi-87" &&
              !dismissedLegacyNoticeLayouts[layout.id] &&
              !deviceSettings.dismissedLegacyNoticeLayoutIds.includes(layout.id) ? (
                <div
                  role="status"
                  data-testid="legacy-fw-placeholder-notice"
                  className="qp-alert qp-alert-warning"
                >
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span>
                      {t(
                        `此配列含 ${legacyPlaceholderCount} 个旧版占位键，重新导入 VIA 备份（.layout.json）可自动识别组合键。`,
                        `This layout has ${legacyPlaceholderCount} legacy placeholder keys. Re-import your VIA backup (.layout.json) to recognize combo outputs.`,
                      )}
                    </span>
                    <span className="text-[11px] opacity-85">
                      {t(
                        "获取方式：连上键盘后打开 VIA 网页（usevia.app）→ 左侧「SAVE + LOAD」→「Save Current Layout」导出 .layout.json。",
                        "How to get it: connect your keyboard on usevia.app → SAVE + LOAD → Save Current Layout to export .layout.json.",
                      )}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <QuietButton
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        setLegacyDismissMenuOpen(false);
                        const target = customLayouts[layout.id];
                        if (target) {
                          setEditingCustomLayout(target);
                          setKleImportOpen(true);
                        }
                      }}
                    >
                      {t("重新导入 VIA", "Re-import VIA")}
                    </QuietButton>
                    <div ref={legacyDismissMenuRef} className="relative inline-flex">
                      <QuietButton
                        size="sm"
                        variant="ghost"
                        aria-expanded={legacyDismissMenuOpen}
                        aria-haspopup="menu"
                        onClick={() => setLegacyDismissMenuOpen((prev) => !prev)}
                      >
                        {t("忽略", "Dismiss")}
                      </QuietButton>
                      {legacyDismissMenuOpen ? (
                        <QuietMenu
                          ariaLabel={t("忽略提示选项", "Dismiss notice options")}
                          onClose={() => setLegacyDismissMenuOpen(false)}
                          className="qp-menu-popover top-full right-0 mt-1 w-max min-w-[120px]"
                          items={[
                            {
                              key: "temp",
                              label: t("暂时忽略", "Dismiss for now"),
                              onSelect: () => {
                                setDismissedLegacyNoticeLayouts((prev) => ({
                                  ...prev,
                                  [layout.id]: true,
                                }));
                              },
                            },
                            {
                              key: "permanent",
                              label: t("永久忽略", "Ignore permanently"),
                              onSelect: () => {
                                const nextIds = Array.from(
                                  new Set([
                                    ...deviceSettings.dismissedLegacyNoticeLayoutIds,
                                    layout.id,
                                  ]),
                                );
                                handleUpdateDeviceSettings({
                                  dismissedLegacyNoticeLayoutIds: nextIds,
                                });
                              },
                            },
                          ]}
                        />
                      ) : null}
                    </div>
                  </div>
                </div>
              ) : null}

              {(() => {
                const categoryFilterNode =
                  keymap && !practice.active && keymap.bindings.length > 0
                    ? (() => {
                        const counts = new Map<string, number>();
                        for (const b of keymap.bindings) {
                          const cat = b.category.trim();
                          if (!cat) continue;
                          counts.set(cat, (counts.get(cat) ?? 0) + 1);
                        }
                        const keys = Array.from(counts.keys());
                        if (keys.length === 0) return null;
                        const slotMap =
                          categorySlotMap ??
                          allocateCategorySlots(keys, keymap.app);
                        const chips: CategoryFilterChip[] = keys.map((key) => ({
                          key,
                          label: key,
                          count: counts.get(key) ?? 0,
                          slot: slotMap[key] ?? 0,
                        }));
                        return (
                          <CategoryFilterBar
                            appName={keymap.app}
                            categoryLabels={keymap.categoryLabels}
                            categoryColors={keymap.categoryColors}
                            locale={resolvedLocale}
                            themeVariant={resolvedThemeVariant}
                            chips={chips}
                            totalCount={keymap.bindings.length}
                            selectedCategories={selectedCategories}
                            collapsed={deviceSettings.categoryBarCollapsed}
                            disabled={isInteractionDisabled}
                            onToggleCategory={handleToggleCategory}
                            onClearCategories={handleClearCategories}
                            onCollapsedChange={(next) =>
                              handleUpdateDeviceSettings({
                                categoryBarCollapsed: next,
                              })
                            }
                          />
                        );
                      })()
                    : null;

                const dockCategoryInline =
                  deviceSettings.categoryBarCollapsed && categoryDockFits;

                return (
                  <>
                    <div
                      ref={modifierRowRef}
                      className="flex items-start justify-between gap-2"
                      data-testid="workbench-modifier-row"
                    >
                      <div ref={modifierBarWrapRef} className="min-w-0 flex-1">
                        <ModifierBar
                          activeMods={activeMods}
                          allBindings={keymap?.bindings ?? []}
                          customModifiers={
                            keymap ? collectCustomModifiers(keymap) : []
                          }
                          layout={layout}
                          onToggleMod={(mod) => {
                            setExpandAllLayers(false);
                            handleToggleMod(mod);
                          }}
                          onSelectLayer={(mods) => {
                            setExpandAllLayers(false);
                            setActiveMods(normalizeModifiers(mods));
                          }}
                          onClearMods={() => {
                            setExpandAllLayers(false);
                            setActiveMods([]);
                          }}
                          onAddCustomModifier={handleAddCustomModifier}
                          onRemoveCustomModifier={handleRemoveCustomModifier}
                          onDeleteLayer={handleDeleteLayer}
                          searchActive={isSearchActive || isCategoryFilterActive}
                          emphasizeMatchedLayers={isSearchActive}
                          matchedLayerKeys={matchedLayerKeys}
                          disabled={isInteractionDisabled}
                        />
                      </div>
                      {keymap ? (
                        <div className="flex min-h-[32px] shrink-0 items-center gap-2">
                          {dockCategoryInline && categoryFilterNode ? (
                            <div ref={categoryBarHostRef} className="shrink-0">
                              {categoryFilterNode}
                            </div>
                          ) : null}
                          {!practice.active &&
                          collectSortedLayers(keymap).length > 1 ? (
                            <QuietTooltip
                              label={
                                expandAllLayers
                                  ? t(
                                      "收起回单层编辑视图",
                                      "Collapse back to single-layer editor",
                                    )
                                  : t(
                                      "展开并排预览全部修饰层键盘（点击任意按键即可跳转编辑）",
                                      "Expand all modifier layers vertically (click any key to edit)",
                                    )
                              }
                            >
                              <QuietButton
                                size="sm"
                                variant={expandAllLayers ? "primary" : "secondary"}
                                disabled={isInteractionDisabled}
                                aria-pressed={expandAllLayers}
                                data-testid="toggle-expand-all-layers-btn"
                                icon={<Layers size={13} aria-hidden="true" />}
                                onClick={() =>
                                  setExpandAllLayers((prev) => {
                                    const next = !prev;
                                    if (next) {
                                      setRadarActive(false);
                                      setRadarHighlightCode(null);
                                    }
                                    return next;
                                  })
                                }
                              >
                                {expandAllLayers
                                  ? t("收起单层", "Single layer")
                                  : t("展开全部层", "Expand all layers")}
                              </QuietButton>
                            </QuietTooltip>
                          ) : null}
                          <div ref={layoutSelectWrapRef} className="shrink-0">
                            <QuietSelect
                              className="qp-layout-select"
                              ariaLabel={t(
                                "切换键盘配列",
                                "Switch keyboard layout",
                              )}
                              disabled={isInteractionDisabled}
                              value={
                                layoutOptions.some(
                                  (o) => o.value === keymap.layout,
                                )
                                  ? keymap.layout
                                  : "ansi-87"
                              }
                              options={layoutOptions}
                              onChange={handleSwitchLayout}
                              renderOptionActions={(opt, closeMenu) => {
                                const target =
                                  opt.value !== "ansi-87"
                                    ? customLayouts[opt.value]
                                    : undefined;
                                if (!target) return null;
                                return (
                                  <>
                                    <button
                                      type="button"
                                      aria-label={t(
                                        `编辑配列：${opt.label}`,
                                        `Edit layout: ${opt.label}`,
                                      )}
                                      title={t("编辑配列", "Edit layout")}
                                      className="qp-select-action-btn"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        closeMenu();
                                        setEditingCustomLayout(target);
                                        setKleImportOpen(true);
                                      }}
                                    >
                                      <Pencil size={12} aria-hidden="true" />
                                    </button>
                                    <button
                                      type="button"
                                      aria-label={t(
                                        `删除配列：${opt.label}`,
                                        `Delete layout: ${opt.label}`,
                                      )}
                                      title={t("删除配列", "Delete layout")}
                                      className="qp-select-action-btn qp-select-action-btn-danger"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        closeMenu();
                                        setDeletingCustomLayout(target);
                                      }}
                                    >
                                      <Trash2 size={12} aria-hidden="true" />
                                    </button>
                                  </>
                                );
                              }}
                              footerSlot={
                                <QuietButton
                                  size="sm"
                                  variant="ghost"
                                  disabled={isInteractionDisabled}
                                  onClick={() => {
                                    setEditingCustomLayout(null);
                                    setKleImportOpen(true);
                                  }}
                                  className="w-full justify-start"
                                >
                                  {t("导入自定义配列", "Import Custom Layout")}
                                </QuietButton>
                              }
                            />
                          </div>
                        </div>
                      ) : null}
                    </div>
                    {!dockCategoryInline && categoryFilterNode ? (
                      <div ref={categoryBarHostRef}>{categoryFilterNode}</div>
                    ) : null}
                  </>
                );
              })()}

              {keymap ? (
                <>
                  {practice.active ? (
                    <PracticeSessionBar
                      variant="workbench"
                      locale={resolvedLocale}
                      scope={practice.scope}
                      onChangeScope={practice.setScope}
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

                  {expandAllLayers && !practice.active ? (() => {
                    const noExpandedResults =
                      (isSearchActive && effectiveSearchMatches.length === 0) ||
                      (!isSearchActive &&
                        isCategoryFilterActive &&
                        categoryMatches.length === 0);
                    return (
                      <section
                        data-testid="workbench-expanded-layers"
                        className="qp-keyboard-stage flex min-h-0 flex-1 flex-col"
                      >
                        {noExpandedResults ? (
                          <>
                            <div className="qp-keyboard-toolbar shrink-0">
                              {keyboardStageToolbar}
                            </div>
                            <div className="qp-caption flex flex-1 items-center justify-center py-8 text-center">
                              {isSearchActive
                                ? t("未找到匹配的快捷键", "No matching shortcuts")
                                : t("所选分类下暂无快捷键", "No shortcuts in selected categories")}
                            </div>
                          </>
                        ) : (
                          <div className="min-h-0 flex-1 overflow-y-auto pr-0.5">
                            <StackedKeymapView
                              key={`wb-all-${currentAppFile}-${showOverviewList ? "list" : "kbd"}-${deviceSettings.compactMode ? "compact" : "full"}`}
                              keymap={keymap}
                              customLayouts={customLayouts}
                              mode="reference"
                              hideHeader
                              showAllLayoutLayers
                              externalSearchActive={isSearchActive}
                              externalSearchMatches={effectiveSearchMatches}
                              selectedCategories={selectedCategories}
                              firstLayerRightSlot={keyboardStageToolbar}
                              locale={resolvedLocale}
                              defaultCompactMode={deviceSettings.compactMode}
                              sparseLayerCompact={deviceSettings.sparseLayerCompact}
                              sparseLayerThreshold={deviceSettings.sparseLayerThreshold}
                              compactList={deviceSettings.compactList}
                              listColumns={deviceSettings.listColumns}
                              listViewOptions={deviceSettings.listViewOptions}
                              omitModifierPrefix={deviceSettings.omitModifierPrefix}
                              keycapStyle={deviceSettings.keycapStyle}
                              boundKeyStyle={deviceSettings.boundKeyStyle}
                              keycapRadius={deviceSettings.keycapRadius}
                              keyGap={deviceSettings.keyGap}
                              keyLabelFont={deviceSettings.keyLabelFont}
                              keyActionFont={deviceSettings.keyActionFont}
                              listFont={deviceSettings.listFont}
                              keyboardScale={deviceSettings.keyboardScale}
                              keycapGrid={deviceSettings.keycapGrid}
                              listItemStyle={deviceSettings.listItemStyle}
                              showCategoryDot={deviceSettings.showCategoryDot}
                              showCategoryColors
                              showLayerCounts={deviceSettings.showLayerCounts}
                              fourCharMode={deviceSettings.fourCharMode}
                              compactModifierBadge={deviceSettings.compactModifierBadge}
                              hostThemeVariant={resolvedThemeVariant}
                              showSubLabels={deviceSettings.showSubLabels}
                              showTransparentBindings={
                                deviceSettings.showTransparentBindings
                              }
                              showMouseIcons={deviceSettings.showMouseIcons}
                              defaultView={
                                showOverviewList
                                  ? "keyboard-and-list"
                                  : "keyboard-only"
                              }
                              defaultMaxExpandedLayers={99}
                              fitContainerWidth
                              onKeyClick={(ctx) => {
                                setActiveMods(normalizeModifiers(ctx.layer));
                                setSelectedCode(ctx.keyDef.code);
                                setExpandAllLayers(false);
                              }}
                            />
                          </div>
                        )}
                      </section>
                    );
                  })() : (
                    <>
                  <KeyboardView
                    layout={layout}
                    activeMods={activeMods}
                    layerBindings={layerBindings}
                    allBindings={keymap.bindings}
                    selectedCode={practice.active ? null : selectedCode}
                    searchMatches={practice.active ? [] : effectiveSearchMatches}
                    searchActive={isSearchActive}
                    onSelectKey={
                      practice.active
                        ? (code) => practice.submitCombo(activeMods, code)
                        : (code, keyId) => {
                            setUnrecognizedKeySelection(null);
                            setSelectedPhysicalKeyId(keyId ?? null);
                            handleToggleSelectKey(code);
                          }
                    }
                    onSelectProjectedKey={
                      practice.active ? undefined : handleSelectProjectedKey
                    }
                    onKeyContextMenu={handleKeyContextMenu}
                    disabled={isInteractionDisabled}
                    fourCharMode={deviceSettings.fourCharMode}
                    compactModifierBadge={deviceSettings.compactModifierBadge}
                    defaultLocale={keymap.defaultLocale}
                    categoryColors={keymap.categoryColors}
                    categorySlots={categorySlotMap}
                    categoryLabels={keymap.categoryLabels}
                    showCategoryColors
                    showTransparentBindings={
                      deviceSettings.showTransparentBindings
                    }
                    compactMode={
                      deviceSettings.compactMode &&
                      !practice.active &&
                      !radarActive
                    }
                    sparseLayerCompact={deviceSettings.sparseLayerCompact}
                    sparseLayerThreshold={deviceSettings.sparseLayerThreshold}
                    onEnableFullKeyboard={() =>
                      handleUpdateDeviceSettings({ compactMode: false })
                    }
                    showSubLabels={deviceSettings.showSubLabels}
                    themeVariant={resolvedThemeVariant}
                    keycapStyle={deviceSettings.keycapStyle}
                    boundKeyStyle={deviceSettings.boundKeyStyle}
                    keycapRadius={deviceSettings.keycapRadius}
                    keyGap={deviceSettings.keyGap}
                    keyLabelFont={deviceSettings.keyLabelFont}
                    keyActionFont={deviceSettings.keyActionFont}
                    keyboardScale={deviceSettings.keyboardScale}
                    keycapGrid={deviceSettings.keycapGrid}
                    hideBindingActions={practice.active}
                    activeLayoutLayer={activeLayoutLayer}
                    selectedCategories={
                      practice.active ? [] : selectedCategories
                    }
                    radarHighlightCode={radarActive ? radarHighlightCode : null}
                    wrongHighlightCode={
                      practice.active &&
                      practice.wrongKey?.layerKey === getLayerKey(activeMods)
                        ? practice.wrongKey.code
                        : null
                    }
                    hintHighlightCode={
                      practice.active &&
                      practice.hintKey?.layerKey === getLayerKey(activeMods)
                        ? practice.hintKey.code
                        : null
                    }
                    stageToolbar={keyboardStageToolbar}
                  />

                  {showMouseStrip ? (
                    <MouseActionStrip
                      layout={layout}
                      activeMods={activeMods}
                      layerBindings={layerBindings}
                      selectedCode={selectedCode}
                      onSelectKey={handleToggleSelectKey}
                      onKeyContextMenu={handleKeyContextMenu}
                      disabled={isInteractionDisabled}
                      fourCharMode={deviceSettings.fourCharMode}
                      defaultLocale={keymap.defaultLocale}
                      showCategoryColors
                      showMouseIcons={deviceSettings.showMouseIcons}
                      categoryColors={keymap.categoryColors}
                      categorySlots={categorySlotMap}
                      themeVariant={resolvedThemeVariant}
                      selectedCategories={selectedCategories}
                      searchActive={isSearchActive}
                      matchedCodes={currentLayerMatchCodes}
                    />
                  ) : null}

                  {!practice.active && showOverviewList ? (
                    <LayerOverviewPanel
                      layout={layout}
                      activeMods={activeMods}
                      layerBindings={layerBindings}
                      selectedCode={selectedCode}
                      compactList={deviceSettings.compactList}
                      fourCharMode={deviceSettings.fourCharMode}
                      defaultLocale={keymap.defaultLocale}
                      categoryLabels={keymap.categoryLabels}
                      listColumns={deviceSettings.listColumns}
                      listViewOptions={deviceSettings.listViewOptions}
                      onChangeListViewOptions={(listViewOptions) =>
                        handleUpdateDeviceSettings({ listViewOptions })
                      }
                      omitModifierPrefix={deviceSettings.omitModifierPrefix}
                      listItemStyle={deviceSettings.listItemStyle}
                      showCategoryDot={deviceSettings.showCategoryDot}
                      showLayerCounts={deviceSettings.showLayerCounts}
                      showMouseIcons={deviceSettings.showMouseIcons}
                      listFont={deviceSettings.listFont}
                      categoryColors={keymap.categoryColors}
                      categorySlots={categorySlotMap}
                      themeVariant={resolvedThemeVariant}
                      selectedCategories={selectedCategories}
                      searchActive={isSearchActive}
                      matchedCodes={currentLayerMatchCodes}
                      searchMatches={effectiveSearchMatches}
                      categoryMatches={
                        isCategoryFilterActive ? categoryMatches : undefined
                      }
                      onSelectSearchMatch={handleSelectSearchMatch}
                      scrollToCategoryRequest={scrollToCategoryRequest}
                      onSelectKey={handleSelectOverviewKey}
                      onKeyContextMenu={handleKeyContextMenu}
                      onCleanupOrphans={handleCleanupOrphanBindings}
                    />
                  ) : null}
                    </>
                  )}
                </>
              ) : (
                <div
                  className="qp-panel flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center"
                  data-testid={loadError ? undefined : "workbench-empty-state"}
                >
                  {loadError ? (
                    <span className="qp-caption">
                      {t(
                        "当前文件已损坏，请修复文件或切换到其他软件",
                        "This file is corrupted. Fix it or switch to another app.",
                      )}
                    </span>
                  ) : (
                    <>
                      <p className="qp-section-title m-0">
                        {t("还没有软件键位表", "No shortcut profiles yet")}
                      </p>
                      <p className="qp-caption m-0 max-w-md">
                        {t(
                          "商店里有 50+ 常用软件的现成键位，直接导入即可使用；也可以新建空白软件自己记录。",
                          "Import from 50+ ready-made shortcut packs in the Store, or create a blank app to record your own.",
                        )}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center justify-center gap-2.5">
                        <QuietButton
                          variant="primary"
                          size="md"
                          icon={<Store size={15} aria-hidden="true" />}
                          onClick={() => setActiveTab("store")}
                        >
                          {t("从商店导入现成键位", "Import from Store")}
                        </QuietButton>
                        <QuietButton
                          variant="secondary"
                          size="md"
                          icon={<Plus size={15} aria-hidden="true" />}
                          onClick={() => setIsCreatingApp(true)}
                        >
                          {t("自己新建软件", "Create New App")}
                        </QuietButton>
                      </div>
                    </>
                  )}
                </div>
              )}
            </main>

            {/* Collapsible Right Binding Inspector Rail (300px, 256px on narrow windows) */}
            {inspectorOpen ? (
              <BindingSidebar
                selectedKey={selectedKey}
                selectedCode={selectedCode}
                selectedKeyId={selectedPhysicalKeyId}
                activeLayoutLayer={activeLayoutLayer}
                keyOutputEditorSignal={keyOutputEditorSignal}
                unrecognizedKeySelection={unrecognizedKeySelection}
                layout={layout}
                activeMods={activeMods}
                binding={selectedBinding}
                defaultLocale={keymap?.defaultLocale}
                categoryLabels={keymap?.categoryLabels}
                existingCategories={existingCategories}
                saveStatus={saveStatus}
                disabled={
                  isInteractionDisabled ||
                  Boolean(pendingLegacyLocaleEdit)
                }
                categoryColors={keymap?.categoryColors}
                categorySlots={categorySlotMap}
                themeVariant={resolvedThemeVariant}
                onChangeCategoryColor={handleChangeCategoryColor}
                onChangeBinding={handleChangeBinding}
                onDeleteBinding={handleDeleteBinding}
                onAddManualMapping={handleAddManualMapping}
                onRemoveManualMapping={handleRemoveManualMapping}
                onAssignLayerKeyOutput={handleAssignLayerKeyOutput}
                onCollapseInspector={handleToggleInspector}
                onOpenBuiltinShortcutSettings={
                  isViewingSelfApp
                    ? handleOpenBuiltinShortcutSettings
                    : undefined
                }
                onAttemptEditBuiltinApp={
                  isViewingSelfApp ? handleAttemptEditBuiltinApp : undefined
                }
              />
            ) : null}
          </>
        ) : activeTab === "store" ? (
          <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden p-5">
            <Suspense fallback={null}>
              <LazyStoreView
                storeClient={effectiveStoreClient}
                existingApps={apps}
                loadExistingApp={handleLoadAppForStore}
                onImportKeymap={handleImportFromStore}
                deviceSettings={deviceSettings}
                customLayouts={customLayouts}
                defaultLayoutId={layout.id}
                allowOnlineIconFallback={Boolean(referenceController)}
              />
            </Suspense>
          </div>
        ) : activeTab === "history" ? (
          <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
            <Suspense fallback={null}>
              <LazyHistoryView
                existingApps={apps}
                corruptedApps={loadError && currentAppFile ? [currentAppFile] : []}
                canUseSnapshots={typeof storage.listSnapshots === "function"}
                suggestedSummary={historySuggestedSummary}
                onOpenApp={(fileName) => { setActiveTab("workbench"); void handleSelectApp(fileName); }}
                onStartPractice={() => { setActiveTab("workbench"); if (keymap) practice.start("current"); }}
                onOpenStore={() => setActiveTab("store")}
                onStartSuggested={handleStartSuggestedFromHistory}
                onPracticeMissedKey={handlePracticeMissedKeyFromHistory}
                onRetryPractice={handleRetryPracticeFromHistory}
                onUndoEvent={handleUndoActivityEvent}
                listSnapshots={storage.listSnapshots ? (f) => storage.listSnapshots!(f) : undefined}
                loadSnapshot={storage.loadSnapshot ? (f, id) => storage.loadSnapshot!(f, id) : undefined}
                loadCurrentApp={handleLoadAppForStore}
                getLayoutForKeymap={(km) => resolveKeymapLayout(km.layout, customLayouts, corruptedLayoutErrors).layout}
                onRestoreSnapshotToApp={handleRestoreSnapshotToApp}
                keypressTrackingScope={keypressTracker ? "global" : "window"}
                onToggleKeypressTracking={(enabled) => void handleToggleKeypressTracking(enabled)}
                onClearKeypressStats={handleClearKeypressStats}
              />
            </Suspense>
          </div>
        ) : activeTab === "settings" ? (
          <div className="flex min-w-0 flex-1 flex-col overflow-y-auto p-5">
            <Suspense fallback={null}>
              <LazySettingsView
                themePrefs={themePrefs}
                onChangeVariant={handleChangeVariant}
                onChangeScheme={handleChangeScheme}
                dataDir={dataDir ?? ""}
                isPortable={Boolean(portableStatus?.isPortable)}
                canChooseDataDir={typeof storage.chooseDataDir === "function"}
                canResetDataDir={typeof storage.resetDataDir === "function"}
                canAutoSnapshot={typeof storage.saveSnapshot === "function"}
                onChooseDataDir={() => void handleChooseDataDir()}
                onResetDataDir={() => void handleResetDataDir()}
                deviceSettings={deviceSettings}
                referenceHotkey={referenceHotkey}
                referenceHotkeyError={referenceHotkeyError}
                referenceHotkeyConflict={referenceHotkeyConflict}
                onChangeReferenceHotkey={(combo) =>
                  void handleChangeReferenceHotkey(combo)
                }
                referenceOpacity={referenceOpacity}
                onChangeReferenceOpacity={(nextOpacity) => {
                  const clamped = Math.min(100, Math.max(25, Math.round(nextOpacity)));
                  setReferenceOpacity(clamped);
                  try {
                    localStorage.setItem(
                      "mamekeynote.reference.opacity.v1",
                      String(clamped),
                    );
                  } catch {
                    // ignore storage quota
                  }
                  void referenceController?.setOpacity(clamped);
                }}
                referenceWindowScale={referenceWindowScale}
                onChangeReferenceWindowScale={(nextScale) => {
                  const clamped = clampReferenceWindowScale(nextScale);
                  setReferenceWindowScale(clamped);
                  try {
                    localStorage.setItem(
                      "mamekeynote.reference.scale.v1",
                      String(clamped),
                    );
                  } catch {
                    // ignore storage quota
                  }
                }}
                referenceIdleCollapse={referenceIdleCollapse}
                onChangeReferenceIdleCollapse={(next) => {
                  setReferenceIdleCollapse(next);
                  try {
                    localStorage.setItem(
                      "mamekeynote.reference.idleCollapse.v1",
                      next ? "1" : "0",
                    );
                  } catch {
                    // ignore storage quota
                  }
                }}
                referenceLocked={referenceLocked}
                onChangeReferenceLocked={(next) => setReferenceLocked(next)}
                referenceAutoSwitch={referenceAutoSwitch}
                onChangeReferenceAutoSwitch={(next) =>
                  handleChangeReferenceAutoSwitch(next)
                }
                referenceClickThrough={referenceClickThrough}
                onChangeReferenceClickThrough={(next) => {
                  setReferenceClickThrough(next);
                  void referenceController?.setClickThrough(next);
                }}
                canMinimizeToTray={Boolean(onHideToTray)}
                canConfigureEditorShadow={Boolean(onSetEditorWindowShadow)}
                autostartStatus={autostartStatus}
                autostartBusy={autostartBusy}
                autostartError={autostartError}
                onChangeAutostart={
                  autostartBridge ? handleChangeAutostart : undefined
                }
                onChangeDeviceSettings={handleUpdateDeviceSettings}
                onResetDeviceSettings={handleResetDeviceSettings}
                listSystemFonts={listSystemFonts}
                activeSection={globalSearchSection}
                onSectionChange={setGlobalSearchSection}
                highlightedSettingId={highlightedSettingId}
              />
            </Suspense>
          </div>
        ) : (
          <div className="flex min-w-0 flex-1 flex-col overflow-y-auto p-5">
            <Suspense fallback={null}>
              <LazyAboutView
                onCheckUpdate={onCheckUpdate}
                installer={installer}
                isPortable={Boolean(portableStatus?.isPortable)}
                dataDir={dataDir || null}
                isCustomDataDir={Boolean(
                  dataDir &&
                    !portableStatus?.isPortable &&
                    !/AppData[\\/]Roaming[\\/]MameKeyNote|Application Support[\\/]MameKeyNote|\.config[\\/]mamekeynote/i.test(
                      dataDir,
                    ),
                )}
                deviceSettings={deviceSettings}
                diagnosticsContext={diagnosticsContext}
                onOpenDataDir={onOpenDataDir}
                onOpenOnboarding={() => setOnboardingOpen(true)}
                onOpenExternalUrl={onOpenExternalUrl}
              />
            </Suspense>
          </div>
        )}
      </div>

      {closeDialogOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: "var(--qp-backdrop)" }}
          onClick={() => setCloseDialogOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t("关闭窗口", "Close Window")}
            data-testid="close-behavior-modal"
            className="qp-panel w-full max-w-sm space-y-4 p-5"
            style={{ boxShadow: "var(--qp-shadow-overlay)" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <h2 className="qp-section-title m-0">
                  {t("关闭 MameKeyNote", "Close MameKeyNote")}
                </h2>
                <p className="qp-caption m-0">
                  {t(
                    "请选择关闭主窗口时的操作，后续可随时在「设置 → 界面」中更改。",
                    "Choose what happens when closing the main window. You can change this anytime in Settings.",
                  )}
                </p>
              </div>
              <button
                type="button"
                aria-label={t("取消关闭", "Cancel")}
                onClick={() => setCloseDialogOpen(false)}
                className="qp-btn qp-btn-ghost qp-btn-sm -mt-1 -mr-1 h-7 w-7 shrink-0 p-0"
              >
                <X size={15} aria-hidden="true" />
              </button>
            </div>

            <div className="flex flex-col gap-2">
              <QuietButton
                variant="primary"
                size="md"
                onClick={() => handleConfirmCloseDialog("tray")}
              >
                {t("最小化到系统托盘（推荐）", "Minimize to system tray (Recommended)")}
              </QuietButton>
              <QuietButton
                variant="secondary"
                size="md"
                onClick={() => handleConfirmCloseDialog("exit")}
              >
                {t("直接退出程序", "Exit application")}
              </QuietButton>
            </div>

            <div
              className="flex items-center justify-between gap-3 pt-2"
              style={{ borderTop: "1px solid var(--qp-border-subtle)" }}
            >
              <span className="qp-caption m-0">
                {t("不再询问（记住本次选择）", "Don't ask again (remember my choice)")}
              </span>
              <QuietSwitch
                label={t("不再询问", "Don't ask again")}
                checked={closeDialogDontAsk}
                onChange={setCloseDialogDontAsk}
              />
            </div>
          </div>
        </div>
      ) : null}

      <OnboardingModal
        open={onboardingOpen}
        onClose={() => setOnboardingOpen(false)}
        themePrefs={themePrefs}
        onChangeVariant={handleChangeVariant}
        onChangeScheme={handleChangeScheme}
        deviceSettings={deviceSettings}
        onChangeDeviceSettings={handleUpdateDeviceSettings}
        dataDir={dataDir ?? ""}
        isPortable={Boolean(portableStatus?.isPortable)}
        canChooseDataDir={typeof storage.chooseDataDir === "function"}
        onChooseDataDir={() => void handleChooseDataDir()}
        onOpenStore={() => setActiveTab("store")}
        referenceHotkey={referenceHotkey}
        referenceHotkeyError={referenceHotkeyError}
        onChangeReferenceHotkey={(combo) =>
          void handleChangeReferenceHotkey(combo)
        }
        referenceAutoSwitch={referenceAutoSwitch}
        onChangeReferenceAutoSwitch={handleChangeReferenceAutoSwitch}
      />

      {kleImportOpen ? (
        <Suspense fallback={null}>
          <LazyKleImportModal
          key={editingCustomLayout ? `edit:${editingCustomLayout.id}` : "import:new"}
          busy={kleImportBusy}
          editingLayout={editingCustomLayout}
          onClose={() => {
            setKleImportOpen(false);
            setEditingCustomLayout(null);
          }}
          onSaveLayout={async (importedLayout, applyToCurrent) => {
            const wasEditing = Boolean(editingCustomLayout);
            setKleImportBusy(true);
            try {
              if (saveCustomLayout) {
                await saveCustomLayout(importedLayout);
              }
              setCustomLayouts((prev) => ({
                ...prev,
                [importedLayout.id]: importedLayout,
              }));
              setCorruptedLayoutErrors((prev) => {
                const next = { ...prev };
                delete next[importedLayout.id];
                return next;
              });
              if (!wasEditing && applyToCurrent && keymap && currentAppFile) {
                const nextKeymap: Keymap = {
                  ...keymap,
                  layout: importedLayout.id,
                };
                commitKeymapMutation(nextKeymap);
              }
              setKleImportOpen(false);
              setEditingCustomLayout(null);
              setCopyNotice({
                tone: "ready",
                message: wasEditing
                  ? t(
                      `已更新自定义配列「${importedLayout.name}」`,
                      `Updated custom layout "${importedLayout.name}"`,
                    )
                  : t(
                      `已保存自定义配列「${importedLayout.name}」至 layouts 目录`,
                      `Saved custom layout "${importedLayout.name}" to layouts folder`,
                    ),
              });
            } catch (error) {
              const detail =
                error instanceof Error ? error.message : String(error);
              setCopyNotice({
                tone: "danger",
                message: t(
                  `保存 KLE 配列失败：${detail}`,
                  `Failed to save KLE layout: ${detail}`,
                ),
              });
            } finally {
              setKleImportBusy(false);
            }
          }}
        />
        </Suspense>
      ) : null}

      {deletingCustomLayout ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: "rgba(0, 0, 0, 0.42)" }}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !deletingCustomLayoutBusy) {
              setDeletingCustomLayout(null);
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t("删除自定义配列", "Delete custom layout")}
            className="qp-panel flex w-full max-w-md flex-col gap-3 p-5"
            style={{ boxShadow: "var(--qp-shadow-overlay)" }}
          >
            <h2 className="qp-section-title m-0">
              {t("删除自定义配列", "Delete custom layout")}
            </h2>
            <p className="qp-caption m-0">
              {t(
                `确定删除自定义配列「${deletingCustomLayout.name}」吗？文件将移入回收站；若当前软件正在使用此配列，将自动切回 ANSI 87 键 (TKL)。`,
                `Delete custom layout "${deletingCustomLayout.name}"? The file will be moved to Trash, and the current app will fall back to ANSI 87-Key (TKL) if it uses this layout.`,
              )}
            </p>
            <div className="flex items-center justify-end gap-2 pt-1">
              <QuietButton
                size="sm"
                variant="ghost"
                disabled={deletingCustomLayoutBusy}
                onClick={() => setDeletingCustomLayout(null)}
              >
                {t("取消", "Cancel")}
              </QuietButton>
              <QuietButton
                size="sm"
                variant="danger"
                disabled={deletingCustomLayoutBusy}
                onClick={async () => {
                  const target = deletingCustomLayout;
                  setDeletingCustomLayoutBusy(true);
                  try {
                    if (deleteCustomLayout) {
                      await deleteCustomLayout(target.id);
                    }
                    setCustomLayouts((prev) => {
                      const next = { ...prev };
                      delete next[target.id];
                      return next;
                    });
                    setCorruptedLayoutErrors((prev) => {
                      const next = { ...prev };
                      delete next[target.id];
                      return next;
                    });
                    if (keymap && currentAppFile && keymap.layout === target.id) {
                      commitKeymapMutation({
                        ...keymap,
                        layout: "ansi-87",
                      });
                    }
                    setDeletingCustomLayout(null);
                    setCopyNotice({
                      tone: "ready",
                      message: t(
                        `已删除自定义配列「${target.name}」`,
                        `Deleted custom layout "${target.name}"`,
                      ),
                    });
                  } catch (error) {
                    const detail =
                      error instanceof Error ? error.message : String(error);
                    setCopyNotice({
                      tone: "danger",
                      message: t(
                        `删除自定义配列失败：${detail}`,
                        `Failed to delete custom layout: ${detail}`,
                      ),
                    });
                  } finally {
                    setDeletingCustomLayoutBusy(false);
                  }
                }}
              >
                {t("确认删除", "Delete")}
              </QuietButton>
            </div>
          </div>
        </div>
      ) : null}

      {exportImageOpen && keymap && currentAppFile ? (
        <Suspense fallback={null}>
          <LazyExportImageModal
            appName={keymap.app}
            currentLayerLabel={formatLayerLabel(activeMods)}
            initialScale={deviceSettings.exportScale}
            initialTheme={deviceSettings.exportTheme}
            busy={exportImageBusy}
            onClose={handleCloseExportImageModal}
            onCopyPng={handleCopyPng}
            onExportPng={handleExportPng}
            onExportSvg={handleExportSvg}
            renderPreviewSvg={(params) => renderKeymapSvg({
              keymap, layout, locale: resolvedLocale,
              theme: params.theme === "auto" ? resolvedThemeVariant : params.theme,
              layers: params.scope === "current-only" ? [activeMods] : undefined,
              includeList: params.includeList, compactMode: params.compactMode,
              fourCharMode: deviceSettings.fourCharMode, sparseLayerCompact: deviceSettings.sparseLayerCompact,
              sparseLayerThreshold: deviceSettings.sparseLayerThreshold, keycapStyle: deviceSettings.keycapStyle,
              boundKeyStyle: deviceSettings.boundKeyStyle, keycapRadius: deviceSettings.keycapRadius,
              keyGap: deviceSettings.keyGap, keyboardScale: deviceSettings.keyboardScale,
              keycapGrid: deviceSettings.keycapGrid, showSubLabels: deviceSettings.showSubLabels,
              listViewOptions: deviceSettings.listViewOptions,
            }).svg}
          />
        </Suspense>
      ) : null}

      {globalSearchOpen ? (
        <Suspense fallback={null}>
          <LazyGlobalSearchModal
            open={globalSearchOpen}
            onClose={() => setGlobalSearchOpen(false)}
            index={globalSearchIndexRef.current}
            layoutsById={customLayouts}
            onOpenBinding={(result) => void handleOpenBindingResult(result)}
            onOpenApp={(result) => void handleOpenAppResult(result)}
            onOpenSetting={handleOpenSetting}
            onRunCommand={handleRunCommand}
            onOpenPage={handleOpenPage}
          />
        </Suspense>
      ) : null}

      {pendingLegacyLocaleEdit ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: "var(--qp-backdrop)" }}
          role="dialog"
          aria-modal="true"
          aria-label={t("确认旧文件基础语种", "Confirm legacy file language")}
        >
          <div className="qp-panel flex w-full max-w-md flex-col gap-3 p-5">
            <h2 className="qp-section-title m-0">
              {t("确认原有内容的语言", "Confirm existing content language")}
            </h2>
            <p className="qp-caption m-0 leading-relaxed">
              {t(
                "当前旧文件未标明基础语种。请问原有快捷键名称和说明是中文还是英文？（选定后将记入文件 defaultLocale；若跳过，编辑时保留原基础字段不被覆盖。）",
                "This legacy file has no defaultLocale. Is the existing content in Chinese or English? (Skipping keeps base fields unchanged.)",
              )}
            </p>
            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <QuietButton
                size="sm"
                variant="ghost"
                onClick={() => handleResolveLegacyLocale("skip")}
              >
                {t("跳过（保留原值）", "Skip (keep original)")}
              </QuietButton>
              <QuietButton
                size="sm"
                variant="secondary"
                onClick={() => handleResolveLegacyLocale("en")}
              >
                English
              </QuietButton>
              <QuietButton
                size="sm"
                variant="primary"
                onClick={() => handleResolveLegacyLocale("zh")}
              >
                中文
              </QuietButton>
            </div>
          </div>
        </div>
      ) : null}

      {keyContextMenu && keyContextMenuItems.length > 0 ? (
        <QuietContextMenu
          x={keyContextMenu.x}
          y={keyContextMenu.y}
          items={keyContextMenuItems}
          ariaLabel={t("键位操作菜单", "Key action menu")}
          onClose={() => setKeyContextMenu(null)}
        />
      ) : null}

      {portableStatus?.readOnlyFallback && !portableReadOnlyDismissed ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: "var(--qp-backdrop)" }}
          role="dialog"
          aria-modal="true"
          aria-label={t("便携目录不可写提示", "Portable directory read-only notice")}
        >
          <div className="qp-panel flex w-full max-w-md flex-col gap-3 p-5">
            <h2 className="qp-section-title m-0">
              {t("便携目录无写入权限，已回退系统目录", "Portable Data folder is read-only")}
            </h2>
            <p className="qp-caption m-0 leading-relaxed">
              {t(
                `检测到程序旁存在 Data 目录（${portableStatus.dataRoot ?? ""}），但当前位置不可写入（例如安装在 Program Files）。为避免丢失保存内容，本次已自动回退到系统默认数据目录。`,
                `Found a Data folder next to the app (${portableStatus.dataRoot ?? ""}), but it is not writable (e.g. inside Program Files). Falling back to the default system data directory to keep your saves safe.`,
              )}
            </p>
            <div className="flex justify-end pt-1">
              <QuietButton
                size="sm"
                variant="primary"
                onClick={() => setPortableReadOnlyDismissed(true)}
              >
                {t("我知道了", "Got it")}
              </QuietButton>
            </div>
          </div>
        </div>
      ) : null}

      {portableStatus?.isPortable &&
      portableStatus.canMigrateFromSystem &&
      !portableMigrationDismissedLocal &&
      onMigratePortableData ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: "var(--qp-backdrop)" }}
          role="dialog"
          aria-modal="true"
          data-testid="portable-migration-dialog"
          aria-label={t("便携模式旧数据复制提示", "Copy existing data to portable folder")}
        >
          <div className="qp-panel flex w-full max-w-md flex-col gap-3 p-5">
            <h2 className="qp-section-title m-0">
              {t("已启用便携模式（Data）", "Portable Mode Enabled (Data)")}
            </h2>
            <p className="qp-caption m-0 leading-relaxed">
              {t(
                `检测到本机系统目录已有 ${portableStatus.legacyKeymapCount} 个快捷键档案，是否复制到当前便携目录？仅执行安全复制，原系统目录数据将完整保留作为备份。`,
                `Found ${portableStatus.legacyKeymapCount} existing keymap file(s) in the system folder. Copy them into this portable Data folder? Original files will remain untouched as a backup.`,
              )}
            </p>
            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <QuietButton
                size="sm"
                variant="ghost"
                disabled={portableMigrationBusy}
                onClick={() => {
                  setPortableMigrationDismissedLocal(true);
                  void onDismissPortableMigration?.();
                }}
              >
                {t("从空白开始", "Start Fresh")}
              </QuietButton>
              <QuietButton
                size="sm"
                variant="primary"
                loading={portableMigrationBusy}
                disabled={portableMigrationBusy}
                onClick={async () => {
                  setPortableMigrationBusy(true);
                  try {
                    const res = await onMigratePortableData();
                    setPortableMigrationDismissedLocal(true);
                    await refreshDirectoryAndApps();
                    setCopyNotice({
                      tone: "ready",
                      message: t(
                        `已安全复制 ${res.copiedKeymaps} 个软件档案${res.copiedLayouts > 0 ? `与 ${res.copiedLayouts} 个自定义配列` : ""}到便携目录`,
                        `Copied ${res.copiedKeymaps} keymap(s)${res.copiedLayouts > 0 ? ` and ${res.copiedLayouts} custom layout(s)` : ""} to portable Data folder`,
                      ),
                    });
                  } catch (error) {
                    const detail =
                      error instanceof Error ? error.message : String(error);
                    setCopyNotice({
                      tone: "danger",
                      message: t(
                        `复制旧数据失败：${detail}`,
                        `Failed to copy existing data: ${detail}`,
                      ),
                    });
                  } finally {
                    setPortableMigrationBusy(false);
                  }
                }}
              >
                {t("复制旧数据过来", "Copy Existing Data")}
              </QuietButton>
            </div>
          </div>
        </div>
      ) : null}

      <HistorySnapshotModal
        open={historyModalOpen}
        appName={keymap?.app ?? currentAppFile ?? ""}
        snapshots={historySnapshots}
        loading={historyLoading}
        error={historyError}
        restoringId={historyRestoringId}
        onRestore={handleRestoreSnapshot}
        onClose={() => setHistoryModalOpen(false)}
      />

      {copyNotice ? (
        <div
          className="qp-toast-stack"
          aria-live="polite"
          data-testid="app-toast-stack"
        >
          <div
            role="status"
            className={`qp-toast ${
              copyNotice.tone === "danger"
                ? "qp-toast-danger"
                : copyNotice.tone === "warning"
                  ? "qp-toast-warning"
                  : copyNotice.tone === "ready"
                    ? "qp-toast-ready"
                    : ""
            }`.trim()}
          >
            <span className="qp-toast-dot" aria-hidden="true" />
            <span className="min-w-0 flex-1">{copyNotice.message}</span>
            <div className="flex shrink-0 items-center gap-1.5">
              {copyNotice.actionLabel && copyNotice.onAction ? (
                <QuietButton
                  size="sm"
                  variant="secondary"
                  data-testid="notice-action-btn"
                  onClick={() => {
                    const fn = copyNotice.onAction;
                    setCopyNotice(null);
                    fn?.();
                  }}
                >
                  {copyNotice.actionLabel}
                </QuietButton>
              ) : null}
              <QuietButton
                size="sm"
                variant="ghost"
                onClick={() => setCopyNotice(null)}
              >
                {t("关闭", "Close")}
              </QuietButton>
            </div>
          </div>
        </div>
      ) : null}

    </div>
    </LocaleContext.Provider>
  );
}
