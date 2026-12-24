/**
 * 键帽与布局设置页宽/窄布局与吸顶高度预算引擎（纯函数，零 DOM 依赖，便于单测）。
 *
 * 宽窄阈值依据：
 * - 左侧设置列最小可读宽度：536px（QuietSettingRow 240px 控件列 + 16px 间距 + ≥240px 标题/说明 + 40px 卡片内边距）
 * - 右侧吸顶预览栏固定宽度：300px（完整容纳 4.5u 多形态键帽样本行、列表项与当前方框属性）
 * - 左右列间距：16px
 * - 合计：536 + 300 + 16 = 852px（基于设置内容区容器自身宽度，而非窗口宽度）
 */
export const KEYCAPS_WIDE_MIN_WIDTH_PX = 852;

/** 窄布局下吸顶元素总高度占可视区高度的上限（30%）。 */
export const MAX_STICKY_HEIGHT_RATIO = 0.3;

/** 窄布局默认一行摘要条的预估高度（px）。 */
export const NARROW_SUMMARY_ESTIMATED_HEIGHT_PX = 48;

export interface KeycapsLayoutMetrics {
  /** 设置内容区滚动容器的实际可用宽度（px） */
  readonly contentWidth: number;
  /** 设置内容区滚动容器的实际可视高度（px） */
  readonly viewportHeight: number;
  /** 用户在窄布局下是否临时点击展开了完整预览 */
  readonly narrowPreviewExpanded: boolean;
  /** 实测的吸顶摘要条高度（可选，默认 48px） */
  readonly measuredStickyHeightPx?: number;
}

export interface KeycapsStickyPlan {
  readonly mode: "wide" | "narrow";
  /** 窄布局顶部摘要条是否允许吸顶（若连一行摘要都超过可视高度 30%，自动降级取消吸顶） */
  readonly narrowStickyEnabled: boolean;
  /** 窄布局临时展开的完整预览是否允许显示（以浮动抽屉渲染，不增加吸顶占位高度） */
  readonly showNarrowExpandedPopover: boolean;
  /** 窄布局下吸顶占位高度上限（px） */
  readonly maxStickyHeightPx: number;
  /** 窄布局下临时展开预览的最大高度上限（px，超出内部滚动） */
  readonly maxExpandedPopoverHeightPx: number;
  /** 「当前方框属性」放置位置：宽布局在右栏预览下方，窄布局随网格编辑器正文滚动（绝不吸顶） */
  readonly boxInspectorPlacement: "wide-aside" | "inline-below-grid";
}

export function resolveKeycapsStickyLayout(
  metrics: KeycapsLayoutMetrics,
): KeycapsStickyPlan {
  const width = Math.max(0, Math.round(metrics.contentWidth));
  const height = Math.max(0, Math.round(metrics.viewportHeight));
  const mode: "wide" | "narrow" =
    width >= KEYCAPS_WIDE_MIN_WIDTH_PX ? "wide" : "narrow";

  const maxStickyHeightPx = Math.floor(height * MAX_STICKY_HEIGHT_RATIO);
  const stickyHeight =
    typeof metrics.measuredStickyHeightPx === "number" &&
    Number.isFinite(metrics.measuredStickyHeightPx) &&
    metrics.measuredStickyHeightPx > 0
      ? metrics.measuredStickyHeightPx
      : NARROW_SUMMARY_ESTIMATED_HEIGHT_PX;

  // 窄布局下吸顶元素高度超过可视高度 30% 时，自动取消吸顶防止遮挡内容
  const narrowStickyEnabled =
    mode === "narrow" && height > 0 && stickyHeight <= maxStickyHeightPx;

  const maxExpandedPopoverHeightPx = Math.max(
    140,
    Math.min(320, Math.floor(height * 0.52)),
  );

  return {
    mode,
    narrowStickyEnabled,
    showNarrowExpandedPopover:
      mode === "narrow" && metrics.narrowPreviewExpanded,
    maxStickyHeightPx,
    maxExpandedPopoverHeightPx,
    boxInspectorPlacement:
      mode === "wide" ? "wide-aside" : "inline-below-grid",
  };
}
