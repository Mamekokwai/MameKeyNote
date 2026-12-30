import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Lock,
  Maximize2,
  MousePointerClick,
  Search,
  Shirt,
  Store,
  Unlock,
  X,
} from "lucide-react";
import {
  clampKeycapRadius,
  clampReferenceWindowScale,
  computeReferenceEffectiveOpacities,
  computeReferenceViewportDeficit,
  computeReferenceWindowSize,
  findBinding,
  findKeyDef,
  getBindingsForLayer,
  MODIFIER_ORDER,
  normalizeModifiers,
  REFERENCE_SCALE_DEFAULT,
  resolveKeyboardUnitPx,
  searchBindings,
  type KeyboardLayout,
  type KeyboardScalePreset,
  type KeyDef,
  type Keymap,
  type Modifier,
  type ResolvedLocale,
  type StandardModifier,
} from "@mamekeynote/core";
import { pickText, useLocale } from "../i18n/index.js";
import { QuietButton, QuietTooltip } from "../shared/index.js";
import type { ColorScheme, ThemeVariant } from "../theme/presets.js";
import {
  buildOnlineIconCandidates,
  resolveBrandTileIcon,
  resolveBuiltinAppIconPath,
} from "../utils/storeAppIcons.js";
import {
  DEFAULT_HEADER_GLASS,
  DEFAULT_KEYCAP_GLASS,
  resolveReferenceAppearanceForApp,
  type DeviceSettings,
  type ReferenceLayerGlass,
} from "../utils/deviceSettings.js";
import {
  KeyBindingPopover,
  type PopoverSavePayload,
  type PopoverSaveResult,
} from "./KeyBindingPopover.js";
import { KeyboardView } from "./KeyboardView.js";

export interface ReferenceBounds {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface ReferenceHotkeyResult {
  readonly ok: boolean;
  readonly conflict: boolean;
  readonly combo: string;
  readonly message: string;
}

export interface AmbiguousCandidateItem {
  readonly id: string;
  readonly name: string;
  readonly nameEn?: string;
  readonly aliases?: readonly string[];
  readonly source: "local" | "store";
  readonly fileName?: string;
  readonly storeEntryId?: string;
  readonly shortcutCount?: number;
}

export interface ReferenceEventHandlers {
  readonly onForegroundProcess?: (
    exeName: string,
    iconDataUrl?: string | null,
  ) => void;
  readonly onFocusSearch?: () => void;
  readonly onExitRequested?: () => void;
  readonly onToggleRequested?: () => void;
  readonly onPassthroughDisabled?: () => void;
  readonly onLiveMods?: (mods: string[]) => void;
  readonly onLiveKeyHit?: (code: string, mods: string[]) => void;
  readonly onLiveKeys?: (codes: string[]) => void;
  /** 固件（QMK Raw HID）上报的当前生效配列层 */
  readonly onLiveLayer?: (layer: number) => void;
  /** 独立子窗回传：保存单条键位编辑（payload 为 PopoverSavePayload） */
  readonly onPopoverSave?: (
    layer: readonly Modifier[],
    code: string,
    payload: PopoverSavePayload,
  ) => void;
  /** 独立子窗回传：删除单条键位 */
  readonly onPopoverDelete?: (layer: readonly Modifier[], code: string) => void;
  /** 独立子窗回传：修改分类色 */
  readonly onPopoverCategoryColor?: (category: string, hexColor: string | null) => void;
  /** 独立子窗回传：修改分类多语言名 */
  readonly onPopoverCategoryLabel?: (
    category: string,
    targetLocale: ResolvedLocale,
    label: string,
  ) => void;
  /** 独立子窗回传：查阅外观与细分透明度变更 */
  readonly onPopoverAppearance?: (patch: {
    readonly scope?: "global" | "app";
    readonly appName?: string;
    readonly headerOpacity?: number;
    readonly containerOpacity?: number;
    readonly keycapOpacity?: number;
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
    readonly themeVariant?: ThemeVariant;
    readonly colorScheme?: ColorScheme;
  }) => void;
  /** 独立子窗回传：用户从多候选列表中选定默认匹配 */
  readonly onPopoverSelectCandidate?: (
    exeName: string,
    candidate: AmbiguousCandidateItem,
  ) => void;
  /** 独立子窗回传：关闭（放弃编辑） */
  readonly onPopoverClose?: () => void;
}

export interface ReferenceModeController {
  enterReferenceMode(options?: {
    readonly bounds?: ReferenceBounds | null;
    readonly opacity?: number;
    readonly autoSwitch?: boolean;
  }): Promise<ReferenceBounds | null>;
  exitReferenceMode(): Promise<ReferenceBounds | null>;
  setOpacity(opacity: number): Promise<void>;
  setShadow?(enabled: boolean): Promise<void>;
  setWindowEffect?(
    effect: "none" | "acrylic",
    options?: {
      readonly darkMode?: boolean;
      readonly frostStrength?: number;
      readonly frostOpacity?: number;
      readonly blurRadius?: number;
      readonly frostStyle?: "acrylic" | "blur";
      readonly frostCorner?: "round" | "small" | "square";
      readonly frostTint?: "auto" | "light" | "dark";
      readonly headerGlass?: {
        readonly enabled: boolean;
        readonly blurRadius: number;
        readonly glassOpacity: number;
      };
      readonly headerRect?: {
        readonly x: number;
        readonly y: number;
        readonly w: number;
        readonly h: number;
        readonly rx: number;
      } | null;
      readonly keycapGlass?: {
        readonly enabled: boolean;
        readonly blurRadius: number;
        readonly glassOpacity: number;
      };
      readonly keycapRects?: readonly {
        readonly x: number;
        readonly y: number;
        readonly w: number;
        readonly h: number;
        readonly rx: number;
      }[];
    },
  ): Promise<void>;
  resizeWindow?(
    width: number,
    height: number,
    anchorEdge?: "left" | "right" | null,
  ): Promise<void>;
  getEdgeDockSide?(): Promise<"left" | "right" | null>;
  updateTrackingWhitelist?(allowedCodes: readonly string[]): Promise<void>;
  setClickThrough(enabled: boolean): Promise<void>;
  setAutoSwitch(enabled: boolean): Promise<void>;
  setLiveKeyPress?(enabled: boolean): Promise<void>;
  requestFocus?(): Promise<void>;
  releaseFocus(): Promise<void>;
  registerHotkey(combo: string): Promise<ReferenceHotkeyResult>;
  /** 查阅模式下白名单新建导入商店键位表（仅新建，不覆盖已有文件） */
  importNewKeymap?(fileName: string, content: string): Promise<void>;
  /** 查阅模式下气泡卡片快速保存单条键位编辑 */
  saveKeymapEdit?(fileName: string, content: string): Promise<void>;
  /** 桌面端：打开独立子窗编辑弹窗（替代窗口内气泡），宿主负责换算屏幕坐标 */
  openBindingPopover?(request: {
    readonly code: string;
    readonly label: string;
    readonly layer: readonly Modifier[];
    readonly keymapJson: string;
    readonly locale: ResolvedLocale;
    readonly themeVariant: "light" | "dark";
    readonly existingCategories: readonly string[];
    readonly categorySlots?: Readonly<Record<string, number>>;
    readonly anchor: {
      readonly x: number;
      readonly y: number;
      readonly width: number;
      readonly height: number;
    };
  }): void;
  /** 桌面端：打开独立查阅外观/透明度/换肤子窗 */
  openAppearancePopover?(request: {
    readonly locale: ResolvedLocale;
    readonly appName: string;
    readonly isPerAppOverride: boolean;
    readonly themeVariant: ThemeVariant;
    readonly colorScheme: ColorScheme;
    readonly globalOpacity: number;
    readonly headerOpacity: number;
    readonly containerOpacity: number;
    readonly keycapOpacity: number;
    readonly unboundKeycapMinOpacity: number;
    readonly boundKeycapMinOpacity: number;
    readonly windowScale: number;
    readonly keyboardScale: KeyboardScalePreset;
    readonly baseActionFontPx: number;
    readonly baseLabelFontPx: number;
    readonly showFrame: boolean;
    readonly windowEffect: "none" | "acrylic";
    readonly frostStrength: number;
    readonly frostOpacity: number;
    readonly blurRadius: number;
    readonly frostStyle: "acrylic" | "blur";
    readonly frostTint: "auto" | "light" | "dark";
    readonly frostCorner: "round" | "small" | "square";
    readonly headerGlass: ReferenceLayerGlass;
    readonly keycapGlass: ReferenceLayerGlass;
    readonly liveKeyPress?: boolean;
    readonly anchor: {
      readonly x: number;
      readonly y: number;
      readonly width: number;
      readonly height: number;
    };
  }): void;
  /** 桌面端：打开独立多候选/全量键位表选择子窗 */
  openCandidatesPopover?(request: {
    readonly locale: ResolvedLocale;
    readonly themeVariant: ThemeVariant;
    readonly colorScheme?: ColorScheme;
    readonly exeName: string;
    readonly initialMode?: "candidates" | "all";
    readonly currentMatchedId?: string;
    readonly currentMatchedName?: string;
    readonly currentMatchedSource?: "local" | "store";
    readonly candidates: readonly AmbiguousCandidateItem[];
    readonly allOptions?: readonly AmbiguousCandidateItem[];
    readonly anchor: {
      readonly x: number;
      readonly y: number;
      readonly width: number;
      readonly height: number;
    };
  }): void;
  subscribeEvents(handlers: ReferenceEventHandlers): () => void;
}

export interface ReferenceModeViewProps {
  readonly keymap: Keymap | null;
  readonly layout: KeyboardLayout;
  readonly activeMods: readonly Modifier[];
  readonly liveMods?: readonly Modifier[];
  /** 按压显示开启时，当前同时按下的物理按键 code 列表 */
  readonly livePressedCodes?: readonly string[];
  /** 固件上报的当前生效配列层（0 为默认层；按住 TT/MO 换层键时由键盘 Raw HID 实时推送） */
  readonly liveLayoutLayer?: number | null;
  readonly onChangeMods: (mods: Modifier[]) => void;
  readonly themeVariant: "light" | "dark";
  readonly colorScheme?: ColorScheme;
  readonly deviceSettings: DeviceSettings;
  readonly categorySlots?: Readonly<Record<string, number>>;
  readonly locked: boolean;
  readonly onToggleLock: () => void;
  readonly opacity: number;
  readonly onCycleOpacity: () => void;
  readonly onChangeOpacity?: (nextOpacity: number) => void;
  /** 仅作用于查阅窗口的整体缩放百分比（70–100，步长 5，默认 100） */
  readonly windowScale?: number;
  readonly onChangeWindowScale?: (nextScale: number) => void;
  /** 闲置折叠胶囊开关（默认关闭） */
  readonly idleCollapse?: boolean;
  /** 拖到屏幕左右边缘时自动收起（默认关闭） */
  readonly edgeDock?: boolean;
  /** 贴边收起样式：细条 / 露出半截胶囊 */
  readonly edgeDockStyle?: "strip" | "half-pill";
  readonly clickThrough: boolean;
  readonly onToggleClickThrough: () => void;
  readonly hotkeyLabel?: string;
  readonly liveHitCode?: string | null;
  readonly onRequestResizeWindow?: (
    width: number,
    height: number,
    anchorEdge?: "left" | "right" | null,
  ) => void;
  readonly onQueryEdgeDockSide?: () => Promise<"left" | "right" | null>;
  readonly onRequestSetShadow?: (enabled: boolean) => void;
  readonly onRequestSetWindowEffect?: (
    effect: "none" | "acrylic",
    options?: {
      readonly darkMode?: boolean;
      readonly frostStrength?: number;
      readonly frostOpacity?: number;
      readonly blurRadius?: number;
      readonly frostStyle?: "acrylic" | "blur";
      readonly frostCorner?: "round" | "small" | "square";
      readonly frostTint?: "auto" | "light" | "dark";
      readonly headerGlass?: {
        readonly enabled: boolean;
        readonly blurRadius: number;
        readonly glassOpacity: number;
      };
      readonly headerRect?: {
        readonly x: number;
        readonly y: number;
        readonly w: number;
        readonly h: number;
        readonly rx: number;
      } | null;
      readonly keycapGlass?: {
        readonly enabled: boolean;
        readonly blurRadius: number;
        readonly glassOpacity: number;
      };
      readonly keycapRects?: readonly {
        readonly x: number;
        readonly y: number;
        readonly w: number;
        readonly h: number;
        readonly rx: number;
      }[];
    },
  ) => void;
  readonly autoSwitch: boolean;
  readonly onEnableAutoSwitch?: () => void;
  readonly onDisableAutoSwitch: () => void;
  readonly unmatchedExe: string | null;
  readonly unmatchedStatus?: "unmatched" | "ambiguous" | null;
  /** 多候选消歧列表（当 unmatchedStatus === "ambiguous" 时可用） */
  readonly ambiguousCandidates?: readonly AmbiguousCandidateItem[];
  /** 桌面端：打开独立多候选选择子窗 */
  readonly onOpenCandidatesPopover?: NonNullable<
    ReferenceModeController["openCandidatesPopover"]
  >;
  /** 非桌面端回退：直接选定多候选条目 */
  readonly onSelectAmbiguousCandidate?: (
    exeName: string,
    candidate: AmbiguousCandidateItem,
  ) => void;
  /** 最近一次识别到的前台进程名与匹配说明（仅用于悬停状态提示，不落盘） */
  readonly lastForegroundExe?: string | null;
  readonly lastMatchReason?: string | null;
  /** 当前展示的键位表是否来自快捷键商店（自动回退只读预览） */
  readonly isStorePreview?: boolean;
  /** 桌面端提取的当前前台进程原生图标 data URL（内存缓存，优先展示） */
  readonly appIconDataUrl?: string | null;
  /** 可选：商店条目 ID / 官网地址，用于离线矢量与在线 Favicon 回退 */
  readonly storeEntryId?: string | null;
  readonly storeHomepage?: string | null;
  /** 是否允许在线多源图标回退（仅桌面端/Web 开启，Obsidian 保持零外链） */
  readonly allowOnlineIconFallback?: boolean;
  /** 点击商店图标一键下载到本地（默认新建软件） */
  readonly onImportStorePreview?: () => Promise<void>;
  /** 查阅模式下点击按键弹出气泡卡片快速编辑（仅本地可编辑软件可用） */
  readonly readOnlyEditing?: boolean;
  readonly existingCategories?: readonly string[];
  readonly onChangeCategoryColor?: (category: string, hexColor: string | null) => void;
  readonly onChangeCategoryLabel?: (
    category: string,
    targetLocale: ResolvedLocale,
    label: string,
  ) => void;
  readonly onSaveBinding?: (
    layer: readonly Modifier[],
    code: string,
    payload: PopoverSavePayload,
  ) => Promise<PopoverSaveResult>;
  readonly onDeleteBinding?: (
    layer: readonly Modifier[],
    code: string,
  ) => Promise<PopoverSaveResult>;
  /** 桌面端：通过独立子窗编辑（替代窗口内气泡），传窗口内锚点坐标，宿主负责换算屏幕坐标与回传 */
  readonly onEditBindingViaPopover?: NonNullable<
    ReferenceModeController["openBindingPopover"]
  >;
  /** 桌面端：打开独立查阅外观/细分透明度/皮肤切换子窗 */
  readonly onOpenAppearancePopover?: NonNullable<
    ReferenceModeController["openAppearancePopover"]
  >;
  readonly focusSearchSignal: number;
  readonly onRequestFocus?: () => void;
  readonly onReleaseFocus: () => void;
  readonly onExitReferenceMode: () => void;
  readonly showPrivacyNotice?: boolean;
  readonly onDismissPrivacyNotice?: () => void;
}

const MOD_SHORT_LABEL: Readonly<Record<StandardModifier, string>> = {
  Ctrl: "Ctrl",
  Shift: "Shift",
  Alt: "Alt",
  Meta: "Win",
};

const CJK_CHAR_RE = /[\u3400-\u9fff\uf900-\ufaff\u3040-\u30ff\uac00-\ud7af]/;

function deriveAppMonogram(appName: string): string {
  const trimmed = appName.trim();
  if (!trimmed) return "MK";
  const firstChar = Array.from(trimmed)[0] ?? "M";
  if (CJK_CHAR_RE.test(firstChar)) {
    return firstChar;
  }
  const words = trimmed.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return `${words[0]![0] ?? ""}${words[1]![0] ?? ""}`.toUpperCase();
  }
  return trimmed.slice(0, 2).toUpperCase();
}

export function ReferenceModeView({
  keymap,
  layout,
  activeMods,
  liveMods = [],
  livePressedCodes = [],
  liveLayoutLayer = null,
  onChangeMods,
  themeVariant,
  colorScheme = "default",
  deviceSettings,
  categorySlots,
  locked,
  onToggleLock,
  opacity,
  onCycleOpacity: _onCycleOpacity,
  onChangeOpacity: _onChangeOpacity,
  windowScale = REFERENCE_SCALE_DEFAULT,
  onChangeWindowScale: _onChangeWindowScale,
  idleCollapse = false,
  edgeDock = false,
  edgeDockStyle = "half-pill",
  clickThrough,
  onToggleClickThrough,
  hotkeyLabel,
  liveHitCode = null,
  onRequestResizeWindow,
  onQueryEdgeDockSide,
  onRequestSetShadow,
  onRequestSetWindowEffect,
  autoSwitch,
  onEnableAutoSwitch,
  onDisableAutoSwitch,
  unmatchedExe,
  unmatchedStatus = "unmatched",
  ambiguousCandidates = [],
  onOpenCandidatesPopover,
  onSelectAmbiguousCandidate,
  lastForegroundExe = null,
  lastMatchReason = null,
  isStorePreview = false,
  appIconDataUrl = null,
  storeEntryId = null,
  storeHomepage = null,
  allowOnlineIconFallback = false,
  onImportStorePreview,
  readOnlyEditing = false,
  existingCategories = [],
  onChangeCategoryColor,
  onChangeCategoryLabel,
  onSaveBinding,
  onDeleteBinding,
  onEditBindingViaPopover,
  onOpenAppearancePopover,
  focusSearchSignal,
  onRequestFocus,
  onReleaseFocus,
  onExitReferenceMode,
}: ReferenceModeViewProps) {
  const locale = useLocale();
  const t = (zh: string, en: string) => pickText(locale, zh, en);

  const resolvedAppAppearance = resolveReferenceAppearanceForApp(
    deviceSettings,
    opacity,
    windowScale,
    keymap?.app,
  );
  const safeScale = clampReferenceWindowScale(resolvedAppAppearance.windowScale);

  const [query, setQuery] = useState("");
  const [searchExpanded, setSearchExpanded] = useState(false);
  const [searchFocused, setSearchFocused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const hoverLeaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const handleShellMouseEnter = useCallback(() => {
    if (hoverLeaveTimerRef.current) {
      clearTimeout(hoverLeaveTimerRef.current);
      hoverLeaveTimerRef.current = null;
    }
    setHovered(true);
  }, []);
  const handleShellMouseLeave = useCallback(() => {
    if (hoverLeaveTimerRef.current) {
      clearTimeout(hoverLeaveTimerRef.current);
    }
    hoverLeaveTimerRef.current = setTimeout(() => {
      hoverLeaveTimerRef.current = null;
      setHovered(false);
    }, 140);
  }, []);
  useEffect(() => {
    return () => {
      if (hoverLeaveTimerRef.current) {
        clearTimeout(hoverLeaveTimerRef.current);
        hoverLeaveTimerRef.current = null;
      }
    };
  }, []);
  const pressedCodesSet = useMemo(
    () =>
      deviceSettings.referenceLiveKeyPress && livePressedCodes.length > 0
        ? new Set(livePressedCodes)
        : undefined,
    [deviceSettings.referenceLiveKeyPress, livePressedCodes],
  );
  const [lockedMods, setLockedMods] = useState<StandardModifier[]>([]);
  const [activeLayoutLayer, setActiveLayoutLayer] = useState(0);
  const [idleCollapsed, setIdleCollapsed] = useState(false);
  const [edgeDockedSide, setEdgeDockedSide] = useState<"left" | "right" | null>(
    null,
  );
  /** 记住刚刚贴边的一侧，展开键盘时直接对齐到该侧屏内边缘展开，避免在屏外遮挡处原地展开 */
  const lastDockedEdgeRef = useRef<"left" | "right" | null>(null);
  const edgeHoverExpandTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  useEffect(() => {
    return () => {
      if (edgeHoverExpandTimerRef.current) {
        clearTimeout(edgeHoverExpandTimerRef.current);
        edgeHoverExpandTimerRef.current = null;
      }
    };
  }, []);
  const [importingStore, setImportingStore] = useState(false);
  const headerRef = useRef<HTMLDivElement | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const cutoutMaskId = useId();
  const [keycapCutouts, setKeycapCutouts] = useState<
    readonly { readonly x: number; readonly y: number; readonly w: number; readonly h: number; readonly rx: number }[]
  >([]);
  const [keycapWindowRects, setKeycapWindowRects] = useState<
    readonly { readonly x: number; readonly y: number; readonly w: number; readonly h: number; readonly rx: number }[]
  >([]);
  const [headerWindowRect, setHeaderWindowRect] = useState<{
    readonly x: number;
    readonly y: number;
    readonly w: number;
    readonly h: number;
    readonly rx: number;
  } | null>(null);
  const [editingPopover, setEditingPopover] = useState<{
    readonly anchorEl: HTMLElement;
    readonly layer: readonly Modifier[];
    readonly keyDef: KeyDef;
  } | null>(null);

  // 按住键盘换层键（TT/MO）时固件会推送真实层号，优先于鼠标点选的手动层；松开推送 0 即回手动层。
  // 只有当前配列真的声明了这一层才跟，免得在无层的配列（如 ANSI-60 快捷键表）上把内容翻空
  const layoutLayerCount = layout.layers?.length ?? 0;
  const autoLayoutLayer =
    typeof liveLayoutLayer === "number" &&
    liveLayoutLayer > 0 &&
    liveLayoutLayer < layoutLayerCount
      ? liveLayoutLayer
      : 0;
  const effectiveLayoutLayer = autoLayoutLayer > 0 ? autoLayoutLayer : activeLayoutLayer;

  // 切换软件或配列时自动重置回默认层 0 并关闭编辑气泡
  useEffect(() => {
    setActiveLayoutLayer(0);
    setEditingPopover(null);
  }, [layout.id, keymap?.app]);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const keyboardMeasureRef = useRef<HTMLDivElement>(null);
  const idleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const focusSearchInputWithRetry = useCallback((selectText = false) => {
    const focusNow = () => {
      const el = searchInputRef.current;
      if (!el) return;
      el.focus();
      if (selectText) el.select();
    };
    focusNow();
    if (typeof requestAnimationFrame === "function") {
      requestAnimationFrame(() => {
        const el = searchInputRef.current;
        if (el && document.activeElement !== el) {
          focusNow();
        }
      });
    }
  }, []);

  const onRequestFocusRef = useRef(onRequestFocus);
  onRequestFocusRef.current = onRequestFocus;
  const lastHandledFocusSignalRef = useRef(focusSearchSignal);

  // 全局热键唤起搜索：仅当 focusSearchSignal 实际递增时触发一次，
  // 避免父组件重渲染传入新回调引用时循环抢占系统前台焦点。
  useEffect(() => {
    if (focusSearchSignal <= lastHandledFocusSignalRef.current) return;
    lastHandledFocusSignalRef.current = focusSearchSignal;
    setIdleCollapsed(false);
    setSearchExpanded(true);
    onRequestFocusRef.current?.();
    const id = setTimeout(() => {
      focusSearchInputWithRetry(true);
    }, 0);
    return () => clearTimeout(id);
  }, [focusSearchSignal, focusSearchInputWithRetry]);

  // 合并实体按住修饰键与点击锁定的修饰键；同步窗口失焦时回退到 lockedMods
  const lockedModsRef = useRef(lockedMods);
  lockedModsRef.current = lockedMods;
  const onChangeModsRef = useRef(onChangeMods);
  onChangeModsRef.current = onChangeMods;
  useEffect(() => { onChangeModsRef.current(normalizeModifiers([...lockedModsRef.current, ...liveMods])); }, [liveMods]);
  useEffect(() => { if (typeof window === "undefined") return; const onBlur = () => onChangeModsRef.current(normalizeModifiers(lockedModsRef.current)); window.addEventListener("blur", onBlur); return () => window.removeEventListener("blur", onBlur); }, []);
  const handleToggleLockMod = (mod: StandardModifier) => { setLockedMods((prev) => { const next = prev.includes(mod) ? prev.filter((m) => m !== mod) : [...prev, mod]; queueMicrotask(() => onChangeModsRef.current(normalizeModifiers([...next, ...liveMods]))); return next; }); };

  // 闲置折叠胶囊与贴边细条逻辑：
  // 鼠标移入、按住修饰键/换层键、搜索展开或编辑子窗打开时立即展开键盘。
  const hasLiveModHeld = liveMods.length > 0 || autoLayoutLayer > 0;
  useEffect(() => {
    if (idleTimerRef.current) {
      clearTimeout(idleTimerRef.current);
      idleTimerRef.current = null;
    }
    if (!idleCollapse && !edgeDock) {
      setIdleCollapsed(false);
      setEdgeDockedSide(null);
      return;
    }
    if (hovered || hasLiveModHeld || searchExpanded || searchFocused || editingPopover) {
      setIdleCollapsed(false);
      setEdgeDockedSide(null);
      return;
    }
    idleTimerRef.current = setTimeout(() => {
      idleTimerRef.current = null;
      if (edgeDock && onQueryEdgeDockSide) {
        void onQueryEdgeDockSide()
          .then((side) => {
            if (side) {
              lastDockedEdgeRef.current = side;
              setEdgeDockedSide(side);
              setIdleCollapsed(false);
            } else if (idleCollapse) {
              lastDockedEdgeRef.current = null;
              setEdgeDockedSide(null);
              setIdleCollapsed(true);
            } else {
              lastDockedEdgeRef.current = null;
            }
          })
          .catch(() => {
            if (idleCollapse) setIdleCollapsed(true);
          });
      } else if (idleCollapse) {
        lastDockedEdgeRef.current = null;
        setEdgeDockedSide(null);
        setIdleCollapsed(true);
      }
    }, 1000);
    return () => {
      if (idleTimerRef.current) {
        clearTimeout(idleTimerRef.current);
        idleTimerRef.current = null;
      }
    };
  }, [
    hovered,
    hasLiveModHeld,
    idleCollapse,
    edgeDock,
    onQueryEdgeDockSide,
    searchExpanded,
    searchFocused,
    editingPopover,
  ]);

  const isCompactView = idleCollapsed || edgeDockedSide !== null;
  const activeModsKey = activeMods.join("+");
  const pillDisplayName =
    keymap?.app || t("未选择软件", "No app");

  // 键盘内容自然宽高：紧凑模式下不同修饰层（如默认层含 F 区、Shift 层隐藏 F 区）高度可能不同，
  // 必须随 activeMods / isCompactView 及 .qp-keyboard-canvas ResizeObserver 同步重测，
  // 彻底避免按住 Shift 展开/切层后锁死在较矮高度导致底行被裁切或 SVG 镂空遮罩错位。
  const unitPx = resolveKeyboardUnitPx(deviceSettings.keyboardScale);
  const fallbackKbWidth = Math.round(layout.width * unitPx);
  const fallbackKbHeight = Math.round(layout.height * unitPx);
  const [measuredKbSize, setMeasuredKbSize] = useState<{
    width: number;
    height: number;
  } | null>(null);

  useLayoutEffect(() => {
    if (isCompactView) return;
    const el = keyboardMeasureRef.current;
    if (!el) return;
    const canvas = el.querySelector<HTMLElement>(
      ".qp-keyboard-canvas, .qp-sparse-strip",
    );
    if (!canvas) return;
    const updateSize = () => {
      const w = Math.ceil(Math.max(canvas.offsetWidth, canvas.scrollWidth));
      const h = Math.ceil(Math.max(canvas.offsetHeight, canvas.scrollHeight));
      if (w > 0 && h > 0) {
        setMeasuredKbSize((prev) =>
          prev && prev.width === w && prev.height === h ? prev : { width: w, height: h },
        );
      }
    };
    updateSize();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => updateSize());
    ro.observe(canvas);
    return () => ro.disconnect();
  }, [
    isCompactView,
    layout.id,
    layout.width,
    layout.height,
    effectiveLayoutLayer,
    activeModsKey,
    deviceSettings.keyboardScale,
    deviceSettings.compactMode,
    deviceSettings.sparseLayerCompact,
    deviceSettings.sparseLayerThreshold,
    keymap?.app,
  ]);

  const naturalKbWidth = measuredKbSize?.width ?? fallbackKbWidth;
  const naturalKbHeight = measuredKbSize?.height ?? fallbackKbHeight;

  const sizePlan = useMemo(
    () =>
      computeReferenceWindowSize({
        keyboardWidthPx: naturalKbWidth,
        keyboardHeightPx: naturalKbHeight,
        scalePercent: safeScale,
        collapsed: idleCollapsed,
        edgeDocked: edgeDockedSide,
        edgeDockStyle,
        pillAppName: pillDisplayName,
        pillActiveMods: liveMods,
        hasClickThroughBanner: clickThrough,
        hasPrivacyBanner: false,
      }),
    [
      clickThrough,
      edgeDockStyle,
      edgeDockedSide,
      idleCollapsed,
      liveMods,
      naturalKbHeight,
      naturalKbWidth,
      pillDisplayName,
      safeScale,
    ],
  );

  // 监听显示器 DPI（devicePixelRatio）变化：切系统缩放比例（如 100% <-> 125% <-> 150% <-> 175%）
  // 或跨不同 DPI 显示器拖动时，主动触发一次窗口物理尺寸重算。
  const [viewportDpr, setViewportDpr] = useState<number>(() =>
    typeof window !== "undefined" && Number.isFinite(window.devicePixelRatio)
      ? window.devicePixelRatio
      : 1,
  );
  useEffect(() => {
    if (typeof window === "undefined") return;
    let mql: MediaQueryList | null = null;
    const syncDpr = () => {
      const next = Number.isFinite(window.devicePixelRatio)
        ? window.devicePixelRatio
        : 1;
      setViewportDpr((prev) => (Math.abs(prev - next) > 0.001 ? next : prev));
    };
    const bindMedia = () => {
      if (typeof window.matchMedia !== "function") return;
      const cur = Number.isFinite(window.devicePixelRatio)
        ? window.devicePixelRatio
        : 1;
      mql = window.matchMedia(`(resolution: ${cur}dppx)`);
      if (typeof mql.addEventListener === "function") {
        mql.addEventListener("change", onMediaChange);
      }
    };
    const onMediaChange = () => {
      if (mql && typeof mql.removeEventListener === "function") {
        mql.removeEventListener("change", onMediaChange);
      }
      syncDpr();
      bindMedia();
    };
    bindMedia();
    window.addEventListener("resize", syncDpr);
    return () => {
      window.removeEventListener("resize", syncDpr);
      if (mql && typeof mql.removeEventListener === "function") {
        mql.removeEventListener("change", onMediaChange);
      }
    };
  }, []);

  const deficitRetryRef = useRef<{ key: string; count: number; compW: number; compH: number }>({
    key: "",
    count: 0,
    compW: 0,
    compH: 0,
  });

  // 通知桌面端同步自适应固定窗口尺寸（严格由内容决定；折叠前先关毛玻璃防闪烁）
  useEffect(() => {
    if (isCompactView) {
      onRequestSetWindowEffect?.("none", {
        darkMode: themeVariant === "dark",
        frostStrength: 0,
        frostOpacity: 0,
        blurRadius: 0,
        frostStyle: "acrylic",
        frostCorner: "round",
        frostTint: "auto",
        headerGlass: { enabled: false, blurRadius: 0, glassOpacity: 0 },
        headerRect: null,
        keycapGlass: { enabled: false, blurRadius: 0, glassOpacity: 0 },
        keycapRects: [],
      });
    }
    const anchorEdge = edgeDockedSide ?? lastDockedEdgeRef.current;
    onRequestResizeWindow?.(sizePlan.width, sizePlan.height, anchorEdge);
    if (!edgeDockedSide && lastDockedEdgeRef.current) {
      lastDockedEdgeRef.current = null;
    }

    // 自愈视口校验：若 Windows 11 26H2 / 非整数 DPI 导致实际 WebView 视口窄于目标逻辑尺寸，
    // 按实测缺口自动补偿一次窗口宽高，杜绝右侧或底侧裁切。
    if (!onRequestResizeWindow || typeof window === "undefined") return;
    const planKey = `${sizePlan.width}x${sizePlan.height}@${viewportDpr}`;
    if (deficitRetryRef.current.key !== planKey) {
      deficitRetryRef.current = { key: planKey, count: 0, compW: 0, compH: 0 };
    }
    const timer = window.setTimeout(() => {
      const state = deficitRetryRef.current;
      if (state.key !== planKey || state.count >= 2) return;
      const { deficitWidth, deficitHeight } = computeReferenceViewportDeficit({
        targetWidth: sizePlan.width,
        targetHeight: sizePlan.height,
        actualInnerWidth: window.innerWidth,
        actualInnerHeight: window.innerHeight,
      });
      if (deficitWidth > 0 || deficitHeight > 0) {
        state.count += 1;
        state.compW = Math.min(160, state.compW + deficitWidth);
        state.compH = Math.min(160, state.compH + deficitHeight);
        onRequestResizeWindow(
          sizePlan.width + state.compW,
          sizePlan.height + state.compH,
          anchorEdge,
        );
      }
    }, 80);
    return () => window.clearTimeout(timer);
  }, [
    edgeDockedSide,
    isCompactView,
    onRequestResizeWindow,
    onRequestSetWindowEffect,
    sizePlan.height,
    sizePlan.width,
    themeVariant,
    viewportDpr,
  ]);

  // 测量所有键帽与顶栏的精确位置和圆角（供 SVG 镂空遮罩与 WinRT 三层电子玻璃裁切共用）
  useLayoutEffect(() => {
    if (isCompactView) {
      setKeycapCutouts([]);
      setKeycapWindowRects([]);
      setHeaderWindowRect(null);
      return;
    }
    const bodyEl = bodyRef.current;
    if (!bodyEl) return;
    const measure = () => {
      const bodyRect = bodyEl.getBoundingClientRect();
      if (bodyRect.width <= 0 || bodyRect.height <= 0) return;
      const keyEls = bodyEl.querySelectorAll<HTMLElement>(".qp-keycap");
      const next: { x: number; y: number; w: number; h: number; rx: number }[] = [];
      const nextWin: { x: number; y: number; w: number; h: number; rx: number }[] = [];
      keyEls.forEach((el) => {
        const r = el.getBoundingClientRect();
        if (r.width <= 0 || r.height <= 0) return;
        const parsedRx = Number.parseFloat(getComputedStyle(el).borderRadius);
        const rx = Number.isFinite(parsedRx) ? parsedRx * sizePlan.scaleFactor : 4;
        next.push({
          x: r.left - bodyRect.left,
          y: r.top - bodyRect.top,
          w: r.width,
          h: r.height,
          rx,
        });
        nextWin.push({
          x: r.left,
          y: r.top,
          w: r.width,
          h: r.height,
          rx,
        });
      });
      setKeycapCutouts(next);
      setKeycapWindowRects(nextWin);
      const hEl = headerRef.current;
      if (hEl) {
        const hr = hEl.getBoundingClientRect();
        setHeaderWindowRect(
          hr.width > 0 && hr.height > 0
            ? { x: hr.left, y: hr.top, w: hr.width, h: hr.height, rx: 0 }
            : null,
        );
      }
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => measure());
    ro.observe(bodyEl);
    const canvasEl = bodyEl.querySelector<HTMLElement>(
      ".qp-keyboard-canvas, .qp-sparse-strip",
    );
    if (canvasEl) ro.observe(canvasEl);
    if (headerRef.current) ro.observe(headerRef.current);
    return () => ro.disconnect();
  }, [
    isCompactView,
    layout.id,
    effectiveLayoutLayer,
    activeModsKey,
    naturalKbWidth,
    naturalKbHeight,
    sizePlan.width,
    sizePlan.height,
    sizePlan.scaleFactor,
    deviceSettings.compactMode,
    deviceSettings.sparseLayerCompact,
    deviceSettings.sparseLayerThreshold,
    deviceSettings.keycapRadius,
    deviceSettings.keyGap,
    deviceSettings.keyboardScale,
    keymap?.app,
    clickThrough,
  ]);

  const layerBindings = useMemo(
    () => (keymap ? getBindingsForLayer(keymap, activeMods) : []),
    [keymap, activeMods],
  );

  const searchMatches = useMemo(() => {
    if (!keymap || !query.trim()) return [];
    return searchBindings(keymap, query, layout, {
      locale,
      scopes: deviceSettings.searchScopes,
    });
  }, [keymap, query, layout, locale, deviceSettings.searchScopes]);

  const searchHitMods = useMemo(() => {
    const hits = new Set<StandardModifier>();
    for (const match of searchMatches) {
      for (const mod of match.binding.mods) {
        if (MODIFIER_ORDER.includes(mod as StandardModifier)) {
          hits.add(mod as StandardModifier);
        }
      }
    }
    return hits;
  }, [searchMatches]);

  // 查阅模式下启用根文档透明背景，使「容器底板透明度」能真正透出桌面/背后软件
  useEffect(() => {
    if (typeof document === "undefined") return;
    document.documentElement.classList.add("qp-ref-transparent-host");
    document.body.classList.add("qp-ref-transparent-host");
    return () => {
      document.documentElement.classList.remove("qp-ref-transparent-host");
      document.body.classList.remove("qp-ref-transparent-host");
    };
  }, []);

  // 开启点击穿透时强制清空悬停态，避免窗口忽略鼠标事件后 hovered 卡死导致菜单栏变回实底
  useEffect(() => {
    if (clickThrough) {
      if (hoverLeaveTimerRef.current) {
        clearTimeout(hoverLeaveTimerRef.current);
        hoverLeaveTimerRef.current = null;
      }
      setHovered(false);
    }
  }, [clickThrough]);

  const appDisplayName = keymap?.app ?? t("未选择软件", "No App");
  const appMonogram = deriveAppMonogram(appDisplayName);
  const brandTileIcon = useMemo(
    () => resolveBrandTileIcon(storeEntryId, appDisplayName),
    [storeEntryId, appDisplayName],
  );
  const builtinIconSvgPath = useMemo(
    () =>
      brandTileIcon
        ? undefined
        : resolveBuiltinAppIconPath(storeEntryId, appDisplayName),
    [brandTileIcon, storeEntryId, appDisplayName],
  );
  const onlineIconCandidates = useMemo(
    () =>
      !appIconDataUrl && !brandTileIcon && !builtinIconSvgPath && allowOnlineIconFallback
        ? buildOnlineIconCandidates(storeEntryId, appDisplayName, storeHomepage)
        : [],
    [
      allowOnlineIconFallback,
      appDisplayName,
      appIconDataUrl,
      brandTileIcon,
      builtinIconSvgPath,
      storeEntryId,
      storeHomepage,
    ],
  );
  const [onlineIconIdx, setOnlineIconIdx] = useState(0);
  const [nativeIconFailed, setNativeIconFailed] = useState(false);
  useEffect(() => {
    setOnlineIconIdx(0);
    setNativeIconFailed(false);
  }, [appIconDataUrl, storeEntryId, appDisplayName, storeHomepage]);
  const effectiveNativeIconUrl = nativeIconFailed ? null : appIconDataUrl;
  const effectiveOnlineIconUrl = onlineIconCandidates[onlineIconIdx] ?? null;
  const isImageAppIcon = Boolean(effectiveNativeIconUrl || effectiveOnlineIconUrl);
  const appIconNode = effectiveNativeIconUrl ? (
    <img
      src={effectiveNativeIconUrl}
      alt=""
      className="qp-ref-app-icon-img"
      draggable={false}
      onError={() => setNativeIconFailed(true)}
    />
  ) : brandTileIcon ? (
    <svg
      width={15}
      height={15}
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
    >
      <rect
        x="1"
        y="1"
        width="22"
        height="22"
        rx="5"
        fill={brandTileIcon.bg}
        stroke={brandTileIcon.border}
        strokeWidth="1.5"
      />
      <text
        x="12"
        y="12.5"
        textAnchor="middle"
        dominantBaseline="central"
        fill={brandTileIcon.fg}
        fontSize={brandTileIcon.code.length >= 3 ? "8.5" : "11"}
        fontWeight="700"
        fontFamily="system-ui, -apple-system, sans-serif"
      >
        {brandTileIcon.code}
      </text>
    </svg>
  ) : builtinIconSvgPath ? (
    <svg
      width={12}
      height={12}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
    >
      <path d={builtinIconSvgPath} />
    </svg>
  ) : effectiveOnlineIconUrl ? (
    <img
      src={effectiveOnlineIconUrl}
      alt=""
      className="qp-ref-app-icon-img"
      referrerPolicy="no-referrer"
      draggable={false}
      onError={() => setOnlineIconIdx((i) => i + 1)}
    />
  ) : (
    <span className="truncate">{appMonogram}</span>
  );
  const showHoverTools = !clickThrough && (hovered || searchExpanded || searchFocused);

  // 全局透明度与三项细分透明度叠乘计算（已绑定键帽强制 >= 60% 有效下限，未绑定键帽可更透）
  const effectiveGlobalOpacity = resolvedAppAppearance.globalOpacity;
  const rawHeaderPct = resolvedAppAppearance.headerOpacity;
  const rawContainerPct = resolvedAppAppearance.containerOpacity;
  const rawKeycapPct = resolvedAppAppearance.keycapOpacity;
  const showFrame = resolvedAppAppearance.showFrame;
  const windowEffect = deviceSettings.referenceWindowEffect ?? "none";
  const frostStrength = deviceSettings.referenceFrostStrength ?? 35;
  const frostBlurRadius = deviceSettings.referenceFrostBlurRadius ?? 14;
  const frostOpacity = deviceSettings.referenceFrostOpacity ?? 100;
  const effectiveFrostOpacity = Math.round(
    (frostOpacity * effectiveGlobalOpacity) / 100,
  );
  const frostStyle = deviceSettings.referenceFrostStyle ?? "acrylic";
  const frostTint = deviceSettings.referenceFrostTint ?? "auto";
  const frostCorner = deviceSettings.referenceFrostCorner ?? "round";
  const headerGlass = deviceSettings.referenceHeaderGlass ?? DEFAULT_HEADER_GLASS;
  const keycapGlass = deviceSettings.referenceKeycapGlass ?? DEFAULT_KEYCAP_GLASS;
  const isFrosted = windowEffect === "acrylic" && effectiveFrostOpacity > 0;
  const frostRadiusPx = !isFrosted
    ? "8px"
    : frostCorner === "square"
      ? "0px"
      : frostCorner === "small"
        ? "4px"
        : "8px";
  // 底板合并模式：背景底板与毛玻璃底板合一；开毛玻璃时由 containerOpacity 控制雾面底色浓淡（0–100%）
  const frostTintBase =
    frostTint === "light"
      ? "white"
      : frostTint === "dark"
        ? "black"
        : "var(--qp-bg-panel)";
  const frostLayerTintPct = isFrosted
    ? Math.round((rawContainerPct * 0.78 * effectiveGlobalOpacity) / 100)
    : 0;
  const headerTintBase =
    headerGlass.tint === "light"
      ? "white"
      : headerGlass.tint === "dark"
        ? "black"
        : "var(--qp-bg-panel)";
  const headerAutoHidden = rawHeaderPct <= 0 && !headerGlass.enabled && !showHoverTools;
  const opacityPlan = computeReferenceEffectiveOpacities({
    globalOpacity: effectiveGlobalOpacity,
    headerOpacity: rawHeaderPct,
    containerOpacity: rawContainerPct,
    keycapOpacity: rawKeycapPct,
    unboundKeycapMinOpacity: deviceSettings.referenceUnboundKeycapMinOpacity,
    boundKeycapMinOpacity: deviceSettings.referenceBoundKeycapMinOpacity,
    hovered: showHoverTools,
  });
  const effectiveHeaderAlpha =
    headerGlass.enabled && rawHeaderPct <= 0
      ? Number((effectiveGlobalOpacity / 100).toFixed(3))
      : Number((opacityPlan.effectiveHeaderPct / 100).toFixed(3));
  const effectiveHeaderBgPct = opacityPlan.effectiveHeaderPct;
  const effectiveContainerBgPct = isFrosted ? 0 : opacityPlan.effectiveContainerPct;
  const effectiveKeycapAlpha = Number((opacityPlan.effectiveUnboundKeycapPct / 100).toFixed(3));
  const effectiveBoundKeycapAlpha = Number(
    (opacityPlan.effectiveBoundKeycapPct / 100).toFixed(3),
  );

  // 驱动 WinRT HostBackdropBrush 三层独立 GPU 高斯模糊（底板 / 顶栏 / 键帽）；
  // 胶囊或贴边细条态强制关闭系统毛玻璃，避免矩形底色/毛玻璃残影，展开时下一帧恢复防闪烁。
  const frostNativeEnabled = isFrosted && !isCompactView;
  const effectiveHeaderGlassOpacity = Number(
    ((headerGlass.opacity * effectiveGlobalOpacity) / 10000).toFixed(3),
  );
  const effectiveKeycapGlassOpacity = Number(
    ((keycapGlass.opacity * effectiveGlobalOpacity) / 10000).toFixed(3),
  );
  useEffect(() => {
    const applyEffect = () => {
      onRequestSetWindowEffect?.(frostNativeEnabled ? "acrylic" : "none", {
        darkMode: themeVariant === "dark",
        frostStrength: 0,
        frostOpacity: frostNativeEnabled ? effectiveFrostOpacity : 0,
        blurRadius: frostBlurRadius,
        frostStyle,
        frostCorner,
        frostTint,
        headerGlass: {
          enabled: !isCompactView && headerGlass.enabled && !headerAutoHidden,
          blurRadius: headerGlass.blurRadius,
          glassOpacity: effectiveHeaderGlassOpacity,
        },
        headerRect:
          !isCompactView && headerGlass.enabled && !headerAutoHidden
            ? headerWindowRect
            : null,
        keycapGlass: {
          enabled: !isCompactView && keycapGlass.enabled,
          blurRadius: keycapGlass.blurRadius,
          glassOpacity: effectiveKeycapGlassOpacity,
        },
        keycapRects:
          !isCompactView && keycapGlass.enabled ? keycapWindowRects : [],
      });
    };
    if (isCompactView) {
      applyEffect();
      return;
    }
    if (typeof requestAnimationFrame === "function") {
      const rafId = requestAnimationFrame(applyEffect);
      return () => cancelAnimationFrame(rafId);
    }
    applyEffect();
  }, [
    onRequestSetWindowEffect,
    isCompactView,
    frostNativeEnabled,
    effectiveFrostOpacity,
    frostBlurRadius,
    themeVariant,
    frostStyle,
    frostCorner,
    frostTint,
    headerGlass.enabled,
    headerGlass.blurRadius,
    effectiveHeaderGlassOpacity,
    headerAutoHidden,
    headerWindowRect,
    keycapGlass.enabled,
    keycapGlass.blurRadius,
    effectiveKeycapGlassOpacity,
    keycapWindowRects,
  ]);
  const miniBadgeLeftPx = useMemo(() => {
    if (keycapCutouts.length === 0) return 5;
    let minX = keycapCutouts[0]!.x;
    for (let i = 1; i < keycapCutouts.length; i++) {
      if (keycapCutouts[i]!.x < minX) minX = keycapCutouts[i]!.x;
    }
    return Math.max(4, Math.round(minX));
  }, [keycapCutouts]);
  const miniKeycapRadius = Math.max(
    2,
    Math.round(clampKeycapRadius(deviceSettings.keycapRadius) * sizePlan.scaleFactor),
  );
  const activeMiniMods = MODIFIER_ORDER.filter(
    (mod) => liveMods.includes(mod) || lockedMods.includes(mod),
  );
  // 默认关闭系统外框与阴影，保持纯粹悬浮无框体验
  const shouldEnableSystemShadow = false;

  useEffect(() => {
    onRequestSetShadow?.(shouldEnableSystemShadow);
  }, [onRequestSetShadow, shouldEnableSystemShadow]);

  const isSearchFocusedActive = searchExpanded && searchFocused;
  const outerFrameRing = isSearchFocusedActive
    ? "inset 0 0 0 2px var(--qp-accent-default)"
    : clickThrough
      ? "inset 0 0 0 1.5px color-mix(in srgb, var(--qp-accent-default) 82%, var(--qp-border-strong))"
      : undefined;
  const bodyOnlyBorder = undefined;

  // === 贴边收起态（样式 A：8px 细条抓手 / 样式 B：20px 露出半截胶囊） ===
  if (edgeDockedSide) {
    const trackingActive = autoSwitch;
    const activeEdge = hovered || hasLiveModHeld;
    const trackingHint = trackingActive
      ? t("实体追踪中", "Live tracking active")
      : t("未追踪", "Tracking off");
    const edgeTitle = t(
      `${appDisplayName}（${trackingHint}）· 点击或移入展开查阅键盘`,
      `${appDisplayName} (${trackingHint}) · Click or hover to expand`,
    );
    const inwardArrow =
      edgeDockedSide === "left" ? (
        <ChevronRight size={11} strokeWidth={2.2} aria-hidden="true" />
      ) : (
        <ChevronLeft size={11} strokeWidth={2.2} aria-hidden="true" />
      );

    const handleEdgeMouseEnter = () => {
      if (edgeHoverExpandTimerRef.current) {
        clearTimeout(edgeHoverExpandTimerRef.current);
      }
      // 先让细条/半截胶囊在 140ms 内过渡到展开抓手与朝内箭头，短暂停留（340ms）后自动展开整张键盘
      edgeHoverExpandTimerRef.current = setTimeout(() => {
        edgeHoverExpandTimerRef.current = null;
        setEdgeDockedSide(null);
        handleShellMouseEnter();
      }, 340);
    };
    const handleEdgeMouseLeave = () => {
      if (edgeHoverExpandTimerRef.current) {
        clearTimeout(edgeHoverExpandTimerRef.current);
        edgeHoverExpandTimerRef.current = null;
      }
    };
    const handleEdgeClick = () => {
      if (edgeHoverExpandTimerRef.current) {
        clearTimeout(edgeHoverExpandTimerRef.current);
        edgeHoverExpandTimerRef.current = null;
      }
      setEdgeDockedSide(null);
      handleShellMouseEnter();
    };

    return (
      <div
        data-testid="reference-edge-strip-host"
        data-edge-side={edgeDockedSide}
        data-edge-style={edgeDockStyle}
        className={`qp-ref-edge-strip-host qp-ref-edge-strip-host-${edgeDockedSide}`}
      >
        <button
          type="button"
          data-testid="reference-edge-strip"
          data-edge-side={edgeDockedSide}
          data-edge-style={edgeDockStyle}
          data-tracking={trackingActive ? "active" : "inactive"}
          onMouseEnter={handleEdgeMouseEnter}
          onMouseLeave={handleEdgeMouseLeave}
          onClick={handleEdgeClick}
          className={`qp-ref-edge-hit qp-ref-edge-hit-${edgeDockedSide}`}
          title={edgeTitle}
          aria-label={t("展开查阅悬浮窗", "Expand Reference Window")}
        >
          {edgeDockStyle === "half-pill" ? (
            <span
              className={`qp-ref-edge-half-pill qp-ref-edge-half-pill-${edgeDockedSide}${trackingActive ? " qp-ref-edge-half-pill-tracking" : ""}${activeEdge ? " qp-ref-edge-half-pill-active" : ""}`}
            >
              <span
                className={`qp-ref-app-icon${isImageAppIcon ? " qp-ref-app-icon-native" : ""}`}
                aria-hidden="true"
              >
                {appIconNode}
              </span>
              {trackingActive ? (
                <span className="qp-ref-edge-tracking-ring" aria-hidden="true" />
              ) : null}
            </span>
          ) : (
            <span
              className={`qp-ref-edge-strip qp-ref-edge-strip-${edgeDockedSide}${trackingActive ? " qp-ref-edge-strip-tracking" : ""}${activeEdge ? " qp-ref-edge-strip-active" : ""}`}
            >
              {trackingActive ? (
                <span className="qp-ref-edge-tracking-ring" aria-hidden="true" />
              ) : null}
              <span className="qp-ref-edge-grip" aria-hidden="true">
                <span className="qp-ref-edge-grip-dot" />
                <span className="qp-ref-edge-grip-dot" />
                <span className="qp-ref-edge-grip-dot" />
              </span>
              <span className="qp-ref-edge-arrow" aria-hidden="true">
                {inwardArrow}
              </span>
            </span>
          )}
        </button>
      </div>
    );
  }

  // === 闲置折叠胶囊态（高 28px、宽随内容最大 180px、圆角 14px，外圈 6px 全透明留白承载淡阴影） ===
  if (idleCollapsed) {
    const pillTrackingActive = autoSwitch;
    const pillActive = hovered || hasLiveModHeld;
    const trackingLabel = pillTrackingActive
      ? t("实体追踪中（自动跟随前台软件与修饰键）", "Live tracking active")
      : t("实体追踪未开启", "Live tracking inactive");
    return (
      <div
        data-testid="reference-idle-pill-host"
        className="qp-ref-pill-host"
      >
        <div
          data-testid="reference-idle-pill"
          data-tauri-drag-region
          data-pill-width={sizePlan.pillWidth}
          data-pill-height={sizePlan.pillHeight}
          onMouseEnter={handleShellMouseEnter}
          onMouseLeave={handleShellMouseLeave}
          onClick={() => setIdleCollapsed(false)}
          className={`qp-ref-pill flex cursor-pointer items-center justify-between gap-1.5 select-none${pillActive ? " qp-ref-pill-active" : ""}`}
          style={{
            width: sizePlan.pillWidth ? `${sizePlan.pillWidth}px` : undefined,
            height: `${sizePlan.pillHeight ?? 28}px`,
            borderColor: clickThrough ? "var(--qp-status-warning)" : undefined,
          }}
          title={t(
            `${appDisplayName} · 移入鼠标或点击展开查阅键盘`,
            `${appDisplayName} · Hover or click to expand`,
          )}
        >
          <div className="flex min-w-0 flex-1 items-center gap-1.5" data-tauri-drag-region>
            <span
              className={`qp-ref-app-icon${isImageAppIcon ? " qp-ref-app-icon-native" : ""}`}
              aria-hidden="true"
              data-tauri-drag-region
            >
              {appIconNode}
            </span>
            <span
              className="min-w-0 truncate text-[12px] font-medium leading-none"
              style={{ color: "var(--qp-text-primary)" }}
              title={appDisplayName}
              data-tauri-drag-region
            >
              {appDisplayName}
            </span>
            {liveMods.length > 0 ? (
              <span
                className="flex shrink-0 items-center gap-0.5"
                data-testid="reference-pill-mods"
              >
                {MODIFIER_ORDER.filter((m) => liveMods.includes(m)).map((mod) => (
                  <span key={mod} className="qp-ref-pill-mod-tag">
                    {MOD_SHORT_LABEL[mod]}
                  </span>
                ))}
              </span>
            ) : null}
          </div>
          <span
            data-testid="reference-pill-status-dot"
            data-tracking={pillTrackingActive ? "active" : "inactive"}
            className={`qp-ref-pill-dot ${pillTrackingActive ? "qp-ref-pill-dot-active" : "qp-ref-pill-dot-inactive"}`}
            title={trackingLabel}
            aria-label={trackingLabel}
          />
        </div>
      </div>
    );
  }

  return (
    <div
      data-testid="reference-mode-view"
      data-window-scale={safeScale}
      onMouseEnter={handleShellMouseEnter}
      onMouseLeave={handleShellMouseLeave}
      className="qp-ref-shell relative flex h-full min-h-0 w-full flex-col overflow-hidden"
      style={{
        borderRadius: frostRadiusPx,
        backgroundColor:
          frostLayerTintPct > 0
            ? `color-mix(in srgb, ${frostTintBase} ${frostLayerTintPct}%, transparent)`
            : "transparent",
        boxShadow: [
          isFrosted
            ? "inset 0 1px 0 color-mix(in srgb, white 24%, transparent)"
            : null,
          outerFrameRing,
        ]
          .filter(Boolean)
          .join(", ") || undefined,
      }}
    >
      {/* 顶部栏设为 0% 且未悬停时，在左上角与首列键帽左对齐展示键帽风格的软件名 + 商店图标 + 当前激活修饰键/层 */}
      {headerAutoHidden ? (
        <div
          data-testid="ref-mini-app-badge"
          data-tauri-drag-region
          data-keycap-style={deviceSettings.keycapStyle}
          className="qp-ref-mini-strip pointer-events-none absolute top-1 z-20 inline-flex items-center gap-1 select-none"
          style={{
            left: `${miniBadgeLeftPx}px`,
            opacity: effectiveKeycapAlpha,
          }}
        >
          <span
            className="qp-ref-mini-keycap max-w-[160px]"
            style={{ borderRadius: `${miniKeycapRadius}px` }}
          >
            <span className="truncate">{appDisplayName}</span>
            {isStorePreview ? (
              <Store
                size={10}
                className="shrink-0"
                style={{ color: "var(--qp-accent-default)" }}
                aria-hidden="true"
              />
            ) : null}
          </span>
          {activeMiniMods.map((mod) => (
            <span
              key={mod}
              className="qp-ref-mini-keycap qp-ref-mini-keycap-active"
              style={{ borderRadius: `${miniKeycapRadius}px` }}
            >
              {MOD_SHORT_LABEL[mod]}
            </span>
          ))}
          {effectiveLayoutLayer > 0 ? (
            <span
              className="qp-ref-mini-keycap qp-ref-mini-keycap-layer"
              style={{ borderRadius: `${miniKeycapRadius}px` }}
            >
              L{effectiveLayoutLayer}
            </span>
          ) : null}
        </div>
      ) : null}

      {/* 极简单行头部（28px）+ 可选点击穿透提示条：共享同一块 headerRef 毛玻璃测量容器 */}
      <div ref={headerRef} className="w-full min-w-0 shrink-0 overflow-hidden">
      <header
        data-tauri-drag-region
        className="qp-ref-header flex h-7 w-full min-w-0 shrink-0 items-center justify-between gap-1.5 overflow-hidden px-1.5"
        style={{
          opacity: effectiveHeaderAlpha,
          backgroundColor: `color-mix(in srgb, ${headerGlass.enabled ? headerTintBase : "var(--qp-bg-panel)"} ${effectiveHeaderBgPct}%, transparent)`,
          borderBottomColor:
            effectiveHeaderBgPct <= 0 && !headerGlass.enabled
              ? "transparent"
              : `color-mix(in srgb, var(--qp-border-subtle) ${Math.max(effectiveHeaderBgPct, headerGlass.enabled ? 35 : 0)}%, transparent)`,
        }}
      >
        <div className="flex min-w-0 items-center gap-1.5" data-tauri-drag-region>
          <span
            className={`qp-ref-app-icon${isImageAppIcon ? " qp-ref-app-icon-native" : ""}`}
            aria-hidden="true"
            data-tauri-drag-region
          >
            {appIconNode}
          </span>
          <span
            className="max-w-[120px] truncate text-[11px] font-semibold"
            title={appDisplayName}
            data-tauri-drag-region
          >
            {appDisplayName}
          </span>

          {/* 命中快捷键商店只读预览时展示小巧商店图标，点击即可默认新建下载到本地 */}
          {isStorePreview ? (
            <QuietTooltip
              placement="bottom"
              label={
                importingStore
                  ? t("正在下载到本地…", "Downloading locally...")
                  : t(
                      "来自快捷键商店 · 点击下载到本地（默认新建）",
                      "From Shortcut Store · Click to download locally (creates new)",
                    )
              }
            >
              <button
                type="button"
                data-testid="reference-store-badge"
                disabled={importingStore || !onImportStorePreview}
                onClick={() => {
                  if (!onImportStorePreview || importingStore) return;
                  setImportingStore(true);
                  void onImportStorePreview().finally(() =>
                    setImportingStore(false),
                  );
                }}
                className="qp-ref-icon-btn"
                style={{ color: "var(--qp-accent-default)" }}
                aria-label={t(
                  "下载商店键位到本地（默认新建）",
                  "Download store keymap locally (new app)",
                )}
              >
                <Store size={12} aria-hidden="true" />
              </button>
            </QuietTooltip>
          ) : null}

          {/* 常驻实体追踪状态小圆点（悬停显示最近前台进程与匹配状态；点击可手动修改当前进程的匹配软件） */}
          <QuietTooltip
            placement="bottom"
            label={
              !autoSwitch
                ? t(
                    "实体追踪已开启 · 自动切表已关闭（点击右侧「自动切表已关」可开启）",
                    "Live tracking ON · Auto-switch OFF",
                  )
                : lastForegroundExe
                  ? t(
                      `实体追踪已开启 · 前台：${lastForegroundExe}${lastMatchReason ? `（${lastMatchReason}）` : ""}${onOpenCandidatesPopover ? " · 点击修改匹配" : ""}`,
                      `Live tracking ON · Foreground: ${lastForegroundExe}${lastMatchReason ? ` (${lastMatchReason})` : ""}${onOpenCandidatesPopover ? " · Click to change match" : ""}`,
                    )
                  : t(
                      "实体追踪已开启 · 自动随前台软件切表已就绪（切换其他软件窗口即可自动匹配）",
                      "Live tracking ON · Auto-switch ready (focus another app window to match)",
                    )
            }
          >
            {onOpenCandidatesPopover && lastForegroundExe ? (
              <button
                type="button"
                data-testid="reference-live-dot"
                className="qp-ref-live-dot-btn"
                aria-label={t(
                  `修改 ${lastForegroundExe} 的匹配键位表`,
                  `Change matched keymap for ${lastForegroundExe}`,
                )}
                onMouseDown={(e) => e.preventDefault()}
                onClick={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  e.currentTarget.blur();
                  const isAmbiguous =
                    unmatchedStatus === "ambiguous" &&
                    unmatchedExe === lastForegroundExe &&
                    ambiguousCandidates.length > 0;
                  onOpenCandidatesPopover({
                    locale,
                    themeVariant,
                    colorScheme,
                    exeName: lastForegroundExe,
                    initialMode: isAmbiguous ? "candidates" : "all",
                    candidates: isAmbiguous ? ambiguousCandidates : [],
                    anchor: {
                      x: rect.left,
                      y: rect.top,
                      width: rect.width,
                      height: rect.height,
                    },
                  });
                }}
              >
                <span className="qp-ref-live-dot" aria-hidden="true" />
              </button>
            ) : (
              <span
                data-testid="reference-live-dot"
                className="qp-ref-live-dot"
                role="status"
                aria-label={t("实体追踪已开启", "Live tracking active")}
              />
            )}
          </QuietTooltip>

          {!autoSwitch && onEnableAutoSwitch ? (
            <button
              type="button"
              onClick={onEnableAutoSwitch}
              className="qp-ref-text-btn"
              title={t("点击开启自动随前台软件切表", "Click to enable auto-switch by foreground app")}
            >
              <span>{t("自动切表已关", "Auto-switch OFF")}</span>
            </button>
          ) : null}

          {unmatchedExe && autoSwitch && !locked ? (() => {
            const isAmbiguous = unmatchedStatus === "ambiguous";
            const badgeText = isAmbiguous
              ? t(`多候选 ${unmatchedExe}`, `Ambiguous ${unmatchedExe}`)
              : t(`未匹配 ${unmatchedExe}`, `Unmatched ${unmatchedExe}`);
            const badgeTitle = lastMatchReason
              ? `${unmatchedExe}：${lastMatchReason}`
              : badgeText;
            const canOpenPicker = Boolean(
              onOpenCandidatesPopover ||
                (isAmbiguous && onSelectAmbiguousCandidate && ambiguousCandidates.length > 0),
            );
            if (canOpenPicker) {
              return (
                <QuietTooltip
                  placement="bottom"
                  label={
                    isAmbiguous && ambiguousCandidates.length > 0
                      ? t(
                          `发现 ${ambiguousCandidates.length} 个候选键位表，点击选择或搜索全部并记住偏好`,
                          `${ambiguousCandidates.length} candidate keymaps found — click to pick or search all`,
                        )
                      : t(
                          `未自动匹配 ${unmatchedExe}，点击从本地或商店手动选择并记住`,
                          `Unmatched ${unmatchedExe} — click to pick from Local or Store and remember`,
                        )
                  }
                >
                  <button
                    type="button"
                    data-testid="reference-unmatched-badge"
                    className={`${
                      isAmbiguous ? "qp-ref-ambiguous-btn" : "qp-ref-unmatched-btn"
                    } max-w-[130px] truncate text-[10px]`}
                    title={badgeTitle}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={(e) => {
                      const rect = e.currentTarget.getBoundingClientRect();
                      e.currentTarget.blur();
                      if (onOpenCandidatesPopover) {
                        onOpenCandidatesPopover({
                          locale,
                          themeVariant,
                          colorScheme,
                          exeName: unmatchedExe,
                          initialMode:
                            isAmbiguous && ambiguousCandidates.length > 0
                              ? "candidates"
                              : "all",
                          candidates: isAmbiguous ? ambiguousCandidates : [],
                          anchor: {
                            x: rect.left,
                            y: rect.top,
                            width: rect.width,
                            height: rect.height,
                          },
                        });
                      } else if (
                        isAmbiguous &&
                        onSelectAmbiguousCandidate &&
                        ambiguousCandidates[0]
                      ) {
                        onSelectAmbiguousCandidate(unmatchedExe, ambiguousCandidates[0]);
                      }
                    }}
                  >
                    <span className="truncate">{badgeText}</span>
                  </button>
                </QuietTooltip>
              );
            }
            return (
              <span
                data-testid="reference-unmatched-badge"
                className="qp-caption max-w-[110px] truncate text-[10px]"
                title={badgeTitle}
              >
                {badgeText}
              </span>
            );
          })() : null}

          {/* 修饰键指示点（Ctrl / Shift / Alt / Win）：按住亮起自动切层，点击锁定/解除 */}
          <div
            className="flex shrink-0 items-center gap-0.5"
            role="group"
            aria-label={t("修饰键层指示与锁定", "Modifier layer indicators")}
          >
            {MODIFIER_ORDER.map((mod) => {
              const isHeld = liveMods.includes(mod);
              const isLocked = lockedMods.includes(mod);
              const isActive = isHeld || isLocked;
              const isSearchHit = Boolean(query.trim()) && searchHitMods.has(mod);
              return (
                <QuietTooltip
                  key={mod}
                  placement="bottom"
                  label={
                    isLocked
                      ? t(`${MOD_SHORT_LABEL[mod]} 已锁定（点击解除）`, `${MOD_SHORT_LABEL[mod]} locked (click to unlock)`)
                      : t(`点击锁定 ${MOD_SHORT_LABEL[mod]} 层；按住物理键自动切层`, `Click to lock ${MOD_SHORT_LABEL[mod]}; hold physical key to switch`)
                  }
                >
                  <button
                    type="button"
                    data-testid={`ref-mod-${mod.toLowerCase()}`}
                    data-search-hit={isSearchHit ? "true" : undefined}
                    aria-pressed={isActive}

                    onClick={() => handleToggleLockMod(mod)}
                    className={`qp-ref-mod-pill ${
                      isActive ? "qp-ref-mod-pill-active" : ""
                    } ${isLocked ? "qp-ref-mod-pill-locked" : ""}`}
                  >
                    <span
                      className={`qp-ref-mod-dot${isSearchHit ? " qp-ref-mod-dot-search-hit" : ""}`}
                      aria-hidden="true"
                    />
                    <span>{MOD_SHORT_LABEL[mod]}</span>
                  </button>
                </QuietTooltip>
              );
            })}
            {effectiveLayoutLayer > 0 ? (
              <QuietTooltip
                placement="bottom"
                label={
                  autoLayoutLayer > 0
                    ? t(
                        `键盘当前处于配列层 L${effectiveLayoutLayer}（松开换层键自动返回）`,
                        `Keyboard is on layout layer L${effectiveLayoutLayer} (release layer key to return)`,
                      )
                    : t(
                        `当前处于配列层 L${effectiveLayoutLayer}（点击或再点换层键返回默认层）`,
                        `Active layout layer L${effectiveLayoutLayer} (click to return to default layer)`,
                      )
                }
              >
                <button
                  type="button"
                  data-testid="ref-active-layout-layer"
                  aria-pressed
                  onClick={() => setActiveLayoutLayer(0)}
                  className="qp-ref-mod-pill qp-ref-mod-pill-active qp-ref-layer-pill"
                >
                  <span>{`L${effectiveLayoutLayer}`}</span>
                </button>
              </QuietTooltip>
            ) : null}
          </div>
        </div>

        {/* 右侧：放大镜（点击/热键展开搜索）+ 悬停才出现的小工具条 */}
        <div className="flex shrink-0 items-center gap-1">
          {onOpenAppearancePopover ? (
            <QuietTooltip
              placement="bottom"
              label={t(
                "查阅外观（细分透明度与皮肤切换）",
                "Appearance (layer opacity & theme)",
              )}
            >
              <button
                type="button"
                data-testid="ref-appearance-trigger"
                aria-label={t("查阅外观设置", "Reference appearance")}
                onMouseDown={(e) => e.preventDefault()}
                onClick={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  e.currentTarget.blur();
                  onOpenAppearancePopover({
                    locale,
                    appName: appDisplayName,
                    isPerAppOverride: resolvedAppAppearance.isPerAppOverride,
                    themeVariant,
                    colorScheme,
                    globalOpacity: effectiveGlobalOpacity,
                    headerOpacity: rawHeaderPct,
                    containerOpacity: rawContainerPct,
                    keycapOpacity: rawKeycapPct,
                    unboundKeycapMinOpacity:
                      deviceSettings.referenceUnboundKeycapMinOpacity,
                    boundKeycapMinOpacity:
                      deviceSettings.referenceBoundKeycapMinOpacity,
                    windowScale: safeScale,
                    keyboardScale: deviceSettings.keyboardScale,
                    baseActionFontPx: deviceSettings.keyActionFont.sizePx,
                    baseLabelFontPx: deviceSettings.keyLabelFont.sizePx,
                    showFrame,
                    windowEffect,
                    frostStrength,
                    frostOpacity,
                    blurRadius: frostBlurRadius,
                    frostStyle,
                    frostTint,
                    frostCorner,
                    headerGlass,
                    keycapGlass,
                    liveKeyPress: deviceSettings.referenceLiveKeyPress,
                    anchor: {
                      x: rect.left,
                      y: rect.top,
                      width: rect.width,
                      height: rect.height,
                    },
                  });
                }}
                className="qp-ref-icon-btn"
              >
                <Shirt size={12} aria-hidden="true" />
              </button>
            </QuietTooltip>
          ) : null}

          {searchExpanded ? (
            <div className="qp-ref-search-wrap">
              <Search
                size={11}
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-2 -translate-y-1/2 opacity-60"
              />
              <QuietTooltip
                placement="bottom"
                label={t("按 Esc 清空或收回并归还焦点", "Press Esc to clear or collapse and return focus")}
              >
                <input
                  ref={searchInputRef}
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onMouseDown={() => onRequestFocus?.()}
                  onFocus={() => {
                    setSearchFocused(true);
                    onRequestFocus?.();
                  }}
                  onBlur={(e) => {
                    setSearchFocused(false);
                    const nextTarget = e.relatedTarget as Node | null;
                    if (
                      nextTarget &&
                      searchInputRef.current?.parentElement?.contains(nextTarget)
                    ) {
                      return;
                    }
                    if (!query) setSearchExpanded(false);
                    onReleaseFocus();
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") {
                      e.preventDefault();
                      if (query) {
                        setQuery("");
                      } else {
                        setSearchFocused(false);
                        setSearchExpanded(false);
                        searchInputRef.current?.blur();
                        onReleaseFocus();
                      }
                    }
                  }}
                  aria-label={t("搜索快捷键", "Search shortcuts")}
                  placeholder={t("搜索快捷键", "Search shortcuts")}
                  className="qp-ref-search-input"
                />
              </QuietTooltip>
              <button
                type="button"
                aria-label={t("关闭搜索", "Close search")}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  setQuery("");
                  setSearchFocused(false);
                  setSearchExpanded(false);
                  searchInputRef.current?.blur();
                  onReleaseFocus();
                }}
                className="qp-ref-search-clear"
              >
                <X size={10} aria-hidden="true" />
              </button>
            </div>
          ) : (
            <QuietTooltip
              placement="bottom"
              label={t("搜索快捷键（Esc 收回）", "Search shortcuts (Esc to close)")}
            >
              <button
                type="button"
                data-testid="ref-search-trigger"
                aria-label={t("搜索快捷键", "Search shortcuts")}
                onMouseDown={(e) => e.preventDefault()}
                onClick={(e) => {
                  e.currentTarget.blur();
                  setSearchExpanded(true);
                  onRequestFocus?.();
                  setTimeout(() => focusSearchInputWithRetry(false), 0);
                }}
                className="qp-ref-icon-btn"
              >
                <Search size={12} aria-hidden="true" />
              </button>
            </QuietTooltip>
          )}

          {/* 悬停才出现的小工具条（键盘 Tab 聚焦时同样可达） */}
          <div
            data-testid="reference-hover-toolbar"
            className={`qp-ref-hover-tools ${
              showHoverTools ? "qp-ref-hover-tools-visible" : ""
            }`}
          >
            <QuietTooltip
              placement="bottom"
              label={
                locked
                  ? t("软件锁定：已开启（点击恢复自动切表）", "App lock: ON (click to auto-switch)")
                  : t("软件锁定：已关闭（点击锁定当前软件）", "App lock: OFF (click to lock)")
              }
            >
              <button
                type="button"
                aria-label={locked ? t("取消锁定软件", "Unlock app") : t("锁定当前软件", "Lock app")}
                aria-pressed={locked}
                onClick={onToggleLock}
                className={`qp-ref-icon-btn ${locked ? "qp-ref-icon-btn-active" : ""}`}
              >
                {locked ? <Lock size={12} aria-hidden="true" /> : <Unlock size={12} aria-hidden="true" />}
              </button>
            </QuietTooltip>

            <QuietTooltip
              placement="bottom"
              label={
                clickThrough
                  ? hotkeyLabel
                    ? t(
                        `点击穿透：已开启（按 ${hotkeyLabel} 或托盘恢复）`,
                        `Click-through: ON (press ${hotkeyLabel} or use tray to restore)`,
                      )
                    : t(
                        "点击穿透：已开启（右键托盘恢复）",
                        "Click-through: ON (use tray to restore)",
                      )
                  : t("点击穿透：已关闭（点击开启）", "Click-through: OFF (click to enable)")
              }
            >
              <button
                type="button"
                aria-label={t("切换点击穿透", "Toggle click-through")}
                aria-pressed={clickThrough}
                onClick={onToggleClickThrough}
                className={`qp-ref-icon-btn ${clickThrough ? "qp-ref-icon-btn-active" : ""}`}
              >
                <MousePointerClick size={12} aria-hidden="true" />
              </button>
            </QuietTooltip>

            <QuietTooltip
              placement="bottom"
              label={
                hotkeyLabel
                  ? t(
                      `退出查阅模式，恢复编辑窗口（${hotkeyLabel}）`,
                      `Exit Reference Mode (${hotkeyLabel})`,
                    )
                  : t("退出查阅模式，恢复编辑窗口", "Exit Reference Mode")
              }
            >
              <button
                type="button"
                aria-label={t("返回编辑状态", "Return to editor")}
                onClick={onExitReferenceMode}
                className="qp-ref-icon-btn"
              >
                <Maximize2 size={12} aria-hidden="true" />
              </button>
            </QuietTooltip>
          </div>
        </div>
      </header>

      {/* 点击穿透常驻恢复提示条（沿用当前皮肤与顶栏毛玻璃质感，不破坏视觉一体感） */}
      {clickThrough ? (
        <div
          role="status"
          data-testid="reference-clickthrough-banner"
          className="flex h-6 shrink-0 items-center justify-center gap-1.5 px-2 text-[10.5px] font-medium"
          style={{
            opacity: effectiveHeaderAlpha,
            backgroundColor: `color-mix(in srgb, ${headerGlass.enabled ? headerTintBase : "var(--qp-bg-panel)"} ${Math.max(effectiveHeaderBgPct, headerGlass.enabled ? 12 : 42)}%, transparent)`,
            color: "var(--qp-text-secondary)",
            borderBottom: `1px solid color-mix(in srgb, var(--qp-border-subtle) ${Math.max(effectiveHeaderBgPct, headerGlass.enabled ? 35 : 65)}%, transparent)`,
          }}
        >
          <span
            className="inline-block h-1.5 w-1.5 shrink-0 rounded-full"
            style={{ backgroundColor: "var(--qp-accent-default)" }}
            aria-hidden="true"
          />
          <span className="truncate">
            {hotkeyLabel
              ? t(
                  `点击穿透中 · 按 ${hotkeyLabel} 或托盘取消穿透`,
                  `Click-through ON · ${hotkeyLabel} or Tray to restore`,
                )
              : t(
                  "点击穿透中 · 右键系统托盘「取消点击穿透」恢复",
                  "Click-through ON · Use system tray to restore",
                )}
          </span>
        </div>
      ) : null}
      </div>

      {/* 无底板、整体等比缩放的只读键盘内容区（容器底板按键帽形状镂空，与键帽透明度完全解耦） */}
      <div
        ref={bodyRef}
        className="qp-ref-body relative flex min-h-0 flex-1 items-center justify-center overflow-hidden"
        style={
          {
            backgroundColor: "transparent",
            border: bodyOnlyBorder,
            borderRadius: bodyOnlyBorder ? "var(--qp-radius-control)" : undefined,
            "--qp-ref-keycap-opacity": effectiveKeycapAlpha,
            "--qp-ref-bound-keycap-opacity": effectiveBoundKeycapAlpha,
            "--qp-ref-keycap-bg-pct": `${Math.round(effectiveKeycapAlpha * 100)}%`,
            "--qp-ref-bound-keycap-bg-pct": `${Math.round(effectiveBoundKeycapAlpha * 100)}%`,
          } as React.CSSProperties
        }
      >
        {effectiveContainerBgPct > 0 ? (
          <svg
            className="pointer-events-none absolute inset-0 h-full w-full"
            aria-hidden="true"
          >
            <defs>
              <mask id={cutoutMaskId}>
                <rect width="100%" height="100%" fill="white" />
                {keycapCutouts.map((c, idx) => (
                  <rect
                    key={idx}
                    x={c.x}
                    y={c.y}
                    width={c.w}
                    height={c.h}
                    rx={c.rx}
                    ry={c.rx}
                    fill="black"
                  />
                ))}
              </mask>
            </defs>
            <rect
              width="100%"
              height="100%"
              fill={`color-mix(in srgb, var(--qp-bg-app) ${effectiveContainerBgPct}%, transparent)`}
              mask={`url(#${cutoutMaskId})`}
            />
          </svg>
        ) : null}
        {keymap ? (
          <div
            className="qp-ref-scale-frame relative z-10"
            style={{
              width: `${sizePlan.scaledKeyboardWidth}px`,
              height: `${sizePlan.scaledKeyboardHeight}px`,
              overflow: "hidden",
              position: "relative",
            }}
          >
            <div
              ref={keyboardMeasureRef}
              className="qp-ref-bare-keyboard"
              style={{
                width: `${naturalKbWidth}px`,
                height: `${naturalKbHeight}px`,
                transform:
                  sizePlan.scaleFactor < 1
                    ? `scale(${sizePlan.scaleFactor})`
                    : undefined,
                transformOrigin: "top left",
              }}
            >
              <KeyboardView
                layout={layout}
                activeMods={activeMods}
                layerBindings={layerBindings}
                allBindings={keymap.bindings}
                activeLayoutLayer={effectiveLayoutLayer}
                onLayerSwitchKeyClick={(targetLayer) =>
                  setActiveLayoutLayer((prev) =>
                    prev === targetLayer ? 0 : targetLayer,
                  )
                }
                selectedCode={editingPopover?.keyDef.code ?? null}
                onSelectKey={(code, _keyId, anchorEl) => {
                  if (
                    isStorePreview ||
                    readOnlyEditing ||
                    !onSaveBinding ||
                    !anchorEl
                  ) {
                    return;
                  }
                  const keyDef = findKeyDef(layout, code) ?? {
                    code,
                    label: code.replace(/^Key/, "").replace(/^Digit/, ""),
                    x: 0,
                    y: 0,
                    w: 1,
                    h: 1,
                  };
                  const normalizedLayer = normalizeModifiers(activeMods);
                  if (onEditBindingViaPopover) {
                    const rect = anchorEl.getBoundingClientRect();
                    onEditBindingViaPopover({
                      code: keyDef.code,
                      label: keyDef.label,
                      layer: normalizedLayer,
                      keymapJson: JSON.stringify(keymap),
                      locale,
                      themeVariant,
                      existingCategories,
                      categorySlots,
                      anchor: {
                        x: rect.left,
                        y: rect.top,
                        width: rect.width,
                        height: rect.height,
                      },
                    });
                    return;
                  }
                  onRequestFocus?.();
                  setEditingPopover({
                    anchorEl,
                    layer: normalizedLayer,
                    keyDef,
                  });
                }}
                disabled={false}
                compactMode={deviceSettings.compactMode}
                sparseLayerCompact={deviceSettings.sparseLayerCompact}
                sparseLayerThreshold={deviceSettings.sparseLayerThreshold}
                showSubLabels={deviceSettings.showSubLabels}
                showTransparentBindings={deviceSettings.showTransparentBindings}
                fourCharMode={deviceSettings.fourCharMode}
                compactModifierBadge={deviceSettings.compactModifierBadge}
                defaultLocale={keymap.defaultLocale}
                showCategoryColors
                categoryColors={keymap.categoryColors}
                categorySlots={categorySlots}
                themeVariant={themeVariant}
                keycapStyle={deviceSettings.keycapStyle}
                boundKeyStyle={deviceSettings.boundKeyStyle}
                keycapRadius={deviceSettings.keycapRadius}
                keyGap={deviceSettings.keyGap}
                keyLabelFont={deviceSettings.keyLabelFont}
                keyActionFont={deviceSettings.keyActionFont}
                keyboardScale={deviceSettings.keyboardScale}
                keycapGrid={deviceSettings.keycapGrid}
                searchActive={Boolean(query.trim())}
                searchMatches={searchMatches}
                radarHighlightCode={liveHitCode}
                pressedCodes={pressedCodesSet}
              />
            </div>
          </div>
        ) : (
          <p className="qp-caption m-0">
            {t(
              "暂无可查阅的键位表，请返回编辑模式新建或从商店导入。",
              "No keymap available. Return to Editor to create or import one.",
            )}
          </p>
        )}
      </div>

      {editingPopover && keymap && onSaveBinding && onDeleteBinding ? (
        <KeyBindingPopover
          anchorEl={editingPopover.anchorEl}
          layer={editingPopover.layer}
          keyDef={editingPopover.keyDef}
          initialBinding={findBinding(
            keymap,
            editingPopover.layer,
            editingPopover.keyDef.code,
          )}
          defaultLocale={keymap.defaultLocale}
          categoryLabels={keymap.categoryLabels}
          existingCategories={existingCategories}
          locale={locale}
          categoryColors={keymap.categoryColors}
          categorySlots={categorySlots}
          onChangeCategoryColor={onChangeCategoryColor}
          onChangeCategoryLabel={onChangeCategoryLabel}
          onSave={async (payload) => {
            const res = await onSaveBinding(
              editingPopover.layer,
              editingPopover.keyDef.code,
              payload,
            );
            if (res.ok) {
              setEditingPopover(null);
              onReleaseFocus();
            }
            return res;
          }}
          onDelete={async () => {
            const res = await onDeleteBinding(
              editingPopover.layer,
              editingPopover.keyDef.code,
            );
            if (res.ok) {
              setEditingPopover(null);
              onReleaseFocus();
            }
            return res;
          }}
          onClose={() => {
            setEditingPopover(null);
            onReleaseFocus();
          }}
          onDiscardAndRefresh={() => {
            setEditingPopover(null);
            onReleaseFocus();
          }}
        />
      ) : null}
    </div>
  );
}
