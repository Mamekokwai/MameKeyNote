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

export const REFERENCE_PILL_WIDTH = 144;
export const REFERENCE_PILL_HEIGHT = 30;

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
  readonly hasClickThroughBanner?: boolean;
  readonly hasPrivacyBanner?: boolean;
}

export interface ReferenceWindowSizeResult {
  readonly width: number;
  readonly height: number;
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

  if (input.collapsed) {
    return {
      width: REFERENCE_PILL_WIDTH,
      height: REFERENCE_PILL_HEIGHT,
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
