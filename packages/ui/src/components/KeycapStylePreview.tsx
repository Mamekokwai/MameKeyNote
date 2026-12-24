import { useMemo, type CSSProperties } from "react";
import {
  clampKeycapRadius,
  clampKeyGap,
  DEFAULT_KEYCAP_GRID_CONFIG,
  formatKeycapActionLines,
  formatLayerShortcut,
  resolveBindingDisplayAction,
  resolveEffectiveGridBoxes,
  resolveKeycapActionLines,
  resolveKeyboardUnitPx,
  resolveWidthRuleForKey,
  type Binding,
  type GridHAlign,
  type GridVAlign,
  type KeycapGridConfig,
  type ResolvedLocale,
} from "@mamekeynote/core";
import { formatCssFontStack, type DeviceSettings } from "../utils/deviceSettings.js";
import {
  allocateCategorySlots,
  getCategoryColorVars,
} from "../utils/categoryColor.js";
import { pickText, useLocale } from "../i18n/index.js";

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

interface SampleKeySpec {
  readonly code: string;
  readonly label: string;
  readonly subLabel?: string;
  readonly w: number;
  readonly isActiveMod?: boolean;
  readonly binding?: Pick<Binding, "action" | "i18n" | "category">;
}

/**
 * 精选多形态常规键帽样本（仅使用现有实时键盘渲染器原生支持的矩形多宽键：
 * 1.25u Ctrl / 1u Q / 1u 1(!) / 1.5u Tab / 2.25u Enter）。
 * 跳过「少量快捷键时紧凑显示」，确保实时预览始终展示完整视觉状态。
 */
const SAMPLE_ROWS: readonly (readonly SampleKeySpec[])[] = [
  [
    {
      code: "Tab",
      label: "Tab",
      w: 1.5,
      binding: {
        action: "显隐面板",
        category: "视图",
        i18n: {
          zh: { action: "隐藏/显示面板", short: "显示/隐藏" },
          en: { action: "Toggle Panels", short: "Toggle UI" },
        },
      },
    },
    {
      code: "KeyQ",
      label: "Q",
      w: 1,
      binding: {
        action: "快速蒙版",
        category: "工具",
        i18n: {
          zh: { action: "快速蒙版", short: "快速蒙版" },
          en: { action: "Quick Mask", short: "Quick Mask" },
        },
      },
    },
    {
      code: "Digit1",
      label: "1",
      subLabel: "!",
      w: 1,
    },
    {
      code: "KeyD",
      label: "D",
      w: 1,
      binding: {
        action: "重复上次",
        category: "编辑",
        i18n: {
          zh: { action: "重复上次操作", short: "重复上次" },
          en: { action: "Repeat Last", short: "Repeat Last" },
        },
      },
    },
  ],
  [
    {
      code: "ControlLeft",
      label: "Ctrl",
      w: 1.25,
      isActiveMod: true,
    },
    {
      code: "KeyS",
      label: "S",
      w: 1,
      binding: {
        action: "保存文档",
        category: "文件",
        i18n: {
          zh: { action: "保存当前文档", short: "保存" },
          en: { action: "Save Document", short: "Save" },
        },
      },
    },
    {
      code: "Enter",
      label: "Enter",
      w: 2.25,
      binding: {
        action: "确认执行",
        category: "编辑",
        i18n: {
          zh: { action: "确认并执行", short: "确认执行" },
          en: { action: "Confirm Action", short: "Confirm" },
        },
      },
    },
  ],
];

export interface KeycapStylePreviewProps {
  readonly deviceSettings: DeviceSettings;
  readonly compact?: boolean;
}

function resolvePreviewActionLines(
  binding: Pick<Binding, "action" | "i18n">,
  locale: ResolvedLocale,
  fourCharMode: boolean,
): { readonly lines: readonly string[]; readonly twoLine: boolean } {
  if (fourCharMode === false) {
    return formatKeycapActionLines(
      resolveBindingDisplayAction(binding, locale, false),
      false,
    );
  }
  return resolveKeycapActionLines(binding, locale);
}

export function KeycapStylePreview({
  deviceSettings,
  compact = false,
}: KeycapStylePreviewProps) {
  const locale = useLocale();
  const t = (zh: string, en: string) => pickText(locale, zh, en);

  const effectiveGrid: KeycapGridConfig =
    deviceSettings.keycapGrid ?? DEFAULT_KEYCAP_GRID_CONFIG;

  // 预览基准缩放到适合右侧吸顶栏（300px 宽），同时保留小/中/大三档的相对比例差异
  const realUnitPx = resolveKeyboardUnitPx(deviceSettings.keyboardScale);
  const previewUnitPx = compact
    ? Math.round(realUnitPx * 0.8)
    : Math.round(realUnitPx * 0.9);
  const fontScale = previewUnitPx / realUnitPx;

  const previewCategorySlots = useMemo(() => {
    const cats: string[] = [];
    for (const row of SAMPLE_ROWS) {
      for (const spec of row) {
        if (spec.binding?.category) {
          cats.push(spec.binding.category);
        }
      }
    }
    cats.push("编辑", "文件");
    return allocateCategorySlots(cats);
  }, []);

  // 与主页 KeyboardView 的 computeBoundKeyStyle 保持完全一致
  const computePreviewBoundStyle = (
    category: string,
  ): CSSProperties | undefined => {
    const trimmed = category.trim();
    const catColors = getCategoryColorVars(
      category,
      undefined,
      "light",
      previewCategorySlots[trimmed],
    );
    const hasCategory = trimmed.length > 0;
    if (deviceSettings.boundKeyStyle === "accent-bar") {
      return {
        "--qp-key-bar-color": hasCategory
          ? catColors.fgVar
          : "var(--qp-accent-default)",
        ...(hasCategory
          ? {
              "--qp-key-cat-bg": catColors.bgVar,
              "--qp-key-cat-fg": catColors.fgVar,
            }
          : {}),
      } as CSSProperties;
    }
    if (hasCategory) {
      return {
        "--qp-key-cat-bg": catColors.bgVar,
        "--qp-key-cat-fg": catColors.fgVar,
        backgroundColor: catColors.bgVar,
        color: catColors.fgVar,
      } as CSSProperties;
    }
    return undefined;
  };

  const stageStyle = useMemo((): CSSProperties => {
    const vars: CSSProperties & Record<string, string> = {
      "--qp-key-radius": `${clampKeycapRadius(deviceSettings.keycapRadius)}px`,
      "--qp-key-gap": `${clampKeyGap(deviceSettings.keyGap)}px`,
      "--qp-font-list": formatCssFontStack(
        deviceSettings.listFont.family,
        "var(--qp-font-sans)",
      ),
      "--qp-size-list": `${deviceSettings.listFont.sizePx}px`,
    };
    return vars;
  }, [
    deviceSettings.keyGap,
    deviceSettings.keycapRadius,
    deviceSettings.listFont.family,
    deviceSettings.listFont.sizePx,
  ]);

  const listSamples = useMemo(
    () =>
      [
        {
          mods: ["Ctrl"] as const,
          keyLabel: "D",
          category: "编辑",
          action: t("重复上次操作", "Repeat Last"),
        },
        {
          mods: ["Ctrl", "Alt"] as const,
          keyLabel: "Enter",
          category: "文件",
          action: t("确认并执行", "Confirm Action"),
        },
      ] as const,
    [locale],
  );

  return (
    <div
      className="qp-live-preview"
      data-testid="personalization-preview"
      data-keycap-style={deviceSettings.keycapStyle}
      data-bound-style={deviceSettings.boundKeyStyle}
      data-list-style={deviceSettings.listItemStyle}
      style={stageStyle}
    >
      <div className="qp-live-preview-meta">
        <span className="qp-live-preview-layer">
          {deviceSettings.showLayerCounts
            ? t("Ctrl · 5 条（预览）", "Ctrl · 5 (Preview)")
            : "Ctrl"}
        </span>
        <span className="qp-caption qp-mono">
          {realUnitPx}px · {deviceSettings.keycapRadius}px ·{" "}
          {t("间距", "Gap")} {deviceSettings.keyGap}
        </span>
      </div>

      <div
        className="qp-live-preview-board"
        role="img"
        aria-label={t(
          "多形态键帽实时预览：包含 1u、1.25u、1.5u 与 2.25u 键帽",
          "Multi-width keycap live preview: 1u, 1.25u, 1.5u, and 2.25u keys",
        )}
      >
        {SAMPLE_ROWS.map((row, rowIdx) => (
          <div key={rowIdx} className="qp-live-preview-row">
            {row.map((spec) => {
              const hasSymbol = Boolean(
                deviceSettings.showSubLabels && spec.subLabel,
              );
              const hasAction = Boolean(spec.binding);
              const actionLayout = spec.binding
                ? resolvePreviewActionLines(
                    spec.binding,
                    locale,
                    deviceSettings.fourCharMode,
                  )
                : { lines: [], twoLine: false };
              const rule = resolveWidthRuleForKey(effectiveGrid, spec.w);
              const boxes = resolveEffectiveGridBoxes(rule, {
                hasSymbol,
                hasAction,
              });

              const keyClasses = ["qp-keycap"];
              if (spec.isActiveMod) {
                keyClasses.push("qp-keycap-mod-active");
              } else if (spec.binding) {
                keyClasses.push("qp-keycap-bound");
              }

              const keyStyle = spec.binding
                ? computePreviewBoundStyle(spec.binding.category)
                : undefined;
              const hasCatColor = Boolean(
                spec.binding && spec.binding.category.trim().length > 0,
              );

              return (
                <div
                  key={spec.code}
                  className="qp-live-preview-cell"
                  style={{
                    width: `${Math.round(spec.w * previewUnitPx)}px`,
                    height: `${previewUnitPx}px`,
                    padding: "var(--qp-key-gap, 2px)",
                  }}
                >
                  <div
                    className={keyClasses.join(" ")}
                    data-has-category-color={hasCatColor ? "true" : undefined}
                    style={keyStyle}
                  >
                    <span className="qp-keycap-grid-inner">
                      {boxes.map((box) => {
                        const typo = effectiveGrid.elements[box.kind];
                        const isTwoLineAction =
                          box.kind === "action" &&
                          actionLayout.twoLine &&
                          actionLayout.lines.length >= 2;
                        const scaledFontSize = Math.max(
                          8,
                          Math.round(typo.sizePx * fontScale * 10) / 10,
                        );
                        const boxStyle: CSSProperties = {
                          position: "absolute",
                          left: `${box.leftPct}%`,
                          top: `${box.topPct}%`,
                          width: `${box.widthPct}%`,
                          height: `${box.heightPct}%`,
                          display: "flex",
                          fontWeight: typo.weight,
                          fontSize: `${scaledFontSize}px`,
                          fontFamily: formatCssFontStack(
                            typo.family,
                            box.kind === "action"
                              ? "var(--qp-font-sans)"
                              : "var(--qp-font-mono)",
                          ),
                        };
                        if (isTwoLineAction) {
                          boxStyle.flexDirection = "column";
                          boxStyle.justifyContent = V_ALIGN[box.vAlign];
                          boxStyle.alignItems = H_ALIGN[box.hAlign];
                        } else {
                          boxStyle.justifyContent = H_ALIGN[box.hAlign];
                          boxStyle.alignItems = V_ALIGN[box.vAlign];
                        }

                        if (box.kind === "label") {
                          return (
                            <span
                              key={box.id}
                              className="qp-keycap-label"
                              style={boxStyle}
                            >
                              {spec.label}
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
                              {spec.subLabel}
                            </span>
                          );
                        }
                        if (isTwoLineAction) {
                          return (
                            <span
                              key={box.id}
                              className="qp-keycap-action qp-keycap-action-two-line"
                              style={boxStyle}
                            >
                              <span>{actionLayout.lines[0]}</span>
                              <span>{actionLayout.lines[1]}</span>
                            </span>
                          );
                        }
                        return (
                          <span
                            key={box.id}
                            className="qp-keycap-action"
                            style={boxStyle}
                          >
                            {actionLayout.lines[0] ?? ""}
                          </span>
                        );
                      })}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        ))}
      </div>

      <div className="qp-live-preview-list" data-list-style={deviceSettings.listItemStyle}>
        {listSamples.map((item) => (
          <span
            key={item.keyLabel}
            className="qp-overview-bubble"
            style={{
              fontFamily: "var(--qp-font-list)",
              fontSize: "var(--qp-size-list)",
            }}
          >
            {deviceSettings.showCategoryDot ? (
              <span
                className="h-2 w-2 shrink-0 rounded-full"
                style={{
                  backgroundColor: getCategoryColorVars(
                    item.category,
                    undefined,
                    "light",
                    previewCategorySlots[item.category.trim()],
                  ).fgVar,
                }}
                aria-hidden="true"
              />
            ) : null}
            <span className="qp-overview-bubble-key">
              {formatLayerShortcut(
                item.mods,
                item.keyLabel,
                deviceSettings.omitModifierPrefix,
              )}
            </span>
            <span className="qp-overview-bubble-action">{item.action}</span>
          </span>
        ))}
      </div>
    </div>
  );
}
