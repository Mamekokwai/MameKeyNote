import { useEffect, useMemo, useRef, useState } from "react";
import {
  Eye,
  Lock,
  Maximize2,
  MousePointerClick,
  Search,
  Store,
  Unlock,
  X,
} from "lucide-react";
import {
  clampReferenceWindowScale,
  computeReferenceWindowSize,
  getBindingsForLayer,
  MODIFIER_ORDER,
  normalizeModifiers,
  REFERENCE_SCALE_DEFAULT,
  REFERENCE_SCALE_MAX,
  REFERENCE_SCALE_MIN,
  REFERENCE_SCALE_STEP,
  resolveKeyboardUnitPx,
  searchBindings,
  type KeyboardLayout,
  type Keymap,
  type Modifier,
  type StandardModifier,
} from "@mamekeynote/core";
import { pickText, useLocale } from "../i18n/index.js";
import { QuietButton, QuietTooltip } from "../shared/index.js";
import type { DeviceSettings } from "../utils/deviceSettings.js";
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

export interface ReferenceEventHandlers {
  readonly onForegroundProcess?: (exeName: string) => void;
  readonly onFocusSearch?: () => void;
  readonly onExitRequested?: () => void;
  readonly onToggleRequested?: () => void;
  readonly onPassthroughDisabled?: () => void;
  readonly onLiveMods?: (mods: string[]) => void;
  readonly onLiveKeyHit?: (code: string, mods: string[]) => void;
}

export interface ReferenceModeController {
  enterReferenceMode(options?: {
    readonly bounds?: ReferenceBounds | null;
    readonly opacity?: number;
    readonly autoSwitch?: boolean;
  }): Promise<ReferenceBounds | null>;
  exitReferenceMode(): Promise<ReferenceBounds | null>;
  setOpacity(opacity: number): Promise<void>;
  resizeWindow?(width: number, height: number): Promise<void>;
  updateTrackingWhitelist?(allowedCodes: readonly string[]): Promise<void>;
  setClickThrough(enabled: boolean): Promise<void>;
  setAutoSwitch(enabled: boolean): Promise<void>;
  requestFocus?(): Promise<void>;
  releaseFocus(): Promise<void>;
  registerHotkey(combo: string): Promise<ReferenceHotkeyResult>;
  subscribeEvents(handlers: ReferenceEventHandlers): () => void;
}

export interface ReferenceModeViewProps {
  readonly keymap: Keymap | null;
  readonly layout: KeyboardLayout;
  readonly activeMods: readonly Modifier[];
  readonly liveMods?: readonly Modifier[];
  readonly onChangeMods: (mods: Modifier[]) => void;
  readonly themeVariant: "light" | "dark";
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
  readonly clickThrough: boolean;
  readonly onToggleClickThrough: () => void;
  readonly hotkeyLabel?: string;
  readonly liveHitCode?: string | null;
  readonly onRequestResizeWindow?: (width: number, height: number) => void;
  readonly autoSwitch: boolean;
  readonly onEnableAutoSwitch?: () => void;
  readonly onDisableAutoSwitch: () => void;
  readonly unmatchedExe: string | null;
  /** 最近一次识别到的前台进程名与匹配说明（仅用于悬停状态提示，不落盘） */
  readonly lastForegroundExe?: string | null;
  readonly lastMatchReason?: string | null;
  /** 当前展示的键位表是否来自快捷键商店（自动回退只读预览） */
  readonly isStorePreview?: boolean;
  readonly focusSearchSignal: number;
  readonly onRequestFocus?: () => void;
  readonly onReleaseFocus: () => void;
  readonly onExitReferenceMode: () => void;
  readonly showPrivacyNotice: boolean;
  readonly onDismissPrivacyNotice: () => void;
}

const MOD_SHORT_LABEL: Readonly<Record<StandardModifier, string>> = {
  Ctrl: "Ctrl",
  Shift: "Shift",
  Alt: "Alt",
  Meta: "Win",
};

function deriveAppMonogram(appName: string): string {
  const trimmed = appName.trim();
  if (!trimmed) return "MK";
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
  onChangeMods,
  themeVariant,
  deviceSettings,
  categorySlots,
  locked,
  onToggleLock,
  opacity,
  onCycleOpacity,
  onChangeOpacity,
  windowScale = REFERENCE_SCALE_DEFAULT,
  onChangeWindowScale,
  idleCollapse = false,
  clickThrough,
  onToggleClickThrough,
  hotkeyLabel,
  liveHitCode = null,
  onRequestResizeWindow,
  autoSwitch,
  onEnableAutoSwitch,
  onDisableAutoSwitch,
  unmatchedExe,
  lastForegroundExe = null,
  lastMatchReason = null,
  isStorePreview = false,
  focusSearchSignal,
  onRequestFocus,
  onReleaseFocus,
  onExitReferenceMode,
  showPrivacyNotice,
  onDismissPrivacyNotice,
}: ReferenceModeViewProps) {
  const locale = useLocale();
  const t = (zh: string, en: string) => pickText(locale, zh, en);

  const safeScale = clampReferenceWindowScale(windowScale);

  const [query, setQuery] = useState("");
  const [searchExpanded, setSearchExpanded] = useState(false);
  const [searchFocused, setSearchFocused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [lockedMods, setLockedMods] = useState<StandardModifier[]>([]);
  const [activeLayoutLayer, setActiveLayoutLayer] = useState(0);
  const [idleCollapsed, setIdleCollapsed] = useState(false);

  // 切换软件或配列时自动重置回默认层 0
  useEffect(() => {
    setActiveLayoutLayer(0);
  }, [layout.id, keymap?.app]);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const keyboardMeasureRef = useRef<HTMLDivElement>(null);
  const idleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // 全局热键唤起搜索：自动展开胶囊与搜索框并聚焦
  useEffect(() => {
    if (focusSearchSignal <= 0) return;
    setIdleCollapsed(false);
    setSearchExpanded(true);
    onRequestFocus?.();
    const id = setTimeout(() => {
      searchInputRef.current?.focus();
      searchInputRef.current?.select();
    }, 0);
    return () => clearTimeout(id);
  }, [focusSearchSignal, onRequestFocus]);

  // 合并实体按住修饰键与点击锁定的修饰键
  const prevLiveKeyRef = useRef("");
  useEffect(() => {
    const liveKey = liveMods.join("+");
    if (liveKey === prevLiveKeyRef.current) return;
    prevLiveKeyRef.current = liveKey;
    const merged = normalizeModifiers([...lockedMods, ...liveMods]);
    onChangeMods(merged);
  }, [liveMods, lockedMods, onChangeMods]);

  const handleToggleLockMod = (mod: StandardModifier) => {
    const nextLocked = lockedMods.includes(mod)
      ? lockedMods.filter((m) => m !== mod)
      : [...lockedMods, mod];
    setLockedMods(nextLocked);
    onChangeMods(normalizeModifiers([...nextLocked, ...liveMods]));
  };

  // 闲置折叠胶囊逻辑（默认关闭；按住修饰键、鼠标移入、搜索展开时立即展开）
  const hasLiveModHeld = liveMods.length > 0;
  useEffect(() => {
    if (idleTimerRef.current) {
      clearTimeout(idleTimerRef.current);
      idleTimerRef.current = null;
    }
    if (!idleCollapse) {
      setIdleCollapsed(false);
      return;
    }
    if (hovered || hasLiveModHeld || searchExpanded || searchFocused) {
      setIdleCollapsed(false);
      return;
    }
    idleTimerRef.current = setTimeout(() => {
      setIdleCollapsed(true);
      idleTimerRef.current = null;
    }, 1000);
    return () => {
      if (idleTimerRef.current) {
        clearTimeout(idleTimerRef.current);
        idleTimerRef.current = null;
      }
    };
  }, [hovered, hasLiveModHeld, idleCollapse, searchExpanded, searchFocused]);

  // 键盘内容自然宽高（仅在配列/缩放预设/紧凑设置变化时更新，换层时保持尺寸不变）
  const unitPx = resolveKeyboardUnitPx(deviceSettings.keyboardScale);
  const fallbackKbWidth = Math.round(layout.width * unitPx);
  const fallbackKbHeight = Math.round(layout.height * unitPx);
  const [measuredKbSize, setMeasuredKbSize] = useState<{
    width: number;
    height: number;
  } | null>(null);

  useEffect(() => {
    setMeasuredKbSize(null);
  }, [layout.id, layout.width, layout.height, deviceSettings.keyboardScale, deviceSettings.compactMode]);

  useEffect(() => {
    if (idleCollapsed) return;
    const el = keyboardMeasureRef.current;
    if (!el) return;
    const canvas = el.querySelector<HTMLElement>(".qp-keyboard-canvas");
    if (!canvas) return;
    const w = Math.ceil(canvas.offsetWidth);
    const h = Math.ceil(canvas.offsetHeight);
    if (w > 0 && h > 0) {
      setMeasuredKbSize((prev) =>
        prev && prev.width === w && prev.height === h ? prev : { width: w, height: h },
      );
    }
  }, [
    idleCollapsed,
    layout.id,
    deviceSettings.keyboardScale,
    deviceSettings.compactMode,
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
        hasClickThroughBanner: clickThrough,
        hasPrivacyBanner: showPrivacyNotice && autoSwitch,
      }),
    [
      autoSwitch,
      clickThrough,
      idleCollapsed,
      naturalKbHeight,
      naturalKbWidth,
      safeScale,
      showPrivacyNotice,
    ],
  );

  // 通知桌面端同步自适应固定窗口尺寸
  useEffect(() => {
    onRequestResizeWindow?.(sizePlan.width, sizePlan.height);
  }, [onRequestResizeWindow, sizePlan.height, sizePlan.width]);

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

  const handleOpacityWheel = (e: React.WheelEvent) => {
    if (!onChangeOpacity) return;
    e.preventDefault();
    const step = e.deltaY < 0 ? 5 : -5;
    const next = Math.min(100, Math.max(25, opacity + step));
    if (next !== opacity) onChangeOpacity(next);
  };

  const handleScaleWheel = (e: React.WheelEvent) => {
    if (!onChangeWindowScale) return;
    e.preventDefault();
    const delta = e.deltaY < 0 ? REFERENCE_SCALE_STEP : -REFERENCE_SCALE_STEP;
    const next = clampReferenceWindowScale(safeScale + delta);
    if (next !== safeScale) onChangeWindowScale(next);
  };

  const handleCycleScale = () => {
    if (!onChangeWindowScale) return;
    const presets = [100, 85, 70];
    const idx = presets.indexOf(safeScale);
    const next = presets[(idx + 1) % presets.length] ?? REFERENCE_SCALE_DEFAULT;
    onChangeWindowScale(next);
  };

  const appDisplayName = keymap?.app ?? t("未选择软件", "No App");
  const appMonogram = deriveAppMonogram(appDisplayName);
  const showHoverTools = hovered || searchExpanded || searchFocused;

  // === 闲置折叠胶囊态（约 144×30） ===
  if (idleCollapsed) {
    return (
      <div
        data-testid="reference-idle-pill"
        data-tauri-drag-region
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        onClick={() => setIdleCollapsed(false)}
        className="qp-ref-pill flex h-full w-full cursor-pointer items-center justify-between gap-1.5 px-2 select-none"
        style={{
          border: clickThrough
            ? "1.5px solid var(--qp-status-warning)"
            : "1px solid var(--qp-border-strong)",
          backgroundColor: "var(--qp-bg-panel)",
        }}
        title={t("移入鼠标或按住修饰键展开查阅键盘", "Hover or hold modifier to expand")}
      >
        <div className="flex min-w-0 items-center gap-1.5" data-tauri-drag-region>
          <span className="qp-ref-app-icon" aria-hidden="true">
            {appMonogram}
          </span>
          <span className="truncate text-[11px] font-semibold" data-tauri-drag-region>
            {appDisplayName}
          </span>
        </div>
        <span
          className="qp-ref-live-dot"
          aria-label={t("实体追踪已开启", "Live tracking active")}
        />
      </div>
    );
  }

  return (
    <div
      data-testid="reference-mode-view"
      data-window-scale={safeScale}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className="qp-ref-shell flex h-full min-h-0 w-full flex-col overflow-hidden"
      style={{
        border: searchFocused
          ? "2px solid var(--qp-accent-default)"
          : clickThrough
            ? "2px solid var(--qp-status-warning)"
            : "1px solid var(--qp-border-strong)",
        backgroundColor: "var(--qp-bg-app)",
      }}
    >
      {/* 极简单行头部（28px）：软件图标 + 实体追踪圆点 + 修饰键指示点 + 放大镜搜索 + 悬停工具条 */}
      <header
        data-tauri-drag-region
        className="qp-ref-header flex h-7 shrink-0 items-center justify-between gap-1.5 px-1.5"
      >
        <div className="flex min-w-0 items-center gap-1.5" data-tauri-drag-region>
          <span
            className="qp-ref-app-icon"
            aria-hidden="true"
            data-tauri-drag-region
          >
            {appMonogram}
          </span>
          <span
            className="max-w-[120px] truncate text-[11px] font-semibold"
            title={appDisplayName}
            data-tauri-drag-region
          >
            {appDisplayName}
          </span>

          {/* 命中快捷键商店只读预览时仅展示一个小巧的商店 SVG 图标 */}
          {isStorePreview ? (
            <QuietTooltip
              placement="bottom"
              label={t(
                "来自快捷键商店（只读预览）",
                "From Shortcut Store (read-only preview)",
              )}
            >
              <span
                data-testid="reference-store-badge"
                className="inline-flex shrink-0 items-center opacity-75"
                style={{ color: "var(--qp-accent-default)" }}
                aria-label={t("来自快捷键商店", "From Shortcut Store")}
              >
                <Store size={12} aria-hidden="true" />
              </span>
            </QuietTooltip>
          ) : null}

          {/* 常驻实体追踪状态小圆点（悬停显示最近前台进程与匹配状态） */}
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
                      `实体追踪已开启 · 前台：${lastForegroundExe}${lastMatchReason ? `（${lastMatchReason}）` : ""}`,
                      `Live tracking ON · Foreground: ${lastForegroundExe}${lastMatchReason ? ` (${lastMatchReason})` : ""}`,
                    )
                  : t(
                      "实体追踪已开启 · 自动随前台软件切表已就绪（切换其他软件窗口即可自动匹配）",
                      "Live tracking ON · Auto-switch ready (focus another app window to match)",
                    )
            }
          >
            <span
              data-testid="reference-live-dot"
              className="qp-ref-live-dot"
              role="status"
              aria-label={t("实体追踪已开启", "Live tracking active")}
            />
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

          {unmatchedExe && autoSwitch && !locked ? (
            <span
              className="qp-caption max-w-[90px] truncate text-[10px]"
              title={t(`未匹配 ${unmatchedExe}`, `Unmatched ${unmatchedExe}`)}
            >
              {t(`未匹配 ${unmatchedExe}`, `Unmatched ${unmatchedExe}`)}
            </span>
          ) : null}

          {/* 修饰键指示点（Ctrl / Shift / Alt / Win）：按住亮起自动切层，点击锁定/解除 */}
          <div
            className="flex shrink-0 items-center gap-0.5"
            role="group"
            aria-label={t("修饰键层指示与锁定", "Modifier layer indicators")}
          >
            {MODIFIER_ORDER.map((mod) => {
              const isHeld = liveMods.includes(mod);
              const isLocked = lockedMods.includes(mod);
              const isActive = activeMods.includes(mod) || isHeld || isLocked;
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
                    aria-pressed={isActive}
                    onClick={() => handleToggleLockMod(mod)}
                    className={`qp-ref-mod-pill ${
                      isActive ? "qp-ref-mod-pill-active" : ""
                    } ${isLocked ? "qp-ref-mod-pill-locked" : ""}`}
                  >
                    <span className="qp-ref-mod-dot" aria-hidden="true" />
                    <span>{MOD_SHORT_LABEL[mod]}</span>
                  </button>
                </QuietTooltip>
              );
            })}
            {activeLayoutLayer > 0 ? (
              <QuietTooltip
                placement="bottom"
                label={t(
                  `当前处于配列层 L${activeLayoutLayer}（点击或再点换层键返回默认层）`,
                  `Active layout layer L${activeLayoutLayer} (click to return to default layer)`,
                )}
              >
                <button
                  type="button"
                  data-testid="ref-active-layout-layer"
                  aria-pressed
                  onClick={() => setActiveLayoutLayer(0)}
                  className="qp-ref-mod-pill qp-ref-mod-pill-active"
                >
                  <span>{`L${activeLayoutLayer}`}</span>
                </button>
              </QuietTooltip>
            ) : null}
          </div>
        </div>

        {/* 右侧：放大镜（点击/热键展开搜索）+ 悬停才出现的小工具条 */}
        <div className="flex shrink-0 items-center gap-1">
          {searchExpanded ? (
            <div className="relative flex items-center">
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
                  onBlur={() => {
                    setSearchFocused(false);
                    if (!query) setSearchExpanded(false);
                    onReleaseFocus();
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") {
                      e.preventDefault();
                      if (query) {
                        setQuery("");
                      } else {
                        setSearchExpanded(false);
                        searchInputRef.current?.blur();
                        onReleaseFocus();
                      }
                    }
                  }}
                  aria-label={t("搜索快捷键", "Search shortcuts")}
                  placeholder={t("搜索快捷键", "Search shortcuts")}
                  className="qp-input h-6 w-32 pr-5 text-[11px]"
                  style={{ paddingLeft: "22px" }}
                />
              </QuietTooltip>
              <button
                type="button"
                aria-label={t("关闭搜索", "Close search")}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  setQuery("");
                  setSearchExpanded(false);
                  onReleaseFocus();
                }}
                className="qp-btn qp-btn-ghost absolute right-0.5 h-4 w-4 p-0"
              >
                <X size={10} aria-hidden="true" />
              </button>
            </div>
          ) : (
            <QuietTooltip
              placement="bottom"
              label={
                hotkeyLabel
                  ? t(`搜索快捷键（${hotkeyLabel} 唤起，Esc 收回）`, `Search shortcuts (${hotkeyLabel}, Esc to close)`)
                  : t("搜索快捷键（Esc 收回）", "Search shortcuts (Esc to close)")
              }
            >
              <button
                type="button"
                data-testid="ref-search-trigger"
                aria-label={t("搜索快捷键", "Search shortcuts")}
                onClick={() => {
                  setSearchExpanded(true);
                  onRequestFocus?.();
                  setTimeout(() => searchInputRef.current?.focus(), 0);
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
              label={t(
                `透明度：${opacity}%（滚轮微调 / 点击切换）`,
                `Opacity: ${opacity}% (scroll / click)`,
              )}
            >
              <button
                type="button"
                aria-label={t(`调整透明度（当前 ${opacity}%）`, `Opacity (${opacity}%)`)}
                onClick={onCycleOpacity}
                onWheel={handleOpacityWheel}
                className="qp-ref-text-btn"
              >
                <Eye size={11} aria-hidden="true" />
                <span>{opacity}%</span>
              </button>
            </QuietTooltip>

            {onChangeWindowScale ? (
              <QuietTooltip
                placement="bottom"
                label={t(
                  `窗口缩放：${safeScale}%（${REFERENCE_SCALE_MIN}%–${REFERENCE_SCALE_MAX}%，滚轮微调 / 点击切换）`,
                  `Window scale: ${safeScale}% (${REFERENCE_SCALE_MIN}%–${REFERENCE_SCALE_MAX}%, scroll / click)`,
                )}
              >
                <button
                  type="button"
                  data-testid="ref-scale-btn"
                  aria-label={t(`查阅窗口缩放（当前 ${safeScale}%）`, `Window scale (${safeScale}%)`)}
                  onClick={handleCycleScale}
                  onWheel={handleScaleWheel}
                  className="qp-ref-text-btn"
                >
                  <span>{safeScale}%</span>
                </button>
              </QuietTooltip>
            ) : null}

            <QuietTooltip
              placement="bottom"
              label={
                clickThrough
                  ? t("点击穿透：已开启（托盘或快捷键恢复）", "Click-through: ON (tray or hotkey to restore)")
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
              label={t("退出查阅模式，恢复编辑窗口", "Exit Reference Mode")}
            >
              <button
                type="button"
                aria-label={t("返回编辑状态", "Return to editor")}
                onClick={onExitReferenceMode}
                className="qp-ref-text-btn qp-ref-exit-btn"
              >
                <Maximize2 size={11} aria-hidden="true" />
                <span>{t("编辑", "Edit")}</span>
              </button>
            </QuietTooltip>
          </div>
        </div>
      </header>

      {/* 点击穿透常驻恢复提示条（不依赖悬停与焦点） */}
      {clickThrough ? (
        <div
          role="status"
          data-testid="reference-clickthrough-banner"
          className="flex h-6 shrink-0 items-center justify-center px-2 text-[10.5px] font-semibold"
          style={{
            backgroundColor: "var(--qp-accent-muted)",
            color: "var(--qp-accent-default)",
            borderBottom: "1px solid var(--qp-accent-default)",
          }}
        >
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

      {/* 首次进入查阅态隐私透明提示条 */}
      {showPrivacyNotice && autoSwitch ? (
        <div
          role="status"
          data-testid="reference-privacy-notice"
          className="flex shrink-0 flex-wrap items-center justify-between gap-1.5 px-2 py-1 text-[10.5px]"
          style={{
            backgroundColor: "var(--qp-bg-control)",
            borderBottom: "1px solid var(--qp-border-subtle)",
          }}
        >
          <span className="qp-caption m-0">
            {t(
              "仅读取前台程序名用于自动切表，不读标题、不落盘。",
              "Reads foreground process name only—never window titles or stored.",
            )}
          </span>
          <div className="flex shrink-0 items-center gap-1">
            <QuietButton size="sm" variant="ghost" onClick={onDisableAutoSwitch}>
              {t("关闭", "Disable")}
            </QuietButton>
            <QuietButton size="sm" variant="secondary" onClick={onDismissPrivacyNotice}>
              {t("知道了", "OK")}
            </QuietButton>
          </div>
        </div>
      ) : null}

      {/* 无底板、整体等比缩放的只读键盘内容区（4–6px 内边距，无滚动条） */}
      <div className="qp-ref-body flex min-h-0 flex-1 items-center justify-center overflow-hidden">
        {keymap ? (
          <div
            className="qp-ref-scale-frame"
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
                activeLayoutLayer={activeLayoutLayer}
                onLayerSwitchKeyClick={(targetLayer) =>
                  setActiveLayoutLayer((prev) =>
                    prev === targetLayer ? 0 : targetLayer,
                  )
                }
                selectedCode={null}
                onSelectKey={() => {}}
                disabled={false}
                compactMode={deviceSettings.compactMode}
                showSubLabels={deviceSettings.showSubLabels}
                showTransparentBindings={deviceSettings.showTransparentBindings}
                fourCharMode={deviceSettings.fourCharMode}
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
    </div>
  );
}
