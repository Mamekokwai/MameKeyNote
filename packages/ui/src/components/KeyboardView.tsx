import {
  memo,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import {
  clampKeycapRadius,
  clampKeyGap,
  computeKeycapInnerWidthPx,
  DEFAULT_KEYCAP_GRID_CONFIG,
  DEFAULT_SPARSE_LAYER_THRESHOLD,
  fitKeycapActionText,
  formatKeycapActionLines,
  formatLayerSwitchState,
  formatModifierLabel,
  formatShortcut,
  getLayerKey,
  isKeyHeldAsModifier,
  normalizeModifiers,
  projectLayoutForLayer,
  resolveBindingDisplayAction,
  resolveBindingFullAction,
  resolveBindingNote,
  resolveCategoryLabel,
  resolveEffectiveGridBoxes,
  resolveKeyboardUnitPx,
  resolveKeycapActionLines,
  resolveLayerDisplayPlan,
  resolveWidthRuleForKey,
  type Binding,
  type BoundKeyVisualStyle,
  type CategoryLabelsMap,
  type GridHAlign,
  type GridVAlign,
  type KeycapGridConfig,
  type KeyboardLayout,
  type KeyboardScalePreset,
  type KeycapVisualStyle,
  type Modifier,
  type ResolvedLocale,
  type SearchMatch,
  type StandardModifier,
} from "@mamekeynote/core";
import { getCategoryColorVars } from "../utils/categoryColor.js";
import { getBrowserTextMeasurer } from "../utils/imageExport.js";
import {
  formatCssFontStack,
  type FontSetting,
} from "../utils/deviceSettings.js";
import { isEditableEventTarget } from "../utils/practiceEngine.js";
import { pickText, useLocale } from "../i18n/index.js";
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

/**
 * 将跨层搜索提示中的修饰层标签简化为首字母（如 "Ctrl" -> "C"、"Ctrl + Shift" -> "C+S"、"默认层" -> "默"）。
 */
function formatCompactOtherLayerBadge(layerLabel: string): string {
  const trimmed = layerLabel.trim();
  if (!trimmed) return "";
  const parts = trimmed
    .split("+")
    .map((part) => part.trim())
    .filter(Boolean);
  if (parts.length === 0) return "";
  const compactParts = parts.map((part) => {
    if (part === "默认层" || part === "默认") return "默";
    if (part.toLowerCase() === "default") return "D";
    const first = Array.from(part)[0] ?? "";
    return /[a-z]/i.test(first) ? first.toUpperCase() : first;
  });
  return compactParts.join("+");
}

export interface ProjectedKeySelection {
  readonly code: string;
  readonly mods?: readonly Modifier[];
  readonly keyId?: string;
  readonly unrecognized?: boolean;
  readonly rawToken?: string;
  readonly label?: string;
}

export interface KeyboardViewProps {
  layout: KeyboardLayout;
  activeMods: readonly Modifier[];
  layerBindings: readonly Binding[];
  /** 可选：当前软件全量绑定，供非基础配列层上的组合键输出（如 MEH(KC_P)）直接匹配对应修饰层绑定 */
  allBindings?: readonly Binding[];
  selectedCode: string | null;
  searchMatches: readonly SearchMatch[];
  /** 是否处于搜索筛选模式（开启后仅高亮当前层命中键，其余含未绑定键一律暗淡） */
  searchActive?: boolean;
  onSelectKey: (code: string, keyId?: string, anchorEl?: HTMLElement) => void;
  /** 可选：点击带输出修饰键或未识别的配列层按键时回调，优先于 onSelectKey */
  onSelectProjectedKey?: (selection: ProjectedKeySelection) => void;
  /** 可选：查阅模式下点击换层键（TT/MO/TG/TO/LT 等）直接切换对应配列层 */
  onLayerSwitchKeyClick?: (targetLayer: number) => void;
  onKeyContextMenu?: (code: string, event: ReactMouseEvent, keyId?: string) => void;
  disabled?: boolean;
  fourCharMode?: boolean;
  /** 搜索时键帽右上角跨层修饰键徽标是否简化为首字母（默认开启 true） */
  compactModifierBadge?: boolean;
  defaultLocale?: ResolvedLocale;
  categoryColors?: Readonly<Record<string, string>>;
  categorySlots?: Readonly<Record<string, number>>;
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
  /** 固定 1u 基准像素尺寸预设（small: 44 / medium: 54 / large: 64） */
  keyboardScale?: KeyboardScalePreset;
  /** 键帽 N×N 等分网格配置（未传时回退 DEFAULT_KEYCAP_GRID_CONFIG） */
  keycapGrid?: KeycapGridConfig;
  /** 练习模式下隐藏键帽操作答案，并支持按错/提示高亮 */
  hideBindingActions?: boolean;
  /** 可选：当前预览的配列层号（0 为基础层，>0 时按该层输出重画键帽并高亮换层键） */
  activeLayoutLayer?: number;
  /** 可选：非基础配列层视图下，是否在透明穿透键上重复显示基础层快捷键（默认 false） */
  showTransparentBindings?: boolean;
  /** 可选：按分类多选筛选（非空时，未命中分类的已绑定键帽降淡） */
  selectedCategories?: readonly string[];
  radarHighlightCode?: string | null;
  wrongHighlightCode?: string | null;
  hintHighlightCode?: string | null;
  /** 可选：按压显示开启时，当前同时按下的物理按键 code 集合（多键不互斥，与修饰键一致高亮） */
  pressedCodes?: ReadonlySet<string>;
}

export const KeyboardView = memo(function KeyboardView({
  layout,
  activeMods,
  layerBindings,
  allBindings,
  selectedCode,
  searchMatches,
  searchActive = false,
  onSelectKey,
  onSelectProjectedKey,
  onLayerSwitchKeyClick,
  onKeyContextMenu,
  disabled = false,
  fourCharMode = false,
  compactModifierBadge = true,
  defaultLocale,
  categoryColors,
  categorySlots,
  categoryLabels,
  themeVariant = "light",
  showCategoryColors = true,
  compactMode = false,
  sparseLayerCompact = true,
  sparseLayerThreshold = DEFAULT_SPARSE_LAYER_THRESHOLD,
  onEnableFullKeyboard: _onEnableFullKeyboard,
  showSubLabels = false,
  stageToolbar,
  keycapStyle = "flat",
  boundKeyStyle = "solid",
  keycapRadius,
  keyGap,
  keyLabelFont,
  keyActionFont,
  keyboardScale,
  keycapGrid,
  hideBindingActions = false,
  activeLayoutLayer = 0,
  showTransparentBindings = false,
  selectedCategories = [],
  radarHighlightCode = null,
  wrongHighlightCode = null,
  hintHighlightCode = null,
  pressedCodes,
}: KeyboardViewProps) {
  const locale = useLocale();
  const t = (zh: string, en: string) => pickText(locale, zh, en);
  const allBindingByLayerAndCode = useMemo(() => {
    const map = new Map<string, Binding>();
    for (const b of allBindings ?? layerBindings) {
      map.set(`${getLayerKey(b.mods)}::${b.code}`, b);
    }
    return map;
  }, [allBindings, layerBindings]);

  const activeLayerKey = useMemo(() => getLayerKey(activeMods), [activeMods]);
  const activeModSet = useMemo(() => new Set(activeMods), [activeMods]);
  const selectedCategorySet = useMemo(
    () => new Set(selectedCategories),
    [selectedCategories],
  );
  const hasCategoryFilter = selectedCategorySet.size > 0;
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

  useEffect(() => {
    setHoverTip(null);
  }, [activeLayerKey, layout.id]);

  const unitPx = resolveKeyboardUnitPx(keyboardScale);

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
    return {
      ...base,
      elements: { ...base.elements, label, action },
    };
  }, [keycapGrid, keyLabelFont, keyActionFont]);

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

  const projectedView = useMemo(
    () => projectLayoutForLayer(layout, activeLayoutLayer),
    [layout, activeLayoutLayer],
  );
  const effectiveLayout = projectedView.layout;

  // 稀疏/紧凑模式切到非基础层时，仅统计并展示当前层原生定义（非透明穿透、非未识别、且输出修饰与当前层一致）的已绑定键
  const planBindings = useMemo(() => {
    if (projectedView.activeLayerIndex <= 0 || !compactMode) {
      return layerBindings;
    }
    const nativeCodes = new Set<string>();
    for (const k of effectiveLayout.keys) {
      if (k.d === true) continue;
      if (
        k.id &&
        (projectedView.transparentKeyIds.has(k.id) ||
          projectedView.blockedKeyIds.has(k.id) ||
          projectedView.unrecognizedKeyIds.has(k.id) ||
          (projectedView.keyOutputMods[k.id]?.length ?? 0) > 0 ||
          k.id in projectedView.triggerKeyStates)
      ) {
        continue;
      }
      nativeCodes.add(k.code);
    }
    return layerBindings.filter((b) => nativeCodes.has(b.code));
  }, [compactMode, effectiveLayout.keys, layerBindings, projectedView]);

  const plan = useMemo(
    () =>
      resolveLayerDisplayPlan(effectiveLayout, activeMods, planBindings, {
        fullKeyboard: !compactMode,
        sparseLayerCompact,
        sparseLayerThreshold,
      }),
    [
      effectiveLayout,
      activeMods,
      planBindings,
      compactMode,
      sparseLayerCompact,
      sparseLayerThreshold,
    ],
  );

  const sparseTriggerKeys = useMemo(() => {
    if (projectedView.activeLayerIndex <= 0) return [];
    return effectiveLayout.keys.filter(
      (k) => Boolean(k.id) && k.id! in projectedView.triggerKeyStates,
    );
  }, [effectiveLayout.keys, projectedView]);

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

  const handleViewportPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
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

  const handleViewportPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!panRef.current.active) return;
    const el = e.currentTarget;
    const dx = e.clientX - panRef.current.startX;
    const dy = e.clientY - panRef.current.startY;
    el.scrollLeft = panRef.current.scrollLeft - dx;
    el.scrollTop = panRef.current.scrollTop - dy;
  };

  const handleViewportPointerEnd = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!panRef.current.active) return;
    panRef.current.active = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const hasBindingCategoryColor = (binding: Binding | undefined): boolean => {
    if (!binding || hideBindingActions) return false;
    const catColors = getCategoryColorVars(
      binding.category,
      categoryColors,
      themeVariant,
      categorySlots?.[binding.category.trim()],
    );
    return Boolean(
      catColors.isExplicit ||
        catColors.customHex ||
        (showCategoryColors && binding.category.trim().length > 0),
    );
  };

  const isCategoryDimmed = (binding: Binding | undefined): boolean => {
    if (!hasCategoryFilter || !binding || hideBindingActions) return false;
    const key = binding.category.trim();
    return !selectedCategorySet.has(key);
  };

  const computeBoundKeyStyle = (binding: Binding): CSSProperties | undefined => {
    if (hideBindingActions) return undefined;
    const dimmed = isCategoryDimmed(binding);
    const catColors = getCategoryColorVars(
      binding.category,
      categoryColors,
      themeVariant,
      categorySlots?.[binding.category.trim()],
    );
    const hasCustomColor = Boolean(catColors.isExplicit || catColors.customHex);
    const hasCategory = binding.category.trim().length > 0;
    const useCategoryColor = hasCustomColor || (showCategoryColors && hasCategory);
    const baseStyle: CSSProperties = dimmed ? { opacity: 0.35 } : {};
    if (boundKeyStyle === "accent-bar") {
      const barColor =
        catColors.customHex ??
        (showCategoryColors && hasCategory
          ? catColors.fgVar
          : "var(--qp-accent-default)");
      return {
        ...baseStyle,
        "--qp-key-bar-color": barColor,
        ...(useCategoryColor
          ? {
              "--qp-key-cat-bg": catColors.bgVar,
              "--qp-key-cat-fg": catColors.customHex ?? catColors.fgVar,
            }
          : {}),
      } as CSSProperties;
    }
    if (useCategoryColor) {
      return {
        ...baseStyle,
        "--qp-key-cat-bg": catColors.bgVar,
        "--qp-key-cat-fg": catColors.customHex ?? catColors.fgVar,
        backgroundColor: catColors.bgVar,
        color: catColors.fgVar,
      } as CSSProperties;
    }
    return dimmed ? baseStyle : undefined;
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

      {plan.mode === "mouse-only" ? (
        <div
          className="qp-sparse-strip"
          role="group"
          data-testid="keyboard-mouse-only-bar"
          aria-label={`${layout.name}${t("（仅鼠标绑定）", " (mouse only)")}`}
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
          <span className="qp-caption text-xs">
            {t(
              "本层仅含鼠标快捷键（下方鼠标区可编辑）",
              "Mouse-only layer (edit in the mouse strip below)",
            )}
          </span>
        </div>
      ) : plan.mode === "sparse" ? (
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
                className="qp-keycap qp-sparse-keycap qp-keycap-layer-switch"
                data-layer-switch-active="true"
                aria-label={`${trigKey.label} ${stateText}`}
              >
                <span className="qp-keycap-label">{trigKey.label}</span>
                {stateText ? (
                  <span className="qp-sparse-keycap-action">{stateText}</span>
                ) : null}
              </div>
            );
          })}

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
            const isLivePressed = Boolean(pressedCodes?.has(keyDef.code));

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
            if (isLivePressed) {
              stateClasses.push("qp-keycap-live-pressed");
            }
            if (searchActive && !isCurrentMatch && !isSelected) {
              stateClasses.push(
                isOtherMatch
                  ? "qp-keycap-search-other"
                  : "qp-keycap-search-dimmed",
              );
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
                data-has-category-color={
                  hasBindingCategoryColor(binding) ? "true" : undefined
                }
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
                onClick={() => onSelectKey(keyDef.code, keyDef.id)}
                onContextMenu={
                  onKeyContextMenu
                    ? (event) => {
                        setHoverTip(null);
                        onKeyContextMenu(keyDef.code, event);
                      }
                    : undefined
                }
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
          className="qp-keyboard-viewport"
          onPointerDown={handleViewportPointerDown}
          onPointerMove={handleViewportPointerMove}
          onPointerUp={handleViewportPointerEnd}
          onPointerCancel={handleViewportPointerEnd}
        >
          <div
            className="qp-keyboard-canvas"
            style={{
              width: `${Math.round(plan.widthUnits * unitPx)}px`,
              height: `${Math.round(plan.heightUnits * unitPx)}px`,
              margin: "0 auto",
              position: "relative",
            }}
            role="group"
            aria-label={`${layout.name}${compactMode ? t("（紧凑）", " (compact)") : ""} ${t("键盘图", "keyboard")}`}
          >
            {plan.visibleKeys.map((keyDef) => {
              const triggerKind = keyDef.id
                ? projectedView.triggerKeyStates[keyDef.id]
                : undefined;
              const isLayerTrigger = Boolean(triggerKind);
              const isTransparentKey =
                Boolean(keyDef.id) &&
                projectedView.transparentKeyIds.has(keyDef.id!);
              const ownLayerSwitch = keyDef.id
                ? layout.layers?.[activeLayoutLayer]?.keys[keyDef.id]?.layerSwitch
                : undefined;
              const baseLayerSwitch = keyDef.id
                ? layout.layers?.[0]?.keys[keyDef.id]?.layerSwitch
                : undefined;
              // 非默认层仅在当前层显式定义了换层键、或本键是进入当前层的触发键、
              // 或当前层为透明穿透（KC_TRNS）时才响应换层；若当前层已覆写为普通键（如 F11），
              // 严禁穿透触发默认层同位置的 TT/MO 换层键。
              const clickSwitchTarget =
                ownLayerSwitch?.targetLayer ??
                (isLayerTrigger
                  ? 0
                  : activeLayoutLayer === 0 || isTransparentKey
                    ? baseLayerSwitch?.targetLayer
                    : undefined);
              const isBlockedKey =
                Boolean(keyDef.id) &&
                projectedView.blockedKeyIds.has(keyDef.id!);
              const isUnrecognizedKey =
                Boolean(keyDef.id) &&
                projectedView.unrecognizedKeyIds.has(keyDef.id!);
              const keyRawToken = keyDef.id
                ? projectedView.keyRawTokens[keyDef.id]
                : undefined;
              const outputMods: readonly StandardModifier[] | undefined =
                keyDef.id ? projectedView.keyOutputMods[keyDef.id] : undefined;
              const effectiveKeyMods =
                outputMods && outputMods.length > 0
                  ? normalizeModifiers([...activeMods, ...outputMods])
                  : activeMods;
              const suppressTransparentBinding =
                projectedView.activeLayerIndex > 0 &&
                isTransparentKey &&
                !showTransparentBindings;
              const binding =
                isBlockedKey ||
                isUnrecognizedKey ||
                suppressTransparentBinding
                  ? undefined
                  : outputMods && outputMods.length > 0
                    ? allBindingByLayerAndCode.get(
                        `${getLayerKey(effectiveKeyMods)}::${keyDef.code}`,
                      )
                    : bindingByCode.get(keyDef.code);
              const isSelected =
                !isBlockedKey &&
                !isLayerTrigger &&
                !isUnrecognizedKey &&
                selectedCode === keyDef.code &&
                getLayerKey(effectiveKeyMods) === activeLayerKey;
              const isCurrentMatch =
                !isBlockedKey &&
                !isLayerTrigger &&
                !isUnrecognizedKey &&
                currentLayerMatchCodes.has(keyDef.code);
              const otherMatchLayers =
                isBlockedKey || isLayerTrigger || isUnrecognizedKey
                  ? undefined
                  : otherLayerMatchesByCode.get(keyDef.code);
              const isOtherMatch = Boolean(
                otherMatchLayers && otherMatchLayers.length > 0,
              );
              const isActiveModKey = isKeyHeldAsModifier(keyDef, activeModSet);
              const isLivePressed = Boolean(pressedCodes?.has(keyDef.code));
              const isRadar = !isBlockedKey && !isLayerTrigger && radarHighlightCode === keyDef.code;
              const isWrong = !isBlockedKey && !isLayerTrigger && wrongHighlightCode === keyDef.code;
              const isHint = !isBlockedKey && !isLayerTrigger && hintHighlightCode === keyDef.code;

              const stateClasses: string[] = ["qp-keycap"];
              if (isBlockedKey) {
                stateClasses.push("qp-keycap-layer-blocked");
              } else if (binding && !hideBindingActions) {
                stateClasses.push("qp-keycap-bound");
                if (isLayerTrigger) {
                  stateClasses.push("qp-keycap-layer-switch");
                }
              } else if (isLayerTrigger) {
                stateClasses.push("qp-keycap-layer-switch");
              }
              if (
                isTransparentKey &&
                !isActiveModKey &&
                !isLivePressed &&
                !isLayerTrigger &&
                (!binding || !showTransparentBindings)
              ) {
                stateClasses.push("qp-keycap-layer-transparent");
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
              if (isLivePressed) {
                stateClasses.push("qp-keycap-live-pressed");
              }
              if (searchActive && !isCurrentMatch && !isSelected) {
                stateClasses.push(
                  isOtherMatch
                    ? "qp-keycap-search-other"
                    : "qp-keycap-search-dimmed",
                );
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
              const shortcutText =
                outputMods && outputMods.length > 0
                  ? formatShortcut(effectiveKeyMods, keyDef.code.replace(/^Key/, ""), layout)
                  : formatShortcut(activeMods, keyDef.label, layout);

              const hasSymbol = Boolean(showSubLabels && keyDef.subLabel);
              const triggerStateText = triggerKind
                ? formatLayerSwitchState(triggerKind, locale, {
                    compact: keyDef.w <= 1.25,
                  })
                : "";
              const triggerFullStateText = triggerKind
                ? formatLayerSwitchState(triggerKind, locale)
                : "";
              const hasAction = Boolean(
                (binding && !hideBindingActions) || triggerStateText,
              );

              let actionLines: readonly string[] = [];
              let actionTwoLine = false;
              if (binding && !hideBindingActions) {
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
                      disabled={disabled || isBlockedKey}
                      data-key-code={keyDef.code}
                      data-has-binding={binding ? "true" : "false"}
                      data-has-category-color={
                        hasBindingCategoryColor(binding) ? "true" : undefined
                      }
                      data-layer-switch-active={isLayerTrigger ? "true" : undefined}
                      data-layer-transparent={isTransparentKey ? "true" : undefined}
                      data-layer-blocked={isBlockedKey ? "true" : undefined}
                      data-layer-unrecognized={isUnrecognizedKey ? "true" : undefined}
                      data-output-mods={
                        outputMods && outputMods.length > 0
                          ? outputMods.join("+")
                          : undefined
                      }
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
                            isLayerTrigger && triggerFullStateText
                              ? t(
                                  `基础层换层键（${triggerFullStateText}进入 L${projectedView.activeLayerIndex}）· 右键可为 L${projectedView.activeLayerIndex} 指定独立输出`,
                                  `Base layer switch (${triggerFullStateText} into L${projectedView.activeLayerIndex}) · Right-click to assign an L${projectedView.activeLayerIndex} output`,
                                )
                              : isBlockedKey
                                ? t("空键（已阻断）", "Blocked (KC_NO)")
                                : isUnrecognizedKey
                                  ? t(
                                      `未识别固件键码（${keyRawToken ?? keyDef.label}）· 点击可在配列中手动指定输出`,
                                      `Unrecognized firmware key (${keyRawToken ?? keyDef.label}) · Click to assign output in layout`,
                                    )
                                  : isTransparentKey && !binding
                                    ? t("透明穿透（沿用默认层）", "Transparent (default layer)")
                                    : !binding && !hideBindingActions
                                      ? isActiveModKey
                                        ? t("当前层修饰键", "Active layer modifier")
                                        : t("未绑定 · 点击添加快捷键", "Unbound · Click to bind")
                                      : undefined,
                        })
                      }
                      onMouseLeave={() => setHoverTip(null)}
                      onBlur={() => setHoverTip(null)}
                      onClick={(event) => {
                        if (
                          onLayerSwitchKeyClick &&
                          typeof clickSwitchTarget === "number"
                        ) {
                          onLayerSwitchKeyClick(clickSwitchTarget);
                          return;
                        }
                        if (isLayerTrigger || isBlockedKey) return;
                        if (
                          onSelectProjectedKey &&
                          (isUnrecognizedKey ||
                            (outputMods && outputMods.length > 0))
                        ) {
                          onSelectProjectedKey({
                            code: keyDef.code,
                            mods: effectiveKeyMods,
                            keyId: keyDef.id,
                            unrecognized: isUnrecognizedKey || undefined,
                            rawToken: keyRawToken,
                            label: keyDef.label,
                          });
                          return;
                        }
                        onSelectKey(keyDef.code, keyDef.id, event.currentTarget);
                      }}
                      onContextMenu={
                        onKeyContextMenu && !isBlockedKey
                          ? (event) => {
                              setHoverTip(null);
                              onKeyContextMenu(keyDef.code, event, keyDef.id);
                            }
                          : undefined
                      }
                      className={stateClasses.join(" ")}
                      style={keyStyle}
                    >
                      <span className="qp-keycap-grid-inner">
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
                              ? "var(--qp-font-sans)"
                              : "var(--qp-font-mono)",
                          );

                          if (box.kind === "label") {
                            const displayLabel =
                              keyDef.code === "Backspace" &&
                              /^(backspace|bksp)$/i.test(keyDef.label.trim())
                                ? "Back"
                                : keyDef.label;
                            return (
                              <span
                                key={box.id}
                                className="qp-keycap-label"
                                style={boxStyle}
                              >
                                {displayLabel}
                              </span>
                            );
                          }
                          if (box.kind === "symbol") {
                            return (
                              <span
                                key={box.id}
                                className="qp-keycap-sublabel"
                                style={boxStyle}
                              >
                                {keyDef.subLabel}
                              </span>
                            );
                          }
                          const innerWidthPx = computeKeycapInnerWidthPx(
                            keyDef.w,
                            unitPx,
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
                              <span key={box.id} className="qp-keycap-action qp-keycap-action-two-line" style={fittedStyle}>
                                <span>{fitted.lines[0] ?? ""}</span>
                                <span>{fitted.lines[1] ?? ""}</span>
                              </span>
                            );
                          }
                          return (
                            <span key={box.id} className="qp-keycap-action" style={fittedStyle}>
                              <span className="qp-keycap-action-text">{fitted.lines[0] ?? ""}</span>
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
                            ? formatCompactOtherLayerBadge(otherMatchLayers[0] ?? "")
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
      )}

      <KeycapHoverTooltip data={hoverTip} />
    </div>
  );
});
