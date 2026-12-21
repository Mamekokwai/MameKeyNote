import { memo, useMemo, type CSSProperties, type ReactNode } from "react";
import {
  clampKeycapRadius,
  clampKeyGap,
  formatKeycapActionLines,
  getLayerKey,
  isKeyHeldAsModifier,
  resolveBindingDisplayAction,
  resolveBindingFullAction,
  resolveBindingNote,
  resolveCategoryLabel,
  type Binding,
  type BoundKeyVisualStyle,
  type CategoryLabelsMap,
  type KeyboardLayout,
  type KeycapVisualStyle,
  type KeyDef,
  type Modifier,
  type ResolvedLocale,
  type SearchMatch,
} from "@mamekeynote/core";
import { getCategoryColorVars } from "../utils/categoryColor.js";
import type { FontSetting } from "../utils/deviceSettings.js";
import { pickText, useLocale } from "../i18n/index.js";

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
  /** 紧凑模式：裁剪无绑定的 F 区/导航区/方向键区并等比放大。 */
  compactMode?: boolean;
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
  /** 练习模式下隐藏键帽操作答案，并支持按错/提示高亮 */
  hideBindingActions?: boolean;
  radarHighlightCode?: string | null;
  wrongHighlightCode?: string | null;
  hintHighlightCode?: string | null;
}

function isFuncRowKey(key: KeyDef): boolean {
  return key.y < 1;
}
function isNavZoneKey(key: KeyDef): boolean {
  return key.x >= 15.25 && key.y <= 2.25;
}
function isArrowZoneKey(key: KeyDef): boolean {
  return key.x >= 15.25 && key.y >= 4.25;
}

/**
 * 是否为可安全紧凑裁剪的标准全尺寸 / TKL 布局。
 * 内置标准配列，或实际存在右侧导航 / 方向区（x >= 15.25）才做裁剪。
 * 注意：不能用 y < 1 作判据——自定义 KLE 小配列首行常从 y=0 起（数字行而非 F 行），
 * 那样会把数字行误当 F 区裁掉。右侧区是 TKL / 全尺寸独有特征，可可靠区分。
 */
function isCompactableLayout(layout: KeyboardLayout): boolean {
  if (layout.source === "builtin") return true;
  return layout.keys.some((k) => k.x >= 15.25);
}

interface Geometry {
  readonly keys: readonly KeyDef[];
  readonly width: number;
  readonly height: number;
  readonly xOffset: number;
  readonly yOffset: number;
}

/** 由可见按键的真实坐标动态计算包围盒，避免写死宽度 / 偏移导致小布局被裁。 */
function boundsOf(
  keys: readonly KeyDef[],
  fallbackWidth: number,
  fallbackHeight: number,
): Pick<Geometry, "width" | "height" | "xOffset" | "yOffset"> {
  if (keys.length === 0) {
    return {
      width: fallbackWidth,
      height: fallbackHeight,
      xOffset: 0,
      yOffset: 0,
    };
  }
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const k of keys) {
    minX = Math.min(minX, k.x);
    minY = Math.min(minY, k.y);
    maxX = Math.max(maxX, k.x + k.w);
    maxY = Math.max(maxY, k.y + k.h);
  }
  return {
    width: maxX - minX || fallbackWidth,
    height: maxY - minY || fallbackHeight,
    xOffset: minX,
    yOffset: minY,
  };
}

/** 紧凑模式按是否有绑定裁剪边角区块，包围盒始终由可见按键动态计算。 */
function computeGeometry(
  layout: KeyboardLayout,
  boundCodes: ReadonlySet<string>,
  compact: boolean,
): Geometry {
  const { keys, width: fullWidth, height: fullHeight } = layout;
  if (!compact || !isCompactableLayout(layout)) {
    return { keys, ...boundsOf(keys, fullWidth, fullHeight) };
  }

  const hasFunc = keys.some((k) => isFuncRowKey(k) && boundCodes.has(k.code));
  const hasNav = keys.some((k) => isNavZoneKey(k) && boundCodes.has(k.code));
  const hasArrow = keys.some((k) => isArrowZoneKey(k) && boundCodes.has(k.code));

  const visible = keys.filter((k) => {
    if (isFuncRowKey(k)) {
      if (!hasFunc) return false;
      if (k.x >= 15.25 && !hasNav) return false;
      return true;
    }
    if (isNavZoneKey(k)) return hasNav;
    if (isArrowZoneKey(k)) return hasArrow;
    return true;
  });

  return { keys: visible, ...boundsOf(visible, fullWidth, fullHeight) };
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
  showSubLabels = false,
  stageToolbar,
  keycapStyle = "flat",
  boundKeyStyle = "solid",
  keycapRadius,
  keyGap,
  keyLabelFont,
  keyActionFont,
  hideBindingActions = false,
  radarHighlightCode = null,
  wrongHighlightCode = null,
  hintHighlightCode = null,
}: KeyboardViewProps) {
  const locale = useLocale();
  const t = (zh: string, en: string) => pickText(locale, zh, en);
  const activeLayerKey = useMemo(() => getLayerKey(activeMods), [activeMods]);
  const activeModSet = useMemo(() => new Set(activeMods), [activeMods]);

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

  const geom = useMemo(
    () => computeGeometry(layout, new Set(bindingByCode.keys()), compactMode),
    [layout, bindingByCode, compactMode],
  );

  const stageVars = useMemo((): CSSProperties => {
    const vars: CSSProperties & Record<string, string> = {};
    vars["--qp-key-radius"] = `${clampKeycapRadius(keycapRadius)}px`;
    vars["--qp-key-gap"] = `${clampKeyGap(keyGap)}px`;
    if (keyLabelFont?.family) {
      vars["--qp-font-key-label"] = keyLabelFont.family;
    }
    if (keyLabelFont?.sizePx) {
      vars["--qp-size-key-label"] = `${Math.min(keyLabelFont.sizePx, 16)}px`;
    }
    if (keyActionFont?.family) {
      vars["--qp-font-key-action"] = keyActionFont.family;
    }
    if (keyActionFont?.sizePx) {
      vars["--qp-size-key-action"] = `${Math.min(keyActionFont.sizePx, 15)}px`;
    }
    return vars;
  }, [keyActionFont, keyGap, keyLabelFont, keycapRadius]);

  return (
    <div
      className="qp-keyboard-stage"
      data-keycap-style={keycapStyle}
      data-bound-style={boundKeyStyle}
      style={stageVars}
    >
      {stageToolbar ? (
        <div className="qp-keyboard-toolbar">{stageToolbar}</div>
      ) : null}
      <div
        className="qp-keyboard-canvas"
        style={{
          aspectRatio: `${geom.width} / ${geom.height}`,
        }}
        role="group"
        aria-label={`${layout.name}${compactMode ? t("（紧凑）", " (compact)") : ""} ${t("键盘图", "keyboard")}`}
      >
        {geom.keys.map((keyDef) => {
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

          let keyStyle: CSSProperties | undefined;
          if (binding && !hideBindingActions) {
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
              keyStyle = {
                "--qp-key-bar-color": barColor,
              } as CSSProperties;
            } else if (boundKeyStyle === "tinted") {
              if (hasCustomColor || (showCategoryColors && hasCategory)) {
                keyStyle = {
                  backgroundColor: catColors.bgVar,
                  borderColor: catColors.customHex ?? catColors.fgVar,
                  color: catColors.fgVar,
                };
              }
            } else if (hasCustomColor || (showCategoryColors && hasCategory)) {
              keyStyle = {
                backgroundColor: catColors.bgVar,
                color: catColors.fgVar,
              };
            }
          }

          const fullAction = binding
            ? resolveBindingFullAction(binding, locale)
            : "";
          const fullNote = binding
            ? resolveBindingNote(binding, locale, { defaultLocale })
            : "";
          const fullCat = binding
            ? resolveCategoryLabel(binding.category, locale, categoryLabels)
            : "";
          const fullTitle =
            binding && !hideBindingActions
              ? `${keyDef.label} (${keyDef.code})${t("：", ": ")}${fullAction || t("（未命名操作）", "(Untitled action)")}${
                  fullCat ? ` [${fullCat}]` : ""
                }${fullNote ? `\n${fullNote}` : ""}`
              : `${keyDef.label} (${keyDef.code})`;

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
                left: `${((keyDef.x - geom.xOffset) / geom.width) * 100}%`,
                top: `${((keyDef.y - geom.yOffset) / geom.height) * 100}%`,
                width: `${(keyDef.w / geom.width) * 100}%`,
                height: `${(keyDef.h / geom.height) * 100}%`,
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
                  title={fullTitle}
                  onClick={() => onSelectKey(keyDef.code)}
                  className={stateClasses.join(" ")}
                  style={keyStyle}
                >
                  <span className="qp-keycap-label" title={keyDef.label}>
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

                  {binding && !hideBindingActions ? (() => {
                    const displayAction = resolveBindingDisplayAction(
                      binding,
                      locale,
                      fourCharMode,
                    );
                    const actionLayout = formatKeycapActionLines(
                      displayAction || t("（未命名）", "(Untitled)"),
                      fourCharMode,
                    );
                    if (actionLayout.twoLine && actionLayout.lines.length >= 2) {
                      return (
                        <span className="qp-keycap-action qp-keycap-action-two-line">
                          <span className="max-w-full truncate">{actionLayout.lines[0]}</span>
                          <span className="max-w-full truncate">{actionLayout.lines[1]}</span>
                        </span>
                      );
                    }
                    if (actionLayout.wrapSingleWord) {
                      return (
                        <span className="qp-keycap-action qp-keycap-action-wrap">
                          {actionLayout.lines[0] ?? t("（未命名）", "(Untitled)")}
                        </span>
                      );
                    }
                    return (
                      <span className="qp-keycap-action truncate">
                        {actionLayout.lines[0] ?? t("（未命名）", "(Untitled)")}
                      </span>
                    );
                  })() : showSubLabels && keyDef.subLabel ? (
                    <span className="qp-keycap-sublabel">{keyDef.subLabel}</span>
                  ) : null}
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
});
