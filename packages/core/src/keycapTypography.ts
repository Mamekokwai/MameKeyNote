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
    } else if (ch === " " || ch === "i" || ch === "l" || ch === "I" || ch === "." || ch === "," || ch === "/" || ch === "-" || ch === "!" || ch === ":") {
      units += 0.40;
    } else if (ch === "M" || ch === "W") {
      units += 0.90;
    } else if (ch === "m" || ch === "w") {
      units += 0.84;
    } else if (cp >= 0x41 && cp <= 0x5a) {
      units += 0.70;
    } else if (cp >= 0x30 && cp <= 0x39) {
      units += 0.62;
    } else {
      units += 0.58;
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

export type KeycapTextWidthMeasurer = (text: string, fontSizePx: number, fontFamily: string) => number;

export interface FitKeycapActionParams {
  readonly initialLines: readonly string[];
  readonly initialTwoLine: boolean;
  readonly maxWidthPx: number;
  readonly baseFontSizePx: number;
  readonly minFontSizePx?: number;
  readonly fontFamily: string;
  readonly measureTextWidth?: KeycapTextWidthMeasurer;
  readonly ellipsis?: string;
}

export interface FitKeycapActionResult {
  readonly lines: readonly string[];
  readonly twoLine: boolean;
  readonly fontSizePx: number;
  readonly truncated: boolean;
}

function truncateLineByWidth(
  text: string,
  maxWidthPx: number,
  fontSizePx: number,
  calc: (s: string, size: number) => number,
  ellipsis: string,
): { readonly text: string; readonly truncated: boolean } {
  if (!text || maxWidthPx <= 0) return { text: "", truncated: text.length > 0 };
  if (calc(text, fontSizePx) <= maxWidthPx) return { text, truncated: false };
  if (calc(ellipsis, fontSizePx) >= maxWidthPx) return { text: ellipsis, truncated: true };
  const chars = Array.from(text);
  let low = 0;
  let high = chars.length;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    if (calc(chars.slice(0, mid).join("") + ellipsis, fontSizePx) <= maxWidthPx) low = mid;
    else high = mid - 1;
  }
  return { text: low > 0 ? chars.slice(0, low).join("") + ellipsis : ellipsis, truncated: true };
}

export function fitKeycapActionText(params: FitKeycapActionParams): FitKeycapActionResult {
  const {
    initialLines,
    initialTwoLine,
    maxWidthPx,
    baseFontSizePx,
    minFontSizePx = 8,
    fontFamily,
    measureTextWidth,
    ellipsis = ".",
  } = params;
  const nonEmpty = initialLines.map((l) => l.trim()).filter((l) => l.length > 0);
  if (nonEmpty.length === 0) {
    return { lines: [], twoLine: false, fontSizePx: baseFontSizePx, truncated: false };
  }
  const minSize = Math.min(baseFontSizePx, Math.max(6, minFontSizePx));
  // 6% 安全余量：覆盖 semibold(600) 粗体增量、子像素字距与不同平台字体渲染差异
  const KEYCAP_WIDTH_SAFETY_MARGIN = 1.06;
  const calc = (t: string, size: number) =>
    (measureTextWidth ? measureTextWidth(t, size, fontFamily) : estimateTextVisualWidthUnits(t) * size) *
    KEYCAP_WIDTH_SAFETY_MARGIN;

  let lines: string[] = nonEmpty.slice(0, 2);
  if (lines.length === 1 && !initialTwoLine && maxWidthPx > 0 && calc(lines[0]!, baseFontSizePx) > maxWidthPx) {
    const words = lines[0]!.split(/\s+/).filter((w) => w.length > 0);
    if (words.length >= 2) {
      let bestSplit: [string, string] = [words[0]!, words.slice(1).join(" ")];
      let bestMaxW = Number.POSITIVE_INFINITY;
      for (let i = 1; i < words.length; i += 1) {
        const l1 = words.slice(0, i).join(" ");
        const l2 = words.slice(i).join(" ");
        const maxW = Math.max(calc(l1, baseFontSizePx), calc(l2, baseFontSizePx));
        if (maxW < bestMaxW) {
          bestMaxW = maxW;
          bestSplit = [l1, l2];
        }
      }
      lines = bestSplit;
    }
  }

  let fontSizePx = baseFontSizePx;
  if (maxWidthPx > 0) {
    while (fontSizePx > minSize && lines.some((line) => calc(line, fontSizePx) > maxWidthPx)) {
      fontSizePx = Math.max(minSize, floorHalfPx(fontSizePx - 0.5));
    }
  }

  let truncated = false;
  const fittedLines = lines.map((line) => {
    const res = truncateLineByWidth(line, maxWidthPx, fontSizePx, calc, ellipsis);
    if (res.truncated) truncated = true;
    return res.text;
  });

  return {
    lines: fittedLines,
    twoLine: initialTwoLine || fittedLines.length >= 2,
    fontSizePx,
    truncated,
  };
}

/** 键帽外边框左右总宽（1px × 2，与 theme.css .qp-keycap / embed.css border 对齐） */
export const KEYCAP_BORDER_X_PX = 2;
/** 键帽网格内容区左右内边距（4px × 2，与 .qp-keycap-grid-inner inset: 3px 4px 对齐） */
export const KEYCAP_GRID_INSET_X_PX = 8;

/**
 * 依据键宽（u）、单键基准像素（unitPx）与键距（keyGapPx），推算键帽网格内可用文字宽度。
 */
export function computeKeycapInnerWidthPx(
  keyWidthUnits: number,
  unitPx: number,
  keyGapPx: number,
): number {
  return Math.max(
    12,
    keyWidthUnits * unitPx -
      keyGapPx * 2 -
      KEYCAP_BORDER_X_PX -
      KEYCAP_GRID_INSET_X_PX,
  );
}
