import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { RotateCcw } from "lucide-react";
import {
  computeReferenceEffectiveOpacities,
  computeScaledMinFontSizePx,
  findBinding,
  type KeyboardScalePreset,
  type KeyDef,
  type Keymap,
  type ResolvedLocale,
} from "@mamekeynote/core";
import {
  applyThemePreferences,
  COLOR_SCHEMES,
  DEFAULT_HEADER_GLASS,
  DEFAULT_KEYCAP_GLASS,
  KeyBindingPopover,
  loadThemePreferences,
  pickText,
  SCHEME_LABELS,
  THEME_PRESETS,
  type ColorScheme,
  type PopoverSavePayload,
  type PopoverSaveResult,
  type ReferenceLayerGlass,
  type ThemeVariant,
} from "@mamekeynote/ui";
import {
  closePopoverWindowDesktop,
  emitPopoverAppearanceDesktop,
  emitPopoverCategoryColorDesktop,
  emitPopoverCategoryLabelDesktop,
  emitPopoverDeleteDesktop,
  emitPopoverSaveDesktop,
  getPopoverPayloadDesktop,
  notifyPopoverReadyDesktop,
  resizePopoverWindowDesktop,
  subscribePopoverUpdateDesktop,
  type AppearancePopoverWindowPayload,
  type BindingPopoverWindowPayload,
  type PopoverWindowPayload,
} from "../platform/popoverService.js";

const LEAVE_CLOSE_DELAY_MS = 180;

function AppearancePopoverContent({
  initial,
  onThemeApplied,
}: {
  readonly initial: AppearancePopoverWindowPayload;
  readonly onThemeApplied: (variant: ThemeVariant, scheme: ColorScheme) => void;
}) {
  const t = (zh: string, en: string) => pickText(initial.locale, zh, en);
  const [scope, setScope] = useState<"global" | "app">(
    initial.isPerAppOverride ? "app" : "global",
  );
  const [activeLayerTab, setActiveLayerTab] = useState<"backdrop" | "header" | "keycaps">(
    "backdrop",
  );
  const [globalOpacity, setGlobalOpacity] = useState(initial.globalOpacity);
  const [headerOpacity, setHeaderOpacity] = useState(initial.headerOpacity);
  const [containerOpacity, setContainerOpacity] = useState(initial.containerOpacity);
  const [keycapOpacity, setKeycapOpacity] = useState(initial.keycapOpacity);
  const [windowScale, setWindowScale] = useState(initial.windowScale);
  const [keyboardScale, setKeyboardScale] = useState<KeyboardScalePreset>(
    initial.keyboardScale ?? "medium",
  );
  const [windowEffect, setWindowEffect] = useState<"none" | "acrylic">(
    initial.windowEffect,
  );
  const [blurRadius, setBlurRadius] = useState(initial.blurRadius ?? 14);
  const [frostOpacity, setFrostOpacity] = useState(initial.frostOpacity ?? 100);
  const [frostTint, setFrostTint] = useState<"auto" | "light" | "dark">(
    initial.frostTint ?? "auto",
  );
  const [frostCorner, setFrostCorner] = useState<"round" | "small" | "square">(
    initial.frostCorner ?? "round",
  );
  const [headerGlass, setHeaderGlass] = useState<ReferenceLayerGlass>(
    initial.headerGlass ?? DEFAULT_HEADER_GLASS,
  );
  const [keycapGlass, setKeycapGlass] = useState<ReferenceLayerGlass>(
    initial.keycapGlass ?? DEFAULT_KEYCAP_GLASS,
  );
  const [variant, setVariant] = useState<ThemeVariant>(initial.themeVariant);
  const [scheme, setScheme] = useState<ColorScheme>(initial.colorScheme);

  const eff = computeReferenceEffectiveOpacities({
    globalOpacity,
    headerOpacity,
    containerOpacity,
    keycapOpacity,
  });
  const fontMetrics = computeScaledMinFontSizePx({
    baseActionFontPx: initial.baseActionFontPx,
    baseLabelFontPx: initial.baseLabelFontPx,
    scalePercent: windowScale,
  });

  const emitScoped = (patch: Parameters<typeof emitPopoverAppearanceDesktop>[0]) => {
    emitPopoverAppearanceDesktop({
      scope,
      appName: initial.appName,
      ...patch,
    });
  };

  const handleGlobal = (v: number) => {
    setGlobalOpacity(v);
    emitScoped({ globalOpacity: v });
  };
  const handleHeader = (v: number) => {
    setHeaderOpacity(v);
    emitScoped({ headerOpacity: v });
  };
  const handleContainer = (v: number) => {
    setContainerOpacity(v);
    emitScoped({ containerOpacity: v });
  };
  const handleKeycap = (v: number) => {
    setKeycapOpacity(v);
    emitScoped({ keycapOpacity: v });
  };
  const handleScale = (v: number) => {
    setWindowScale(v);
    emitScoped({ windowScale: v });
  };
  const handleKeyboardScale = (next: KeyboardScalePreset) => {
    setKeyboardScale(next);
    emitPopoverAppearanceDesktop({ keyboardScale: next });
  };
  const handleToggleEffect = () => {
    const next = windowEffect === "acrylic" ? "none" : "acrylic";
    setWindowEffect(next);
    emitScoped({ windowEffect: next });
  };
  const handleBlurRadius = (v: number) => {
    setBlurRadius(v);
    emitScoped({ blurRadius: v });
  };
  const handleFrostOpacity = (v: number) => {
    setFrostOpacity(v);
    emitScoped({ frostOpacity: v });
  };
  const handleFrostTint = (v: "auto" | "light" | "dark") => {
    setFrostTint(v);
    emitScoped({ frostTint: v });
  };
  const handleFrostCorner = (v: "round" | "small" | "square") => {
    setFrostCorner(v);
    emitScoped({ frostCorner: v });
  };
  const updateHeaderGlass = (patch: Partial<ReferenceLayerGlass>) => {
    const next: ReferenceLayerGlass = { ...headerGlass, ...patch };
    setHeaderGlass(next);
    emitScoped({ headerGlass: next });
  };
  const updateKeycapGlass = (patch: Partial<ReferenceLayerGlass>) => {
    const next: ReferenceLayerGlass = { ...keycapGlass, ...patch };
    setKeycapGlass(next);
    emitScoped({ keycapGlass: next });
  };
  const handleSwitchScope = (nextScope: "global" | "app") => {
    setScope(nextScope);
    emitPopoverAppearanceDesktop({
      scope: nextScope,
      appName: initial.appName,
      globalOpacity,
      headerOpacity,
      containerOpacity,
      keycapOpacity,
      windowScale,
      showFrame: false,
    });
  };
  const handleVariant = (next: ThemeVariant) => {
    setVariant(next);
    onThemeApplied(next, scheme);
    emitPopoverAppearanceDesktop({ themeVariant: next });
  };
  const handleScheme = (next: ColorScheme) => {
    setScheme(next);
    onThemeApplied(variant, next);
    emitPopoverAppearanceDesktop({ colorScheme: next });
  };
  const handleReset = () => {
    setGlobalOpacity(94);
    setHeaderOpacity(100);
    setContainerOpacity(100);
    setKeycapOpacity(100);
    setWindowScale(100);
    setKeyboardScale("medium");
    setWindowEffect("none");
    setBlurRadius(14);
    setFrostOpacity(100);
    setFrostTint("auto");
    setFrostCorner("round");
    setHeaderGlass(DEFAULT_HEADER_GLASS);
    setKeycapGlass(DEFAULT_KEYCAP_GLASS);
    emitScoped({
      globalOpacity: 94,
      headerOpacity: 100,
      containerOpacity: 100,
      keycapOpacity: 100,
      windowScale: 100,
      keyboardScale: "medium",
      showFrame: false,
      windowEffect: "none",
      frostStrength: 35,
      blurRadius: 14,
      frostOpacity: 100,
      frostStyle: "acrylic",
      frostTint: "auto",
      frostCorner: "round",
      headerGlass: DEFAULT_HEADER_GLASS,
      keycapGlass: DEFAULT_KEYCAP_GLASS,
    });
  };

  return (
    <div className="mkn-popover mkn-popover-standalone mkn-popover-compact">
      <div className="mkn-popover-header" data-tauri-drag-region="">
        <span className="mkn-popover-title" data-tauri-drag-region="">
          {t("外观与皮肤", "Appearance")}
        </span>
        <button
          type="button"
          className="mkn-embed-btn"
          title={t("恢复默认外观", "Reset appearance defaults")}
          onClick={handleReset}
        >
          <RotateCcw size={11} aria-hidden="true" />
          <span>{t("重置", "Reset")}</span>
        </button>
      </div>

      {/* 作用域切换：全部软件 / 仅当前软件 */}
      <div className="flex items-center justify-between gap-1 text-[10.5px]">
        <span className="truncate text-[var(--qp-text-secondary)]">
          {t("应用于", "Apply to")}
        </span>
        <div className="inline-flex items-center gap-1">
          <button
            type="button"
            className={`mkn-embed-btn ${scope === "global" ? "mkn-embed-btn-primary" : ""}`}
            onClick={() => handleSwitchScope("global")}
          >
            {t("全部软件", "All apps")}
          </button>
          <button
            type="button"
            className={`mkn-embed-btn ${scope === "app" ? "mkn-embed-btn-primary" : ""}`}
            title={initial.appName}
            onClick={() => handleSwitchScope("app")}
          >
            {t("仅当前软件", "This app")}
          </button>
        </div>
      </div>

      {/* 全局透明度 + 窗口缩放 + 三项细分透明度 */}
      <div className="flex flex-col gap-1.5 py-0.5">
        <label className="flex items-center justify-between gap-2 text-[11px]">
          <span className="shrink-0 text-[var(--qp-text-secondary)]">
            {t("全局透明", "Global")}
          </span>
          <div className="flex items-center gap-1.5">
            <input
              type="range"
              min={25}
              max={100}
              step={5}
              value={globalOpacity}
              onChange={(e) => handleGlobal(Number(e.target.value))}
              className="qp-range w-24"
            />
            <span className="w-8 text-right font-mono text-[10.5px] text-[var(--qp-text-secondary)]">
              {globalOpacity}%
            </span>
          </div>
        </label>

        <div className="flex flex-col gap-0.5">
          <label className="flex items-center justify-between gap-2 text-[11px]">
            <span className="shrink-0 text-[var(--qp-text-secondary)]">
              {t("窗口缩放", "Scale")}
            </span>
            <div className="flex items-center gap-1.5">
              <input
                type="range"
                min={70}
                max={100}
                step={5}
                value={windowScale}
                onChange={(e) => handleScale(Number(e.target.value))}
                className="qp-range w-24"
              />
              <span className="w-8 text-right font-mono text-[10.5px] text-[var(--qp-text-secondary)]">
                {windowScale}%
              </span>
            </div>
          </label>
          {fontMetrics.belowNinePx ? (
            <span
              className="text-right text-[10px]"
              style={{ color: "var(--qp-status-warning)" }}
            >
              {t(
                `最小字号 ${fontMetrics.minPx}px（低于 9px）`,
                `Min font ${fontMetrics.minPx}px (< 9px)`,
              )}
            </span>
          ) : null}
        </div>

        <div className="flex items-center justify-between gap-2 text-[11px]">
          <span className="shrink-0 text-[var(--qp-text-secondary)]">
            {t("键帽大小", "Keycap size")}
          </span>
          <div className="inline-flex items-center gap-1">
            {(["small", "medium", "large"] as const).map((sz) => (
              <button
                key={sz}
                type="button"
                className={`mkn-embed-btn ${keyboardScale === sz ? "mkn-embed-btn-primary" : ""}`}
                onClick={() => handleKeyboardScale(sz)}
              >
                {sz === "small"
                  ? t("小", "S")
                  : sz === "medium"
                    ? t("中", "M")
                    : t("大", "L")}
              </button>
            ))}
          </div>
        </div>

        {/* 三层独立材质与毛玻璃面板（背景底板 / 菜单栏 / 键帽） */}
        <div
          className="mt-0.5 flex flex-col gap-1.5 rounded-md border px-2 py-1.5"
          style={{
            borderColor: "var(--qp-border-subtle)",
            backgroundColor: "var(--qp-bg-panel)",
          }}
        >
          <div className="grid grid-cols-3 gap-1" role="tablist">
            {(
              [
                { id: "backdrop", zh: "背景底板", en: "Backdrop", on: windowEffect === "acrylic" },
                { id: "header", zh: "菜单栏", en: "Header", on: headerGlass.enabled },
                { id: "keycaps", zh: "键帽", en: "Keycaps", on: keycapGlass.enabled },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activeLayerTab === tab.id}
                onClick={() => setActiveLayerTab(tab.id)}
                className={`mkn-embed-btn ${activeLayerTab === tab.id ? "mkn-embed-btn-primary" : ""}`}
              >
                <span>{t(tab.zh, tab.en)}</span>
                {tab.on ? <span aria-hidden="true">·</span> : null}
              </button>
            ))}
          </div>

          {activeLayerTab === "backdrop" ? (
            <>
              <label className="flex items-center justify-between gap-2 text-[10.5px]">
                <span className="shrink-0 text-[var(--qp-text-secondary)]">
                  {t("底色浓度", "Surface")}
                </span>
                <div className="flex items-center gap-1.5">
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={containerOpacity}
                    onChange={(e) => handleContainer(Number(e.target.value))}
                    className="qp-range w-24"
                  />
                  <span className="w-8 text-right font-mono text-[10px] text-[var(--qp-text-secondary)]">
                    {containerOpacity}%
                  </span>
                </div>
              </label>

              <div className="flex items-center justify-between gap-2 text-[10.5px]">
                <span className="text-[var(--qp-text-secondary)]">
                  {t("毛玻璃", "Frosted")}
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={windowEffect === "acrylic"}
                  onClick={handleToggleEffect}
                  className={`mkn-embed-btn ${windowEffect === "acrylic" ? "mkn-embed-btn-primary" : ""}`}
                >
                  {windowEffect === "acrylic" ? t("已开启", "On") : t("已关闭", "Off")}
                </button>
              </div>

              {windowEffect === "acrylic" ? (
                <>
                  <label className="flex items-center justify-between gap-2 text-[10.5px]">
                    <span className="shrink-0 text-[var(--qp-text-secondary)]">
                      {t("模糊半径", "Blur")}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="range"
                        min={0}
                        max={30}
                        step={1}
                        value={blurRadius}
                        onChange={(e) => handleBlurRadius(Number(e.target.value))}
                        className="qp-range w-24"
                      />
                      <span className="w-8 text-right font-mono text-[10px] text-[var(--qp-text-secondary)]">
                        {blurRadius}px
                      </span>
                    </div>
                  </label>

                  <label className="flex items-center justify-between gap-2 text-[10.5px]">
                    <span className="shrink-0 text-[var(--qp-text-secondary)]">
                      {t("玻璃透明", "Opacity")}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={5}
                        value={frostOpacity}
                        onChange={(e) => handleFrostOpacity(Number(e.target.value))}
                        className="qp-range w-24"
                      />
                      <span className="w-8 text-right font-mono text-[10px] text-[var(--qp-text-secondary)]">
                        {frostOpacity}%
                      </span>
                    </div>
                  </label>

                  <div className="flex items-center justify-between gap-2 text-[10.5px]">
                    <span className="text-[var(--qp-text-secondary)]">
                      {t("磨砂色调", "Tone")}
                    </span>
                    <div className="inline-flex items-center gap-1">
                      {(["auto", "light", "dark"] as const).map((tone) => (
                        <button
                          key={tone}
                          type="button"
                          className={`mkn-embed-btn ${frostTint === tone ? "mkn-embed-btn-primary" : ""}`}
                          onClick={() => handleFrostTint(tone)}
                        >
                          {tone === "auto"
                            ? t("跟随", "Auto")
                            : tone === "light"
                              ? t("浅白", "Light")
                              : t("深烟", "Dark")}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 text-[10.5px]">
                    <span className="text-[var(--qp-text-secondary)]">
                      {t("窗口圆角", "Corner")}
                    </span>
                    <div className="inline-flex items-center gap-1">
                      {(["round", "small", "square"] as const).map((c) => (
                        <button
                          key={c}
                          type="button"
                          className={`mkn-embed-btn ${frostCorner === c ? "mkn-embed-btn-primary" : ""}`}
                          onClick={() => handleFrostCorner(c)}
                        >
                          {c === "round"
                            ? t("大", "Round")
                            : c === "small"
                              ? t("小", "Small")
                              : t("直角", "None")}
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              ) : null}
            </>
          ) : null}

          {activeLayerTab === "header" ? (
            <>
              <label className="flex items-center justify-between gap-2 text-[10.5px]">
                <span className="shrink-0 text-[var(--qp-text-secondary)]">
                  {t("底色浓度", "Surface")}
                </span>
                <div className="flex items-center gap-1.5">
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={headerOpacity}
                    onChange={(e) => handleHeader(Number(e.target.value))}
                    className="qp-range w-24"
                  />
                  <span className="w-8 text-right font-mono text-[10px] text-[var(--qp-text-secondary)]">
                    {headerOpacity}%
                  </span>
                </div>
              </label>

              <div className="flex items-center justify-between gap-2 text-[10.5px]">
                <span className="text-[var(--qp-text-secondary)]">
                  {t("毛玻璃", "Frosted")}
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={headerGlass.enabled}
                  onClick={() => updateHeaderGlass({ enabled: !headerGlass.enabled })}
                  className={`mkn-embed-btn ${headerGlass.enabled ? "mkn-embed-btn-primary" : ""}`}
                >
                  {headerGlass.enabled ? t("已开启", "On") : t("已关闭", "Off")}
                </button>
              </div>

              {headerGlass.enabled ? (
                <>
                  <label className="flex items-center justify-between gap-2 text-[10.5px]">
                    <span className="shrink-0 text-[var(--qp-text-secondary)]">
                      {t("模糊半径", "Blur")}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="range"
                        min={0}
                        max={30}
                        step={1}
                        value={headerGlass.blurRadius}
                        onChange={(e) =>
                          updateHeaderGlass({ blurRadius: Number(e.target.value) })
                        }
                        className="qp-range w-24"
                      />
                      <span className="w-8 text-right font-mono text-[10px] text-[var(--qp-text-secondary)]">
                        {headerGlass.blurRadius}px
                      </span>
                    </div>
                  </label>

                  <label className="flex items-center justify-between gap-2 text-[10.5px]">
                    <span className="shrink-0 text-[var(--qp-text-secondary)]">
                      {t("玻璃透明", "Opacity")}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={5}
                        value={headerGlass.opacity}
                        onChange={(e) =>
                          updateHeaderGlass({ opacity: Number(e.target.value) })
                        }
                        className="qp-range w-24"
                      />
                      <span className="w-8 text-right font-mono text-[10px] text-[var(--qp-text-secondary)]">
                        {headerGlass.opacity}%
                      </span>
                    </div>
                  </label>

                  <div className="flex items-center justify-between gap-2 text-[10.5px]">
                    <span className="text-[var(--qp-text-secondary)]">
                      {t("磨砂色调", "Tone")}
                    </span>
                    <div className="inline-flex items-center gap-1">
                      {(["auto", "light", "dark"] as const).map((tone) => (
                        <button
                          key={tone}
                          type="button"
                          className={`mkn-embed-btn ${headerGlass.tint === tone ? "mkn-embed-btn-primary" : ""}`}
                          onClick={() => updateHeaderGlass({ tint: tone })}
                        >
                          {tone === "auto"
                            ? t("跟随", "Auto")
                            : tone === "light"
                              ? t("浅白", "Light")
                              : t("深烟", "Dark")}
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              ) : null}
            </>
          ) : null}

          {activeLayerTab === "keycaps" ? (
            <>
              <div className="flex flex-col gap-0.5">
                <label className="flex items-center justify-between gap-2 text-[10.5px]">
                  <span className="shrink-0 text-[var(--qp-text-secondary)]">
                    {t("键帽透明", "Surface")}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="range"
                      min={20}
                      max={100}
                      step={5}
                      value={keycapOpacity}
                      onChange={(e) => handleKeycap(Number(e.target.value))}
                      className="qp-range w-24"
                    />
                    <span className="w-8 text-right font-mono text-[10px] text-[var(--qp-text-secondary)]">
                      {keycapOpacity}%
                    </span>
                  </div>
                </label>
                <span
                  className="text-right text-[9.5px]"
                  style={
                    eff.readabilityRisk
                      ? { color: "var(--qp-status-warning)" }
                      : { color: "var(--qp-text-tertiary)" }
                  }
                >
                  {eff.readabilityRisk
                    ? t(
                        `有效：未绑定 ${eff.effectiveUnboundKeycapPct}% · 已绑定保底 ${eff.effectiveBoundKeycapPct}%`,
                        `Eff: ${eff.effectiveUnboundKeycapPct}% / bound ${eff.effectiveBoundKeycapPct}%`,
                      )
                    : t(
                        `实际有效透明度 ${eff.effectiveBoundKeycapPct}%`,
                        `Effective ${eff.effectiveBoundKeycapPct}%`,
                      )}
                </span>
              </div>

              <div className="flex items-center justify-between gap-2 text-[10.5px]">
                <span className="text-[var(--qp-text-secondary)]">
                  {t("毛玻璃", "Frosted")}
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={keycapGlass.enabled}
                  onClick={() => updateKeycapGlass({ enabled: !keycapGlass.enabled })}
                  className={`mkn-embed-btn ${keycapGlass.enabled ? "mkn-embed-btn-primary" : ""}`}
                >
                  {keycapGlass.enabled ? t("已开启", "On") : t("已关闭", "Off")}
                </button>
              </div>

              {keycapGlass.enabled ? (
                <>
                  <label className="flex items-center justify-between gap-2 text-[10.5px]">
                    <span className="shrink-0 text-[var(--qp-text-secondary)]">
                      {t("模糊半径", "Blur")}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="range"
                        min={0}
                        max={30}
                        step={1}
                        value={keycapGlass.blurRadius}
                        onChange={(e) =>
                          updateKeycapGlass({ blurRadius: Number(e.target.value) })
                        }
                        className="qp-range w-24"
                      />
                      <span className="w-8 text-right font-mono text-[10px] text-[var(--qp-text-secondary)]">
                        {keycapGlass.blurRadius}px
                      </span>
                    </div>
                  </label>

                  <label className="flex items-center justify-between gap-2 text-[10.5px]">
                    <span className="shrink-0 text-[var(--qp-text-secondary)]">
                      {t("玻璃透明", "Opacity")}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={5}
                        value={keycapGlass.opacity}
                        onChange={(e) =>
                          updateKeycapGlass({ opacity: Number(e.target.value) })
                        }
                        className="qp-range w-24"
                      />
                      <span className="w-8 text-right font-mono text-[10px] text-[var(--qp-text-secondary)]">
                        {keycapGlass.opacity}%
                      </span>
                    </div>
                  </label>
                </>
              ) : null}
            </>
          ) : null}
        </div>
      </div>

      {/* 快捷皮肤切换：浅色 / 深色 + 12 套配色小圆点（2×6 紧凑布局，悬停看名称） */}
      <div
        className="flex flex-col gap-1.5 pt-1.5"
        style={{ borderTop: "1px solid var(--qp-border-subtle)" }}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="min-w-0 truncate text-[11px] text-[var(--qp-text-secondary)]">
            {t("软件皮肤", "Theme")} · {SCHEME_LABELS[scheme]}
          </span>
          <div className="inline-flex shrink-0 items-center gap-1">
            <button
              type="button"
              className={`mkn-embed-btn ${variant === "light" ? "mkn-embed-btn-primary" : ""}`}
              onClick={() => handleVariant("light")}
            >
              {t("浅色", "Light")}
            </button>
            <button
              type="button"
              className={`mkn-embed-btn ${variant === "dark" ? "mkn-embed-btn-primary" : ""}`}
              onClick={() => handleVariant("dark")}
            >
              {t("深色", "Dark")}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-6 justify-items-center gap-1.5 pt-0.5">
          {COLOR_SCHEMES.map((sc) => {
            const preset = THEME_PRESETS[variant][sc];
            const active = sc === scheme;
            return (
              <button
                key={sc}
                type="button"
                title={SCHEME_LABELS[sc]}
                aria-label={SCHEME_LABELS[sc]}
                aria-pressed={active}
                onClick={() => handleScheme(sc)}
                className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-full border p-0"
                style={{
                  backgroundColor: preset.surface,
                  borderColor: active
                    ? "var(--qp-accent-default)"
                    : "var(--qp-border-strong)",
                  boxShadow: active
                    ? "0 0 0 1.5px var(--qp-accent-default)"
                    : undefined,
                }}
              >
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: preset.accent }}
                />
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function PopoverRoot() {
  const [payload, setPayload] = useState<PopoverWindowPayload | null>(null);
  const [revision, setRevision] = useState(0);

  // 记录「鼠标曾进入过编辑窗口」，只有先进入再移出时才自动关闭
  const hasMouseEnteredRef = useRef(false);
  const leaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const contentWrapRef = useRef<HTMLDivElement | null>(null);
  const lastReportedHeightRef = useRef<number>(0);

  const clearLeaveTimer = useCallback(() => {
    if (leaveTimerRef.current) {
      clearTimeout(leaveTimerRef.current);
      leaveTimerRef.current = null;
    }
  }, []);

  // 启动及每次切换按键时同步主窗口的主题偏好（配色方案 + 明暗变体 + 全量 --qp-* 变量）
  const syncMainTheme = useCallback(
    (fallbackVariant?: ThemeVariant, overrideScheme?: ColorScheme) => {
      const prefs = loadThemePreferences();
      const nextVariant =
        fallbackVariant && prefs.variant === "auto"
          ? fallbackVariant
          : fallbackVariant ?? prefs.variant;
      applyThemePreferences({
        variant: nextVariant,
        scheme: overrideScheme ?? prefs.scheme,
      });
    },
    [],
  );

  useEffect(() => {
    document.documentElement.classList.add("qp-popover-host");
    document.body.classList.add("qp-popover-host");
    syncMainTheme();
    const onStorage = () => syncMainTheme();
    window.addEventListener("storage", onStorage);
    return () => {
      document.documentElement.classList.remove("qp-popover-host");
      document.body.classList.remove("qp-popover-host");
      window.removeEventListener("storage", onStorage);
    };
  }, [syncMainTheme]);

  useEffect(() => {
    let active = true;
    void getPopoverPayloadDesktop()
      .then((initial) => {
        if (active && initial) {
          hasMouseEnteredRef.current = false;
          clearLeaveTimer();
          setPayload(initial);
          setRevision((r) => r + 1);
        }
      })
      .catch(() => {});

    const unlisten = subscribePopoverUpdateDesktop((next) => {
      if (active) {
        hasMouseEnteredRef.current = false;
        clearLeaveTimer();
        setPayload(next);
        setRevision((r) => r + 1);
      }
    });

    return () => {
      active = false;
      clearLeaveTimer();
      unlisten();
    };
  }, [clearLeaveTimer]);

  // 同步主题并通知 Rust show()（隐藏 WebView2 会暂停 rAF，必须用 setTimeout）
  useEffect(() => {
    if (!payload) return;
    syncMainTheme(
      payload.themeVariant,
      payload.kind === "appearance" ? payload.colorScheme : undefined,
    );
    const timer = setTimeout(() => {
      notifyPopoverReadyDesktop();
    }, 16);
    return () => clearTimeout(timer);
  }, [payload, revision, syncMainTheme]);

  // 内容高度变化时（含说明框垂直缩放、分类下拉展开/收起、切换外观面板）实时同步外层子窗高度
  useEffect(() => {
    const el = contentWrapRef.current;
    if (!el || !payload) return;
    const syncHeight = () => {
      const rootRect = el.getBoundingClientRect();
      let maxBottom = rootRect.bottom;
      const overlays = el.querySelectorAll<HTMLElement>(
        '[data-testid="category-suggestions-popover"], [role="listbox"]',
      );
      overlays.forEach((ov) => {
        const r = ov.getBoundingClientRect();
        if (r.height > 0) {
          maxBottom = Math.max(maxBottom, r.bottom + 8);
        }
      });
      // +2 预留外层容器上下 1px 边框
      const nextH = Math.ceil(maxBottom - rootRect.top) + 2;
      if (nextH > 0 && nextH !== lastReportedHeightRef.current) {
        lastReportedHeightRef.current = nextH;
        resizePopoverWindowDesktop(nextH);
      }
    };
    syncHeight();
    const ro = new ResizeObserver(() => {
      syncHeight();
    });
    ro.observe(el);
    const mo = new MutationObserver(() => {
      syncHeight();
    });
    mo.observe(el, { childList: true, subtree: true });
    return () => {
      ro.disconnect();
      mo.disconnect();
    };
  }, [payload, revision]);

  // Esc 关闭外观面板
  useEffect(() => {
    if (payload?.kind !== "appearance") return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        closePopoverWindowDesktop();
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [payload?.kind]);

  const bindingPayload: BindingPopoverWindowPayload | null =
    payload && payload.kind !== "appearance" ? payload : null;

  const parsedKeymap = useMemo<Keymap | null>(() => {
    if (!bindingPayload?.keymapJson) return null;
    try {
      return JSON.parse(bindingPayload.keymapJson) as Keymap;
    } catch {
      return null;
    }
  }, [bindingPayload?.keymapJson]);

  const keyDef = useMemo<KeyDef | null>(() => {
    if (!bindingPayload) return null;
    return {
      code: bindingPayload.code,
      label: bindingPayload.label,
      x: 0,
      y: 0,
      w: 1,
      h: 1,
    };
  }, [bindingPayload]);

  const initialBinding = useMemo(() => {
    if (!parsedKeymap || !bindingPayload) return undefined;
    return findBinding(parsedKeymap, bindingPayload.layer, bindingPayload.code);
  }, [parsedKeymap, bindingPayload]);

  const handleClose = useCallback(() => {
    clearLeaveTimer();
    hasMouseEnteredRef.current = false;
    closePopoverWindowDesktop();
  }, [clearLeaveTimer]);

  const handleRootMouseEnter = useCallback(() => {
    hasMouseEnteredRef.current = true;
    clearLeaveTimer();
  }, [clearLeaveTimer]);

  const handleRootMouseLeave = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (!hasMouseEnteredRef.current || e.buttons !== 0) return;
      clearLeaveTimer();
      leaveTimerRef.current = setTimeout(() => {
        leaveTimerRef.current = null;
        if (hasMouseEnteredRef.current) {
          handleClose();
        }
      }, LEAVE_CLOSE_DELAY_MS);
    },
    [clearLeaveTimer, handleClose],
  );

  const handleSave = useCallback(
    async (savePayload: PopoverSavePayload): Promise<PopoverSaveResult> => {
      if (!bindingPayload)
        return { ok: false, kind: "error", message: "缺少键位上下文" };
      await emitPopoverSaveDesktop(
        bindingPayload.layer,
        bindingPayload.code,
        savePayload,
      );
      return { ok: true };
    },
    [bindingPayload],
  );

  const handleDelete = useCallback(async (): Promise<PopoverSaveResult> => {
    if (!bindingPayload)
      return { ok: false, kind: "error", message: "缺少键位上下文" };
    await emitPopoverDeleteDesktop(bindingPayload.layer, bindingPayload.code);
    return { ok: true };
  }, [bindingPayload]);

  const handleChangeCategoryColor = useCallback(
    (category: string, hexColor: string | null) => {
      emitPopoverCategoryColorDesktop(category, hexColor);
    },
    [],
  );

  const handleChangeCategoryLabel = useCallback(
    (category: string, targetLocale: ResolvedLocale, label: string) => {
      emitPopoverCategoryLabelDesktop(category, targetLocale, label);
    },
    [],
  );

  if (!payload) {
    return null;
  }

  return (
    <div
      className="mkn-root min-h-screen w-full overflow-hidden box-border"
      data-theme={payload.themeVariant}
      style={{
        backgroundColor: "var(--qp-bg-app)",
        border: "1px solid var(--qp-border-strong)",
        borderRadius: 8,
      }}
      onMouseEnter={handleRootMouseEnter}
      onMouseLeave={handleRootMouseLeave}
    >
      <div ref={contentWrapRef}>
        {payload.kind === "appearance" ? (
          <AppearancePopoverContent
            key={`appearance:${revision}`}
            initial={payload}
            onThemeApplied={(v, s) => syncMainTheme(v, s)}
          />
        ) : bindingPayload && parsedKeymap && keyDef ? (
          <KeyBindingPopover
            key={`${revision}:${bindingPayload.layer.join("+")}:${bindingPayload.code}`}
            standalone
            compact
            anchorEl={null}
            layer={bindingPayload.layer}
            keyDef={keyDef}
            initialBinding={initialBinding}
            defaultLocale={parsedKeymap.defaultLocale}
            categoryLabels={parsedKeymap.categoryLabels}
            existingCategories={bindingPayload.existingCategories}
            locale={bindingPayload.locale}
            categoryColors={parsedKeymap.categoryColors}
            categorySlots={bindingPayload.categorySlots}
            onChangeCategoryColor={handleChangeCategoryColor}
            onChangeCategoryLabel={handleChangeCategoryLabel}
            onSave={handleSave}
            onDelete={handleDelete}
            onClose={handleClose}
            onDiscardAndRefresh={handleClose}
          />
        ) : null}
      </div>
    </div>
  );
}
