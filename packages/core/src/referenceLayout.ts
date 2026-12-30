export const REFERENCE_SCALE_MIN = 70;
export const REFERENCE_SCALE_MAX = 100;
export const REFERENCE_SCALE_STEP = 5;
export const REFERENCE_SCALE_DEFAULT = 100;

/** 已绑定键帽（含动作名）的最小有效透明度下限（%）：低于 60% 在复杂背景上易跌破 WCAG AA 4.5:1。 */
export const REFERENCE_BOUND_KEYCAP_MIN_EFFECTIVE_OPACITY = 60;
/** 触发「可读性风险」提示的有效透明度阈值（%）。 */
export const REFERENCE_READABILITY_WARNING_THRESHOLD = 65;
/** 缩放后触发小字号提示的阈值（px）。 */
export const REFERENCE_MIN_READABLE_FONT_PX = 9;

export interface ReferenceEffectiveOpacityInput {
  readonly globalOpacity: number;
  readonly headerOpacity: number;
  readonly containerOpacity: number;
  readonly keycapOpacity: number;
  readonly unboundKeycapMinOpacity?: number;
  readonly boundKeycapMinOpacity?: number;
  readonly hovered?: boolean;
}

export interface ReferenceEffectiveOpacityResult {
  readonly effectiveHeaderPct: number;
  readonly effectiveContainerPct: number;
  readonly rawKeycapEffectivePct: number;
  readonly effectiveUnboundKeycapPct: number;
  readonly effectiveBoundKeycapPct: number;
  readonly readabilityRisk: boolean;
}

export function computeReferenceEffectiveOpacities(
  input: ReferenceEffectiveOpacityInput,
): ReferenceEffectiveOpacityResult {
  const globalFactor = Math.min(1, Math.max(0.25, input.globalOpacity / 100));
  const rawHeader = Math.min(100, Math.max(0, input.headerOpacity));
  const rawContainer = Math.min(100, Math.max(0, input.containerOpacity));
  const rawKeycap = Math.min(100, Math.max(0, input.keycapOpacity));
  const unboundMin =
    input.unboundKeycapMinOpacity === undefined
      ? 15
      : Math.min(100, Math.max(0, Math.round(input.unboundKeycapMinOpacity)));
  const boundMin =
    input.boundKeycapMinOpacity === undefined
      ? REFERENCE_BOUND_KEYCAP_MIN_EFFECTIVE_OPACITY
      : Math.min(100, Math.max(0, Math.round(input.boundKeycapMinOpacity)));

  const baseHeaderPct = Math.round(rawHeader * globalFactor);
  const effectiveHeaderPct =
    input.hovered && rawHeader < 40
      ? Math.max(baseHeaderPct, 85)
      : baseHeaderPct;

  const baseContainerPct = Math.round(rawContainer * globalFactor);
  const effectiveContainerPct =
    input.hovered && rawContainer < 20
      ? Math.max(baseContainerPct, 22)
      : baseContainerPct;

  const rawKeycapEffectivePct = Math.round(rawKeycap * globalFactor);
  const effectiveUnboundKeycapPct = Math.max(unboundMin, rawKeycapEffectivePct);
  const effectiveBoundKeycapPct = Math.max(boundMin, rawKeycapEffectivePct);
  const readabilityRisk =
    rawKeycapEffectivePct < REFERENCE_READABILITY_WARNING_THRESHOLD;

  return {
    effectiveHeaderPct,
    effectiveContainerPct,
    rawKeycapEffectivePct,
    effectiveUnboundKeycapPct,
    effectiveBoundKeycapPct,
    readabilityRisk,
  };
}

export interface ScaledMinFontResult {
  readonly scaledActionPx: number;
  readonly scaledLabelPx: number;
  readonly minPx: number;
  readonly belowNinePx: boolean;
}

export function computeScaledMinFontSizePx(input: {
  readonly baseActionFontPx: number;
  readonly baseLabelFontPx: number;
  readonly scalePercent: number;
}): ScaledMinFontResult {
  const safeScale = clampReferenceWindowScale(input.scalePercent);
  const factor = safeScale / 100;
  const scaledActionPx = Number((Math.max(1, input.baseActionFontPx) * factor).toFixed(1));
  const scaledLabelPx = Number((Math.max(1, input.baseLabelFontPx) * factor).toFixed(1));
  const minPx = Math.min(scaledActionPx, scaledLabelPx);
  return {
    scaledActionPx,
    scaledLabelPx,
    minPx,
    belowNinePx: minPx < REFERENCE_MIN_READABLE_FONT_PX,
  };
}

export const REFERENCE_PILL_WIDTH = 140;
export const REFERENCE_PILL_MIN_WIDTH = 92;
export const REFERENCE_PILL_MAX_WIDTH = 180;
export const REFERENCE_PILL_HEIGHT = 28;
/** 胶囊外圈透明留白，防止淡阴影被透明窗口边缘裁切 */
export const REFERENCE_PILL_SHADOW_PAD_X = 6;
export const REFERENCE_PILL_SHADOW_PAD_Y = 6;

/** 贴边细条可视尺寸与内侧透明留白（含悬停展开至 14px 与淡阴影空间） */
export const REFERENCE_EDGE_STRIP_WIDTH = 8;
export const REFERENCE_EDGE_STRIP_HOVER_WIDTH = 14;
export const REFERENCE_EDGE_STRIP_HEIGHT = 48;
export const REFERENCE_EDGE_STRIP_PAD_X = 6;
export const REFERENCE_EDGE_STRIP_PAD_Y = 6;

/** 露出半截胶囊贴边样式可视尺寸（宽约 20px 带图标，悬停展开至 28px，与胶囊同材质） */
export const REFERENCE_EDGE_HALF_PILL_WIDTH = 20;
export const REFERENCE_EDGE_HALF_PILL_HOVER_WIDTH = 28;
export const REFERENCE_EDGE_HALF_PILL_HEIGHT = 32;
export const REFERENCE_EDGE_HALF_PILL_PAD_X = 6;
export const REFERENCE_EDGE_HALF_PILL_PAD_Y = 6;

export type ReferenceEdgeDockSide = "left" | "right";
export type ReferenceEdgeDockStyle = "strip" | "half-pill";

export interface ReferenceEdgeDockSizeResult {
  readonly visibleWidth: number;
  readonly hoverWidth: number;
  readonly visibleHeight: number;
  readonly windowWidth: number;
  readonly windowHeight: number;
}

/**
 * 计算贴边收起态（细条 / 露出半截胶囊）的可视尺寸与宿主窗口逻辑尺寸：
 * - 窗口宽度预留悬停展开宽度 + 单侧 6px 透明阴影留白，确保悬停展开与外阴影均不被裁切；
 * - 窗口高度仅包裹可视高度 + 上下 6px 透明留白，避免在屏幕右侧遮挡应用滚动条。
 */
export function computeReferenceEdgeDockSize(
  style: ReferenceEdgeDockStyle = "half-pill",
): ReferenceEdgeDockSizeResult {
  if (style === "strip") {
    return {
      visibleWidth: REFERENCE_EDGE_STRIP_WIDTH,
      hoverWidth: REFERENCE_EDGE_STRIP_HOVER_WIDTH,
      visibleHeight: REFERENCE_EDGE_STRIP_HEIGHT,
      windowWidth: REFERENCE_EDGE_STRIP_HOVER_WIDTH + REFERENCE_EDGE_STRIP_PAD_X,
      windowHeight: REFERENCE_EDGE_STRIP_HEIGHT + REFERENCE_EDGE_STRIP_PAD_Y * 2,
    };
  }
  return {
    visibleWidth: REFERENCE_EDGE_HALF_PILL_WIDTH,
    hoverWidth: REFERENCE_EDGE_HALF_PILL_HOVER_WIDTH,
    visibleHeight: REFERENCE_EDGE_HALF_PILL_HEIGHT,
    windowWidth:
      REFERENCE_EDGE_HALF_PILL_HOVER_WIDTH + REFERENCE_EDGE_HALF_PILL_PAD_X,
    windowHeight:
      REFERENCE_EDGE_HALF_PILL_HEIGHT + REFERENCE_EDGE_HALF_PILL_PAD_Y * 2,
  };
}

export interface ReferencePillSizeInput {
  readonly appName?: string;
  readonly activeMods?: readonly string[];
  readonly measuredContentWidthPx?: number;
}

export interface ReferencePillSizeResult {
  readonly pillWidth: number;
  readonly pillHeight: number;
  readonly windowWidth: number;
  readonly windowHeight: number;
}

function estimatePillTextWidthPx(text: string): number {
  let width = 0;
  for (const ch of text) {
    const code = ch.codePointAt(0) ?? 0;
    // CJK / 全角字符按 12px 估算，ASCII/半角按 7px 估算（对应 12px 字号）
    width += code > 0x2e7f ? 12 : 7;
  }
  return width;
}

/**
 * 计算闲置折叠胶囊本体与透明宿主窗口的逻辑像素尺寸：
 * - 胶囊本体固定高度 28px，圆角 14px（高度一半）；
 * - 宽度由软件名与按住修饰键标签决定，钳位在 92–180px，超出省略并在气泡显示全名；
 * - 窗口四周额外保留 6px 完全透明留白，确保淡阴影不被窗口边缘裁切。
 */
export function computeReferencePillSize(
  input: ReferencePillSizeInput = {},
): ReferencePillSizeResult {
  const pillHeight = REFERENCE_PILL_HEIGHT;
  let rawWidth: number;

  if (
    typeof input.measuredContentWidthPx === "number" &&
    Number.isFinite(input.measuredContentWidthPx) &&
    input.measuredContentWidthPx > 0
  ) {
    rawWidth = Math.ceil(input.measuredContentWidthPx);
  } else {
    const name = (input.appName ?? "").trim();
    const modsCount = input.activeMods?.length ?? 0;
    // 左右内边距(18) + 图标(16) + 间距(6) + 文字 + 间距(6) + 状态点(10) = 56px 固定开销
    const textWidth = name ? estimatePillTextWidthPx(name) : 56;
    const modsWidth = modsCount > 0 ? modsCount * 32 + 4 : 0;
    rawWidth = Math.ceil(56 + textWidth + modsWidth);
  }

  const pillWidth = Math.min(
    REFERENCE_PILL_MAX_WIDTH,
    Math.max(REFERENCE_PILL_MIN_WIDTH, rawWidth),
  );

  return {
    pillWidth,
    pillHeight,
    windowWidth: pillWidth + REFERENCE_PILL_SHADOW_PAD_X * 2,
    windowHeight: pillHeight + REFERENCE_PILL_SHADOW_PAD_Y * 2,
  };
}

/**
 * 将逻辑像素尺寸按显示器 DPI 缩放因子（如 1.0 / 1.25 / 1.5 / 1.75 / 2.0）换算为物理像素尺寸。
 * 使用向上取整（ceil），避免 125% / 175% 等非整数缩放因向下舍入少 1px 触发右侧或底侧裁切。
 */
export function computeReferencePhysicalSize(
  logicalWidth: number,
  logicalHeight: number,
  scaleFactor: number,
): { readonly width: number; readonly height: number } {
  const safeScale =
    Number.isFinite(scaleFactor) && scaleFactor > 0
      ? Math.max(0.5, scaleFactor)
      : 1;
  return {
    width: Math.max(6, Math.ceil(Math.max(6, logicalWidth) * safeScale)),
    height: Math.max(24, Math.ceil(Math.max(24, logicalHeight) * safeScale)),
  };
}

/**
 * 计算查阅窗口实际 CSS 视口与目标逻辑尺寸之间的缺口（应对 Windows 11 26H2 /
 * 非整数 DPI / WebView2 视口偏窄导致的右侧或底侧裁切），单次补偿钳位在 0..=160px。
 */
export function computeReferenceViewportDeficit(input: {
  readonly targetWidth: number;
  readonly targetHeight: number;
  readonly actualInnerWidth: number;
  readonly actualInnerHeight: number;
  readonly maxCompensationPx?: number;
}): { readonly deficitWidth: number; readonly deficitHeight: number } {
  const cap = Math.max(0, Math.round(input.maxCompensationPx ?? 160));
  const rawW =
    Number.isFinite(input.actualInnerWidth) &&
    input.actualInnerWidth > 0 &&
    input.actualInnerWidth < input.targetWidth
      ? Math.ceil(input.targetWidth - input.actualInnerWidth)
      : 0;
  const rawH =
    Number.isFinite(input.actualInnerHeight) &&
    input.actualInnerHeight > 0 &&
    input.actualInnerHeight < input.targetHeight
      ? Math.ceil(input.targetHeight - input.actualInnerHeight)
      : 0;
  return {
    deficitWidth: Math.min(cap, rawW),
    deficitHeight: Math.min(cap, rawH),
  };
}

export const REFERENCE_HEADER_HEIGHT = 28;
export const REFERENCE_SHELL_PAD_X = 16; // 6px*2 padding + 2px*2 border
export const REFERENCE_SHELL_PAD_Y = 16; // 4px top + 6px bottom + 2px gap + 2px*2 border
export const REFERENCE_CLICKTHROUGH_BANNER_HEIGHT = 24;
export const REFERENCE_PRIVACY_BANNER_HEIGHT = 42;

export interface ReferenceWindowSizeInput {
  readonly keyboardWidthPx: number;
  readonly keyboardHeightPx: number;
  readonly scalePercent: number;
  readonly collapsed?: boolean;
  readonly edgeDocked?: ReferenceEdgeDockSide | null;
  readonly edgeDockStyle?: ReferenceEdgeDockStyle;
  readonly pillAppName?: string;
  readonly pillActiveMods?: readonly string[];
  readonly hasClickThroughBanner?: boolean;
  readonly hasPrivacyBanner?: boolean;
}

export interface ReferenceWindowSizeResult {
  readonly width: number;
  readonly height: number;
  readonly pillWidth?: number;
  readonly pillHeight?: number;
  readonly scaledKeyboardWidth: number;
  readonly scaledKeyboardHeight: number;
  readonly scaleFactor: number;
}

/**
 * 将查阅窗口缩放百分比钳位到 70%–100%（步长 5%）。
 */
export function clampReferenceWindowScale(raw: number): number {
  if (!Number.isFinite(raw)) return REFERENCE_SCALE_DEFAULT;
  const clamped = Math.min(
    REFERENCE_SCALE_MAX,
    Math.max(REFERENCE_SCALE_MIN, raw),
  );
  return Math.round(clamped / REFERENCE_SCALE_STEP) * REFERENCE_SCALE_STEP;
}

/**
 * 计算查阅窗口的紧凑自适应逻辑像素尺寸（不修改键帽相对尺寸与间距）：
 * - 折叠胶囊态固定为 144×30；
 * - 展开态仅包含等比缩放后的键盘内容 + 极简 28px 单行头部 + 最小外框与内边距；
 * - 换层时传入同一配列的固定宽高，保证窗口尺寸不变且无滚动条。
 */
export function computeReferenceWindowSize(
  input: ReferenceWindowSizeInput,
): ReferenceWindowSizeResult {
  const safeScale = clampReferenceWindowScale(input.scalePercent);
  const scaleFactor = safeScale / 100;
  const scaledKeyboardWidth = Math.ceil(Math.max(1, input.keyboardWidthPx) * scaleFactor);
  const scaledKeyboardHeight = Math.ceil(Math.max(1, input.keyboardHeightPx) * scaleFactor);

  if (input.edgeDocked) {
    const dockSize = computeReferenceEdgeDockSize(
      input.edgeDockStyle ?? "half-pill",
    );
    return {
      width: dockSize.windowWidth,
      height: dockSize.windowHeight,
      scaledKeyboardWidth,
      scaledKeyboardHeight,
      scaleFactor,
    };
  }

  if (input.collapsed) {
    const pill = computeReferencePillSize({
      appName: input.pillAppName,
      activeMods: input.pillActiveMods,
    });
    return {
      width: pill.windowWidth,
      height: pill.windowHeight,
      pillWidth: pill.pillWidth,
      pillHeight: pill.pillHeight,
      scaledKeyboardWidth,
      scaledKeyboardHeight,
      scaleFactor,
    };
  }

  const extraBannerH =
    (input.hasClickThroughBanner ? REFERENCE_CLICKTHROUGH_BANNER_HEIGHT : 0) +
    (input.hasPrivacyBanner ? REFERENCE_PRIVACY_BANNER_HEIGHT : 0);

  const width = Math.max(300, scaledKeyboardWidth + REFERENCE_SHELL_PAD_X);
  const height = Math.max(
    110,
    scaledKeyboardHeight +
      REFERENCE_HEADER_HEIGHT +
      REFERENCE_SHELL_PAD_Y +
      extraBannerH,
  );

  return {
    width,
    height,
    scaledKeyboardWidth,
    scaledKeyboardHeight,
    scaleFactor,
  };
}
