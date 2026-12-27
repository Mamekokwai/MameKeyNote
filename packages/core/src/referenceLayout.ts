export const REFERENCE_SCALE_MIN = 70;
export const REFERENCE_SCALE_MAX = 100;
export const REFERENCE_SCALE_STEP = 5;
export const REFERENCE_SCALE_DEFAULT = 100;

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
