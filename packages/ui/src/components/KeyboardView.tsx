import {
  memo,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import {
  clampKeycapRadius,
  clampKeyGap,
  computeKeycapTypography,
  createKeyboardTypographyPolicy,
  DEFAULT_SPARSE_LAYER_THRESHOLD,
  formatKeycapActionLines,
  formatModifierLabel,
  formatShortcut,
  getLayerKey,
  isKeyHeldAsModifier,
  resolveBindingDisplayAction,
  resolveBindingFullAction,
  resolveBindingNote,
  resolveCategoryLabel,
  resolveLayerDisplayPlan,
  type Binding,
  type BoundKeyVisualStyle,
  type CategoryLabelsMap,
  type KeyboardLayout,
  type KeycapVisualStyle,
  type Modifier,
  type ResolvedLocale,
  type SearchMatch,
} from "@mamekeynote/core";
import { getCategoryColorVars } from "../utils/categoryColor.js";
import {
  formatCssFontStack,
  type FontSetting,
} from "../utils/deviceSettings.js";
import { pickText, useLocale } from "../i18n/index.js";
import {
  KeycapHoverTooltip,
  type KeycapHoverTooltipData,
} from "../shared/KeycapHoverTooltip.js";

export interface KeyboardViewProps {
  layout: KeyboardLayout;
  activeMods: readonly Modifier[];
  layerBindings: readonly Binding[];
  selectedCode: string | null;
  searchMatches: readonly SearchMatch[];
  onSelectKey: (code: string) => void;
  disabled?: boolean;
  fourCharMode?: boolean;
  defaultLocale?: ResolvedLocale;
  categoryColors?: Readonly<Record<string, string>>;
  categoryLabels?: Readonly<CategoryLabelsMap>;
  /** 是否用分类颜色着色键帽；关闭时有绑定键统一用主色浅底。默认关闭。 */
  showCategoryColors?: boolean;
  /** 紧凑模式：false 表示「完整键盘」；true 时按稀疏层/四键区规则精简显示。 */
  compactMode?: boolean;
  /** 少量快捷键时紧凑显示开关（默认 true） */
  sparseLayerCompact?: boolean;
  /** 稀疏层判定阈值（1–12，默认 6） */
  sparseLayerThreshold?: number;
  /** 精简模式下点击一键开启「完整键盘」的回调 */
  onEnableFullKeyboard?: () => void;
  /** 是否显示键帽副符号（如 ! @ #），默认隐藏。 */
  showSubLabels?: boolean;
  /** 舞台右上角工具条插槽（如紧凑模式开关）。 */
  stageToolbar?: ReactNode;
  themeVariant?: "light" | "dark";
  /** 个性化外观参数 */
  keycapStyle?: KeycapVisualStyle;
  boundKeyStyle?: BoundKeyVisualStyle;
  keycapRadius?: number;
  keyGap?: number;
  keyLabelFont?: FontSetting;
  keyActionFont?: FontSetting;
  /** 是否启用单键帽级自适应字号（默认 true），确保窄屏/小键帽下绝不遮挡键名或穿模 */
  adaptiveTypography?: boolean;
  /** 练习模式下隐藏键帽操作答案，并支持按错/提示高亮 */
  hideBindingActions?: boolean;
  radarHighlightCode?: string | null;
  wrongHighlightCode?: string | null;
  hintHighlightCode?: string | null;
}

export const KeyboardView = memo(function KeyboardView({
  layout,
  activeMods,
  layerBindings,
  selectedCode,
  searchMatches,
  onSelectKey,
  disabled = false,
  fourCharMode = false,
  defaultLocale,
  categoryColors,
  categoryLabels,
  themeVariant = "light",
  showCategoryColors = true,
  compactMode = false,
  sparseLayerCompact = true,
  sparseLayerThreshold = DEFAULT_SPARSE_LAYER_THRESHOLD,
  onEnableFullKeyboard,
  showSubLabels = false,
  stageToolbar,
  keycapStyle = "flat",
  boundKeyStyle = "solid",
  keycapRadius,
  keyGap,
  keyLabelFont,
  keyActionFont,
  adaptiveTypography = true,
  hideBindingActions = false,
  radarHighlightCode = null,
  wrongHighlightCode = null,
  hintHighlightCode = null,
}: KeyboardViewProps) {
  const locale = useLocale();
  const t = (zh: string, en: string) => pickText(locale, zh, en);
  const activeLayerKey = useMemo(() => getLayerKey(activeMods), [activeMods]);
  const activeModSet = useMemo(() => new Set(activeMods), [activeMods]);
  const canvasRef = useRef<HTMLDivElement | null>(null);
  const [canvasWidthPx, setCanvasWidthPx] = useState(0);
  const [hoverTip, setHoverTip] = useState<KeycapHoverTooltipData | null>(null);

  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const updateWidth = () => {
      const next = el.clientWidth;
      if (next > 0) {
        setCanvasWidthPx((prev) => (Math.abs(prev - next) >= 1 ? next : prev));
      }
    };
    updateWidth();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(updateWidth);
    observer.observe(el);
    return () => observer.disconnect();
  }, [layout.id, compactMode, sparseLayerCompact, sparseLayerThreshold, layerBindings.length]);

  useEffect(() => {
    setHoverTip(null);
  }, [activeLayerKey, layout.id]);

  const typographyPolicy = useMemo(
    () =>
      createKeyboardTypographyPolicy({
        baseKeyFontSize: keyLabelFont?.sizePx ?? 14,
        baseActionFontSize: keyActionFont?.sizePx ?? 10,
        adaptive: adaptiveTypography,
      }),
    [adaptiveTypography, keyActionFont?.sizePx, keyLabelFont?.sizePx],
  );

  const bindingByCode = useMemo(() => {
    const map = new Map<string, Binding>();
    for (const binding of layerBindings) {
      map.set(binding.code, binding);
    }
    return map;
  }, [layerBindings]);

  const { currentLayerMatchCodes, otherLayerMatchesByCode } = useMemo(() => {
    const current = new Set<string>();
    const other = new Map<string, string[]>();
    for (const match of searchMatches) {
      if (match.layerKey === activeLayerKey) {
        current.add(match.binding.code);
      } else {
        const existing = other.get(match.binding.code) ?? [];
        if (!existing.includes(match.layerLabel)) {
          existing.push(match.layerLabel);
        }
        other.set(match.binding.code, existing);
      }
    }
    return {
      currentLayerMatchCodes: current,
      otherLayerMatchesByCode: other,
    };
  }, [searchMatches, activeLayerKey]);

  const plan = useMemo(
    () =>
      resolveLayerDisplayPlan(layout, activeMods, layerBindings, {
        fullKeyboard: !compactMode,
        sparseLayerCompact,
        sparseLayerThreshold,
      }),
    [
      layout,
      activeMods,
      layerBindings,
      compactMode,
      sparseLayerCompact,
      sparseLayerThreshold,
    ],
  );

  const stageVars = useMemo((): CSSProperties => {
    const vars: CSSProperties & Record<string, string> = {};
    vars["--qp-key-radius"] = `${clampKeycapRadius(keycapRadius)}px`;
    vars["--qp-key-gap"] = `${clampKeyGap(keyGap)}px`;
    if (keyLabelFont?.family) {
      vars["--qp-font-key-label"] = formatCssFontStack(
        keyLabelFont.family,
        "var(--qp-font-mono)",
      );
    }
    if (keyLabelFont?.sizePx) {
      vars["--qp-size-key-label"] = `${Math.min(keyLabelFont.sizePx, 16)}px`;
    }
    if (keyActionFont?.family) {
      vars["--qp-font-key-action"] = formatCssFontStack(
        keyActionFont.family,
        "var(--qp-font-sans)",
      );
    }
    if (keyActionFont?.sizePx) {
      vars["--qp-size-key-action"] = `${Math.min(keyActionFont.sizePx, 15)}px`;
    }
    return vars;
  }, [keyActionFont, keyGap, keyLabelFont, keycapRadius]);

  const computeBoundKeyStyle = (binding: Binding): CSSProperties | undefined => {
    if (hideBindingActions) return undefined;
    const catColors = getCategoryColorVars(
      binding.category,
      categoryColors,
      themeVariant,
    );
    const hasCustomColor = Boolean(catColors.customHex);
    const hasCategory = binding.category.trim().length > 0;
    if (boundKeyStyle === "accent-bar") {
      const barColor =
        catColors.customHex ??
        (showCategoryColors && hasCategory
          ? catColors.fgVar
          : "var(--qp-accent-default)");
      return {
        "--qp-key-bar-color": barColor,
      } as CSSProperties;
    }
    if (boundKeyStyle === "tinted") {
      if (hasCustomColor || (showCategoryColors && hasCategory)) {
        return {
          backgroundColor: catColors.bgVar,
          borderColor: catColors.customHex ?? catColors.fgVar,
          color: catColors.fgVar,
        };
      }
      return undefined;
    }
    if (hasCustomColor || (showCategoryColors && hasCategory)) {
      return {
        backgroundColor: catColors.bgVar,
        color: catColors.fgVar,
      };
    }
    return undefined;
  };

  return (
    <div
      className="qp-keyboard-stage"
      data-keycap-style={keycapStyle}
      data-bound-style={boundKeyStyle}
      data-display-mode={plan.mode}
      style={stageVars}
    >
      {stageToolbar ? (
        <div className="qp-keyboard-toolbar">{stageToolbar}</div>
      ) : null}

      {plan.mode === "sparse" ? (
        <div
          className="qp-sparse-strip"
          role="group"
          aria-label={`${layout.name}${t("（稀疏精简）", " (sparse compact)")} ${t("键盘图", "keyboard")}`}
        >
          {activeMods.length > 0 ? (
            <div className="qp-sparse-mod-group" aria-hidden="true">
              {activeMods.map((mod) => (
                <span key={mod} className="qp-sparse-mod-badge">
                  {formatModifierLabel(mod, layout)}
                </span>
              ))}
              <span className="qp-sparse-mod-plus">+</span>
            </div>
          ) : null}

          {plan.sparseItems.map(({ keyDef, binding }) => {
            const isSelected = selectedCode === keyDef.code;
            const isCurrentMatch = currentLayerMatchCodes.has(keyDef.code);
            const otherMatchLayers = otherLayerMatchesByCode.get(keyDef.code);
            const isOtherMatch = Boolean(
              otherMatchLayers && otherMatchLayers.length > 0,
            );
            const isRadar = radarHighlightCode === keyDef.code;
            const isWrong = wrongHighlightCode === keyDef.code;
            const isHint = hintHighlightCode === keyDef.code;

            const stateClasses: string[] = ["qp-keycap", "qp-sparse-keycap"];
            if (!hideBindingActions) {
              stateClasses.push("qp-keycap-bound");
            }
            if (isWrong) {
              stateClasses.push("qp-keycap-wrong");
            } else if (isHint) {
              stateClasses.push("qp-keycap-hint");
            } else if (isRadar) {
              stateClasses.push("qp-keycap-radar");
            } else if (isSelected) {
              stateClasses.push("qp-keycap-selected");
            } else if (isCurrentMatch) {
              stateClasses.push("qp-keycap-match-current");
            } else if (isOtherMatch) {
              stateClasses.push("qp-keycap-match-other");
            }

            const fullAction = resolveBindingFullAction(binding, locale);
            const fullNote = resolveBindingNote(binding, locale, { defaultLocale }).trim();
            const fullCat = resolveCategoryLabel(
              binding.category,
              locale,
              categoryLabels,
            );
            const shortcutText = formatShortcut(activeMods, keyDef.label, layout);

            return (
              <button
                key={keyDef.code}
                type="button"
                disabled={disabled}
                data-key-code={keyDef.code}
                data-has-binding="true"
                data-search-match={
                  isCurrentMatch ? "current" : isOtherMatch ? "other" : "none"
                }
                aria-pressed={isSelected}
                aria-label={
                  !hideBindingActions && fullAction
                    ? `${shortcutText} ${fullAction}`
                    : shortcutText
                }
                onMouseEnter={(e) =>
                  setHoverTip({
                    anchorEl: e.currentTarget,
                    shortcut: shortcutText,
                    code: keyDef.code,
                    action: !hideBindingActions
                      ? fullAction || t("（未命名操作）", "(Untitled action)")
                      : undefined,
                    category: !hideBindingActions ? fullCat || undefined : undefined,
                    note: !hideBindingActions ? fullNote || undefined : undefined,
                  })
                }
                onMouseLeave={() => setHoverTip(null)}
                onBlur={() => setHoverTip(null)}
                onClick={() => onSelectKey(keyDef.code)}
                className={stateClasses.join(" ")}
                style={computeBoundKeyStyle(binding)}
              >
                <span className="qp-keycap-label">
                  {keyDef.label}
                </span>
                {isOtherMatch && otherMatchLayers ? (
                  <span
                    className="qp-keycap-other-badge"
                    title={otherMatchLayers.join("、")}
                  >
                    {otherMatchLayers[0]}
                  </span>
                ) : null}
                {!hideBindingActions ? (
                  <span className="qp-sparse-keycap-action">
                    {fullAction || t("（未命名）", "(Untitled)")}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      ) : (
        <div
          ref={canvasRef}
          className="qp-keyboard-canvas"
          style={{
            aspectRatio: `${plan.widthUnits} / ${plan.heightUnits}`,
          }}
          role="group"
          aria-label={`${layout.name}${compactMode ? t("（紧凑）", " (compact)") : ""} ${t("键盘图", "keyboard")}`}
        >
          {plan.visibleKeys.map((keyDef) => {
            const binding = bindingByCode.get(keyDef.code);
            const isSelected = selectedCode === keyDef.code;
            const isCurrentMatch = currentLayerMatchCodes.has(keyDef.code);
            const otherMatchLayers = otherLayerMatchesByCode.get(keyDef.code);
            const isOtherMatch = Boolean(
              otherMatchLayers && otherMatchLayers.length > 0,
            );
            const isActiveModKey = isKeyHeldAsModifier(keyDef, activeModSet);
            const isRadar = radarHighlightCode === keyDef.code;
            const isWrong = wrongHighlightCode === keyDef.code;
            const isHint = hintHighlightCode === keyDef.code;

            const stateClasses: string[] = ["qp-keycap"];
            if (binding && !hideBindingActions) {
              stateClasses.push("qp-keycap-bound");
            }
            if (isWrong) {
              stateClasses.push("qp-keycap-wrong");
            } else if (isHint) {
              stateClasses.push("qp-keycap-hint");
            } else if (isRadar) {
              stateClasses.push("qp-keycap-radar");
            } else if (isSelected) {
              stateClasses.push("qp-keycap-selected");
            } else if (isCurrentMatch) {
              stateClasses.push("qp-keycap-match-current");
            } else if (isOtherMatch) {
              stateClasses.push("qp-keycap-match-other");
            } else if (isActiveModKey && !binding) {
              stateClasses.push("qp-keycap-mod-active");
            }

            const keyStyle = binding ? computeBoundKeyStyle(binding) : undefined;

            const fullAction = binding
              ? resolveBindingFullAction(binding, locale)
              : "";
            const fullNote = binding
              ? resolveBindingNote(binding, locale, { defaultLocale }).trim()
              : "";
            const fullCat = binding
              ? resolveCategoryLabel(binding.category, locale, categoryLabels)
              : "";
            const shortcutText = formatShortcut(activeMods, keyDef.label, layout);

            const actionLayout =
              binding && !hideBindingActions
                ? formatKeycapActionLines(
                    resolveBindingDisplayAction(binding, locale, fourCharMode) ||
                      t("（未命名）", "(Untitled)"),
                    fourCharMode,
                  )
                : null;

            const effectiveGapPx = clampKeyGap(keyGap);
            const unitPx =
              canvasWidthPx > 0 && plan.widthUnits > 0
                ? canvasWidthPx / plan.widthUnits
                : 0;
            const fittedTypography =
              unitPx > 0
                ? computeKeycapTypography({
                    keyWidthPx: keyDef.w * unitPx - effectiveGapPx * 2,
                    keyHeightPx: keyDef.h * unitPx - effectiveGapPx * 2,
                    label: keyDef.label,
                    actionLines: actionLayout ? actionLayout.lines : [],
                    policy: typographyPolicy,
                    padX: 4,
                    padY: 3,
                  })
                : null;

            const isDecal = keyDef.d === true;
            const hasRot = typeof keyDef.r === "number" && keyDef.r !== 0;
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
                className="qp-key-slot"
                style={{
                  left: `${((keyDef.x - plan.xOffsetUnits) / plan.widthUnits) * 100}%`,
                  top: `${((keyDef.y - plan.yOffsetUnits) / plan.heightUnits) * 100}%`,
                  width: `${(keyDef.w / plan.widthUnits) * 100}%`,
                  height: `${(keyDef.h / plan.heightUnits) * 100}%`,
                  transform: hasRot ? `rotate(${keyDef.r}deg)` : undefined,
                  transformOrigin: hasRot ? `${originX} ${originY}` : undefined,
                }}
              >
                {isDecal ? (
                  <div
                    aria-hidden="true"
                    className="flex h-full w-full items-center justify-center rounded border border-dashed text-[10px] opacity-60"
                    style={{ borderColor: "var(--qp-border-default)" }}
                  >
                    <span className="truncate">{keyDef.label}</span>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={disabled}
                    data-key-code={keyDef.code}
                    data-has-binding={binding ? "true" : "false"}
                    data-search-match={
                      isCurrentMatch
                        ? "current"
                        : isOtherMatch
                          ? "other"
                          : "none"
                    }
                    aria-pressed={isSelected}
                    aria-label={
                      binding && !hideBindingActions && fullAction
                        ? `${shortcutText} ${fullAction}`
                        : shortcutText
                    }
                    onMouseEnter={(e) =>
                      setHoverTip({
                        anchorEl: e.currentTarget,
                        shortcut: shortcutText,
                        code: keyDef.code,
                        action:
                          binding && !hideBindingActions
                            ? fullAction || t("（未命名操作）", "(Untitled action)")
                            : undefined,
                        category:
                          binding && !hideBindingActions
                            ? fullCat || undefined
                            : undefined,
                        note:
                          binding && !hideBindingActions
                            ? fullNote || undefined
                            : undefined,
                        statusHint:
                          !binding && !hideBindingActions
                            ? isActiveModKey
                              ? t("当前层修饰键", "Active layer modifier")
                              : t("未绑定 · 点击添加快捷键", "Unbound · Click to bind")
                            : undefined,
                      })
                    }
                    onMouseLeave={() => setHoverTip(null)}
                    onBlur={() => setHoverTip(null)}
                    onClick={() => onSelectKey(keyDef.code)}
                    className={stateClasses.join(" ")}
                    style={keyStyle}
                  >
                    <span
                      className="qp-keycap-label"
                      style={
                        fittedTypography
                          ? { fontSize: `${fittedTypography.keyFontSize}px` }
                          : undefined
                      }
                    >
                      {keyDef.label}
                    </span>

                    {isOtherMatch && otherMatchLayers ? (
                      <span
                        className="qp-keycap-other-badge"
                        title={otherMatchLayers.join("、")}
                      >
                        {otherMatchLayers[0]}
                      </span>
                    ) : null}

                    {binding && !hideBindingActions && actionLayout ? (
                      actionLayout.twoLine && actionLayout.lines.length >= 2 ? (
                        <span
                          className="qp-keycap-action qp-keycap-action-two-line"
                          style={
                            fittedTypography
                              ? {
                                  fontSize: `${fittedTypography.actionFontSize}px`,
                                  lineHeight: fittedTypography.lineHeight,
                                }
                              : undefined
                          }
                        >
                          <span className="max-w-full truncate">
                            {actionLayout.lines[0]}
                          </span>
                          <span className="max-w-full truncate">
                            {actionLayout.lines[1]}
                          </span>
                        </span>
                      ) : actionLayout.wrapSingleWord ? (
                        <span
                          className="qp-keycap-action qp-keycap-action-wrap"
                          style={
                            fittedTypography
                              ? {
                                  fontSize: `${fittedTypography.actionFontSize}px`,
                                  lineHeight: fittedTypography.lineHeight,
                                }
                              : undefined
                          }
                        >
                          {actionLayout.lines[0] ?? t("（未命名）", "(Untitled)")}
                        </span>
                      ) : (
                        <span
                          className="qp-keycap-action truncate"
                          style={
                            fittedTypography
                              ? {
                                  fontSize: `${fittedTypography.actionFontSize}px`,
                                  lineHeight: fittedTypography.lineHeight,
                                }
                              : undefined
                          }
                        >
                          {actionLayout.lines[0] ?? t("（未命名）", "(Untitled)")}
                        </span>
                      )
                    ) : showSubLabels && keyDef.subLabel ? (
                      <span className="qp-keycap-sublabel">{keyDef.subLabel}</span>
                    ) : null}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      <KeycapHoverTooltip data={hoverTip} />

      {plan.mode !== "full" && onEnableFullKeyboard && !hideBindingActions ? (
        <div className="qp-sparse-hint-bar">
          <span>
            {t(
              "如需给未显示的键添加快捷键，请开启「完整键盘」",
              "Turn on Full Keyboard to bind keys not shown here",
            )}
          </span>
          <button
            type="button"
            className="qp-sparse-hint-btn"
            onClick={onEnableFullKeyboard}
          >
            {t("开启完整键盘", "Full Keyboard")}
          </button>
        </div>
      ) : null}
    </div>
  );
});
