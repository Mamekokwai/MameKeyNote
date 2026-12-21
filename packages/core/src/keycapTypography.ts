export interface KeyboardTypographyPolicy {
  readonly baseKeyFontSize: number;
  readonly baseActionFontSize: number;
  readonly baseListFontSize: number;
  readonly adaptive: boolean;
  readonly minKeyFontSize: number;
  readonly minActionFontSize: number;
}

export interface KeycapTypographyResult {
  readonly keyFontSize: number;
  readonly actionFontSize: number;
  readonly lineHeight: number;
}

export interface ComputeKeycapTypographyParams {
  readonly keyWidthPx: number;
  readonly keyHeightPx: number;
  readonly label: string;
  readonly actionLines: readonly string[];
  readonly policy: KeyboardTypographyPolicy;
  readonly padX?: number;
  readonly padY?: number;
}

export const DEFAULT_MIN_KEY_FONT_SIZE = 7;
export const DEFAULT_MIN_ACTION_FONT_SIZE = 7;

export function createKeyboardTypographyPolicy(options: {
  readonly baseKeyFontSize?: number;
  readonly baseActionFontSize?: number;
  readonly baseListFontSize?: number;
  readonly adaptive?: boolean;
  readonly minKeyFontSize?: number;
  readonly minActionFontSize?: number;
}): KeyboardTypographyPolicy {
  const baseKeyFontSize = clampNumber(options.baseKeyFontSize ?? 14, 8, 16);
  const baseActionFontSize = clampNumber(options.baseActionFontSize ?? 10, 8, 15);
  const baseListFontSize = clampNumber(options.baseListFontSize ?? 12, 10, 22);
  return {
    baseKeyFontSize,
    baseActionFontSize,
    baseListFontSize,
    adaptive: options.adaptive ?? true,
    minKeyFontSize: clampNumber(
      options.minKeyFontSize ?? DEFAULT_MIN_KEY_FONT_SIZE,
      6,
      baseKeyFontSize,
    ),
    minActionFontSize: clampNumber(
      options.minActionFontSize ?? DEFAULT_MIN_ACTION_FONT_SIZE,
      6,
      baseActionFontSize,
    ),
  };
}

function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

function floorHalfPx(value: number): number {
  return Math.floor(value * 2) / 2;
}

/**
 * 估算文本在等比 em 下的视觉宽度单位（无 DOM 依赖，中英混排准确）：
 * - CJK / 全角标点：1.02 em
 * - 大写拉丁 / 数字 / 宽符号：0.65 em
 * - 小写拉丁 / 窄标点 / 空格：0.52 em
 */
export function estimateTextVisualWidthUnits(text: string): number {
  let units = 0;
  for (const ch of text) {
    const cp = ch.codePointAt(0) ?? 0;
    if (
      (cp >= 0x2e80 && cp <= 0x9fff) ||
      (cp >= 0xf900 && cp <= 0xfaff) ||
      (cp >= 0xff00 && cp <= 0xffef) ||
      (cp >= 0x3000 && cp <= 0x303f)
    ) {
      units += 1.02;
    } else if (ch === " " || ch === "i" || ch === "l" || ch === "I" || ch === "." || ch === "," || ch === "/" || ch === "-") {
      units += 0.42;
    } else if (cp >= 0x41 && cp <= 0x5a) {
      units += 0.68;
    } else if (cp >= 0x30 && cp <= 0x39) {
      units += 0.62;
    } else {
      units += 0.56;
    }
  }
  return units;
}

/**
 * 按单个键帽的实际可用像素宽高、键帽文字与操作行数独立计算显示字号：
 * - 宽键（如 Ctrl / Space / Enter）尽量保留用户设置的原始基准字号；
 * - 窄键（如 1u 键帽在商店侧栏缩窄时）仅缩小自身字号，绝不拖累整张键盘；
 * - 严格按垂直预算分配「键名高度 + 安全间距 + 操作名行高」，杜绝文字重叠遮挡键名。
 */
export function computeKeycapTypography({
  keyWidthPx,
  keyHeightPx,
  label,
  actionLines,
  policy,
  padX = 4,
  padY = 3,
}: ComputeKeycapTypographyParams): KeycapTypographyResult {
  const nonEmptyLines = actionLines.filter((line) => line.trim().length > 0);
  const lineCount = nonEmptyLines.length;
  const lineHeight = lineCount >= 2 ? 1.12 : 1.16;

  if (!policy.adaptive || keyWidthPx <= 0 || keyHeightPx <= 0) {
    return {
      keyFontSize: policy.baseKeyFontSize,
      actionFontSize: policy.baseActionFontSize,
      lineHeight,
    };
  }

  const innerW = Math.max(12, keyWidthPx - padX * 2);
  const innerH = Math.max(16, keyHeightPx - padY * 2);

  // 1. 键名（左上角）字号：同时受横向宽度与纵向高度预算约束
  const labelUnits = Math.max(0.8, estimateTextVisualWidthUnits(label.trim() || "A"));
  const maxLabelByWidth = innerW / (labelUnits * 1.06);
  // 有操作名时，键名最多占内部高度的 30%（两行）或 38%（单行），确保为下方操作名留足空间
  const labelHeightRatio = lineCount >= 2 ? 0.3 : lineCount === 1 ? 0.38 : 0.62;
  const maxLabelByHeight = (innerH * labelHeightRatio) / 1.12;
  const rawKeyFont = Math.min(
    policy.baseKeyFontSize,
    maxLabelByWidth,
    maxLabelByHeight,
  );
  const keyFontSize = clampNumber(
    floorHalfPx(rawKeyFont),
    policy.minKeyFontSize,
    policy.baseKeyFontSize,
  );

  // 2. 操作名（中下部）字号：在剩余垂直空间与单键宽度内独立适配
  if (lineCount === 0) {
    return {
      keyFontSize,
      actionFontSize: policy.baseActionFontSize,
      lineHeight,
    };
  }

  const labelOccupiedH = keyFontSize * 1.12;
  const verticalGap = lineCount >= 2 ? 2 : 2.5;
  const availActionH = Math.max(10, innerH - labelOccupiedH - verticalGap);
  const maxActionByHeight = availActionH / (lineCount * lineHeight);

  let maxLineUnits = 0.8;
  for (const line of nonEmptyLines) {
    maxLineUnits = Math.max(maxLineUnits, estimateTextVisualWidthUnits(line));
  }
  const maxActionByWidth = innerW / (maxLineUnits * 1.05);

  const rawActionFont = Math.min(
    policy.baseActionFontSize,
    maxActionByWidth,
    maxActionByHeight,
  );
  const actionFontSize = clampNumber(
    floorHalfPx(rawActionFont),
    policy.minActionFontSize,
    policy.baseActionFontSize,
  );

  return {
    keyFontSize,
    actionFontSize,
    lineHeight,
  };
}
