import { useEffect, useMemo, useRef, useState } from "react";
import {
  Eye,
  Lock,
  Maximize2,
  MousePointerClick,
  Radio,
  Search,
  Unlock,
  X,
} from "lucide-react";
import {
  getBindingsForLayer,
  getLayerKey,
  MODIFIER_ORDER,
  resolveKeyboardUnitPx,
  searchBindings,
  type KeyboardLayout,
  type Keymap,
  type Modifier,
} from "@mamekeynote/core";
import { pickText, useLocale } from "../i18n/index.js";
import { QuietBadge, QuietButton, QuietTooltip } from "../shared/index.js";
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
  readonly onChangeMods: (mods: Modifier[]) => void;
  readonly themeVariant: "light" | "dark";
  readonly deviceSettings: DeviceSettings;
  readonly categorySlots?: Readonly<Record<string, number>>;
  readonly locked: boolean;
  readonly onToggleLock: () => void;
  readonly opacity: number;
  readonly onCycleOpacity: () => void;
  readonly onChangeOpacity?: (nextOpacity: number) => void;
  readonly clickThrough: boolean;
  readonly onToggleClickThrough: () => void;
  readonly hotkeyLabel?: string;
  readonly liveHitCode?: string | null;
  readonly onRequestResizeWindow?: (width: number, height: number) => void;
  readonly autoSwitch: boolean;
  readonly onDisableAutoSwitch: () => void;
  readonly unmatchedExe: string | null;
  readonly focusSearchSignal: number;
  readonly onRequestFocus?: () => void;
  readonly onReleaseFocus: () => void;
  readonly onExitReferenceMode: () => void;
  readonly showPrivacyNotice: boolean;
  readonly onDismissPrivacyNotice: () => void;
}

export function ReferenceModeView({
  keymap,
  layout,
  activeMods,
  onChangeMods,
  themeVariant,
  deviceSettings,
  categorySlots,
  locked,
  onToggleLock,
  opacity,
  onCycleOpacity,
  onChangeOpacity,
  clickThrough,
  onToggleClickThrough,
  hotkeyLabel,
  liveHitCode = null,
  onRequestResizeWindow,
  autoSwitch,
  onDisableAutoSwitch,
  unmatchedExe,
  focusSearchSignal,
  onRequestFocus,
  onReleaseFocus,
  onExitReferenceMode,
  showPrivacyNotice,
  onDismissPrivacyNotice,
}: ReferenceModeViewProps) {
  const locale = useLocale();
  const t = (zh: string, en: string) => pickText(locale, zh, en);
  const [query, setQuery] = useState("");
  const [searchFocused, setSearchFocused] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (focusSearchSignal <= 0) return;
    searchInputRef.current?.focus();
    searchInputRef.current?.select();
  }, [focusSearchSignal]);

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

  const activeLayerKey = getLayerKey(activeMods);

  // 根据当前键盘配列尺寸自适应固定查阅窗口大小，消除多余留白
  useEffect(() => {
    if (!onRequestResizeWindow) return;
    const unitPx = resolveKeyboardUnitPx(deviceSettings.keyboardScale);
    const kbWidth = Math.round(layout.width * unitPx);
    const kbHeight = Math.round(layout.height * unitPx);
    const chromeHeight =
      148 +
      (clickThrough ? 32 : 0) +
      (showPrivacyNotice && autoSwitch ? 46 : 0);
    const idealWidth = Math.max(520, kbWidth + 76);
    const idealHeight = Math.max(260, kbHeight + chromeHeight);
    onRequestResizeWindow(idealWidth, idealHeight);
  }, [
    autoSwitch,
    clickThrough,
    deviceSettings.keyboardScale,
    layout.height,
    layout.id,
    layout.width,
    onRequestResizeWindow,
    showPrivacyNotice,
  ]);

  const handleOpacityWheel = (e: React.WheelEvent) => {
    if (!onChangeOpacity) return;
    e.preventDefault();
    const step = e.deltaY < 0 ? 5 : -5;
    const next = Math.min(100, Math.max(25, opacity + step));
    if (next !== opacity) {
      onChangeOpacity(next);
    }
  };

  return (
    <div
      data-testid="reference-mode-view"
      className="flex h-full min-h-0 w-full flex-col overflow-hidden rounded-lg"
      style={{
        border: searchFocused
          ? "3px solid var(--qp-accent-default)"
          : clickThrough
            ? "3px solid var(--qp-status-warning)"
            : "3px solid var(--qp-border-strong)",
        backgroundColor: "var(--qp-bg-app)",
      }}
    >
      {/* 顶部紧凑工具条（可拖动窗口） */}
      <header
        data-tauri-drag-region
        className="flex shrink-0 flex-wrap items-center justify-between gap-1.5 px-2.5 py-1.5"
        style={{
          borderBottom: "1px solid var(--qp-border-subtle)",
          backgroundColor: "var(--qp-bg-panel)",
        }}
      >
        <div
          className="flex min-w-0 items-center gap-1.5"
          data-tauri-drag-region
        >
          <span
            className="truncate text-xs font-semibold"
            data-tauri-drag-region
          >
            {keymap?.app ?? t("未选择软件", "No App")}
          </span>
          {unmatchedExe && autoSwitch && !locked ? (
            <QuietBadge tone="neutral">
              {t(`未匹配 ${unmatchedExe}`, `Unmatched ${unmatchedExe}`)}
            </QuietBadge>
          ) : null}
          {locked ? (
            <QuietBadge tone="ready">{t("已锁定", "Locked")}</QuietBadge>
          ) : null}
          <QuietBadge tone="ready" className="shrink-0">
            <Radio size={11} aria-hidden="true" />
            <span>{t("实体追踪", "Live")}</span>
          </QuietBadge>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <div className="relative flex items-center">
            <Search
              size={12}
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 opacity-60"
            />
            <input
              ref={searchInputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onMouseDown={() => {
                onRequestFocus?.();
              }}
              onFocus={() => {
                setSearchFocused(true);
                onRequestFocus?.();
              }}
              onBlur={() => {
                setSearchFocused(false);
                onReleaseFocus();
              }}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  e.preventDefault();
                  if (query) {
                    setQuery("");
                  } else {
                    searchInputRef.current?.blur();
                    onReleaseFocus();
                  }
                }
              }}
              aria-label={t("查阅搜索快捷键", "Search shortcuts in reference mode")}
              placeholder={t("搜索快捷键… (Esc 归还焦点)", "Search… (Esc to return)")}
              className="qp-input h-7 w-40 pr-6 text-xs"
              style={{ paddingLeft: "26px" }}
            />
            {query ? (
              <button
                type="button"
                aria-label={t("清空搜索", "Clear search")}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => setQuery("")}
                className="qp-btn qp-btn-ghost absolute right-0.5 h-5 w-5 p-0"
              >
                <X size={11} aria-hidden="true" />
              </button>
            ) : null}
          </div>

          <QuietTooltip
            placement="bottom"
            label={
              locked
                ? t("已锁定当前软件（点击恢复自动切表）", "App locked (click to auto-switch)")
                : t("锁定当前软件（暂停自动切表）", "Lock current app (pause auto-switch)")
            }
          >
            <QuietButton
              size="sm"
              variant={locked ? "primary" : "ghost"}
              aria-label={locked ? t("取消锁定软件", "Unlock app") : t("锁定当前软件", "Lock app")}
              aria-pressed={locked}
              icon={locked ? <Lock size={13} /> : <Unlock size={13} />}
              onClick={onToggleLock}
              className="px-1.5"
            />
          </QuietTooltip>

          <QuietTooltip
            placement="bottom"
            label={t(
              `透明度：${opacity}%（滚轮微调 / 点击切换档位）`,
              `Opacity: ${opacity}% (scroll to adjust / click to cycle)`,
            )}
          >
            <QuietButton
              size="sm"
              variant="ghost"
              aria-label={t(`调整透明度（当前 ${opacity}%）`, `Opacity (${opacity}%)`)}
              icon={<Eye size={13} />}
              onClick={onCycleOpacity}
              onWheel={handleOpacityWheel}
              className="px-1.5 text-[11px]"
            >
              {opacity}%
            </QuietButton>
          </QuietTooltip>

          <QuietTooltip
            placement="bottom"
            label={
              clickThrough
                ? t("点击穿透：已开启（托盘或快捷键可取消）", "Click-through: ON (tray or hotkey to disable)")
                : t("点击穿透：已关闭（点击开启）", "Click-through: OFF (click to enable)")
            }
          >
            <QuietButton
              size="sm"
              variant={clickThrough ? "primary" : "ghost"}
              aria-label={t("切换点击穿透", "Toggle click-through")}
              aria-pressed={clickThrough}
              icon={<MousePointerClick size={13} />}
              onClick={onToggleClickThrough}
              className="px-1.5"
            />
          </QuietTooltip>

          <QuietTooltip
            placement="bottom"
            label={t("退出查阅模式，恢复编辑窗口", "Exit Reference Mode and restore editor")}
          >
            <QuietButton
              size="sm"
              variant="secondary"
              aria-label={t("返回编辑状态", "Return to editor")}
              icon={<Maximize2 size={13} />}
              onClick={onExitReferenceMode}
              className="px-2"
            >
              {t("编辑", "Editor")}
            </QuietButton>
          </QuietTooltip>
        </div>
      </header>

      {/* 点击穿透常驻恢复提示条（穿透态不依赖鼠标悬停或焦点，始终显示） */}
      {clickThrough ? (
        <div
          role="status"
          data-testid="reference-clickthrough-banner"
          className="flex shrink-0 items-center justify-center gap-2 px-3 py-1 text-[11px] font-semibold"
          style={{
            backgroundColor: "var(--qp-accent-muted)",
            color: "var(--qp-accent-default)",
            borderBottom: "1px solid var(--qp-accent-default)",
          }}
        >
          <span>
            {hotkeyLabel
              ? t(
                  `点击穿透已开启 · 按 ${hotkeyLabel} 或右键系统托盘「取消点击穿透」恢复`,
                  `Click-through ON · Press ${hotkeyLabel} or use system tray to restore`,
                )
              : t(
                  "点击穿透已开启 · 右键系统托盘「取消点击穿透」或按全局快捷键恢复",
                  "Click-through ON · Use system tray or global hotkey to restore",
                )}
          </span>
        </div>
      ) : null}

      {/* 首次进入查阅态隐私透明提示条 */}
      {showPrivacyNotice && autoSwitch ? (
        <div
          role="status"
          data-testid="reference-privacy-notice"
          className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 text-[11px]"
          style={{
            backgroundColor: "var(--qp-bg-control)",
            borderBottom: "1px solid var(--qp-border-subtle)",
          }}
        >
          <span className="qp-caption m-0">
            {t(
              "查阅模式仅读取前台程序名（如 blender.exe）用于自动切表，绝不读取窗口标题、不存储、不联网。",
              "Reference Mode only reads foreground process names (e.g. blender.exe) to switch keymaps—never window titles, never stored.",
            )}
          </span>
          <div className="flex shrink-0 items-center gap-1.5">
            <QuietButton
              size="sm"
              variant="ghost"
              onClick={onDisableAutoSwitch}
            >
              {t("关闭自动切表", "Disable auto-switch")}
            </QuietButton>
            <QuietButton
              size="sm"
              variant="secondary"
              onClick={onDismissPrivacyNotice}
            >
              {t("知道了", "Got it")}
            </QuietButton>
          </div>
        </div>
      ) : null}

      {/* 精简修饰层切换条 */}
      <div
        className="flex shrink-0 flex-wrap items-center gap-1 px-2.5 py-1.5"
        style={{ borderBottom: "1px solid var(--qp-border-subtle)" }}
      >
        <QuietButton
          size="sm"
          variant={activeLayerKey === "base" ? "primary" : "ghost"}
          onClick={() => onChangeMods([])}
        >
          {t("默认", "Default")}
        </QuietButton>
        {MODIFIER_ORDER.map((mod) => {
          const isActive = activeMods.includes(mod);
          return (
            <QuietButton
              key={mod}
              size="sm"
              variant={isActive ? "primary" : "ghost"}
              onClick={() =>
                onChangeMods(
                  isActive
                    ? activeMods.filter((m) => m !== mod)
                    : [...activeMods, mod],
                )
              }
            >
              {mod}
            </QuietButton>
          );
        })}
      </div>

      {/* 只读紧凑键盘画布（自适应窗口大小，无滚动条与穿模） */}
      <div className="flex min-h-0 flex-1 items-center justify-center overflow-hidden px-3 py-2.5">
        {keymap ? (
          <KeyboardView
            layout={layout}
            activeMods={activeMods}
            layerBindings={layerBindings}
            selectedCode={null}
            onSelectKey={() => {}}
            disabled={false}
            compactMode={true}
            showSubLabels={false}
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
        ) : (
          <p className="qp-caption m-0">
            {t("暂无可查阅的键位表，请返回编辑模式新建或从商店导入。", "No keymap available. Return to Editor to create or import one.")}
          </p>
        )}
      </div>
    </div>
  );
}
