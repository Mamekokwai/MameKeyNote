import {
  getThemePreset,
  type ColorScheme,
  type ThemeVariant,
} from "./presets.js";
import {
  FONT_FAMILIES,
  FONT_WEIGHTS,
  TYPOGRAPHY_ROLES,
  type TypographyRole,
} from "./typography.js";

export type RGB = readonly [number, number, number];

const WHITE: RGB = [255, 255, 255];
const BLACK: RGB = [0, 0, 0];

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

export function parseHex(hex: string): RGB {
  const clean = hex.trim().replace(/^#/, "");
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) {
    throw new Error(`Invalid 6-digit hex color: "${hex}"`);
  }
  return [
    Number.parseInt(clean.slice(0, 2), 16),
    Number.parseInt(clean.slice(2, 4), 16),
    Number.parseInt(clean.slice(4, 6), 16),
  ];
}

export function formatHex(rgb: RGB): string {
  return `#${rgb
    .map((c) => Math.min(255, Math.max(0, Math.round(c))).toString(16).padStart(2, "0"))
    .join("")}`;
}

export function mixRgb(from: RGB, to: RGB, amount: number): RGB {
  const t = clamp01(amount);
  return [
    Math.round(from[0] + (to[0] - from[0]) * t),
    Math.round(from[1] + (to[1] - from[1]) * t),
    Math.round(from[2] + (to[2] - from[2]) * t),
  ];
}

export function relativeLuminance(rgb: RGB): number {
  const linear = rgb.map((channel) => {
    const s = channel / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return (
    0.2126 * (linear[0] ?? 0) +
    0.7152 * (linear[1] ?? 0) +
    0.0722 * (linear[2] ?? 0)
  );
}

export function contrastRatio(a: RGB | string, b: RGB | string): number {
  const lumA = relativeLuminance(typeof a === "string" ? parseHex(a) : a);
  const lumB = relativeLuminance(typeof b === "string" ? parseHex(b) : b);
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * 基于 WCAG AA (>= 4.5:1) 自动派生主按钮背景色，确保白色前景字高可读。
 */
export function derivePrimaryButtonBg(accentHex: string): string {
  const rgb = parseHex(accentHex);
  if (contrastRatio(rgb, WHITE) >= 4.5) return formatHex(rgb);

  let low = 0;
  let high = 1;
  for (let step = 0; step < 24; step += 1) {
    const mid = (low + high) / 2;
    if (contrastRatio(mixRgb(rgb, BLACK, mid), WHITE) >= 4.5001) {
      high = mid;
    } else {
      low = mid;
    }
  }
  return formatHex(mixRgb(rgb, BLACK, high));
}

function shapeContrast(value: number, dark: boolean): number {
  const baseline = dark ? 60 : 45;
  const shaped = value / 100 + ((value - baseline) / 60) * 0.7;
  return value <= baseline
    ? shaped
    : baseline / 100 + (shaped - baseline / 100) * 2;
}

export interface SemanticColorTokens {
  readonly "--qp-bg-app": string;
  readonly "--qp-bg-canvas": string;
  readonly "--qp-bg-panel": string;
  readonly "--qp-bg-subpanel": string;
  readonly "--qp-bg-elevated": string;
  readonly "--qp-bg-control": string;
  readonly "--qp-bg-control-hover": string;
  readonly "--qp-stage-bg": string;
  readonly "--qp-border-subtle": string;
  readonly "--qp-border-default": string;
  readonly "--qp-border-strong": string;
  readonly "--qp-text-primary": string;
  readonly "--qp-text-secondary": string;
  readonly "--qp-text-tertiary": string;
  readonly "--qp-text-disabled": string;
  readonly "--qp-text-on-accent": string;
  readonly "--qp-accent-default": string;
  readonly "--qp-accent-muted": string;
  readonly "--qp-button-primary-bg": string;
  readonly "--qp-status-ready": string;
  readonly "--qp-status-ready-bg": string;
  readonly "--qp-status-busy": string;
  readonly "--qp-status-busy-bg": string;
  readonly "--qp-status-warning": string;
  readonly "--qp-status-warning-bg": string;
  readonly "--qp-status-danger": string;
  readonly "--qp-status-danger-bg": string;
  readonly "--qp-badge-subtle": string;
  readonly "--qp-shadow-overlay": string;
  readonly "--qp-cat-0-bg": string;
  readonly "--qp-cat-0-fg": string;
  readonly "--qp-cat-1-bg": string;
  readonly "--qp-cat-1-fg": string;
  readonly "--qp-cat-2-bg": string;
  readonly "--qp-cat-2-fg": string;
  readonly "--qp-cat-3-bg": string;
  readonly "--qp-cat-3-fg": string;
  readonly "--qp-cat-4-bg": string;
  readonly "--qp-cat-4-fg": string;
  readonly "--qp-cat-5-bg": string;
  readonly "--qp-cat-5-fg": string;
  readonly "--qp-cat-6-bg": string;
  readonly "--qp-cat-6-fg": string;
  readonly "--qp-cat-7-bg": string;
  readonly "--qp-cat-7-fg": string;
  readonly "--qp-cat-8-bg": string;
  readonly "--qp-cat-8-fg": string;
  readonly "--qp-cat-9-bg": string;
  readonly "--qp-cat-9-fg": string;
  readonly "--qp-cat-10-bg": string;
  readonly "--qp-cat-10-fg": string;
  readonly "--qp-cat-11-bg": string;
  readonly "--qp-cat-11-fg": string;
}

const LIGHT_CATEGORY_PALETTE: readonly (readonly [string, string])[] = [
  ["#dbe8fb", "#1d4f91"], // C0 蓝（文件等）
  ["#ffedd5", "#9a3412"], // C1 橙（编辑等）
  ["#ede9fe", "#5b21b6"], // C2 紫（视图等）
  ["#dcfce7", "#15803d"], // C3 绿（工具/建模等）
  ["#ffe4e6", "#be123c"], // C4 玫红（调试/播放等）
  ["#ccfbf1", "#0f766e"], // C5 青绿（导航/标记等）
  ["#fef9c3", "#a16207"], // C6 琥珀黄（时间轴/选择等）
  ["#e2e8f0", "#334155"], // C7 石板灰（动画/终端等）
  ["#e0f2fe", "#0369a1"], // C8 天蓝
  ["#edf2e1", "#4d5d2b"], // C9 橄榄绿
  ["#fae8ff", "#86198f"], // C10 品红（效果等）
  ["#fee2e2", "#b91c1c"], // C11 正红
];

const DARK_CATEGORY_PALETTE: readonly (readonly [string, string])[] = [
  ["#162840", "#7aa7e8"],
  ["#331d0c", "#f59e0b"],
  ["#24153d", "#a78bfa"],
  ["#112e1d", "#4ade80"],
  ["#38121e", "#fb7185"],
  ["#0e2e2c", "#2dd4bf"],
  ["#2e260c", "#facc15"],
  ["#1c2430", "#94a3b8"],
  ["#0e293b", "#38bdf8"],
  ["#212915", "#a3b86c"],
  ["#311235", "#e879f9"],
  ["#361313", "#f87171"],
];

export function deriveThemeTokens(
  variant: ThemeVariant,
  scheme: ColorScheme = "default",
): SemanticColorTokens {
  const preset = getThemePreset(variant, scheme);
  const dark = variant === "dark";
  const contrast = preset.contrast;
  const shaped = shapeContrast(contrast, dark);

  const surface = parseHex(preset.surface);
  const ink = parseHex(preset.ink);
  const accent = parseHex(preset.accent);
  const ready = parseHex(preset.semanticColors.ready);
  const busy = parseHex(preset.semanticColors.busy);
  const warning = parseHex(preset.semanticColors.warning);
  const danger = parseHex(preset.semanticColors.danger);

  const isDefaultLight = !dark && scheme === "default";
  const bgAppHex = isDefaultLight
    ? "#f3f4f6"
    : formatHex(
        mixRgb(
          surface,
          dark ? BLACK : ink,
          dark
            ? 0.16 + (contrast - 60) * 0.0015
            : 0.04 + (contrast - 45) * 0.0012,
        ),
      );
  const bgPanelRgb = isDefaultLight
    ? WHITE
    : mixRgb(
        surface,
        dark ? ink : WHITE,
        dark ? 0.03 + shaped * 0.03 : 0.18 + shaped * 0.008,
      );
  const bgSubpanelRgb = mixRgb(
    bgPanelRgb,
    dark ? BLACK : ink,
    dark ? 0.14 : 0.045,
  );
  const bgElevatedRgb = mixRgb(
    dark ? surface : parseHex(bgAppHex),
    bgPanelRgb,
    dark ? 0.35 : 0.45,
  );
  const bgControlRgb = isDefaultLight
    ? WHITE
    : mixRgb(bgPanelRgb, ink, dark ? 0.07 : 0.03);
  const bgControlHoverRgb = mixRgb(bgPanelRgb, ink, dark ? 0.13 : 0.055);
  const stageBgHex = isDefaultLight
    ? "#dfe3e9"
    : formatHex(mixRgb(surface, dark ? BLACK : ink, dark ? 0.27 : 0.095));
  // 默认边框取 subtle 与 strong 的中间值，保证 11 套配色切换时键帽边界始终清晰。
  const borderDefaultHex = formatHex(
    mixRgb(parseHex(preset.borderSubtle), parseHex(preset.borderStrong), 0.5),
  );

  const tintMix = dark ? 0.2 : 0.12;
  const catPalette = dark ? DARK_CATEGORY_PALETTE : LIGHT_CATEGORY_PALETTE;

  return {
    "--qp-bg-app": bgAppHex,
    "--qp-bg-canvas": preset.surface,
    "--qp-bg-panel": formatHex(bgPanelRgb),
    "--qp-bg-subpanel": formatHex(bgSubpanelRgb),
    "--qp-bg-elevated": formatHex(bgElevatedRgb),
    "--qp-bg-control": formatHex(bgControlRgb),
    "--qp-bg-control-hover": formatHex(bgControlHoverRgb),
    "--qp-stage-bg": stageBgHex,
    "--qp-border-subtle": preset.borderSubtle,
    "--qp-border-default": borderDefaultHex,
    "--qp-border-strong": preset.borderStrong,
    "--qp-text-primary": preset.ink,
    "--qp-text-secondary": formatHex(mixRgb(ink, surface, dark ? 0.22 : 0.24)),
    "--qp-text-tertiary": formatHex(mixRgb(ink, surface, 0.44)),
    "--qp-text-disabled": formatHex(mixRgb(ink, surface, dark ? 0.66 : 0.62)),
    "--qp-text-on-accent": "#ffffff",
    "--qp-accent-default": preset.accent,
    "--qp-accent-muted": formatHex(mixRgb(surface, accent, dark ? 0.22 : 0.12)),
    "--qp-button-primary-bg": derivePrimaryButtonBg(preset.accent),
    "--qp-status-ready": preset.semanticColors.ready,
    "--qp-status-ready-bg": formatHex(mixRgb(surface, ready, tintMix)),
    "--qp-status-busy": preset.semanticColors.busy,
    "--qp-status-busy-bg": formatHex(mixRgb(surface, busy, tintMix)),
    "--qp-status-warning": preset.semanticColors.warning,
    "--qp-status-warning-bg": formatHex(mixRgb(surface, warning, tintMix)),
    "--qp-status-danger": preset.semanticColors.danger,
    "--qp-status-danger-bg": formatHex(mixRgb(surface, danger, tintMix)),
    "--qp-badge-subtle": formatHex(mixRgb(surface, ink, dark ? 0.14 : 0.05)),
    "--qp-shadow-overlay": dark
      ? "0 10px 24px rgba(0, 0, 0, 0.30)"
      : "0 10px 24px rgba(17, 24, 39, 0.08)",
    "--qp-cat-0-bg": catPalette[0]![0],
    "--qp-cat-0-fg": catPalette[0]![1],
    "--qp-cat-1-bg": catPalette[1]![0],
    "--qp-cat-1-fg": catPalette[1]![1],
    "--qp-cat-2-bg": catPalette[2]![0],
    "--qp-cat-2-fg": catPalette[2]![1],
    "--qp-cat-3-bg": catPalette[3]![0],
    "--qp-cat-3-fg": catPalette[3]![1],
    "--qp-cat-4-bg": catPalette[4]![0],
    "--qp-cat-4-fg": catPalette[4]![1],
    "--qp-cat-5-bg": catPalette[5]![0],
    "--qp-cat-5-fg": catPalette[5]![1],
    "--qp-cat-6-bg": catPalette[6]![0],
    "--qp-cat-6-fg": catPalette[6]![1],
    "--qp-cat-7-bg": catPalette[7]![0],
    "--qp-cat-7-fg": catPalette[7]![1],
    "--qp-cat-8-bg": catPalette[8]![0],
    "--qp-cat-8-fg": catPalette[8]![1],
    "--qp-cat-9-bg": catPalette[9]![0],
    "--qp-cat-9-fg": catPalette[9]![1],
    "--qp-cat-10-bg": catPalette[10]![0],
    "--qp-cat-10-fg": catPalette[10]![1],
    "--qp-cat-11-bg": catPalette[11]![0],
    "--qp-cat-11-fg": catPalette[11]![1],
  };
}

export function getTypographyCssVariables(): Record<string, string> {
  const vars: Record<string, string> = {
    "--qp-font-sans": FONT_FAMILIES.sans,
    "--qp-font-mono": FONT_FAMILIES.mono,
    "--qp-font-weight-regular": String(FONT_WEIGHTS.regular),
    "--qp-font-weight-medium": String(FONT_WEIGHTS.medium),
    "--qp-font-weight-emphasis": String(FONT_WEIGHTS.emphasis),
  };
  for (const role of Object.keys(TYPOGRAPHY_ROLES) as TypographyRole[]) {
    const spec = TYPOGRAPHY_ROLES[role];
    vars[`--qp-font-size-${role}`] = spec.fontSizeRem;
    vars[`--qp-line-height-${role}`] = spec.lineHeightRem;
  }
  return vars;
}
