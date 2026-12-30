import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Copy,
  Database,
  Download,
  FolderOpen,
  Image as ImageIcon,
  Keyboard,
  Palette,
  RotateCcw,
  SlidersHorizontal,
  Undo2,
  X,
} from "lucide-react";
import {
  DEFAULT_REFERENCE_HOTKEY,
  REFERENCE_HOTKEY_CANDIDATES,
  formatKeyboardEventToReferenceHotkey,
} from "@mamekeynote/core";
import {
  COLOR_SCHEMES,
  SCHEME_LABELS,
  type ColorScheme,
  type ThemeVariantPreference,
} from "../theme/presets.js";
import { deriveThemeTokens } from "../theme/derive.js";
import {
  DEFAULT_THEME_PREFERENCES,
  resolveThemeVariant,
  type ThemePreferences,
} from "../theme/themeController.js";
import {
  QuietBadge,
  QuietButton,
  QuietInput,
  QuietKbd,
  QuietSection,
  QuietSegmented,
  QuietTextarea,
  QuietSettingRow,
  QuietSwitch,
} from "../shared/index.js";
import {
  clampUiFontSize,
  clampUiScale,
  DEFAULT_DEVICE_SETTINGS,
  DEFAULT_HEADER_GLASS,
  DEFAULT_KEYCAP_GLASS,
  DEFAULT_KEYCAP_SCALE_PROFILES,
  DEFAULT_UI_FONT_SIZE,
  exportPersonalizationJson,
  matchPersonalizationPreset,
  MAX_UI_FONT_SIZE,
  MAX_UI_SCALE,
  MIN_UI_FONT_SIZE,
  MIN_UI_SCALE,
  parsePersonalizationJson,
  PERSONALIZATION_PRESETS,
  type DeviceSettings,
  type ExportImageScale,
  type ExportImageTheme,
  type CloseWindowBehavior,
  type FontSetting,
  type NavPosition,
  type UiMotionPreference,
} from "../utils/deviceSettings.js";
import {
  filterSettingsCatalog,
  findSettingsCatalogItem,
  normalizeSettingsSection,
  type SettingsSection,
} from "../utils/settingsCatalog.js";
import {
  clampKeycapRadius,
  clampKeyGap,
  clampListColumns,
  clampSparseLayerThreshold,
  MAX_KEYCAP_RADIUS,
  MAX_KEY_GAP,
  MAX_LIST_COLUMNS,
  MAX_SPARSE_LAYER_THRESHOLD,
  MIN_KEYCAP_RADIUS,
  MIN_KEY_GAP,
  MIN_LIST_COLUMNS,
  MIN_SPARSE_LAYER_THRESHOLD,
  type AppLocale,
  type BoundKeyVisualStyle,
  type KeycapVisualStyle,
  type ListItemVisualStyle,
} from "@mamekeynote/core";
import { pickText, useLocale } from "../i18n/index.js";
import { FontPickerInput } from "./FontPickerInput.js";
import { KeycapGridDesigner } from "./KeycapGridDesigner.js";
import { KeycapStylePreview } from "./KeycapStylePreview.js";
import { ReferenceAppearancePanel } from "./ReferenceAppearancePanel.js";
import { resolveKeycapsStickyLayout } from "../utils/settingsStickyLayout.js";
import { resolveKeyboardUnitPx } from "@mamekeynote/core";
import { queryBrowserSystemFonts } from "../utils/systemFonts.js";
import {
  APP_SHORTCUT_ACTIONS,
  APP_SHORTCUT_GROUPS,
  eventToShortcutCombo,
  resetAllShortcuts,
  setShortcut,
  SHORTCUT_GROUP_LABELS_EN,
  useShortcuts,
  type AppShortcutActionId,
} from "../utils/shortcutStore.js";

export interface SettingsViewProps {
  themePrefs: ThemePreferences;
  onChangeVariant: (variant: ThemeVariantPreference) => void;
  onChangeScheme: (scheme: ColorScheme) => void;
  dataDir: string | null;
  isPortable?: boolean;
  canChooseDataDir: boolean;
  canResetDataDir: boolean;
  /** 宿主是否支持自动历史快照（网页版内存存储不支持时隐藏快照设置） */
  canAutoSnapshot?: boolean;
  onChooseDataDir: () => void;
  onResetDataDir: () => void;
  deviceSettings?: DeviceSettings;
  onChangeDeviceSettings?: (patch: Partial<DeviceSettings>) => void;
  /** 查阅窗口全局热键 */
  referenceHotkey?: string;
  referenceHotkeyError?: string | null;
  referenceHotkeyConflict?: string | null;
  onChangeReferenceHotkey?: (combo: string) => void;
  /** 查阅窗口全局透明度（25–100，默认 94） */
  referenceOpacity?: number;
  onChangeReferenceOpacity?: (nextOpacity: number) => void;
  /** 查阅窗口整体缩放百分比（70–100，步长 5，默认 100） */
  referenceWindowScale?: number;
  onChangeReferenceWindowScale?: (nextScale: number) => void;
  /** 查阅窗口闲置折叠胶囊（默认关闭） */
  referenceIdleCollapse?: boolean;
  onChangeReferenceIdleCollapse?: (next: boolean) => void;
  /** 查阅窗口锁定当前软件（阻止自动切表） */
  referenceLocked?: boolean;
  onChangeReferenceLocked?: (next: boolean) => void;
  /** 查阅窗口自动随前台软件切表 */
  referenceAutoSwitch?: boolean;
  onChangeReferenceAutoSwitch?: (next: boolean) => void;
  /** 查阅窗口鼠标点击穿透（会话态） */
  referenceClickThrough?: boolean;
  onChangeReferenceClickThrough?: (next: boolean) => void;
  /** 桌面端：是否支持最小化到系统托盘（显示「关闭窗口时的行为」设置项） */
  canMinimizeToTray?: boolean;
  /** 桌面端支持开关编辑窗口系统阴影 */
  canConfigureEditorShadow?: boolean;
  /** 桌面端：开机自启动真实状态与修改回调 */
  autostartStatus?: {
    readonly enabled: boolean;
    readonly silent: boolean;
    readonly supported: boolean;
  } | null;
  autostartBusy?: boolean;
  autostartError?: string | null;
  onChangeAutostart?: (enabled: boolean, silent: boolean) => void;
  onResetDeviceSettings?: () => void;
  listSystemFonts?: () => Promise<string[]>;
  /** 受控分区，供全局搜索/页面跳转定位。 */
  activeSection?: SettingsSection;
  onSectionChange?: (section: SettingsSection) => void;
  /** 需要在本页滚动并短暂高亮的设置项 id。 */
  highlightedSettingId?: string | null;
}

type ResetScope = "appearance" | "keycaps" | "export" | "shortcuts" | "all";

interface ResetUndoSnapshot {
  readonly scope: ResetScope;
  readonly label: string;
  readonly devicePatch?: Partial<DeviceSettings>;
  readonly themePrefs?: ThemePreferences;
  readonly shortcuts?: Record<AppShortcutActionId, string | null>;
}

const APPEARANCE_KEYS: readonly (keyof DeviceSettings)[] = [
  "locale",
  "navPosition",
  "uiMotion",
  "uiFontFamily",
  "monoFontFamily",
  "uiFontSize",
  "uiScale",
  "autoCheckUpdates",
];

const KEYCAPS_KEYS: readonly (keyof DeviceSettings)[] = [
  "keycapStyle",
  "boundKeyStyle",
  "keycapRadius",
  "keyGap",
  "keyboardScale",
  "keycapGrid",
  "keyLabelFont",
  "keyActionFont",
  "listFont",
  "showSubLabels",
  "compactMode",
  "sparseLayerCompact",
  "sparseLayerThreshold",
  "listItemStyle",
  "compactList",
  "listColumns",
  "omitModifierPrefix",
  "showCategoryDot",
  "showLayerCounts",
  "fourCharMode",
  "compactModifierBadge",
  "showMouseIcons",
  "showTransparentBindings",
];

const EXPORT_KEYS: readonly (keyof DeviceSettings)[] = [
  "exportScale",
  "exportTheme",
  "showNotes",
];

function pickDeviceSettingsPatch(
  source: DeviceSettings,
  keys: readonly (keyof DeviceSettings)[],
): Partial<DeviceSettings> {
  const out: Record<string, unknown> = {};
  for (const key of keys) {
    out[key] = source[key];
  }
  return out as Partial<DeviceSettings>;
}

export function SettingsView({
  themePrefs,
  onChangeVariant,
  onChangeScheme,
  dataDir,
  isPortable = false,
  canChooseDataDir,
  canResetDataDir,
  canAutoSnapshot = true,
  onChooseDataDir,
  onResetDataDir,
  deviceSettings,
  onChangeDeviceSettings,
  referenceHotkey = DEFAULT_REFERENCE_HOTKEY,
  referenceHotkeyError = null,
  referenceHotkeyConflict = null,
  onChangeReferenceHotkey,
  referenceOpacity = 94,
  onChangeReferenceOpacity,
  referenceWindowScale = 100,
  onChangeReferenceWindowScale,
  referenceIdleCollapse = false,
  onChangeReferenceIdleCollapse,
  referenceLocked = false,
  onChangeReferenceLocked,
  referenceAutoSwitch = true,
  onChangeReferenceAutoSwitch,
  referenceClickThrough = false,
  onChangeReferenceClickThrough,
  canMinimizeToTray = false,
  canConfigureEditorShadow = false,
  autostartStatus = null,
  autostartBusy = false,
  autostartError = null,
  onChangeAutostart,
  onResetDeviceSettings,
  listSystemFonts,
  activeSection,
  onSectionChange,
  highlightedSettingId,
}: SettingsViewProps) {
  const locale = useLocale();
  const t = (zh: string, en: string) => pickText(locale, zh, en);
  const switchIdBase = useId();
  const shortcuts = useShortcuts();
  const [internalSection, setInternalSection] =
    useState<SettingsSection>("appearance");
  const section = normalizeSettingsSection(activeSection ?? internalSection);
  const [filterQuery, setFilterQuery] = useState("");
  const [localHighlight, setLocalHighlight] = useState<string | null>(null);
  const highlightTarget = highlightedSettingId ?? localHighlight;
  const contentRef = useRef<HTMLDivElement | null>(null);
  const narrowPreviewRef = useRef<HTMLDivElement | null>(null);
  const narrowSummaryBarRef = useRef<HTMLDivElement | null>(null);
  const [narrowPreviewExpanded, setNarrowPreviewExpanded] = useState(true);
  const [advancedKeycapsOpen, setAdvancedKeycapsOpen] = useState(false);
  const [advancedDataOpen, setAdvancedDataOpen] = useState(false);
  const [confirmResetDir, setConfirmResetDir] = useState(false);
  const [boxInspectorHost, setBoxInspectorHost] =
    useState<HTMLDivElement | null>(null);
  const [contentSize, setContentSize] = useState<{
    readonly width: number;
    readonly height: number;
  }>({ width: 1000, height: 700 });
  const [measuredSummaryHeight, setMeasuredSummaryHeight] = useState<
    number | undefined
  >(undefined);

  useEffect(() => {
    const el = contentRef.current;
    if (!el) return;
    const sync = () => {
      const rect = el.getBoundingClientRect();
      const w = Math.round(rect.width || el.clientWidth);
      const h = Math.round(rect.height || el.clientHeight);
      if (w > 0 || h > 0) {
        setContentSize((prev) =>
          prev.width === w && prev.height === h ? prev : { width: w, height: h },
        );
      }
    };
    sync();
    if (typeof ResizeObserver !== "undefined") {
      const ro = new ResizeObserver(sync);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener("resize", sync);
    return () => window.removeEventListener("resize", sync);
  }, [section]);

  const stickyPlan = useMemo(
    () =>
      resolveKeycapsStickyLayout({
        contentWidth: contentSize.width,
        viewportHeight: contentSize.height,
        narrowPreviewExpanded,
        measuredStickyHeightPx: measuredSummaryHeight,
      }),
    [
      contentSize.height,
      contentSize.width,
      measuredSummaryHeight,
      narrowPreviewExpanded,
    ],
  );

  // 窄布局下测量吸顶一行摘要条的实际高度，超 30% 时自动降级取消吸顶
  useEffect(() => {
    if (stickyPlan.mode !== "narrow") return;
    const bar = narrowSummaryBarRef.current;
    if (!bar) return;
    const h = Math.round(bar.getBoundingClientRect().height);
    if (h > 0 && h !== measuredSummaryHeight) {
      setMeasuredSummaryHeight(h);
    }
  }, [measuredSummaryHeight, stickyPlan.mode, section]);

  // 切到宽布局时重置窄布局展开态；展开期间点击下方设置项不自动收起，仅点击「收起预览」或切换页面时收起
  useEffect(() => {
    if (highlightedSettingId === "fonts.keycapGrid" || highlightedSettingId === "personalization.sparseLayerThreshold") setAdvancedKeycapsOpen(true);
    if (highlightedSettingId === "data.autoSnapshot") setAdvancedDataOpen(true);
  }, [highlightedSettingId]);

  useEffect(() => {
    if (stickyPlan.mode === "wide" && narrowPreviewExpanded) {
      setNarrowPreviewExpanded(false);
    }
  }, [narrowPreviewExpanded, stickyPlan.mode]);

  const [pendingResetScope, setPendingResetScope] = useState<ResetScope | null>(
    null,
  );
  const [recordingReferenceHotkey, setRecordingReferenceHotkey] =
    useState(false);
  const [referenceHotkeyRecordHint, setReferenceHotkeyRecordHint] = useState<
    string | null
  >(null);

  useEffect(() => {
    if (!recordingReferenceHotkey || !onChangeReferenceHotkey) return;
    const onKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (
        e.code === "Escape" &&
        !e.ctrlKey &&
        !e.altKey &&
        !e.shiftKey &&
        !e.metaKey
      ) {
        setRecordingReferenceHotkey(false);
        setReferenceHotkeyRecordHint(null);
        return;
      }
      const res = formatKeyboardEventToReferenceHotkey({
        code: e.code,
        key: e.key,
        ctrlKey: e.ctrlKey,
        altKey: e.altKey,
        shiftKey: e.shiftKey,
        metaKey: e.metaKey,
      });
      if (!res.ok) {
        if (res.error === "modifier_only") return;
        if (res.error === "missing_modifier") {
          setReferenceHotkeyRecordHint(
            t(
              "请至少按住一个修饰键（Ctrl / Alt / Shift / Win）再按主键",
              "Hold at least one modifier (Ctrl / Alt / Shift / Win) plus a key",
            ),
          );
          return;
        }
        setReferenceHotkeyRecordHint(
          t(
            "该按键暂不支持作为全局热键，请改用字母、数字、F1–F12、空格或符号键",
            "Unsupported key. Use A–Z, 0–9, F1–F12, Space, or punctuation keys",
          ),
        );
        return;
      }
      setRecordingReferenceHotkey(false);
      setReferenceHotkeyRecordHint(null);
      onChangeReferenceHotkey(res.combo);
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [recordingReferenceHotkey, onChangeReferenceHotkey, t]);
  const [undoSnapshot, setUndoSnapshot] = useState<ResetUndoSnapshot | null>(
    null,
  );

  useEffect(() => {
    if (!undoSnapshot) return;
    const timer = window.setTimeout(() => {
      setUndoSnapshot(null);
    }, 6000);
    return () => window.clearTimeout(timer);
  }, [undoSnapshot]);

  const changeSection = useCallback(
    (next: SettingsSection) => {
      const normalized = normalizeSettingsSection(next);
      setPendingResetScope(null);
      setNarrowPreviewExpanded(false);
      if (onSectionChange) onSectionChange(normalized);
      else setInternalSection(normalized);
    },
    [onSectionChange],
  );

  const filteredSettings = useMemo(
    () => filterSettingsCatalog(filterQuery).slice(0, 8),
    [filterQuery],
  );

  const jumpToSetting = useCallback(
    (id: string) => {
      const item = findSettingsCatalogItem(id);
      if (!item) return;
      changeSection(item.section);
      setFilterQuery("");
      setLocalHighlight(id);
    },
    [changeSection],
  );

  const [schemesOpen, setSchemesOpen] = useState(false);
  const [recordingId, setRecordingId] = useState<AppShortcutActionId | null>(
    null,
  );
  const [shortcutConflictNotice, setShortcutConflictNotice] = useState<{
    readonly combo: string;
    readonly targetLabel: string;
    readonly previousLabel: string;
  } | null>(null);
  const [systemFonts, setSystemFonts] = useState<string[]>([]);
  const [importBoxOpen, setImportBoxOpen] = useState(false);
  const [importDraft, setImportDraft] = useState("");
  const [portableNotice, setPortableNotice] = useState<{
    tone: "ready" | "danger";
    text: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    const loader = listSystemFonts ?? queryBrowserSystemFonts;
    void loader()
      .then((fonts) => {
        if (active) setSystemFonts(fonts);
      })
      .catch(() => {
        if (active) setSystemFonts([]);
      });
    return () => {
      active = false;
    };
  }, [listSystemFonts]);

  useEffect(() => {
    if (!highlightTarget) return;
    const item = findSettingsCatalogItem(highlightTarget);
    if (!item) return;
    changeSection(item.section);
    let clearTimer: number | undefined;
    const scrollTimer = window.setTimeout(() => {
      const root = contentRef.current;
      const target = root
        ? Array.from(root.querySelectorAll<HTMLElement>("[data-setting-id]")).find(
          (node) => node.dataset.settingId === highlightTarget,
        )
        : undefined;
      target?.scrollIntoView?.({ block: "center" });
      target?.classList.add("qp-setting-row-highlight");
      clearTimer = window.setTimeout(() => {
        target?.classList.remove("qp-setting-row-highlight");
        if (!highlightedSettingId) setLocalHighlight(null);
      }, 1500);
    }, 60);
    return () => {
      window.clearTimeout(scrollTimer);
      if (clearTimer !== undefined) window.clearTimeout(clearTimer);
    };
  }, [highlightTarget, highlightedSettingId, changeSection]);

  const updateFontField = (
    key: "keyLabelFont" | "keyActionFont" | "listFont",
    patch: Partial<FontSetting>,
  ) => {
    if (!deviceSettings || !onChangeDeviceSettings) return;
    onChangeDeviceSettings({
      [key]: { ...deviceSettings[key], ...patch },
    });
  };

  useEffect(() => {
    if (!recordingId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === "Escape") {
        setRecordingId(null);
        return;
      }
      if (
        e.key === "Backspace" &&
        !e.ctrlKey &&
        !e.altKey &&
        !e.shiftKey &&
        !e.metaKey
      ) {
        setShortcut(recordingId, null);
        setRecordingId(null);
        return;
      }
      const combo = eventToShortcutCombo(e);
      if (combo) {
        const existingConflict = APP_SHORTCUT_ACTIONS.find(
          (a) =>
            a.id !== recordingId &&
            shortcuts[a.id]?.toLowerCase() === combo.toLowerCase(),
        );
        if (existingConflict) {
          const targetMeta = APP_SHORTCUT_ACTIONS.find(
            (a) => a.id === recordingId,
          );
          setShortcutConflictNotice({
            combo,
            targetLabel: targetMeta
              ? locale === "en"
                ? targetMeta.labelEn
                : targetMeta.label
              : recordingId,
            previousLabel:
              locale === "en"
                ? existingConflict.labelEn
                : existingConflict.label,
          });
        } else {
          setShortcutConflictNotice(null);
        }
        setShortcut(recordingId, combo);
        setRecordingId(null);
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [locale, recordingId, shortcuts]);

  // 快捷键冲突映射：检测被 2 个以上动作同时绑定的组合键
  const shortcutConflicts = useMemo(() => {
    const byCombo = new Map<string, AppShortcutActionId[]>();
    for (const action of APP_SHORTCUT_ACTIONS) {
      const combo = shortcuts[action.id]?.trim();
      if (!combo) continue;
      const key = combo.toLowerCase();
      const list = byCombo.get(key) ?? [];
      list.push(action.id);
      byCombo.set(key, list);
    }
    const conflicts = new Map<AppShortcutActionId, string[]>();
    for (const ids of byCombo.values()) {
      if (ids.length < 2) continue;
      for (const id of ids) {
        const others = ids
          .filter((otherId) => otherId !== id)
          .map((otherId) => {
            const meta = APP_SHORTCUT_ACTIONS.find((a) => a.id === otherId);
            return meta
              ? locale === "en"
                ? meta.labelEn
                : meta.label
              : otherId;
          });
        conflicts.set(id, others);
      }
    }
    return conflicts;
  }, [locale, shortcuts]);

  const sections: { id: SettingsSection; label: string; icon: ReactNode }[] = [
    { id: "appearance", label: t("界面", "Interface"), icon: <Palette size={15} /> },
    { id: "keycaps", label: t("键帽与布局", "Keycaps & Layout"), icon: <SlidersHorizontal size={15} /> },
    { id: "export", label: t("导出", "Export"), icon: <ImageIcon size={15} /> },
    { id: "data", label: t("数据", "Data"), icon: <Database size={15} /> },
    { id: "shortcuts", label: t("快捷键", "Shortcuts"), icon: <Keyboard size={15} /> },
  ];

  const getResetScopeLabel = (scope: ResetScope): string => {
    switch (scope) {
      case "appearance":
        return t("界面设置", "Interface settings");
      case "keycaps":
        return t("键帽与布局设置", "Keycaps & Layout settings");
      case "export":
        return t("导出设置", "Export settings");
      case "shortcuts":
        return t("应用快捷键", "App shortcuts");
      case "all":
        return t("全部设置", "All settings");
    }
  };

  const executeReset = (scope: ResetScope) => {
    const label = getResetScopeLabel(scope);
    if (scope === "appearance") {
      setUndoSnapshot({
        scope,
        label,
        devicePatch: deviceSettings
          ? pickDeviceSettingsPatch(deviceSettings, APPEARANCE_KEYS)
          : undefined,
        themePrefs: { ...themePrefs },
      });
      onChangeVariant(DEFAULT_THEME_PREFERENCES.variant);
      onChangeScheme(DEFAULT_THEME_PREFERENCES.scheme);
      if (onChangeDeviceSettings) {
        onChangeDeviceSettings(
          pickDeviceSettingsPatch(DEFAULT_DEVICE_SETTINGS, APPEARANCE_KEYS),
        );
      }
    } else if (scope === "keycaps") {
      if (deviceSettings && onChangeDeviceSettings) {
        setUndoSnapshot({
          scope,
          label,
          devicePatch: pickDeviceSettingsPatch(deviceSettings, KEYCAPS_KEYS),
        });
        onChangeDeviceSettings(
          pickDeviceSettingsPatch(DEFAULT_DEVICE_SETTINGS, KEYCAPS_KEYS),
        );
      }
    } else if (scope === "export") {
      if (deviceSettings && onChangeDeviceSettings) {
        setUndoSnapshot({
          scope,
          label,
          devicePatch: pickDeviceSettingsPatch(deviceSettings, EXPORT_KEYS),
        });
        onChangeDeviceSettings(
          pickDeviceSettingsPatch(DEFAULT_DEVICE_SETTINGS, EXPORT_KEYS),
        );
      }
    } else if (scope === "shortcuts") {
      setRecordingId(null);
      setUndoSnapshot({
        scope,
        label,
        shortcuts: { ...shortcuts },
      });
      resetAllShortcuts();
    } else if (scope === "all") {
      setRecordingId(null);
      setUndoSnapshot({
        scope,
        label,
        devicePatch: deviceSettings ? { ...deviceSettings } : undefined,
        themePrefs: { ...themePrefs },
        shortcuts: { ...shortcuts },
      });
      onChangeVariant(DEFAULT_THEME_PREFERENCES.variant);
      onChangeScheme(DEFAULT_THEME_PREFERENCES.scheme);
      onResetDeviceSettings?.();
      resetAllShortcuts();
    }
    setPendingResetScope(null);
  };

  const handleUndoReset = () => {
    if (!undoSnapshot) return;
    if (undoSnapshot.themePrefs) {
      onChangeVariant(undoSnapshot.themePrefs.variant);
      onChangeScheme(undoSnapshot.themePrefs.scheme);
    }
    if (undoSnapshot.devicePatch && onChangeDeviceSettings) {
      onChangeDeviceSettings(undoSnapshot.devicePatch);
    }
    if (undoSnapshot.shortcuts) {
      for (const [id, combo] of Object.entries(undoSnapshot.shortcuts)) {
        setShortcut(id as AppShortcutActionId, combo);
      }
    }
    setUndoSnapshot(null);
  };

  const renderConfirmResetBar = (scope: ResetScope) => {
    if (pendingResetScope !== scope) return null;
    const scopeLabel = getResetScopeLabel(scope);
    return (
      <div
        role="alert"
        data-testid={`reset-confirm-${scope}`}
        className="qp-reset-confirm-bar"
      >
        <span className="min-w-0 flex-1 text-xs font-medium">
          {scope === "all"
            ? t(
              "确认重置「全部设置」（含界面、键帽与布局、导出及快捷键）为默认值？",
              "Reset ALL settings (Interface, Keycaps & Layout, Export, and Shortcuts) to defaults?",
            )
            : t(
              `确认将「${scopeLabel}」恢复为默认值？（不影响其他分组）`,
              `Reset "${scopeLabel}" to defaults? (Other sections remain untouched)`,
            )}
        </span>
        <div className="flex shrink-0 items-center gap-2">
          <QuietButton
            size="sm"
            variant="danger"
            onClick={() => executeReset(scope)}
          >
            {t("确认重置", "Confirm Reset")}
          </QuietButton>
          <QuietButton
            size="sm"
            variant="ghost"
            onClick={() => setPendingResetScope(null)}
          >
            {t("取消", "Cancel")}
          </QuietButton>
        </div>
      </div>
    );
  };

  const switchRow = (
    key: keyof DeviceSettings,
    title: string,
    description?: string,
    dataSettingId?: string,
  ): ReactNode => {
    if (!deviceSettings || !onChangeDeviceSettings) return null;
    const id = `${switchIdBase}-${String(key)}`;
    return (
      <QuietSettingRow
        dataSettingId={dataSettingId}
        title={title}
        description={description}
        htmlFor={id}
        control={
          <QuietSwitch
            id={id}
            checked={Boolean(deviceSettings[key])}
            label={title}
            onChange={(next) =>
              onChangeDeviceSettings({ [key]: next })
            }
          />
        }
      />
    );
  };

  return (
    <div className="qp-settings-root flex min-h-0 flex-1 flex-col gap-3">
      {/* 压缩单行页首：标题 + 筛选框 + 明确范围的全局重置 */}
      <header className="qp-settings-header relative z-20">
        <h1 className="qp-page-title m-0 shrink-0">
          {t("设置与外观", "Settings & Appearance")}
        </h1>

        <div className="relative min-w-[200px] max-w-sm flex-1">
          <QuietInput
            aria-label={t("筛选设置项", "Filter settings")}
            placeholder={t(
              "筛选设置项（中英文或关键词）...",
              "Filter settings (name or keyword)...",
            )}
            value={filterQuery}
            onChange={(e) => setFilterQuery(e.target.value)}
          />
          {filterQuery.trim() && filteredSettings.length > 0 ? (
            <div
              role="listbox"
              aria-label={t("设置项筛选结果", "Filtered settings")}
              className="qp-menu qp-menu-popover top-full left-0 mt-1 w-full"
            >
              {filteredSettings.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="option"
                  aria-selected={false}
                  onClick={() => jumpToSetting(item.id)}
                  className="qp-menu-item"
                >
                  <span className="min-w-0 flex-1 truncate">
                    {locale === "en" ? item.titleEn : item.title}
                  </span>
                  <span className="qp-caption shrink-0">
                    {sections.find((s) => s.id === item.section)?.label}
                  </span>
                </button>
              ))}
            </div>
          ) : null}
        </div>

        {onResetDeviceSettings ? (
          <QuietButton
            size="sm"
            variant="ghost"
            icon={<RotateCcw size={13} />}
            onClick={() =>
              setPendingResetScope((prev) => (prev === "all" ? null : "all"))
            }
            data-testid="reset-all-settings-btn"
          >
            {t("重置全部设置", "Reset all settings")}
          </QuietButton>
        ) : null}
      </header>

      {renderConfirmResetBar("all")}

      {undoSnapshot ? (
        <div
          role="status"
          data-testid="reset-undo-bar"
          className="qp-reset-undo-bar"
        >
          <span className="min-w-0 flex-1 text-xs font-medium">
            {t(
              `已将「${undoSnapshot.label}」恢复为默认值`,
              `Restored "${undoSnapshot.label}" to defaults`,
            )}
          </span>
          <QuietButton
            size="sm"
            variant="secondary"
            icon={<Undo2 size={13} />}
            onClick={handleUndoReset}
            data-testid="reset-undo-btn"
          >
            {t("撤销", "Undo")}
          </QuietButton>
          <button
            type="button"
            aria-label={t("关闭提示", "Dismiss")}
            onClick={() => setUndoSnapshot(null)}
            className="qp-icon-hit-btn"
          >
            <X size={14} aria-hidden="true" />
          </button>
        </div>
      ) : null}

      <div className="qp-settings-body">
        {/* 响应式设置分类导航：>=1024px 按语言自适应紧凑侧栏（112–168px）；<1024px 顶部单行横向分页签 */}
        <nav
          aria-label={t("设置分类", "Settings sections")}
          className="qp-settings-nav"
        >
          {sections.map((s) => (
            <button
              key={s.id}
              type="button"
              aria-current={section === s.id ? "page" : undefined}
              onClick={() => changeSection(s.id)}
              className={`qp-settings-nav-item ${section === s.id ? "qp-settings-nav-item-active" : ""
                }`}
            >
              {s.icon}
              <span className="truncate">{s.label}</span>
            </button>
          ))}
        </nav>

        {/* 主内容区 */}
        <div
          ref={contentRef}
          className="flex min-h-0 min-w-0 flex-1 flex-col gap-3 overflow-y-auto pr-1"
        >
          {/* 1. 界面（外观、主题、导航、全局字体与缩放） */}
          {section === "appearance" ? (
            <div className="qp-settings-col-limit flex flex-col gap-3">
              {renderConfirmResetBar("appearance")}
              <QuietSection
                title={t("界面外观与主题色卡", "Interface & Themes")}
                action={
                  <QuietButton
                    size="sm"
                    variant="ghost"
                    icon={<RotateCcw size={13} />}
                    onClick={() =>
                      setPendingResetScope((prev) =>
                        prev === "appearance" ? null : "appearance",
                      )
                    }
                    data-testid="reset-section-appearance"
                  >
                    {t("恢复界面默认", "Reset interface")}
                  </QuietButton>
                }
              >
                {deviceSettings && onChangeDeviceSettings ? (
                  <QuietSettingRow
                    dataSettingId="appearance.locale"
                    title={t("界面语言", "Interface language")}
                    description={t(
                      "自动跟随系统，或切换中文 / English",
                      "Follow system or pick a language.",
                    )}
                    control={
                      <QuietSegmented<AppLocale>
                        ariaLabel={t("界面语言", "Interface language")}
                        value={deviceSettings.locale}
                        onChange={(nextLocale) =>
                          onChangeDeviceSettings({ locale: nextLocale })
                        }
                        options={[
                          { value: "auto", label: t("自动", "Auto") },
                          { value: "zh", label: "中文" },
                          { value: "en", label: "English" },
                        ]}
                      />
                    }
                  />
                ) : null}

                <QuietSettingRow
                  dataSettingId="appearance.variant"
                  title={t("外观模式", "Appearance")}
                  description={t(
                    "浅色、深色或自动跟随操作系统外观",
                    "Light, dark, or follow operating system",
                  )}
                  control={
                    <QuietSegmented<ThemeVariantPreference>
                      ariaLabel={t("外观模式", "Appearance")}
                      value={themePrefs.variant}
                      onChange={onChangeVariant}
                      options={[
                        { value: "auto", label: t("自动", "Auto") },
                        { value: "light", label: t("浅色", "Light") },
                        { value: "dark", label: t("深色", "Dark") },
                      ]}
                    />
                  }
                />

                {deviceSettings && onChangeDeviceSettings ? (
                  <QuietSettingRow
                    dataSettingId="appearance.uiMotion"
                    title={t("界面动画", "Interface animations")}
                    description={t(
                      "弹窗过渡、键帽按压手感、导航滑块与图标微动效；自动模式跟随系统“减弱动态效果”设置",
                      "Dialog transitions, tactile keycap press, sliding indicators, and icon motion. Follows system reduced-motion setting by default.",
                    )}
                    control={
                      <QuietSegmented<UiMotionPreference>
                        ariaLabel={t("界面动画", "Interface animations")}
                        value={deviceSettings.uiMotion}
                        onChange={(nextMotion) =>
                          onChangeDeviceSettings({ uiMotion: nextMotion })
                        }
                        options={[
                          { value: "auto", label: t("自动", "Auto") },
                          { value: "on", label: t("开启", "On") },
                          { value: "off", label: t("关闭", "Off") },
                        ]}
                      />
                    }
                  />
                ) : null}

                <div data-setting-id="appearance.scheme" className="qp-scheme-row-wrap">
                  <QuietSettingRow
                    title={t("主题配色", "Theme colors")}
                    description={t(
                      "选择强调色与界面配色方案（含 Argus Fluent）",
                      "Choose accent and surface color palette (including Argus Fluent)",
                    )}
                    control={
                      <button
                        type="button"
                        aria-expanded={schemesOpen}
                        aria-label={`${t("主题配色", "Theme colors")}：${themePrefs.scheme === "default"
                          ? t(SCHEME_LABELS[themePrefs.scheme], "Default")
                          : SCHEME_LABELS[themePrefs.scheme]
                          }`}
                        onClick={() => setSchemesOpen((v) => !v)}
                        className="qp-btn qp-btn-secondary qp-btn-sm min-h-[32px] justify-between gap-2 px-3"
                      >
                        <span className="flex items-center gap-1.5 truncate">
                          <span
                            className="inline-block h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{
                              backgroundColor: "var(--qp-accent-default)",
                            }}
                          />
                          <span>
                            {themePrefs.scheme === "default"
                              ? t(SCHEME_LABELS[themePrefs.scheme], "Default")
                              : SCHEME_LABELS[themePrefs.scheme]}
                          </span>
                        </span>
                        {schemesOpen ? (
                          <ChevronDown size={13} aria-hidden="true" />
                        ) : (
                          <ChevronRight size={13} aria-hidden="true" />
                        )}
                      </button>
                    }
                  />
                  {schemesOpen ? (
                    <div className="flex flex-wrap gap-2 pb-2.5 pt-1">
                      {COLOR_SCHEMES.map((scheme) => {
                        const tokens = deriveThemeTokens(
                          resolveThemeVariant(themePrefs.variant),
                          scheme,
                        );
                        const active = themePrefs.scheme === scheme;
                        return (
                          <button
                            key={scheme}
                            type="button"
                            aria-pressed={active}
                            onClick={() => onChangeScheme(scheme)}
                            title={
                              scheme === "default"
                                ? t(SCHEME_LABELS[scheme], "Default")
                                : SCHEME_LABELS[scheme]
                            }
                            className="flex min-h-[32px] items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium"
                            style={{
                              backgroundColor: tokens["--qp-bg-control"],
                              border: `1.5px solid ${active
                                ? tokens["--qp-accent-default"]
                                : tokens["--qp-border-default"]
                                }`,
                              color: tokens["--qp-text-primary"],
                            }}
                          >
                            <span
                              className="inline-block h-3 w-3 rounded-full"
                              style={{
                                backgroundColor: tokens["--qp-accent-default"],
                              }}
                            />
                            <span className="max-w-[11ch] truncate">
                              {scheme === "default"
                                ? t(SCHEME_LABELS[scheme], "Default")
                                : SCHEME_LABELS[scheme]}
                            </span>
                            {active ? <Check size={12} /> : null}
                          </button>
                        );
                      })}
                    </div>
                  ) : null}
                </div>

                {deviceSettings && onChangeDeviceSettings ? (
                  <>
                    <QuietSettingRow
                      dataSettingId="appearance.navPosition"
                      title={t("导航栏位置", "Navigation bar")}
                      description={t(
                        "侧边可伸缩导航轨，或横向顶部标签栏",
                        "Collapsible side rail or horizontal top tab bar",
                      )}
                      control={
                        <QuietSegmented<NavPosition>
                          ariaLabel={t("导航栏位置", "Navigation bar")}
                          value={deviceSettings.navPosition}
                          onChange={(navPosition) =>
                            onChangeDeviceSettings({ navPosition })
                          }
                          options={[
                            { value: "side", label: t("侧边", "Side") },
                            { value: "top", label: t("顶部", "Top") },
                          ]}
                        />
                      }
                    />
                    {canConfigureEditorShadow ? (
                      <QuietSettingRow
                        dataSettingId="appearance.editorWindowShadow"
                        title={t("编辑窗口阴影", "Editor window shadow")}
                        description={t(
                          "默认开启；关闭后不绘制系统阴影，并自动增强窗口外边框以清晰区分边界",
                          "On by default; turning off disables OS shadow and strengthens the window border for clear separation",
                        )}
                        control={
                          <QuietSwitch
                            label={t("编辑窗口阴影", "Editor window shadow")}
                            checked={deviceSettings.editorWindowShadow}
                            onChange={(editorWindowShadow) =>
                              onChangeDeviceSettings({ editorWindowShadow })
                            }
                          />
                        }
                      />
                    ) : null}
                    {switchRow(
                      "autoCheckUpdates",
                      t("启动时自动检查并下载更新", "Auto-check & download updates"),
                      t(
                        "进入桌面端后在后台静默检查并下载新版本安装包；就绪后顶栏版本号变为实色「安装新版本」按钮",
                        "Silently checks and downloads desktop updates in the background; titlebar pill highlights when ready to install",
                      ),
                      "appearance.autoCheckUpdates",
                    )}
                    {canMinimizeToTray ? (
                      <QuietSettingRow
                        dataSettingId="appearance.closeWindowBehavior"
                        title={t("关闭窗口时的行为", "When closing window")}
                        description={t(
                          "点击窗口关闭按钮时，选择每次弹窗询问、缩小到系统托盘驻留，或直接退出程序",
                          "Choose whether clicking close asks each time, minimizes to the system tray, or exits",
                        )}
                        control={
                          <QuietSegmented<CloseWindowBehavior>
                            ariaLabel={t("关闭窗口时的行为", "When closing window")}
                            value={deviceSettings.closeWindowBehavior}
                            onChange={(closeWindowBehavior) =>
                              onChangeDeviceSettings({ closeWindowBehavior })
                            }
                            options={[
                              { value: "ask", label: t("每次询问", "Ask") },
                              { value: "tray", label: t("缩小到托盘", "Tray") },
                              { value: "exit", label: t("直接退出", "Exit") },
                            ]}
                          />
                        }
                      />
                    ) : null}
                    {autostartStatus?.supported && onChangeAutostart ? (
                      <>
                        <QuietSettingRow
                          dataSettingId="appearance.autostart"
                          title={t("开机自动启动", "Launch on system startup")}
                          description={
                            autostartError
                              ? autostartError
                              : t(
                                  "Windows 登录系统时自动启动 MameKeyNote（兼容安装版与便携版，无需管理员权限）",
                                  "Automatically launch MameKeyNote on Windows sign-in (works for both installed and portable builds)",
                                )
                          }
                          control={
                            <QuietSwitch
                              label={t("开机自动启动", "Launch on system startup")}
                              checked={autostartStatus.enabled}
                              disabled={autostartBusy}
                              onChange={(enabled) =>
                                onChangeAutostart(
                                  enabled,
                                  enabled ? autostartStatus.silent || true : false,
                                )
                              }
                            />
                          }
                        />
                        {autostartStatus.enabled ? (
                          <QuietSettingRow
                            dataSettingId="appearance.autostartSilent"
                            title={t(
                              "自启时静默最小化到托盘",
                              "Start minimized to tray on startup",
                            )}
                            description={t(
                              "开机自启时不弹出主窗口，直接驻留系统托盘，随时通过托盘图标或全局热键唤起",
                              "Hide the main window into the system tray on auto-start until you open it or press the hotkey",
                            )}
                            control={
                              <QuietSwitch
                                label={t(
                                  "自启时静默最小化到托盘",
                                  "Start minimized to tray on startup",
                                )}
                                checked={autostartStatus.silent}
                                disabled={autostartBusy}
                                onChange={(silent) =>
                                  onChangeAutostart(true, silent)
                                }
                              />
                            }
                          />
                        ) : null}
                      </>
                    ) : null}
                  </>
                ) : null}
              </QuietSection>

              {deviceSettings && onChangeDeviceSettings ? (
                <QuietSection
                  title={t("全局界面字体与缩放", "Interface Typography & Scale")}
                  description={t(
                    "统一控制整个软件界面的字体、基础字号与显示缩放（不影响键帽内部网格字号）",
                    "Control font family, baseline font size, and UI zoom across the app",
                  )}
                >
                  <QuietSettingRow
                    dataSettingId="appearance.uiScale"
                    title={t("界面缩放", "Interface scale")}
                    description={t(
                      `按比例缩放文字与层级间距（${MIN_UI_SCALE}%–${MAX_UI_SCALE}%，默认 100%）`,
                      `Scale text and hierarchy (${MIN_UI_SCALE}%–${MAX_UI_SCALE}%, default 100%)`,
                    )}
                    control={
                      <div className="qp-setting-slider-ctrl">
                        <input
                          type="range"
                          aria-label={t("界面缩放", "Interface scale")}
                          min={MIN_UI_SCALE}
                          max={MAX_UI_SCALE}
                          step={5}
                          value={clampUiScale(deviceSettings.uiScale)}
                          onChange={(e) =>
                            onChangeDeviceSettings({
                              uiScale: clampUiScale(Number(e.target.value)),
                            })
                          }
                          className="qp-range"
                        />
                        <span className="qp-mono w-11 text-right text-xs font-semibold">
                          {clampUiScale(deviceSettings.uiScale)}%
                        </span>
                      </div>
                    }
                  />

                  <QuietSettingRow
                    dataSettingId="appearance.uiFontSize"
                    title={t("全局基础字号", "Base font size")}
                    description={t(
                      `基准 ${DEFAULT_UI_FONT_SIZE}px，标题与辅助字按比例变化（${MIN_UI_FONT_SIZE}–${MAX_UI_FONT_SIZE} px）`,
                      `Baseline ${DEFAULT_UI_FONT_SIZE}px; headings scale proportionally (${MIN_UI_FONT_SIZE}–${MAX_UI_FONT_SIZE} px)`,
                    )}
                    control={
                      <div className="qp-setting-slider-ctrl">
                        <input
                          type="range"
                          aria-label={t("全局基础字号", "Base font size")}
                          min={MIN_UI_FONT_SIZE}
                          max={MAX_UI_FONT_SIZE}
                          step={1}
                          value={clampUiFontSize(deviceSettings.uiFontSize)}
                          onChange={(e) =>
                            onChangeDeviceSettings({
                              uiFontSize: clampUiFontSize(
                                Number(e.target.value),
                              ),
                            })
                          }
                          className="qp-range"
                        />
                        <span className="qp-mono w-11 text-right text-xs font-semibold">
                          {clampUiFontSize(deviceSettings.uiFontSize)}px
                        </span>
                      </div>
                    }
                  />

                  <QuietSettingRow
                    dataSettingId="appearance.uiFontFamily"
                    title={t("界面字体", "Interface font")}
                    description={t(
                      "用于全软件菜单、按钮、侧栏与说明文字",
                      "Used across menus, buttons, sidebars, and descriptions",
                    )}
                    control={
                      <div className="w-full">
                        <FontPickerInput
                          ariaLabel={t("界面字体", "Interface font")}
                          fonts={systemFonts}
                          placeholder={t(
                            "默认（Segoe UI / 微软雅黑）",
                            "Default (Segoe UI)",
                          )}
                          value={deviceSettings.uiFontFamily}
                          onChange={(uiFontFamily) =>
                            onChangeDeviceSettings({ uiFontFamily })
                          }
                        />
                      </div>
                    }
                  />

                  <QuietSettingRow
                    dataSettingId="appearance.monoFontFamily"
                    title={t("等宽字体", "Monospace font")}
                    description={t(
                      "用于物理键码、存储路径与快捷键胶囊",
                      "Used for key codes, file paths, and shortcut badges",
                    )}
                    control={
                      <div className="w-full">
                        <FontPickerInput
                          ariaLabel={t("等宽字体", "Monospace font")}
                          fonts={systemFonts}
                          placeholder={t(
                            "默认（Cascadia Mono）",
                            "Default (Cascadia Mono)",
                          )}
                          value={deviceSettings.monoFontFamily}
                          onChange={(monoFontFamily) =>
                            onChangeDeviceSettings({ monoFontFamily })
                          }
                        />
                      </div>
                    }
                  />
                </QuietSection>
              ) : null}

              {onChangeReferenceWindowScale || onChangeReferenceIdleCollapse ? (
                <QuietSection
                  title={t("查阅状态（悬浮窗）", "Reference Mode (Floating Window)")}
                  description={t(
                    "仅作用于查阅模式的置顶悬浮键盘，不影响编辑工作台与键帽相对排版",
                    "Applies only to the floating Reference Mode window; does not change editor layout",
                  )}
                >
                  {deviceSettings && onChangeDeviceSettings ? (
                    <div className="py-1">
                      <ReferenceAppearancePanel
                        mode="settings"
                        showHeader={false}
                        showScope={false}
                        showTheme={false}
                        value={{
                          scope: "global",
                          themeVariant: resolveThemeVariant(themePrefs.variant),
                          colorScheme: themePrefs.scheme,
                          globalOpacity: referenceOpacity,
                          headerOpacity: deviceSettings.referenceHeaderOpacity,
                          containerOpacity: deviceSettings.referenceContainerOpacity,
                          keycapOpacity: deviceSettings.referenceKeycapOpacity,
                          unboundKeycapMinOpacity:
                            deviceSettings.referenceUnboundKeycapMinOpacity,
                          boundKeycapMinOpacity:
                            deviceSettings.referenceBoundKeycapMinOpacity,
                          windowScale: referenceWindowScale,
                          keyboardScale: deviceSettings.keyboardScale,
                          baseActionFontPx: deviceSettings.keyActionFont.sizePx,
                          baseLabelFontPx: deviceSettings.keyLabelFont.sizePx,
                          windowEffect: deviceSettings.referenceWindowEffect,
                          blurRadius: deviceSettings.referenceFrostBlurRadius,
                          frostOpacity: deviceSettings.referenceFrostOpacity,
                          frostTint: deviceSettings.referenceFrostTint,
                          frostCorner: deviceSettings.referenceFrostCorner,
                          headerGlass:
                            deviceSettings.referenceHeaderGlass ?? DEFAULT_HEADER_GLASS,
                          keycapGlass:
                            deviceSettings.referenceKeycapGlass ?? DEFAULT_KEYCAP_GLASS,
                          liveKeyPress: deviceSettings.referenceLiveKeyPress,
                        }}
                        onChange={(patch) => {
                          if (patch.themeVariant !== undefined) {
                            onChangeVariant(patch.themeVariant);
                          }
                          if (patch.colorScheme !== undefined) {
                            onChangeScheme(patch.colorScheme);
                          }
                          if (patch.globalOpacity !== undefined) {
                            onChangeReferenceOpacity?.(patch.globalOpacity);
                          }
                          if (patch.windowScale !== undefined) {
                            onChangeReferenceWindowScale?.(patch.windowScale);
                          }
                          const devPatch: Partial<DeviceSettings> = {
                            ...(patch.headerOpacity !== undefined
                              ? { referenceHeaderOpacity: patch.headerOpacity }
                              : {}),
                            ...(patch.containerOpacity !== undefined
                              ? { referenceContainerOpacity: patch.containerOpacity }
                              : {}),
                            ...(patch.keycapOpacity !== undefined
                              ? { referenceKeycapOpacity: patch.keycapOpacity }
                              : {}),
                            ...(patch.unboundKeycapMinOpacity !== undefined
                              ? {
                                  referenceUnboundKeycapMinOpacity:
                                    patch.unboundKeycapMinOpacity,
                                }
                              : {}),
                            ...(patch.boundKeycapMinOpacity !== undefined
                              ? {
                                  referenceBoundKeycapMinOpacity:
                                    patch.boundKeycapMinOpacity,
                                }
                              : {}),
                            ...(patch.keyboardScale !== undefined
                              ? { keyboardScale: patch.keyboardScale }
                              : {}),
                            ...(patch.windowEffect !== undefined
                              ? { referenceWindowEffect: patch.windowEffect }
                              : {}),
                            ...(patch.blurRadius !== undefined
                              ? { referenceFrostBlurRadius: patch.blurRadius }
                              : {}),
                            ...(patch.frostOpacity !== undefined
                              ? { referenceFrostOpacity: patch.frostOpacity }
                              : {}),
                            ...(patch.frostTint !== undefined
                              ? { referenceFrostTint: patch.frostTint }
                              : {}),
                            ...(patch.frostCorner !== undefined
                              ? { referenceFrostCorner: patch.frostCorner }
                              : {}),
                            ...(patch.headerGlass !== undefined
                              ? { referenceHeaderGlass: patch.headerGlass }
                              : {}),
                            ...(patch.keycapGlass !== undefined
                              ? { referenceKeycapGlass: patch.keycapGlass }
                              : {}),
                            ...(patch.liveKeyPress !== undefined
                              ? { referenceLiveKeyPress: patch.liveKeyPress }
                              : {}),
                          };
                          if (Object.keys(devPatch).length > 0) {
                            onChangeDeviceSettings(devPatch);
                          }
                        }}
                        onReset={() => {
                          onChangeReferenceOpacity?.(94);
                          onChangeReferenceWindowScale?.(100);
                          onChangeDeviceSettings({
                            referenceHeaderOpacity: 100,
                            referenceContainerOpacity: 100,
                            referenceKeycapOpacity: 100,
                            referenceUnboundKeycapMinOpacity: 15,
                            referenceBoundKeycapMinOpacity: 60,
                            referenceLiveKeyPress: false,
                            referenceWindowEffect: "none",
                            referenceFrostStrength: 35,
                            referenceFrostBlurRadius: 14,
                            referenceFrostOpacity: 100,
                            referenceFrostTint: "auto",
                            referenceFrostCorner: "round",
                            referenceHeaderGlass: DEFAULT_HEADER_GLASS,
                            referenceKeycapGlass: DEFAULT_KEYCAP_GLASS,
                          });
                        }}
                      />
                    </div>
                  ) : null}

                  {onChangeReferenceHotkey ? (
                    <QuietSettingRow
                      dataSettingId="reference.hotkey"
                      className="qp-setting-row-hotkey"
                      title={t("全局唤起热键", "Global toggle hotkey")}
                      description={t(
                        "在任意软件中一键切换查阅模式与恢复点击穿透；设置时会自动检测当前与已导入软件的快捷键冲突",
                        "Toggles Reference Mode & click-through from any app; checks conflicts against imported keymaps",
                      )}
                      control={
                        <div className="flex w-full flex-col items-end gap-1.5">
                          <div className="flex flex-wrap items-center justify-end gap-1.5">
                            {REFERENCE_HOTKEY_CANDIDATES.map((cand) => {
                              const isSelected =
                                !recordingReferenceHotkey &&
                                referenceHotkey === cand.combo;
                              return (
                                <button
                                  key={cand.combo}
                                  type="button"
                                  title={t(cand.reasonZh, cand.reasonEn)}
                                  onClick={() => {
                                    setRecordingReferenceHotkey(false);
                                    setReferenceHotkeyRecordHint(null);
                                    onChangeReferenceHotkey(cand.combo);
                                  }}
                                  className={`qp-btn qp-btn-sm ${isSelected
                                    ? "qp-btn-primary"
                                    : "qp-btn-secondary"
                                    }`}
                                >
                                  {cand.combo}
                                </button>
                              );
                            })}
                            {(() => {
                              const isCustomActive =
                                Boolean(referenceHotkey) &&
                                !REFERENCE_HOTKEY_CANDIDATES.some(
                                  (c) => c.combo === referenceHotkey,
                                );
                              return (
                                <button
                                  type="button"
                                  data-testid="reference-hotkey-custom-btn"
                                  aria-pressed={recordingReferenceHotkey}
                                  title={t(
                                    "点击后按下任意「修饰键 + 主键」自定义全局唤起热键，按 Esc 取消",
                                    "Click then press any modifier + key to set a custom global hotkey (Esc to cancel)",
                                  )}
                                  onClick={() => {
                                    setRecordingReferenceHotkey((prev) => !prev);
                                    setReferenceHotkeyRecordHint(null);
                                  }}
                                  className={`qp-btn qp-btn-sm ${
                                    recordingReferenceHotkey || isCustomActive
                                      ? "qp-btn-primary"
                                      : "qp-btn-secondary"
                                  }`}
                                >
                                  <Keyboard size={12} aria-hidden="true" />
                                  {recordingReferenceHotkey
                                    ? t(
                                        "请按下组合键（Esc 取消）",
                                        "Press combo (Esc to cancel)",
                                      )
                                    : isCustomActive
                                      ? `${t("自定义", "Custom")}: ${referenceHotkey}`
                                      : t("自定义录制", "Custom")}
                                </button>
                              );
                            })()}
                            {referenceHotkeyError ? (
                              <span
                                role="alert"
                                className="qp-caption text-right text-[11px] leading-snug"
                                style={{ color: "var(--qp-status-danger)" }}
                              >
                                {referenceHotkeyError}
                              </span>
                            ) : null}
                          </div>
                          {referenceHotkeyRecordHint ? (
                            <span
                              role="status"
                              className="qp-caption text-right text-[11px] leading-snug"
                              style={{ color: "var(--qp-status-warning)" }}
                            >
                              {referenceHotkeyRecordHint}
                            </span>
                          ) : null}
                          {referenceHotkeyConflict ? (
                            <span
                              role="status"
                              className="qp-caption text-right text-[11px] leading-snug"
                              style={{ color: "var(--qp-status-warning)" }}
                            >
                              {referenceHotkeyConflict}
                            </span>
                          ) : null}
                        </div>
                      }
                    />
                  ) : null}

                  {onChangeReferenceIdleCollapse ? (
                    <QuietSettingRow
                      dataSettingId="reference.idleCollapse"
                      title={t("闲置折叠胶囊", "Idle collapsed pill")}
                      description={t(
                        "默认关闭；开启后闲置时折叠为 28px 高胶囊（显示图标与软件名），按住修饰键或鼠标移入自动展开",
                        "Off by default; collapses to a 28px pill when idle and expands on modifier hold or hover",
                      )}
                      control={
                        <QuietSwitch
                          label={t("闲置折叠胶囊", "Idle collapsed pill")}
                          checked={referenceIdleCollapse}
                          onChange={onChangeReferenceIdleCollapse}
                        />
                      }
                    />
                  ) : null}

                  {deviceSettings && onChangeDeviceSettings ? (
                    <>
                      <QuietSettingRow
                        dataSettingId="reference.edgeDock"
                        title={t("贴边收成细条", "Dock to screen edge")}
                        description={t(
                          "默认关闭；开启后拖到屏幕左右边缘（或被边缘遮挡）时自动收起，按住修饰键、点击或鼠标移入展开",
                          "Off by default; docks to left/right screen edge when dragged near or past it",
                        )}
                        control={
                          <QuietSwitch
                            label={t("贴边收成细条", "Dock to screen edge")}
                            checked={deviceSettings.referenceEdgeDock}
                            onChange={(next) =>
                              onChangeDeviceSettings({ referenceEdgeDock: next })
                            }
                          />
                        }
                      />
                      {deviceSettings.referenceEdgeDock ? (
                        <QuietSettingRow
                          dataSettingId="reference.edgeDockStyle"
                          title={t("贴边样式", "Edge dock style")}
                          description={t(
                            "细条（8px 抓手，极简省空间）或露出半截胶囊（约 20px 带软件图标，与胶囊同材质）",
                            "Slim strip (8px grip) or half-pill (~20px with app icon)",
                          )}
                          control={
                            <div className="inline-flex items-center gap-1">
                              {(
                                [
                                  { id: "strip", zh: "细条", en: "Strip" },
                                  {
                                    id: "half-pill",
                                    zh: "露出半截胶囊",
                                    en: "Half pill",
                                  },
                                ] as const
                              ).map((opt) => (
                                <button
                                  key={opt.id}
                                  type="button"
                                  aria-pressed={
                                    deviceSettings.referenceEdgeDockStyle === opt.id
                                  }
                                  onClick={() =>
                                    onChangeDeviceSettings({
                                      referenceEdgeDockStyle: opt.id,
                                    })
                                  }
                                  className={`qp-btn qp-btn-sm ${
                                    deviceSettings.referenceEdgeDockStyle === opt.id
                                      ? "qp-btn-primary"
                                      : "qp-btn-secondary"
                                  }`}
                                >
                                  {t(opt.zh, opt.en)}
                                </button>
                              ))}
                            </div>
                          }
                        />
                      ) : null}
                    </>
                  ) : null}

                  {onChangeReferenceLocked ? (
                    <QuietSettingRow
                      dataSettingId="reference.lockApp"
                      title={t("锁定当前软件", "Lock current app")}
                      description={t(
                        "开启后查阅模式不会随前台软件切换键位表，保持当前选定软件",
                        "Prevents automatic keymap switching when foreground app changes",
                      )}
                      control={
                        <QuietSwitch
                          label={t("锁定当前软件", "Lock current app")}
                          checked={referenceLocked}
                          onChange={onChangeReferenceLocked}
                        />
                      }
                    />
                  ) : null}

                  {onChangeReferenceAutoSwitch ? (
                    <QuietSettingRow
                      dataSettingId="reference.autoSwitch"
                      title={t("自动随前台切表", "Auto-switch by foreground app")}
                      description={t(
                        "根据前台窗口进程自动匹配本地或商店键位表；关闭后需手动切换或锁定",
                        "Automatically switches keymaps based on the active foreground application",
                      )}
                      control={
                        <QuietSwitch
                          label={t("自动随前台切表", "Auto-switch by foreground app")}
                          checked={referenceAutoSwitch}
                          onChange={onChangeReferenceAutoSwitch}
                        />
                      }
                    />
                  ) : null}

                  {onChangeReferenceClickThrough ? (
                    <QuietSettingRow
                      dataSettingId="reference.clickThrough"
                      title={t("鼠标点击穿透", "Click-through mode")}
                      description={t(
                        "仅当前会话生效；开启后鼠标事件穿透到下方软件，可通过热键、托盘或再次启动恢复",
                        "Session-only; passes pointer events through to underlying windows",
                      )}
                      control={
                        <QuietSwitch
                          label={t("鼠标点击穿透", "Click-through mode")}
                          checked={referenceClickThrough}
                          onChange={onChangeReferenceClickThrough}
                        />
                      }
                    />
                  ) : null}

                  {onChangeDeviceSettings &&
                  Object.keys(deviceSettings?.referenceProcessPreferences ?? {})
                    .length > 0 ? (
                    <QuietSettingRow
                      dataSettingId="reference.processPreferences"
                      title={t("已记住的进程匹配", "Saved process preferences")}
                      description={t(
                        `已保存 ${Object.keys(deviceSettings?.referenceProcessPreferences ?? {}).length} 条手动消歧偏好，清除后恢复自动匹配`,
                        `${Object.keys(deviceSettings?.referenceProcessPreferences ?? {}).length} saved manual overrides; clear to restore auto-matching`,
                      )}
                      control={
                        <button
                          type="button"
                          onClick={() =>
                            onChangeDeviceSettings({ referenceProcessPreferences: {} })
                          }
                          className="qp-btn qp-btn-sm qp-btn-secondary"
                        >
                          {t("清除偏好", "Clear overrides")}
                        </button>
                      }
                    />
                  ) : null}
                </QuietSection>
              ) : null}
            </div>
          ) : null}

          {/* 2. 键帽与布局（左设置 + 右侧吸顶多形态实时预览 / 窄屏顶部紧凑固定） */}
          {section === "keycaps" && deviceSettings && onChangeDeviceSettings
            ? (() => {
              const activePresetId =
                matchPersonalizationPreset(deviceSettings);

              const handleCopyPortableJson = () => {
                const json = exportPersonalizationJson(deviceSettings);
                if (
                  typeof navigator !== "undefined" &&
                  navigator.clipboard &&
                  typeof navigator.clipboard.writeText === "function"
                ) {
                  void navigator.clipboard
                    .writeText(json)
                    .then(() => {
                      setPortableNotice({
                        tone: "ready",
                        text: t(
                          "已复制个性化配置 JSON，可直接粘贴导入到 Obsidian 或网页端",
                          "Copied personalization JSON. Paste into Obsidian or Web to import.",
                        ),
                      });
                    })
                    .catch(() => {
                      setPortableNotice({
                        tone: "danger",
                        text: t(
                          "复制失败，请检查剪贴板权限",
                          "Clipboard write failed",
                        ),
                      });
                    });
                } else {
                  setImportDraft(json);
                  setImportBoxOpen(true);
                  setPortableNotice({
                    tone: "ready",
                    text: t(
                      "已展开配置 JSON，可手动全选复制",
                      "Config JSON shown below for manual copy",
                    ),
                  });
                }
              };

              const handleApplyImportJson = () => {
                const patch = parsePersonalizationJson(importDraft);
                if (!patch) {
                  setPortableNotice({
                    tone: "danger",
                    text: t(
                      "JSON 格式无效或未包含可识别的个性化字段",
                      "Invalid JSON or no recognizable personalization fields found",
                    ),
                  });
                  return;
                }
                onChangeDeviceSettings(patch);
                setImportBoxOpen(false);
                setImportDraft("");
                setPortableNotice({
                  tone: "ready",
                  text: t(
                    "已成功导入并应用个性化配置",
                    "Personalization configuration imported and applied",
                  ),
                });
              };

              return (
                <div
                  className="qp-keycaps-split"
                  data-layout-mode={stickyPlan.mode}
                >
                  {/* 宽布局（内容区 >=900px）：右栏整体吸顶且不超可视高度（内部可滚动）；
                        窄布局（内容区 <900px）：默认一行摘要条吸顶（<=30%可视高度），点击临时展开浮层 */}
                  {stickyPlan.mode === "wide" ? (
                    <aside
                      className="qp-keycaps-preview-aside"
                      data-layout-mode="wide"
                      aria-label={t("实时预览", "Live Preview")}
                    >
                      <div className="qp-preview-sticky-panel">
                        <div className="flex items-center justify-between gap-2 pb-2">
                          <span className="qp-section-title">
                            {t("实时预览", "Live Preview")}
                          </span>
                          <QuietButton
                            size="sm"
                            variant="ghost"
                            icon={<RotateCcw size={13} />}
                            onClick={() =>
                              setPendingResetScope((prev) =>
                                prev === "keycaps" ? null : "keycaps",
                              )
                            }
                            data-testid="reset-section-keycaps"
                          >
                            {t("恢复键帽默认", "Reset keycaps")}
                          </QuietButton>
                        </div>
                        <KeycapStylePreview deviceSettings={deviceSettings} />
                      </div>
                      <div
                        ref={setBoxInspectorHost}
                        className="qp-box-inspector-slot mt-3 empty:hidden"
                      />
                    </aside>
                  ) : (
                    <div
                      ref={narrowPreviewRef}
                      className={`qp-keycaps-preview-aside ${stickyPlan.narrowStickyEnabled
                        ? "qp-keycaps-preview-aside-sticky"
                        : ""
                        }`}
                      data-layout-mode="narrow"
                      data-sticky-enabled={
                        stickyPlan.narrowStickyEnabled ? "true" : "false"
                      }
                    >
                      <div
                        ref={narrowSummaryBarRef}
                        className="qp-preview-summary-bar"
                        data-testid="keycaps-narrow-summary"
                        data-keycap-style={deviceSettings.keycapStyle}
                        data-bound-style={deviceSettings.boundKeyStyle}
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span
                            className="qp-preview-mini-swatch qp-keycap qp-keycap-bound"
                            style={{
                              borderRadius: `${clampKeycapRadius(deviceSettings.keycapRadius)}px`,
                            }}
                            aria-hidden="true"
                          >
                            Q
                          </span>
                          <span className="truncate text-xs font-medium">
                            {t("实时预览", "Preview")}
                          </span>
                          <span className="qp-caption qp-mono truncate">
                            {resolveKeyboardUnitPx(deviceSettings.keyboardScale)}px ·{" "}
                            {clampKeycapRadius(deviceSettings.keycapRadius)}px ·{" "}
                            {t("间距", "Gap")} {clampKeyGap(deviceSettings.keyGap)}
                          </span>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <QuietButton
                            size="sm"
                            variant="secondary"
                            onClick={() =>
                              setNarrowPreviewExpanded((v) => !v)
                            }
                            aria-expanded={narrowPreviewExpanded}
                            data-testid="toggle-narrow-preview-btn"
                          >
                            {narrowPreviewExpanded
                              ? t("收起预览", "Hide")
                              : t("展开预览", "Preview")}
                          </QuietButton>
                          <QuietButton
                            size="sm"
                            variant="ghost"
                            icon={<RotateCcw size={13} />}
                            onClick={() =>
                              setPendingResetScope((prev) =>
                                prev === "keycaps" ? null : "keycaps",
                              )
                            }
                            data-testid="reset-section-keycaps"
                          >
                            {t("恢复键帽默认", "Reset keycaps")}
                          </QuietButton>
                        </div>
                      </div>

                      {stickyPlan.showNarrowExpandedPopover ? (
                        <div
                          className="qp-preview-expanded-popover"
                          data-testid="keycaps-narrow-expanded-popover"
                          style={{
                            maxHeight: `${stickyPlan.maxExpandedPopoverHeightPx}px`,
                          }}
                        >
                          <KeycapStylePreview
                            deviceSettings={deviceSettings}
                            compact
                          />
                        </div>
                      ) : null}
                    </div>
                  )}

                  {/* 主设置列 */}
                  <div className="qp-keycaps-main flex min-w-0 flex-1 flex-col gap-3">
                    {renderConfirmResetBar("keycaps")}

                    {/* 一键视觉预设 */}
                    <QuietSection
                      title={t("一键视觉预设", "Visual Presets")}
                      description={t(
                        "选择精选预设快速换肤，切换后仍可自由微调下方任意元素。",
                        "Pick a curated visual style in one click, then fine-tune any detail below.",
                      )}
                    >
                      <div
                        className="qp-preset-grid"
                        data-setting-id="personalization.preset"
                      >
                        {PERSONALIZATION_PRESETS.map((preset) => {
                          const active = activePresetId === preset.id;
                          return (
                            <button
                              key={preset.id}
                              type="button"
                              aria-pressed={active}
                              onClick={() =>
                                onChangeDeviceSettings(preset.patch)
                              }
                              className={`qp-preset-card ${active ? "qp-preset-card-active" : ""
                                }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-semibold">
                                  {t(preset.nameZh, preset.nameEn)}
                                </span>
                                {active ? (
                                  <Check
                                    size={13}
                                    style={{
                                      color: "var(--qp-accent-default)",
                                    }}
                                    aria-hidden="true"
                                  />
                                ) : null}
                              </div>
                              <span className="qp-caption text-left">
                                {t(preset.descZh, preset.descEn)}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </QuietSection>

                    {/* 键帽与绑定样式 */}
                    <QuietSection
                      title={t("键帽与绑定样式", "Keycaps & Bound Keys")}
                    >
                      <QuietSettingRow
                        dataSettingId="personalization.keycapStyle"
                        title={t("键帽造型", "Keycap style")}
                        description={t(
                          "扁平清爽、拟真机械（立体底座裙边）或极简线框",
                          "Flat, sculpted mechanical skirt, or minimalist outlined",
                        )}
                        control={
                          <QuietSegmented<KeycapVisualStyle>
                            ariaLabel={t("键帽造型", "Keycap style")}
                            value={deviceSettings.keycapStyle}
                            onChange={(v) =>
                              onChangeDeviceSettings({ keycapStyle: v })
                            }
                            options={[
                              { value: "flat", label: t("扁平", "Flat") },
                              {
                                value: "sculpted",
                                label: t("机械", "Sculpted"),
                              },
                              {
                                value: "outlined",
                                label: t("线框", "Outlined"),
                              },
                            ]}
                          />
                        }
                      />
                      <QuietSettingRow
                        dataSettingId="personalization.boundKeyStyle"
                        title={t("已绑定键样式", "Bound key style")}
                        description={
                          deviceSettings.keycapStyle === "outlined"
                            ? t(
                              "线框造型下「描边」直接使用分类色线框（不绘制底部横线）",
                              "In Outlined style, Border uses colored outlines with no bottom bar",
                            )
                            : t(
                              "控制已绑定快捷键的高亮方式（线框造型下「色条」自动转为分类色描边）",
                              "How bound keys are highlighted (Bar becomes colored border in Outlined style)",
                            )
                        }
                        control={
                          <QuietSegmented<BoundKeyVisualStyle>
                            ariaLabel={t("已绑定键样式", "Bound key style")}
                            value={deviceSettings.boundKeyStyle}
                            onChange={(v) =>
                              onChangeDeviceSettings({ boundKeyStyle: v })
                            }
                            options={[
                              { value: "solid", label: t("实心", "Solid") },
                              { value: "tinted", label: t("浅底", "Tinted") },
                              {
                                value: "accent-bar",
                                label:
                                  deviceSettings.keycapStyle === "outlined"
                                    ? t("描边", "Border")
                                    : t("色条", "Bar"),
                              },
                            ]}
                          />
                        }
                      />
                      <QuietSettingRow
                        dataSettingId="personalization.keycapRadius"
                        title={t("键帽圆角", "Keycap corner radius")}
                        description={t(
                          `调节键帽四角弧度（${MIN_KEYCAP_RADIUS}–${MAX_KEYCAP_RADIUS} px）`,
                          `Corner rounding (${MIN_KEYCAP_RADIUS}–${MAX_KEYCAP_RADIUS} px)`,
                        )}
                        control={
                          <div className="qp-setting-slider-ctrl">
                            <input
                              type="range"
                              aria-label={t(
                                "键帽圆角",
                                "Keycap corner radius",
                              )}
                              min={MIN_KEYCAP_RADIUS}
                              max={MAX_KEYCAP_RADIUS}
                              step={1}
                              value={clampKeycapRadius(
                                deviceSettings.keycapRadius,
                              )}
                              onChange={(e) =>
                                onChangeDeviceSettings({
                                  keycapRadius: clampKeycapRadius(
                                    Number(e.target.value),
                                  ),
                                })
                              }
                              className="qp-range"
                            />
                            <span className="qp-mono w-10 text-right text-xs font-semibold">
                              {clampKeycapRadius(deviceSettings.keycapRadius)}
                              px
                            </span>
                          </div>
                        }
                      />
                      <QuietSettingRow
                        dataSettingId="personalization.keyGap"
                        title={t("按键间距", "Key spacing")}
                        description={t(
                          `调节键帽之间的呼吸空隙（${MIN_KEY_GAP}–${MAX_KEY_GAP}）`,
                          `Gap density between keycaps (${MIN_KEY_GAP}–${MAX_KEY_GAP})`,
                        )}
                        control={
                          <div className="qp-setting-slider-ctrl">
                            <input
                              type="range"
                              aria-label={t("按键间距", "Key spacing")}
                              min={MIN_KEY_GAP}
                              max={MAX_KEY_GAP}
                              step={1}
                              value={clampKeyGap(deviceSettings.keyGap)}
                              onChange={(e) =>
                                onChangeDeviceSettings({
                                  keyGap: clampKeyGap(Number(e.target.value)),
                                })
                              }
                              className="qp-range"
                            />
                            <span className="qp-mono w-10 text-right text-xs font-semibold">
                              {clampKeyGap(deviceSettings.keyGap)}
                            </span>
                          </div>
                        }
                      />
                    </QuietSection>

                    <div data-setting-id="fonts.keycapGrid">
                      <QuietSection
                        title={t("高级：键帽网格与字号微调(3个键帽尺寸的属性独立)", "Advanced: Keycap Grid & Typography")}
                        description={t("默认折叠；展开后可调整 1u 键帽基准尺寸及 N×N 网格排布", "Collapsed by default; expand for 1u size and N×N grid layout")}
                        action={
                          <QuietButton
                            size="sm"
                            variant="secondary"
                            icon={
                              advancedKeycapsOpen ? (
                                <ChevronUp size={13} aria-hidden="true" />
                              ) : (
                                <ChevronDown size={13} aria-hidden="true" />
                              )
                            }
                            data-testid="toggle-advanced-keycaps-btn"
                            aria-expanded={advancedKeycapsOpen}
                            onClick={() => setAdvancedKeycapsOpen((prev) => !prev)}
                          >
                            {advancedKeycapsOpen
                              ? t("收起高级设置", "Hide Advanced")
                              : t("展开高级设置", "Show Advanced")}
                          </QuietButton>
                        }
                      >
                        {advancedKeycapsOpen ? (<KeycapGridDesigner
                          value={deviceSettings.keycapGrid}
                          keyboardScale={deviceSettings.keyboardScale}
                          defaultGridForScale={
                            DEFAULT_KEYCAP_SCALE_PROFILES[deviceSettings.keyboardScale].keycapGrid
                          }
                          systemFonts={systemFonts}
                          onChange={(nextGrid) =>
                            onChangeDeviceSettings({
                              keycapGrid: nextGrid,
                              keyLabelFont: {
                                family: nextGrid.elements.label.family,
                                sizePx: nextGrid.elements.label.sizePx,
                              },
                              keyActionFont: {
                                family: nextGrid.elements.action.family,
                                sizePx: nextGrid.elements.action.sizePx,
                              },
                            })
                          }
                          onReset={() => {
                            const preset =
                              DEFAULT_KEYCAP_SCALE_PROFILES[deviceSettings.keyboardScale];
                            onChangeDeviceSettings({
                              keycapGrid: preset.keycapGrid,
                              keyLabelFont: preset.keyLabelFont,
                              keyActionFont: preset.keyActionFont,
                            });
                          }}
                          onChangeKeyboardScale={(keyboardScale) =>
                            onChangeDeviceSettings({ keyboardScale })
                          }
                          boxInspectorHost={stickyPlan.boxInspectorPlacement === "wide-aside" ? boxInspectorHost : null}
                        />) : null}
                      </QuietSection>
                    </div>

                    {/* 键盘显示与稀疏层 */}
                    <QuietSection
                      title={t("键盘显示与稀疏层", "Keyboard Display & Sparse Layers")}
                    >
                      {switchRow(
                        "compactMode",
                        t("紧凑键盘", "Compact keyboard"),
                        t(
                          "隐藏无绑定的功能键、导航与方向键区",
                          "Hide unused function/nav/arrow keys",
                        ),
                        "fonts.compactMode",
                      )}
                      {switchRow(
                        "sparseLayerCompact",
                        t("少量快捷键时紧凑显示", "Compact sparse layers"),
                        t(
                          "非完整键盘模式下，本层绑定数不超过阈值时只紧凑渲染已绑定按键",
                          "When Full Keyboard is off and a layer has few bindings, render bound keys compactly",
                        ),
                        "personalization.sparseLayerCompact",
                      )}
                      {advancedKeycapsOpen ? (<QuietSettingRow
                        dataSettingId="personalization.sparseLayerThreshold"
                        className={
                          !deviceSettings.sparseLayerCompact
                            ? "opacity-50"
                            : ""
                        }
                        title={t("稀疏层阈值", "Sparse layer threshold")}
                        description={t(
                          `本层已绑定按键数 ≤ 阈值时启用紧凑显示（${MIN_SPARSE_LAYER_THRESHOLD}–${MAX_SPARSE_LAYER_THRESHOLD}）`,
                          `Use compact display when bound keys ≤ threshold (${MIN_SPARSE_LAYER_THRESHOLD}–${MAX_SPARSE_LAYER_THRESHOLD})`,
                        )}
                        control={
                          <div className="qp-setting-slider-ctrl">
                            <input
                              type="range"
                              aria-label={t(
                                "稀疏层阈值",
                                "Sparse layer threshold",
                              )}
                              min={MIN_SPARSE_LAYER_THRESHOLD}
                              max={MAX_SPARSE_LAYER_THRESHOLD}
                              step={1}
                              disabled={!deviceSettings.sparseLayerCompact}
                              value={clampSparseLayerThreshold(
                                deviceSettings.sparseLayerThreshold,
                              )}
                              onChange={(e) =>
                                onChangeDeviceSettings({
                                  sparseLayerThreshold:
                                    clampSparseLayerThreshold(
                                      Number(e.target.value),
                                    ),
                                })
                              }
                              className="qp-range"
                            />
                            <span className="qp-mono w-10 text-right text-xs font-semibold">
                              {clampSparseLayerThreshold(deviceSettings.sparseLayerThreshold)}
                            </span>
                          </div>
                        }
                      />) : null}
                      {switchRow(
                        "showSubLabels",
                        t("显示副符号", "Show sub-labels"),
                        t(
                          "键帽按网格布局显示 ! @ # 等副符号",
                          "Show secondary symbols such as ! @ # in symbol grid boxes",
                        ),
                        "fonts.showSubLabels",
                      )}
                      {switchRow(
                        "fourCharMode",
                        t("键帽简化描述断行", "Keycap short-label wrapping"),
                        t(
                          "开启时键帽按简化描述自动两行排布（中文最多 4 字、英文最多 2 词）；关闭则单行显示完整操作名",
                          "Wrap short labels onto two lines on keycaps (up to 4 CJK chars / 2 words); turn off for single-line full actions",
                        ),
                        "fonts.fourCharMode",
                      )}
                      {switchRow(
                        "compactModifierBadge",
                        t("修饰键在键帽上简化", "Compact modifier badge on keycaps"),
                        t(
                          "搜索时键帽右上角的跨层修饰键提示仅取首字母显示（如 C / S / A）；关闭则显示完整修饰键名",
                          "Show single-letter initials (e.g. C / S / A) in cross-layer search badges on keycaps; turn off for full names",
                        ),
                        "fonts.compactModifierBadge",
                      )}
                      {switchRow(
                        "showMouseIcons",
                        t("鼠标按键显示图标", "Show mouse button icons"),
                        t(
                          "默认使用鼠标图案标识左/右/中键、滚轮与侧键；关闭则显示文字名称",
                          "Use visual mouse icons for clicks, wheel, and side buttons; turn off for text labels",
                        ),
                        "fonts.showMouseIcons",
                      )}
                    </QuietSection>

                    {/* 配列层 */}
                    <QuietSection
                      title={t("配列层", "Layout Layers")}
                    >
                      {switchRow(
                        "showTransparentBindings",
                        t("显示穿透键的快捷键", "Show shortcuts on transparent keys"),
                        t(
                          "在非默认配列层中，是否在透明穿透键上标注默认层快捷键（默认关闭，仅淡显）",
                          "In non-base layout layers, show base-layer shortcuts on transparent keys (off by default, dimmed only)",
                        ),
                        "keycaps.showTransparentBindings",
                      )}
                    </QuietSection>

                    {/* 快捷键列表与字体 */}
                    <QuietSection
                      title={t("快捷键列表与信息密度", "Shortcut List & Density")}
                    >
                      <QuietSettingRow
                        dataSettingId="personalization.listItemStyle"
                        title={t("列表项样式", "List item style")}
                        description={t(
                          "快捷键列表项的容器造型",
                          "Container style for shortcut list items",
                        )}
                        control={
                          <QuietSegmented<ListItemVisualStyle>
                            ariaLabel={t("列表项样式", "List item style")}
                            value={deviceSettings.listItemStyle}
                            onChange={(v) =>
                              onChangeDeviceSettings({ listItemStyle: v })
                            }
                            options={[
                              { value: "card", label: t("卡片", "Card") },
                              { value: "pill", label: t("胶囊", "Pill") },
                              {
                                value: "minimal",
                                label: t("极简", "Minimal"),
                              },
                            ]}
                          />
                        }
                      />
                      {switchRow(
                        "compactList",
                        t("紧凑列表", "Compact list"),
                        t(
                          "按内容自适应宽度流式排布；关闭则按列对齐",
                          "Auto-width flowing layout; turn off for aligned columns",
                        ),
                        "fonts.compactList",
                      )}
                      {!deviceSettings.compactList ? (
                        <QuietSettingRow
                          dataSettingId="fonts.listColumns"
                          title={t(
                            `列表列数（${MIN_LIST_COLUMNS}–${MAX_LIST_COLUMNS} 列）`,
                            `List columns (${MIN_LIST_COLUMNS}–${MAX_LIST_COLUMNS})`,
                          )}
                          control={
                            <QuietSegmented<string>
                              ariaLabel={t("列表列数", "List columns")}
                              value={String(
                                clampListColumns(deviceSettings.listColumns),
                              )}
                              onChange={(v) =>
                                onChangeDeviceSettings({
                                  listColumns: clampListColumns(Number(v)),
                                })
                              }
                              options={[1, 2, 3, 4, 5, 6].map((n) => ({
                                value: String(n),
                                label: `${n}`,
                              }))}
                            />
                          }
                        />
                      ) : null}
                      <QuietSettingRow
                        dataSettingId="fonts.list"
                        title={t("快捷键列表字体", "Shortcut list font")}
                        description={t(
                          "本层快捷键总览列表使用的字体与字号（10–22 px）",
                          "Font family and size for the shortcut list (10–22 px)",
                        )}
                        control={
                          <div className="flex w-full items-center gap-2">
                            <div className="min-w-0 flex-1">
                              <FontPickerInput
                                ariaLabel={t("快捷键列表", "Shortcut list")}
                                fonts={systemFonts}
                                placeholder={
                                  systemFonts.length > 0
                                    ? t("搜索或输入字体", "Search or type font")
                                    : t("输入字体名", "Type font name")
                                }
                                value={deviceSettings.listFont.family}
                                onChange={(nextFamily) =>
                                  updateFontField("listFont", {
                                    family: nextFamily,
                                  })
                                }
                              />
                            </div>
                            <QuietInput
                              aria-label={`${t("快捷键列表", "Shortcut list")}${t("字号", " size")}`}
                              type="number"
                              min={10}
                              max={22}
                              value={deviceSettings.listFont.sizePx}
                              onChange={(e) => {
                                const n = Number(e.target.value);
                                if (Number.isFinite(n) && n >= 10 && n <= 22) {
                                  updateFontField("listFont", {
                                    sizePx: Math.round(n),
                                  });
                                }
                              }}
                              className="w-16 shrink-0"
                            />
                          </div>
                        }
                      />
                      {switchRow(
                        "omitModifierPrefix",
                        t(
                          "省略组合键前置修饰键",
                          "Omit modifier prefix in combo lists",
                        ),
                        t(
                          "在 Ctrl / Alt / Ctrl + Alt 等修饰键层列表中统一显示 + A，节省横向空间",
                          "Show compact + A inside modifier layer lists instead of repeating prefixes",
                        ),
                        "personalization.omitModifierPrefix",
                      )}
                      {switchRow(
                        "showCategoryDot",
                        t("列表显示分类色圆点", "Show category color dots"),
                        t(
                          "在快捷键列表项左侧显示分类颜色标识点",
                          "Show a category color indicator dot beside each list item",
                        ),
                        "personalization.showCategoryDot",
                      )}
                      {switchRow(
                        "showLayerCounts",
                        t("显示层快捷键统计", "Show per-layer shortcut counts"),
                        t(
                          "在各层标题旁显示绑定条数",
                          "Display shortcut counts beside each layer heading",
                        ),
                        "personalization.showLayerCounts",
                      )}
                    </QuietSection>

                    {/* 跨端配置移植 */}
                    <QuietSection
                      title={t("跨端配置移植", "Portable Configuration")}
                      description={t(
                        "一键导出或导入个性化 JSON，在 Obsidian 插件、桌面端与网页端之间无缝迁移外观。",
                        "Copy or import personalization JSON across Obsidian, Desktop, and Web.",
                      )}
                    >
                      <div
                        className="flex flex-col gap-2 py-1"
                        data-setting-id="personalization.portable"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <QuietButton
                            size="sm"
                            variant="secondary"
                            icon={<Copy size={13} />}
                            onClick={handleCopyPortableJson}
                          >
                            {t("复制配置 JSON", "Copy config JSON")}
                          </QuietButton>
                          <QuietButton
                            size="sm"
                            variant="ghost"
                            icon={<Download size={13} />}
                            onClick={() => {
                              setImportBoxOpen((v) => !v);
                              setPortableNotice(null);
                            }}
                          >
                            {t("导入配置 JSON", "Import config JSON")}
                          </QuietButton>
                        </div>
                        {importBoxOpen ? (
                          <div className="flex flex-col gap-2 pt-1">
                            <QuietTextarea
                              aria-label={t(
                                "粘贴个性化配置 JSON",
                                "Paste personalization JSON",
                              )}
                              mono
                              rows={5}
                              minHeight={96}
                              value={importDraft}
                              onChange={(e) => setImportDraft(e.target.value)}
                              placeholder='{"schema":"mamekeynote.personalization.v1","settings":{...}}'
                            />
                            <div className="flex items-center justify-end gap-2">
                              <QuietButton
                                size="sm"
                                variant="ghost"
                                onClick={() => {
                                  setImportBoxOpen(false);
                                  setImportDraft("");
                                }}
                              >
                                {t("取消", "Cancel")}
                              </QuietButton>
                              <QuietButton
                                size="sm"
                                variant="primary"
                                onClick={handleApplyImportJson}
                              >
                                {t("导入并应用", "Import & Apply")}
                              </QuietButton>
                            </div>
                          </div>
                        ) : null}
                        {portableNotice ? (
                          <div
                            role="status"
                            className={`qp-caption ${portableNotice.tone === "danger"
                              ? "text-[var(--qp-status-danger)]"
                              : "text-[var(--qp-status-ready)]"
                              }`}
                          >
                            {portableNotice.text}
                          </div>
                        ) : null}
                      </div>
                    </QuietSection>
                  </div>
                </div>
              );
            })()
            : null}

          {/* 3. 导出 */}
          {section === "export" && deviceSettings && onChangeDeviceSettings ? (
            <div className="qp-settings-col-limit flex flex-col gap-3">
              {renderConfirmResetBar("export")}
              <QuietSection
                title={t("图片导出默认项", "Image Export Defaults")}
                description={t(
                  "配置一键复制 PNG 与导出 PNG / SVG 时的默认倍率、背景和备注包含方式（键帽字体与网格自动与「键帽与布局」同步）",
                  "Default scale, background, and notes when copying or exporting PNG / SVG images",
                )}
                action={
                  <QuietButton
                    size="sm"
                    variant="ghost"
                    icon={<RotateCcw size={13} />}
                    onClick={() =>
                      setPendingResetScope((prev) =>
                        prev === "export" ? null : "export",
                      )
                    }
                    data-testid="reset-section-export"
                  >
                    {t("恢复导出默认", "Reset export")}
                  </QuietButton>
                }
              >
                <QuietSettingRow
                  dataSettingId="fonts.exportScale"
                  title={t("默认导出倍率", "Default export scale")}
                  description={t(
                    "控制导出 PNG 的像素分辨率倍率（推荐 2x）",
                    "Pixel density multiplier for PNG exports (2x recommended)",
                  )}
                  control={
                    <QuietSegmented<string>
                      ariaLabel={t("默认导出倍率", "Default export scale")}
                      value={String(deviceSettings.exportScale)}
                      onChange={(v) =>
                        onChangeDeviceSettings({
                          exportScale: Number(v) as ExportImageScale,
                        })
                      }
                      options={[
                        { value: "1", label: "1x" },
                        { value: "2", label: "2x" },
                        { value: "3", label: "3x" },
                      ]}
                    />
                  }
                />
                <QuietSettingRow
                  dataSettingId="fonts.exportTheme"
                  title={t("默认导出背景", "Default export theme")}
                  description={t(
                    "自动跟随当前界面浅/深色，或固定输出浅色/深色背景",
                    "Follow active light/dark mode, or force a fixed background",
                  )}
                  control={
                    <QuietSegmented<ExportImageTheme>
                      ariaLabel={t("默认导出背景", "Default export theme")}
                      value={deviceSettings.exportTheme}
                      onChange={(v) =>
                        onChangeDeviceSettings({ exportTheme: v })
                      }
                      options={[
                        { value: "auto", label: t("自动", "Auto") },
                        { value: "light", label: t("浅色", "Light") },
                        { value: "dark", label: t("深色", "Dark") },
                      ]}
                    />
                  }
                />
                {switchRow(
                  "showNotes",
                  t("导出列表时显示备注", "Include notes in exported lists"),
                  t(
                    "在导出图片下方的快捷键列表中保留备注说明文字",
                    "Keep shortcut note annotations in exported shortcut lists",
                  ),
                  "fonts.showNotes",
                )}
              </QuietSection>
            </div>
          ) : null}

          {/* 4. 数据 */}
          {section === "data" ? (
            <div className="qp-settings-col-limit flex flex-col gap-3">
              <QuietSection
                title={t("快捷键数据存储目录", "Keymap Data Directory")}
                description={t(
                  "可指向 Obsidian 仓库内的文件夹，实现快捷键 JSON 文件与笔记库同步管理。",
                  "Point to a folder inside your Obsidian vault to share keymap JSON files.",
                )}
              >
                <div data-setting-id="data.dir" className="flex flex-col gap-3 py-1">
                  {isPortable ? (
                    <div className="flex flex-wrap items-center gap-2" data-testid="portable-mode-badge">
                      <QuietBadge tone="ready">
                        {t("便携模式", "Portable Mode")}
                      </QuietBadge>
                      <span className="qp-caption text-xs">
                        {t(
                          "所有快捷键、设置与界面状态均保存在程序同级 Data 文件夹内。",
                          "All keymaps, settings, and UI state are stored in the Data folder next to the executable.",
                        )}
                      </span>
                    </div>
                  ) : null}
                  <div
                    data-testid="data-dir-path"
                    className="qp-subpanel-inset qp-mono break-all text-xs"
                  >
                    {dataDir ?? t("默认应用数据目录", "Default App Data Directory")}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {canChooseDataDir ? (
                      <span data-setting-id="data.choose">
                        <QuietButton
                          size="sm"
                          variant="secondary"
                          icon={<FolderOpen size={13} />}
                          onClick={onChooseDataDir}
                        >
                          {t("选择数据目录", "Choose Folder")}
                        </QuietButton>
                      </span>
                    ) : null}
                    {canResetDataDir ? (
                      <span data-setting-id="data.reset" className="inline-flex items-center gap-1.5">
                        {confirmResetDir ? (
                          <>
                            <QuietButton size="sm" variant="danger" data-testid="confirm-reset-dir-btn" onClick={() => { setConfirmResetDir(false); onResetDataDir(); }}>
                              {t("确认恢复默认目录", "Confirm Reset")}
                            </QuietButton>
                            <QuietButton size="sm" variant="ghost" onClick={() => setConfirmResetDir(false)}>
                              {t("取消", "Cancel")}
                            </QuietButton>
                          </>
                        ) : (
                          <QuietButton size="sm" variant="ghost" icon={<RotateCcw size={13} />} onClick={() => setConfirmResetDir(true)}>
                            {t("恢复默认目录", "Reset Folder")}
                          </QuietButton>
                        )}
                      </span>
                    ) : null}
                  </div>
                </div>
              </QuietSection>

              {canAutoSnapshot && deviceSettings && onChangeDeviceSettings ? (
                <QuietSection
                  title={t("自动历史快照", "Automatic History Snapshots")}
                  description={t(
                    "在删除绑定/修饰层、批量导入前及编辑期间定时自动保存快照至隐藏目录 .mamekeynote-history。Obsidian 默认忽略隐藏目录，但使用 Syncthing / Git 等全目录同步工具时可能产生额外同步流量。",
                    "Automatically saves snapshots to the hidden .mamekeynote-history folder before destructive edits and periodically. Obsidian ignores dot-folders by default, while full-folder sync tools (Syncthing/Git) may sync them.",
                  )}
                >
                  {switchRow(
                    "autoSnapshotEnabled",
                    t("开启自动历史快照", "Enable automatic history snapshots"),
                    t(
                      "桌面端默认开启，Obsidian 端默认关闭；可在顶栏「更多 → 历史版本」恢复",
                      "On by default on desktop, off by default in Obsidian; restore via More → Version History",
                    ),
                    "data.autoSnapshot",
                  )}
                  <div className="pt-1"><QuietButton size="sm" variant="ghost" data-testid="toggle-advanced-data-btn" aria-expanded={advancedDataOpen} onClick={() => setAdvancedDataOpen((prev) => !prev)}>{advancedDataOpen ? t("收起高级参数", "Hide Advanced") : t("高级快照参数", "Advanced Snapshot Limits")}</QuietButton></div>
                  {advancedDataOpen ? (<><QuietSettingRow
                    title={t("单软件最多保留份数", "Max snapshots per app")}
                    description={t(
                      "超出后按最旧优先自动清理（5–100 份，默认 20）",
                      "Oldest snapshots are pruned FIFO above this limit (5–100, default 20)",
                    )}
                    control={
                      <div className="flex items-center gap-2">
                        <input
                          type="range"
                          min={5}
                          max={100}
                          step={5}
                          disabled={!deviceSettings.autoSnapshotEnabled}
                          aria-label={t("单软件最多保留份数", "Max snapshots per app")}
                          value={deviceSettings.autoSnapshotMaxCount}
                          onChange={(e) =>
                            onChangeDeviceSettings({
                              autoSnapshotMaxCount: Number(e.target.value),
                            })
                          }
                          className="qp-range"
                        />
                        <span className="qp-mono w-10 text-right text-xs font-semibold">
                          {deviceSettings.autoSnapshotMaxCount}
                        </span>
                      </div>
                    }
                  />
                    <QuietSettingRow
                      title={t("快照总容量上限（MB）", "Max total snapshot size (MB)")}
                      description={t(
                        "超出总上限时按时间最旧优先清理（5–200 MB，默认 20 MB）",
                        "Prunes oldest snapshots across all apps when exceeded (5–200 MB, default 20 MB)",
                      )}
                      control={
                        <div className="flex items-center gap-2">
                          <input
                            type="range"
                            min={5}
                            max={200}
                            step={5}
                            disabled={!deviceSettings.autoSnapshotEnabled}
                            aria-label={t("快照总容量上限", "Max total snapshot size")}
                            value={deviceSettings.autoSnapshotMaxTotalMb}
                            onChange={(e) =>
                              onChangeDeviceSettings({
                                autoSnapshotMaxTotalMb: Number(e.target.value),
                              })
                            }
                            className="qp-range"
                          />
                          <span className="qp-mono w-12 text-right text-xs font-semibold">
                            {deviceSettings.autoSnapshotMaxTotalMb} MB
                          </span>
                        </div>
                      }
                    /></>) : null}
                </QuietSection>
              ) : null}
            </div>
          ) : null}

          {/* 5. 快捷键 */}
          {section === "shortcuts" ? (
            <div
              data-setting-id="shortcuts.customize"
              className="qp-settings-col-limit flex flex-col gap-3"
            >
              {renderConfirmResetBar("shortcuts")}
              {shortcutConflictNotice ? (
                <div
                  role="alert"
                  data-testid="shortcut-conflict-notice"
                  className="qp-reset-confirm-bar"
                >
                  <span className="flex min-w-0 flex-1 items-center gap-2 text-xs font-medium">
                    <AlertTriangle size={14} aria-hidden="true" />
                    <span>
                      {t(
                        `快捷键 ${shortcutConflictNotice.combo} 原由「${shortcutConflictNotice.previousLabel}」占用，已迁移至「${shortcutConflictNotice.targetLabel}」（原动作已设为未绑定）`,
                        `Shortcut ${shortcutConflictNotice.combo} conflicted with "${shortcutConflictNotice.previousLabel}" and was reassigned to "${shortcutConflictNotice.targetLabel}" (previous action is now unbound).`,
                      )}
                    </span>
                  </span>
                  <button
                    type="button"
                    aria-label={t("关闭冲突提示", "Dismiss conflict notice")}
                    onClick={() => setShortcutConflictNotice(null)}
                    className="qp-icon-hit-btn"
                  >
                    <X size={13} aria-hidden="true" />
                  </button>
                </div>
              ) : null}
              <QuietSection
                title={t("应用快捷键自定义", "App Keyboard Shortcuts")}
                description={
                  locale === "en" ? (
                    <>
                      Click a shortcut pill and press a combo;{" "}
                      <QuietKbd>Esc</QuietKbd> cancels,{" "}
                      <QuietKbd>Backspace</QuietKbd> clears.
                    </>
                  ) : (
                    <>
                      点击按键胶囊后按下组合键完成录制；
                      <QuietKbd>Esc</QuietKbd> 取消，
                      <QuietKbd>Backspace</QuietKbd> 清除。
                    </>
                  )
                }
                action={
                  <span data-setting-id="shortcuts.reset">
                    <QuietButton
                      size="sm"
                      variant="ghost"
                      icon={<RotateCcw size={13} />}
                      onClick={() =>
                        setPendingResetScope((prev) =>
                          prev === "shortcuts" ? null : "shortcuts",
                        )
                      }
                      data-testid="reset-section-shortcuts"
                    >
                      {t("恢复快捷键默认", "Reset shortcuts")}
                    </QuietButton>
                  </span>
                }
              >
                {APP_SHORTCUT_GROUPS.map((group) => {
                  const items = APP_SHORTCUT_ACTIONS.filter(
                    (a) => a.group === group,
                  );
                  const groupLabel =
                    locale === "en" ? SHORTCUT_GROUP_LABELS_EN[group] : group;
                  return (
                    <div key={group} className="qp-shortcut-group">
                      <div className="qp-shortcut-group-heading">
                        <Keyboard size={13} aria-hidden="true" />
                        <span>{groupLabel}</span>
                      </div>
                      <div className="qp-shortcut-rows">
                        {items.map((item) => {
                          const isRecording = recordingId === item.id;
                          const combo = shortcuts[item.id];
                          const itemLabel =
                            locale === "en" ? item.labelEn : item.label;
                          const conflictNames = shortcutConflicts.get(item.id);
                          return (
                            <QuietSettingRow
                              key={item.id}
                              dataSettingId={
                                item.id === "app.globalSearch"
                                  ? "shortcuts.globalSearch"
                                  : undefined
                              }
                              title={itemLabel}
                              description={
                                conflictNames && conflictNames.length > 0 ? (
                                  <span
                                    role="alert"
                                    className="qp-shortcut-conflict"
                                    data-testid={`shortcut-conflict-${item.id}`}
                                  >
                                    <AlertTriangle
                                      size={12}
                                      aria-hidden="true"
                                    />
                                    <span>
                                      {t(
                                        `与「${conflictNames.join("、")}」快捷键冲突`,
                                        `Conflicts with: ${conflictNames.join(", ")}`,
                                      )}
                                    </span>
                                  </span>
                                ) : undefined
                              }
                              control={
                                <div className="qp-shortcut-ctrl-slot">
                                  <button
                                    type="button"
                                    data-shortcut-record={item.id}
                                    aria-label={
                                      locale === "en"
                                        ? `Record shortcut: ${itemLabel}`
                                        : `录制快捷键：${itemLabel}`
                                    }
                                    onClick={() =>
                                      setRecordingId(
                                        isRecording ? null : item.id,
                                      )
                                    }
                                    className={`qp-kbd qp-shortcut-pill ${isRecording
                                      ? "qp-shortcut-pill-recording"
                                      : combo
                                        ? "qp-shortcut-pill-bound"
                                        : "qp-shortcut-pill-unbound"
                                      }`}
                                  >
                                    {isRecording
                                      ? t("请按键...", "Press keys...")
                                      : (combo ?? t("未绑定", "Unbound"))}
                                  </button>
                                  {combo && !isRecording ? (
                                    <button
                                      type="button"
                                      aria-label={
                                        locale === "en"
                                          ? `Clear shortcut: ${itemLabel}`
                                          : `清除快捷键：${itemLabel}`
                                      }
                                      onClick={() => setShortcut(item.id, null)}
                                      className="qp-icon-hit-btn"
                                    >
                                      <X size={13} aria-hidden="true" />
                                    </button>
                                  ) : (
                                    <span
                                      className="qp-shortcut-clear-spacer"
                                      aria-hidden="true"
                                    />
                                  )}
                                </div>
                              }
                            />
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </QuietSection>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
