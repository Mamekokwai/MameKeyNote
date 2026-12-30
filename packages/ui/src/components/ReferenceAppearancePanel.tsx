import { useState } from "react";
import { ChevronDown, ChevronRight, RotateCcw } from "lucide-react";
import {
  computeScaledMinFontSizePx,
  type KeyboardScalePreset,
  type ResolvedLocale,
} from "@mamekeynote/core";
import { pickText, useLocale } from "../i18n/index.js";
import { QuietSwitch } from "../shared/QuietSwitch.js";
import {
  SCHEME_LABELS,
  THEME_PRESETS,
  type ColorScheme,
  type ThemeVariant,
} from "../theme/presets.js";
import {
  DEFAULT_HEADER_GLASS,
  DEFAULT_KEYCAP_GLASS,
  type ReferenceLayerGlass,
} from "../utils/deviceSettings.js";

const COLOR_SCHEMES: readonly ColorScheme[] = [
  "default",
  "github",
  "linear",
  "notion",
  "vercel",
  "catppuccin",
  "everforest",
  "gruvbox",
  "one",
  "rose-pine",
  "solarized",
  "argus",
];

export interface ReferenceAppearanceState {
  readonly scope: "global" | "app";
  readonly appName?: string;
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
  readonly baseActionFontPx?: number;
  readonly baseLabelFontPx?: number;
  readonly windowEffect: "none" | "acrylic";
  readonly blurRadius: number;
  readonly frostOpacity: number;
  readonly frostTint: "auto" | "light" | "dark";
  readonly frostCorner: "round" | "small" | "square";
  readonly headerGlass: ReferenceLayerGlass;
  readonly keycapGlass: ReferenceLayerGlass;
  readonly liveKeyPress?: boolean;
}

export interface ReferenceAppearancePatch {
  readonly scope?: "global" | "app";
  readonly themeVariant?: ThemeVariant;
  readonly colorScheme?: ColorScheme;
  readonly globalOpacity?: number;
  readonly headerOpacity?: number;
  readonly containerOpacity?: number;
  readonly keycapOpacity?: number;
  readonly unboundKeycapMinOpacity?: number;
  readonly boundKeycapMinOpacity?: number;
  readonly windowScale?: number;
  readonly keyboardScale?: KeyboardScalePreset;
  readonly windowEffect?: "none" | "acrylic";
  readonly blurRadius?: number;
  readonly frostOpacity?: number;
  readonly frostTint?: "auto" | "light" | "dark";
  readonly frostCorner?: "round" | "small" | "square";
  readonly headerGlass?: ReferenceLayerGlass;
  readonly keycapGlass?: ReferenceLayerGlass;
  readonly liveKeyPress?: boolean;
}

export interface ReferenceAppearancePanelProps {
  /** popover: 查阅窗紧凑弹层（高 <= 360px，默认折叠高级）；settings: 编辑模式设置页嵌入 */
  readonly mode: "popover" | "settings";
  readonly value: ReferenceAppearanceState;
  readonly onChange: (patch: ReferenceAppearancePatch) => void;
  readonly onReset?: () => void;
  /** 是否展示「应用于：全部软件 / 仅当前软件」切换（弹层模式默认开启，设置页可关闭） */
  readonly showScope?: boolean;
  /** 是否展示皮肤/主题选择区（弹层模式默认开启；设置页顶部已有全局主题设置时可关闭避免重复） */
  readonly showTheme?: boolean;
  /** 是否展示「键帽大小」快捷切换（弹层模式默认开启；设置页「键帽与布局」已有唯一入口时关闭避免重复） */
  readonly showKeycapSize?: boolean;
  /** 顶部是否带可拖拽标题栏（仅独立弹层子窗使用） */
  readonly showHeader?: boolean;
  /** 高级区域默认展开态（弹层默认 false，设置页默认 false） */
  readonly defaultAdvancedOpen?: boolean;
  /** 可选：显式指定界面语言（供独立弹层子窗透传） */
  readonly locale?: ResolvedLocale;
}

/**
 * 查阅窗口外观与皮肤共享面板：
 * - 第一层默认可见：迷你键盘色块皮肤缩略图 + 浅/深切换、应用范围、全局透明、窗口缩放；
 * - 第二层「高级」折叠：键帽大小、三层透明度（背景底板 / 菜单栏 / 键帽）与毛玻璃材质；
 * - 同时被查阅窗独立弹层（PopoverRoot）与设置页（SettingsView -> 查阅窗口 -> 外观）复用。
 */
export function ReferenceAppearancePanel({
  mode,
  value,
  onChange,
  onReset,
  showScope = mode === "popover",
  showTheme = mode === "popover",
  showKeycapSize = mode === "popover",
  showHeader = mode === "popover",
  defaultAdvancedOpen = false,
  locale: localeProp,
}: ReferenceAppearancePanelProps) {
  const ctxLocale = useLocale();
  const locale = localeProp ?? ctxLocale;
  const t = (zh: string, en: string) => pickText(locale, zh, en);

  const [advancedOpen, setAdvancedOpen] = useState(defaultAdvancedOpen);
  const [activeLayerTab, setActiveLayerTab] = useState<
    "backdrop" | "header" | "keycaps"
  >("backdrop");
  const [hoveredScheme, setHoveredScheme] = useState<ColorScheme | null>(null);

  const fontMetrics = computeScaledMinFontSizePx({
    baseActionFontPx: value.baseActionFontPx ?? 12,
    baseLabelFontPx: value.baseLabelFontPx ?? 11,
    scalePercent: value.windowScale,
  });

  const activeSchemeLabel =
    SCHEME_LABELS[hoveredScheme ?? value.colorScheme] ?? value.colorScheme;

  const updateHeaderGlass = (patch: Partial<ReferenceLayerGlass>) => {
    onChange({
      headerGlass: { ...DEFAULT_HEADER_GLASS, ...value.headerGlass, ...patch },
    });
  };

  const updateKeycapGlass = (patch: Partial<ReferenceLayerGlass>) => {
    onChange({
      keycapGlass: { ...DEFAULT_KEYCAP_GLASS, ...value.keycapGlass, ...patch },
    });
  };

  const isPopover = mode === "popover";
  const rangeWidthClass = isPopover ? "w-24" : "w-32";

  return (
    <div
      data-testid={
        isPopover
          ? "reference-appearance-popover-panel"
          : "reference-appearance-settings-panel"
      }
      className={
        isPopover
          ? "qp-ref-appear-panel qp-ref-appear-panel-popover"
          : "qp-ref-appear-panel qp-ref-appear-panel-settings"
      }
    >
      {/* 顶栏（仅独立弹层展示，支持拖拽与弱化重置按钮） */}
      {showHeader ? (
        <div className="qp-ref-appear-head" data-tauri-drag-region="">
          <span className="qp-ref-appear-title" data-tauri-drag-region="">
            {t("外观与皮肤", "Appearance")}
          </span>
          {onReset ? (
            <button
              type="button"
              className="qp-ref-appear-reset"
              title={t("恢复默认外观", "Reset appearance defaults")}
              onClick={onReset}
            >
              <RotateCcw size={11} aria-hidden="true" />
              <span>{t("重置", "Reset")}</span>
            </button>
          ) : null}
        </div>
      ) : null}

      <div className={isPopover ? "qp-ref-appear-scroll" : "flex flex-col gap-3"}>
        {/* === 第一层（默认可见）：皮肤缩略图（可选）+ 应用范围 + 全局透明 + 窗口缩放 === */}
        {showTheme ? (
          <div className="flex flex-col gap-2">
            {/* 皮肤标题与浅/深切换 */}
            <div className="flex items-center justify-between gap-2">
              <span className="qp-ref-appear-label">
                {t("皮肤", "Theme")}
                <span className="qp-ref-appear-sub"> · {activeSchemeLabel}</span>
              </span>
              <div className="inline-flex items-center gap-1">
                {(["light", "dark"] as const).map((v) => (
                  <button
                    key={v}
                    type="button"
                    aria-pressed={value.themeVariant === v}
                    onClick={() => onChange({ themeVariant: v })}
                    className={`qp-ref-appear-btn ${
                      value.themeVariant === v
                        ? "qp-ref-appear-btn-active"
                        : "qp-ref-appear-btn-secondary"
                    }`}
                  >
                    {v === "light" ? t("浅色", "Light") : t("深色", "Dark")}
                  </button>
                ))}
                {!showHeader && onReset ? (
                  <button
                    type="button"
                    className="qp-ref-appear-reset ml-1"
                    title={t("恢复默认外观", "Reset appearance defaults")}
                    onClick={onReset}
                  >
                    <RotateCcw size={11} aria-hidden="true" />
                    <span>{t("重置", "Reset")}</span>
                  </button>
                ) : null}
              </div>
            </div>

            {/* 迷你键盘色块皮肤缩略图（6 列 × 2 行，每格模拟迷你键盘） */}
            <div
              className="grid grid-cols-6 gap-1.5"
              role="radiogroup"
              aria-label={t("选择软件皮肤", "Select color scheme")}
            >
              {COLOR_SCHEMES.map((s) => {
                const preset = THEME_PRESETS[value.themeVariant][s];
                const selected = value.colorScheme === s;
                const label = SCHEME_LABELS[s];
                return (
                  <button
                    key={s}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    aria-label={label}
                    title={label}
                    onMouseEnter={() => setHoveredScheme(s)}
                    onMouseLeave={() => setHoveredScheme(null)}
                    onFocus={() => setHoveredScheme(s)}
                    onBlur={() => setHoveredScheme(null)}
                    onClick={() => onChange({ colorScheme: s })}
                    className={`qp-theme-mini-kb ${
                      selected ? "qp-theme-mini-kb-active" : ""
                    }`}
                    style={{
                      backgroundColor: preset.surface,
                      borderColor: selected ? preset.accent : preset.borderStrong,
                    }}
                  >
                    <span className="qp-theme-mini-kb-row" aria-hidden="true">
                      <span
                        className="qp-theme-mini-key"
                        style={{
                          backgroundColor: preset.accent,
                          borderColor: preset.accent,
                        }}
                      />
                      <span
                        className="qp-theme-mini-key"
                        style={{
                          backgroundColor: preset.borderSubtle,
                          borderColor: preset.borderStrong,
                        }}
                      />
                      <span
                        className="qp-theme-mini-key"
                        style={{
                          backgroundColor: preset.borderSubtle,
                          borderColor: preset.borderStrong,
                        }}
                      />
                    </span>
                    <span className="qp-theme-mini-kb-row" aria-hidden="true">
                      <span
                        className="qp-theme-mini-key"
                        style={{
                          backgroundColor: preset.borderSubtle,
                          borderColor: preset.borderStrong,
                        }}
                      />
                      <span
                        className="qp-theme-mini-key qp-theme-mini-key-wide"
                        style={{
                          backgroundColor: preset.ink,
                          opacity: 0.24,
                          borderColor: preset.borderStrong,
                        }}
                      />
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : !showHeader && onReset ? (
          <div className="flex justify-end">
            <button
              type="button"
              className="qp-ref-appear-reset"
              title={t("恢复默认外观", "Reset appearance defaults")}
              onClick={onReset}
            >
              <RotateCcw size={11} aria-hidden="true" />
              <span>{t("重置外观", "Reset appearance")}</span>
            </button>
          </div>
        ) : null}

        {/* 应用范围：全部软件 / 仅当前软件 */}
        {showScope ? (
          <div className="qp-ref-appear-row">
            <span className="qp-ref-appear-label">{t("应用于", "Apply to")}</span>
            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                aria-pressed={value.scope === "global"}
                onClick={() => onChange({ scope: "global" })}
                className={`qp-ref-appear-btn ${
                  value.scope === "global"
                    ? "qp-ref-appear-btn-active"
                    : "qp-ref-appear-btn-secondary"
                }`}
              >
                {t("全部软件", "All apps")}
              </button>
              <button
                type="button"
                aria-pressed={value.scope === "app"}
                title={value.appName}
                onClick={() => onChange({ scope: "app" })}
                className={`qp-ref-appear-btn ${
                  value.scope === "app"
                    ? "qp-ref-appear-btn-active"
                    : "qp-ref-appear-btn-secondary"
                }`}
              >
                {t("仅当前软件", "This app")}
              </button>
            </div>
          </div>
        ) : null}

        {/* 全局透明 */}
        <label className="qp-ref-appear-row" data-setting-id="reference.globalOpacity">
          <span className="qp-ref-appear-label">{t("全局透明", "Global")}</span>
          <div className="flex items-center gap-2">
            <input
              type="range"
              min={25}
              max={100}
              step={5}
              aria-label={t("查阅窗口全局透明度", "Reference global opacity")}
              value={value.globalOpacity}
              onChange={(e) => onChange({ globalOpacity: Number(e.target.value) })}
              className={`qp-range ${rangeWidthClass}`}
            />
            <span className="qp-ref-appear-val">{value.globalOpacity}%</span>
          </div>
        </label>

        {/* 窗口缩放 */}
        <div className="flex flex-col gap-0.5" data-setting-id="reference.windowScale">
          <label className="qp-ref-appear-row">
            <span className="qp-ref-appear-label">{t("窗口缩放", "Scale")}</span>
            <div className="flex items-center gap-2">
              <input
                type="range"
                min={70}
                max={100}
                step={5}
                aria-label={t("查阅窗口缩放", "Reference window scale")}
                value={value.windowScale}
                onChange={(e) => onChange({ windowScale: Number(e.target.value) })}
                className={`qp-range ${rangeWidthClass}`}
              />
              <span className="qp-ref-appear-val">{value.windowScale}%</span>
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

        {/* 按压显示开关（全键同步高亮，支持多键同时按压展示） */}
        <div
          className="qp-ref-appear-row"
          data-setting-id="reference.liveKeyPress"
        >
          <span
            className="qp-ref-appear-label"
            title={t(
              "开启后，任意物理按键按下时都会同步高亮显示，支持多键同时按下",
              "Highlight all pressed physical keys simultaneously like a key viewer",
            )}
          >
            {t("按压显示", "Key press display")}
          </span>
          <QuietSwitch
            checked={Boolean(value.liveKeyPress)}
            onChange={(checked) => onChange({ liveKeyPress: checked })}
            aria-label={t("按压显示", "Key press display")}
          />
        </div>

        {/* === 第二层：「高级」折叠区（三层透明度 + 窗口材质/毛玻璃 + 键帽大小） === */}
        <div className="qp-ref-appear-adv">
          <button
            type="button"
            data-testid="reference-appearance-advanced-toggle"
            aria-expanded={advancedOpen}
            onClick={() => setAdvancedOpen((prev) => !prev)}
            className="qp-ref-appear-adv-trigger"
          >
            <span className="inline-flex items-center gap-1">
              {advancedOpen ? (
                <ChevronDown size={12} aria-hidden="true" />
              ) : (
                <ChevronRight size={12} aria-hidden="true" />
              )}
              <span>{t("高级（分层透明与毛玻璃）", "Advanced (Layers & Glass)")}</span>
            </span>
            <span className="qp-ref-appear-sub font-mono text-[10px]">
              {value.windowEffect === "acrylic" ||
              value.headerGlass.enabled ||
              value.keycapGlass.enabled
                ? t("毛玻璃已开", "Glass ON")
                : `${value.containerOpacity}/${value.headerOpacity}/${value.keycapOpacity}`}
            </span>
          </button>

          {advancedOpen ? (
            <div className="qp-ref-appear-adv-body">
              {/* 键帽大小（仅查阅弹层快捷调节展示；设置页「键帽与布局」已有唯一入口） */}
              {showKeycapSize ? (
                <div className="qp-ref-appear-row">
                  <span className="qp-ref-appear-label">{t("键帽大小", "Keycap size")}</span>
                  <div className="inline-flex items-center gap-1">
                    {(["small", "medium", "large"] as const).map((sz) => (
                      <button
                        key={sz}
                        type="button"
                        aria-pressed={value.keyboardScale === sz}
                        onClick={() => onChange({ keyboardScale: sz })}
                        className={`qp-ref-appear-btn ${
                          value.keyboardScale === sz
                            ? "qp-ref-appear-btn-active"
                            : "qp-ref-appear-btn-secondary"
                        }`}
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
              ) : null}

              {/* 三层切换标签：背景底板 / 菜单栏 / 键帽 */}
              <div className="grid grid-cols-3 gap-1" role="tablist">
                {(
                  [
                    {
                      id: "backdrop",
                      zh: "背景底板",
                      en: "Backdrop",
                      on: value.windowEffect === "acrylic",
                    },
                    {
                      id: "header",
                      zh: "菜单栏",
                      en: "Header",
                      on: value.headerGlass.enabled,
                    },
                    {
                      id: "keycaps",
                      zh: "键帽",
                      en: "Keycaps",
                      on: value.keycapGlass.enabled,
                    },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={activeLayerTab === tab.id}
                    onClick={() => setActiveLayerTab(tab.id)}
                    className={`qp-ref-appear-btn justify-center ${
                      activeLayerTab === tab.id
                        ? "qp-ref-appear-btn-active"
                        : "qp-ref-appear-btn-secondary"
                    }`}
                  >
                    <span>{t(tab.zh, tab.en)}</span>
                    {tab.on ? <span aria-hidden="true">·</span> : null}
                  </button>
                ))}
              </div>

              {activeLayerTab === "backdrop" ? (
                <div className="flex flex-col gap-1.5" data-setting-id="reference.containerOpacity">
                  <label className="qp-ref-appear-row">
                    <span className="qp-ref-appear-label">{t("底色浓度", "Surface")}</span>
                    <div className="flex items-center gap-2">
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={5}
                        aria-label={t("容器底板透明度", "Container backdrop opacity")}
                        value={value.containerOpacity}
                        onChange={(e) =>
                          onChange({ containerOpacity: Number(e.target.value) })
                        }
                        className={`qp-range ${rangeWidthClass}`}
                      />
                      <span className="qp-ref-appear-val">{value.containerOpacity}%</span>
                    </div>
                  </label>

                  <div className="qp-ref-appear-row" data-setting-id="reference.windowEffect">
                    <span className="qp-ref-appear-label">{t("毛玻璃", "Frosted")}</span>
                    <QuietSwitch
                      label={t("背景底板毛玻璃", "Backdrop frosted glass")}
                      checked={value.windowEffect === "acrylic"}
                      onChange={(next) =>
                        onChange({ windowEffect: next ? "acrylic" : "none" })
                      }
                    />
                  </div>

                  {value.windowEffect === "acrylic" ? (
                    <>
                      <label className="qp-ref-appear-row" data-setting-id="reference.frostBlurRadius">
                        <span className="qp-ref-appear-label">{t("模糊半径", "Blur")}</span>
                        <div className="flex items-center gap-2">
                          <input
                            type="range"
                            min={0}
                            max={30}
                            step={1}
                            value={value.blurRadius}
                            onChange={(e) =>
                              onChange({ blurRadius: Number(e.target.value) })
                            }
                            className={`qp-range ${rangeWidthClass}`}
                          />
                          <span className="qp-ref-appear-val">{value.blurRadius}px</span>
                        </div>
                      </label>

                      <label className="qp-ref-appear-row" data-setting-id="reference.frostOpacity">
                        <span className="qp-ref-appear-label">{t("玻璃透明", "Opacity")}</span>
                        <div className="flex items-center gap-2">
                          <input
                            type="range"
                            min={0}
                            max={100}
                            step={5}
                            value={value.frostOpacity}
                            onChange={(e) =>
                              onChange({ frostOpacity: Number(e.target.value) })
                            }
                            className={`qp-range ${rangeWidthClass}`}
                          />
                          <span className="qp-ref-appear-val">{value.frostOpacity}%</span>
                        </div>
                      </label>

                      {showTheme ? (
                        <div className="qp-ref-appear-row" data-setting-id="reference.frostTint">
                          <span className="qp-ref-appear-label">{t("磨砂色调", "Tone")}</span>
                          <div className="inline-flex items-center gap-1">
                            {(["auto", "light", "dark"] as const).map((tone) => (
                              <button
                                key={tone}
                                type="button"
                                aria-pressed={value.frostTint === tone}
                                onClick={() => onChange({ frostTint: tone })}
                                className={`qp-ref-appear-btn ${
                                  value.frostTint === tone
                                    ? "qp-ref-appear-btn-active"
                                    : "qp-ref-appear-btn-secondary"
                                }`}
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
                      ) : null}

                      <div className="qp-ref-appear-row">
                        <span className="qp-ref-appear-label">{t("窗口圆角", "Corner")}</span>
                        <div className="inline-flex items-center gap-1">
                          {(["round", "small", "square"] as const).map((c) => (
                            <button
                              key={c}
                              type="button"
                              aria-pressed={value.frostCorner === c}
                              onClick={() => onChange({ frostCorner: c })}
                              className={`qp-ref-appear-btn ${
                                value.frostCorner === c
                                  ? "qp-ref-appear-btn-active"
                                  : "qp-ref-appear-btn-secondary"
                              }`}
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
                </div>
              ) : null}

              {activeLayerTab === "header" ? (
                <div className="flex flex-col gap-1.5" data-setting-id="reference.headerOpacity">
                  <label className="qp-ref-appear-row">
                    <span className="qp-ref-appear-label">{t("底色浓度", "Surface")}</span>
                    <div className="flex items-center gap-2">
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={5}
                        aria-label={t("顶部菜单栏透明度", "Header bar opacity")}
                        value={value.headerOpacity}
                        onChange={(e) =>
                          onChange({ headerOpacity: Number(e.target.value) })
                        }
                        className={`qp-range ${rangeWidthClass}`}
                      />
                      <span className="qp-ref-appear-val">{value.headerOpacity}%</span>
                    </div>
                  </label>

                  <div className="qp-ref-appear-row">
                    <span className="qp-ref-appear-label">{t("毛玻璃", "Frosted")}</span>
                    <QuietSwitch
                      label={t("菜单栏毛玻璃", "Header frosted glass")}
                      checked={value.headerGlass.enabled}
                      onChange={(next) => updateHeaderGlass({ enabled: next })}
                    />
                  </div>

                  {value.headerGlass.enabled ? (
                    <>
                      <label className="qp-ref-appear-row">
                        <span className="qp-ref-appear-label">{t("模糊半径", "Blur")}</span>
                        <div className="flex items-center gap-2">
                          <input
                            type="range"
                            min={0}
                            max={30}
                            step={1}
                            value={value.headerGlass.blurRadius}
                            onChange={(e) =>
                              updateHeaderGlass({ blurRadius: Number(e.target.value) })
                            }
                            className={`qp-range ${rangeWidthClass}`}
                          />
                          <span className="qp-ref-appear-val">
                            {value.headerGlass.blurRadius}px
                          </span>
                        </div>
                      </label>

                      <label className="qp-ref-appear-row">
                        <span className="qp-ref-appear-label">{t("玻璃透明", "Opacity")}</span>
                        <div className="flex items-center gap-2">
                          <input
                            type="range"
                            min={0}
                            max={100}
                            step={5}
                            value={value.headerGlass.opacity}
                            onChange={(e) =>
                              updateHeaderGlass({ opacity: Number(e.target.value) })
                            }
                            className={`qp-range ${rangeWidthClass}`}
                          />
                          <span className="qp-ref-appear-val">
                            {value.headerGlass.opacity}%
                          </span>
                        </div>
                      </label>

                      {showTheme ? (
                        <div className="qp-ref-appear-row">
                          <span className="qp-ref-appear-label">{t("磨砂色调", "Tone")}</span>
                          <div className="inline-flex items-center gap-1">
                            {(["auto", "light", "dark"] as const).map((tone) => (
                              <button
                                key={tone}
                                type="button"
                                aria-pressed={value.headerGlass.tint === tone}
                                onClick={() => updateHeaderGlass({ tint: tone })}
                                className={`qp-ref-appear-btn ${
                                  value.headerGlass.tint === tone
                                    ? "qp-ref-appear-btn-active"
                                    : "qp-ref-appear-btn-secondary"
                                }`}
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
                      ) : null}
                    </>
                  ) : null}
                </div>
              ) : null}

              {activeLayerTab === "keycaps" ? (
                <div className="flex flex-col gap-1.5" data-setting-id="reference.keycapOpacity">
                  <label className="qp-ref-appear-row">
                    <span className="qp-ref-appear-label">{t("键帽透明", "Surface")}</span>
                    <div className="flex items-center gap-2">
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={5}
                        aria-label={t("键帽透明度", "Keycap opacity")}
                        value={value.keycapOpacity}
                        onChange={(e) =>
                          onChange({ keycapOpacity: Number(e.target.value) })
                        }
                        className={`qp-range ${rangeWidthClass}`}
                      />
                      <span className="qp-ref-appear-val">{value.keycapOpacity}%</span>
                    </div>
                  </label>

                  <label className="qp-ref-appear-row">
                    <span className="qp-ref-appear-label">{t("未绑下限", "Unbound min")}</span>
                    <div className="flex items-center gap-2">
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={5}
                        aria-label={t("未绑定键帽透明下限", "Unbound keycap min opacity")}
                        value={value.unboundKeycapMinOpacity}
                        onChange={(e) =>
                          onChange({ unboundKeycapMinOpacity: Number(e.target.value) })
                        }
                        className={`qp-range ${rangeWidthClass}`}
                      />
                      <span className="qp-ref-appear-val">
                        {value.unboundKeycapMinOpacity}%
                      </span>
                    </div>
                  </label>

                  <label className="qp-ref-appear-row">
                    <span className="qp-ref-appear-label">{t("绑定下限", "Bound min")}</span>
                    <div className="flex items-center gap-2">
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={5}
                        aria-label={t("已绑定键帽透明下限", "Bound keycap min opacity")}
                        value={value.boundKeycapMinOpacity}
                        onChange={(e) =>
                          onChange({ boundKeycapMinOpacity: Number(e.target.value) })
                        }
                        className={`qp-range ${rangeWidthClass}`}
                      />
                      <span className="qp-ref-appear-val">
                        {value.boundKeycapMinOpacity}%
                      </span>
                    </div>
                  </label>

                  <div className="qp-ref-appear-row">
                    <span className="qp-ref-appear-label">{t("毛玻璃", "Frosted")}</span>
                    <QuietSwitch
                      label={t("键帽毛玻璃", "Keycap frosted glass")}
                      checked={value.keycapGlass.enabled}
                      onChange={(next) => updateKeycapGlass({ enabled: next })}
                    />
                  </div>

                  {value.keycapGlass.enabled ? (
                    <>
                      <label className="qp-ref-appear-row">
                        <span className="qp-ref-appear-label">{t("模糊半径", "Blur")}</span>
                        <div className="flex items-center gap-2">
                          <input
                            type="range"
                            min={0}
                            max={30}
                            step={1}
                            value={value.keycapGlass.blurRadius}
                            onChange={(e) =>
                              updateKeycapGlass({ blurRadius: Number(e.target.value) })
                            }
                            className={`qp-range ${rangeWidthClass}`}
                          />
                          <span className="qp-ref-appear-val">
                            {value.keycapGlass.blurRadius}px
                          </span>
                        </div>
                      </label>

                      <label className="qp-ref-appear-row">
                        <span className="qp-ref-appear-label">{t("玻璃透明", "Opacity")}</span>
                        <div className="flex items-center gap-2">
                          <input
                            type="range"
                            min={0}
                            max={100}
                            step={5}
                            value={value.keycapGlass.opacity}
                            onChange={(e) =>
                              updateKeycapGlass({ opacity: Number(e.target.value) })
                            }
                            className={`qp-range ${rangeWidthClass}`}
                          />
                          <span className="qp-ref-appear-val">
                            {value.keycapGlass.opacity}%
                          </span>
                        </div>
                      </label>
                    </>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
