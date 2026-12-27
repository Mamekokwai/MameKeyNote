import {
  resolveBindingDisplayAction,
  resolveBindingNote,
  resolveKeycapActionLines,
} from "./bindingText.js";
import {
  allocateCategorySlots,
  KEYCAP_SURFACE_MIX_WEIGHTS,
  mixSrgbHex,
  resolveBindingCategorySurface,
} from "./categoryPalette.js";
import type { ResolvedLocale } from "./i18n.js";
import { getBindingsForLayer } from "./keymap.js";
import {
  computeKeycapInnerWidthPx,
  estimateTextVisualWidthUnits,
  fitKeycapActionText,
} from "./keycapTypography.js";
import {
  resolveEffectiveGridBoxes,
  resolveKeyboardUnitPx,
  resolveWidthRuleForKey,
  type KeyboardScalePreset,
  type KeycapGridConfig,
} from "./keycapGrid.js";
import {
  clampSparseLayerThreshold,
  DEFAULT_SPARSE_LAYER_THRESHOLD,
  resolveLayerDisplayPlan,
} from "./layerDisplay.js";
import { collectSortedLayers } from "./layers.js";
import {
  organizeLayerBindings,
  type LayerListViewOptions,
} from "./layerListSort.js";
import {
  formatAccessPathLabel,
  formatLayerSwitchState,
  projectLayoutForLayer,
  resolveBindingInLayout,
} from "./layoutLayers.js";
import { findKeyDef, getLayoutOrDefault } from "./layouts/index.js";
import {
  formatMouseActionLabel,
  isMouseActionCode,
  renderMouseActionIconSvg,
} from "./mouseActions.js";
import {
  formatLayerLabel,
  formatLayerShortcut,
  formatModifierLabel,
  getContrastTextColor,
  isKeyHeldAsModifier,
  isValidHexColor,
  normalizeModifiers,
} from "./modifiers.js";
import type {
  Binding,
  KeyDef,
  KeyboardLayout,
  Keymap,
  Modifier,
} from "./types.js";

export type ExportSvgTheme = "light" | "dark";
export type KeycapVisualStyle = "flat" | "sculpted" | "outlined";
export type BoundKeyVisualStyle = "solid" | "tinted" | "accent-bar";
export type ListItemVisualStyle = "pill" | "card" | "minimal";

export const MIN_LIST_COLUMNS = 1;
export const MAX_LIST_COLUMNS = 6;
export const DEFAULT_LIST_COLUMNS = 2;

export const MIN_KEYCAP_RADIUS = 2;
export const MAX_KEYCAP_RADIUS = 12;
export const DEFAULT_KEYCAP_RADIUS = 6;

export const MIN_KEY_GAP = 1;
export const MAX_KEY_GAP = 5;
export const DEFAULT_KEY_GAP = 2;

export function clampListColumns(value: number | undefined): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return DEFAULT_LIST_COLUMNS;
  }
  return Math.max(MIN_LIST_COLUMNS, Math.min(MAX_LIST_COLUMNS, Math.round(value)));
}

export function clampKeycapRadius(value: number | undefined): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return DEFAULT_KEYCAP_RADIUS;
  }
  return Math.max(MIN_KEYCAP_RADIUS, Math.min(MAX_KEYCAP_RADIUS, Math.round(value)));
}

export function clampKeyGap(value: number | undefined): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return DEFAULT_KEY_GAP;
  }
  return Math.max(MIN_KEY_GAP, Math.min(MAX_KEY_GAP, Math.round(value)));
}

export type TextWidthMeasurer = (
  text: string,
  fontSizePx: number,
  fontFamily: string,
) => number;

export interface ExportSvgFontSpec {
  readonly family?: string;
  readonly sizePx?: number;
}

export interface ExportSvgFonts {
  readonly keyLabel?: ExportSvgFontSpec;
  readonly keyAction?: ExportSvgFontSpec;
  readonly list?: ExportSvgFontSpec;
}

export interface ExportSvgOptions {
  readonly keymap: Keymap;
  readonly layout?: KeyboardLayout;
  /** 要导出的层列表（仅包含当前展开且未被筛选掉的层，按顺序紧密拼接）；未传时自动取全部有绑定的层 */
  readonly layers?: readonly (readonly Modifier[])[];
  /** 紧凑模式：false 表示「完整键盘」；true 时按稀疏层/键区规则精简显示 */
  readonly compactMode?: boolean;
  /** 少量快捷键时紧凑显示开关（默认 true） */
  readonly sparseLayerCompact?: boolean;
  /** 稀疏层判定阈值（1–12，默认 6） */
  readonly sparseLayerThreshold?: number;
  /** 是否在每个键盘下方包含快捷键列表（跟随当前视图模式） */
  readonly includeList?: boolean;
  /** 紧凑列表：开启时按内容自适应宽度流式换行，关闭时按 listColumns 等宽列对齐 */
  readonly compactList?: boolean;
  /** 列对齐模式下的列表列数（范围 1–6，默认 2） */
  readonly listColumns?: number;
  /** 列表中是否附带备注 */
  readonly showNotes?: boolean;
  /** 四字描述模式：键帽仅展示前 4 字（4字上2下2，3字上2下1，1-2字底部对齐）；关闭则单行省略 */
  readonly fourCharMode?: boolean;
  /** 是否显示键帽副符号（默认 false，隐藏时允许同行键值自动横向延展） */
  readonly showSubLabels?: boolean;
  /** 导出文案语言（zh / en） */
  readonly locale?: ResolvedLocale;
  /** 可选：当前选中的配列层号（0 为基础层，>0 时重画该层键帽并在标题区附带轻量层标识） */
  readonly activeLayoutLayer?: number;
  /** 可选：非基础配列层视图下，是否在透明穿透键上重复显示基础层快捷键（默认 false） */
  readonly showTransparentBindings?: boolean;
  /** 可选：鼠标按键是否默认渲染矢量鼠标图标（默认 true；关闭则显示文字） */
  readonly showMouseIcons?: boolean;
  /** 背景与配色主题 */
  readonly theme?: ExportSvgTheme;
  /** 字体与字号配置（预留给阶段 4 同步生效） */
  readonly fonts?: ExportSvgFonts;
  /** 组合键层列表中是否省略前置修饰键（如 Ctrl+A 显示为 + A） */
  readonly omitModifierPrefix?: boolean;
  /** 键帽视觉造型（扁平 / 拟真机械键帽 / 极简线框） */
  readonly keycapStyle?: KeycapVisualStyle;
  /** 已绑定键填充样式（实心 / 浅底描边 / 侧边色条） */
  readonly boundKeyStyle?: BoundKeyVisualStyle;
  /** 键帽圆角（2–12 px，默认 6） */
  readonly keycapRadius?: number;
  /** 按键间距档位（1–5，默认 2） */
  readonly keyGap?: number;
  /** 快捷键列表卡片样式（胶囊 / 卡片 / 极简） */
  readonly listItemStyle?: ListItemVisualStyle;
  /** 列表项是否展示分类色圆点 */
  readonly showCategoryDot?: boolean;
  /** 是否按默认 12 档分类色板着色键帽与色点（默认 true，与桌面端工作台一致） */
  readonly showCategoryColors?: boolean;
  /** 外部注入的文字宽度测量函数（core 零 DOM 依赖） */
  readonly measureTextWidth?: TextWidthMeasurer;
  /** 键盘尺寸档位（small / medium / large），可选：影响 1u 像素基准 */
  readonly keyboardScale?: KeyboardScalePreset;
  /** 键帽 N×N 等分网格排版配置，可选 */
  readonly keycapGrid?: KeycapGridConfig;
  /** 导出列表的分组与排序设置（可选，默认跟随界面设置） */
  readonly listViewOptions?: LayerListViewOptions;
}

export interface ExportSvgResult {
  readonly svg: string;
  readonly width: number;
  readonly height: number;
  readonly layerCount: number;
}

interface SvgPalette {
  readonly bg: string;
  readonly border: string;
  readonly title: string;
  readonly subtitle: string;
  readonly sectionTitle: string;
  readonly keyBg: string;
  readonly keyBorder: string;
  readonly keyText: string;
  readonly boundBg: string;
  readonly boundBorder: string;
  readonly boundText: string;
  readonly boundLabel: string;
  readonly modBg: string;
  readonly modBorder: string;
  readonly modText: string;
  readonly listBg: string;
  readonly listBorder: string;
  readonly listKeyBg: string;
  readonly listKeyText: string;
  readonly listAction: string;
  readonly listNote: string;
}

const LIGHT_PALETTE: SvgPalette = {
  bg: "#ffffff",
  border: "#e2e5eb",
  title: "#111827",
  subtitle: "#64748b",
  sectionTitle: "#475569",
  keyBg: "#f8fafc",
  keyBorder: "#cbd5e1",
  keyText: "#334155",
  boundBg: "#2f5fa7",
  boundBorder: "#244b86",
  boundText: "#ffffff",
  boundLabel: "rgba(255,255,255,0.78)",
  modBg: "#e8effa",
  modBorder: "#2f5fa7",
  modText: "#1e4278",
  listBg: "#f8fafc",
  listBorder: "#e2e8f0",
  listKeyBg: "#e8effa",
  listKeyText: "#1e4278",
  listAction: "#0f172a",
  listNote: "#64748b",
};

const DARK_PALETTE: SvgPalette = {
  bg: "#1b1e24",
  border: "#2e3440",
  title: "#f1f5f9",
  subtitle: "#94a3b8",
  sectionTitle: "#cbd5e1",
  keyBg: "#252a33",
  keyBorder: "#3b4252",
  keyText: "#cbd5e1",
  boundBg: "#3b71c4",
  boundBorder: "#5b8fe0",
  boundText: "#ffffff",
  boundLabel: "rgba(255,255,255,0.8)",
  modBg: "#23324a",
  modBorder: "#5b8fe0",
  modText: "#bfdbfe",
  listBg: "#222730",
  listBorder: "#323946",
  listKeyBg: "#23324a",
  listKeyText: "#bfdbfe",
  listAction: "#f1f5f9",
  listNote: "#94a3b8",
};

const DEFAULT_SANS_FONT =
  '"IBM Plex Sans", "Segoe UI", "PingFang SC", "Microsoft YaHei", system-ui, -apple-system, sans-serif';
const DEFAULT_MONO_FONT =
  '"IBM Plex Mono", "JetBrains Mono", "SFMono-Regular", Consolas, monospace';

const COMPACT_KEY_LABELS: Record<string, string> = {
  PrintScreen: "PrtSc",
  ScrollLock: "ScrLk",
  Pause: "Pause",
  Insert: "Ins",
  Delete: "Del",
  Home: "Home",
  End: "End",
  PageUp: "PgUp",
  PageDown: "PgDn",
  ContextMenu: "Menu",
  Backspace: "Bksp",
  CapsLock: "Caps",
};

export function escapeXml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/**
 * 零 DOM 环境下兼容中文/全角字符的文本宽度估算函数。
 */
export function estimateTextWidth(text: string, fontSizePx: number): number {
  return estimateTextVisualWidthUnits(text) * fontSizePx;
}

export function truncateTextToWidth(
  text: string,
  maxWidthPx: number,
  fontSizePx: number,
  fontFamily: string,
  measure?: TextWidthMeasurer,
  ellipsis = ".",
): string {
  if (!text || maxWidthPx <= 0) return "";
  const calc = (s: string) =>
    measure ? measure(s, fontSizePx, fontFamily) : estimateTextWidth(s, fontSizePx);

  if (calc(text) <= maxWidthPx) {
    return text;
  }

  const ellipsisW = calc(ellipsis);
  if (ellipsisW >= maxWidthPx) {
    return ellipsis;
  }

  const chars = Array.from(text);
  let low = 0;
  let high = chars.length;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    const candidate = chars.slice(0, mid).join("") + ellipsis;
    if (calc(candidate) <= maxWidthPx) {
      low = mid;
    } else {
      high = mid - 1;
    }
  }
  return low > 0 ? chars.slice(0, low).join("") + ellipsis : ellipsis;
}

function getKeyDisplayLabel(key: KeyDef): string {
  return COMPACT_KEY_LABELS[key.code] ?? key.label;
}

function formatFontFamily(custom: string | undefined, fallback: string): string {
  const trimmed = custom?.trim();
  if (!trimmed) return fallback;
  return `${trimmed}, ${fallback}`;
}

/**
 * 纯函数 SVG 出图引擎：直接依据 Keymap 与配列生成独立矢量 SVG，不依赖 DOM。
 * - 仅包含传入的 layers（当前展开且未被筛选掉的层），按顺序紧密拼接
 * - 不包含任何按钮、搜索框、折叠箭头等交互元素
 */
export interface KeycapActionLayout {
  readonly lines: readonly string[];
  readonly twoLine: boolean;
  /** 英文单个长词在键帽上允许按实际宽度自然折行（最多 2 行，超出显示省略号） */
  readonly wrapSingleWord?: boolean;
}

const CJK_CHAR_RE = /[\u2e80-\u9fff\u3040-\u30ff\uac00-\ud7af]/;

/**
 * 按像素宽度把单个较长英文词分成最多 2 行，第 2 行若仍超出则截断并加标准省略号 `…`。
 */
function wrapWordToTwoLinesByWidth(
  word: string,
  maxWidth: number,
  fontSize: number,
  fontFamily: string,
  measure?: TextWidthMeasurer,
): readonly [string] | readonly [string, string] {
  const widthOf = (s: string) =>
    measure ? measure(s, fontSize, fontFamily) : estimateTextWidth(s, fontSize);
  if (widthOf(word) <= maxWidth) {
    return [word];
  }
  const chars = Array.from(word);
  let splitIdx = 1;
  while (splitIdx < chars.length) {
    if (widthOf(chars.slice(0, splitIdx + 1).join("")) > maxWidth) {
      break;
    }
    splitIdx += 1;
  }
  const line1 = chars.slice(0, splitIdx).join("");
  const rest = chars.slice(splitIdx).join("");
  const line2 = truncateTextToWidth(rest, maxWidth, fontSize, fontFamily, measure);
  return [line1, line2];
}

/**
 * 计算键帽上操作描述的展示行（简化描述模式）：
 * - shortMode = false：完整单行展示（超宽由容器或 SVG 按实际宽度加省略号）
 * - shortMode = true：
 *   - 含中文/CJK：4 字上 2 下 2、3 字上 2 下 1、1–2 字底部单行；
 *     若超过 4 字（如旧数据未配 short），不静默截掉后续字也不删标点，保留剩余文本在第二行交由键帽实际宽度加省略号；
 *   - 英文/拉丁：最多 2 个单词一上一下（不硬切 6 字符加 `.`）；
 *     单个长单词标记 wrapSingleWord=true，按键帽实际宽度折行或加省略号。
 */
export function formatKeycapActionLines(
  action: string,
  shortMode: boolean,
): KeycapActionLayout {
  const trimmed = action.trim();
  if (!trimmed) {
    return { lines: [], twoLine: false };
  }
  if (!shortMode) {
    return { lines: [trimmed], twoLine: false };
  }

  if (CJK_CHAR_RE.test(trimmed)) {
    const chars = Array.from(trimmed);
    if (chars.length <= 2) {
      return { lines: [trimmed], twoLine: false };
    }
    return {
      lines: [chars.slice(0, 2).join(""), chars.slice(2).join("")],
      twoLine: true,
    };
  }

  const words = trimmed.split(/\s+/).filter((w) => w.length > 0);
  if (words.length >= 2) {
    return {
      lines: [words[0]!, words.slice(1).join(" ")],
      twoLine: true,
    };
  }
  return {
    lines: [words[0] ?? trimmed],
    twoLine: false,
    wrapSingleWord: true,
  };
}

export function renderKeymapSvg(options: ExportSvgOptions): ExportSvgResult {
  const {
    keymap,
    compactMode = true,
    sparseLayerCompact = true,
    sparseLayerThreshold = DEFAULT_SPARSE_LAYER_THRESHOLD,
    includeList = true,
    compactList = true,
    listColumns = DEFAULT_LIST_COLUMNS,
    showNotes = true,
    fourCharMode = false,
    showSubLabels = false,
    locale = "zh",
    theme = "light",
    fonts,
    omitModifierPrefix = false,
    keycapStyle = "flat",
    boundKeyStyle = "solid",
    keycapRadius,
    keyGap,
    listItemStyle = "card",
    showCategoryDot = false,
    showCategoryColors = true,
    measureTextWidth,
    keyboardScale,
    keycapGrid,
    activeLayoutLayer = 0,
    listViewOptions,
  } = options;
  const resolvedListColumns = clampListColumns(listColumns);
  const resolvedKeycapRadius = clampKeycapRadius(keycapRadius);
  const resolvedKeyGap = clampKeyGap(keyGap);

  const rawLayout = options.layout ?? getLayoutOrDefault(keymap.layout);
  const projectedView = projectLayoutForLayer(rawLayout, activeLayoutLayer);
  const layout = projectedView.layout;
  const categorySlotMap = allocateCategorySlots(
    keymap.bindings.map((b) => b.category),
    keymap.app,
  );
  const palette = theme === "dark" ? DARK_PALETTE : LIGHT_PALETTE;
  const layers: Modifier[][] =
    options.layers !== undefined
      ? options.layers.map((l) => normalizeModifiers(l))
      : collectSortedLayers(keymap);

  const keyLabelFamily = formatFontFamily(
    fonts?.keyLabel?.family,
    DEFAULT_MONO_FONT,
  );
  const keyActionFamily = formatFontFamily(
    fonts?.keyAction?.family,
    DEFAULT_SANS_FONT,
  );
  const listFamily = formatFontFamily(fonts?.list?.family, DEFAULT_SANS_FONT);

  const baseKeyLabelSize = fonts?.keyLabel?.sizePx ?? 14;
  const baseKeyActionSize = fonts?.keyAction?.sizePx ?? 10;
  const listFontSize = fonts?.list?.sizePx ?? 12;

  const CANVAS_WIDTH = 960;
  const PADDING_X = 24;
  const PADDING_Y = 22;
  const INNER_WIDTH = CANVAS_WIDTH - PADDING_X * 2;
  const HEADER_HEIGHT = 34;
  const SECTION_TITLE_HEIGHT = 24;
  const LAYER_GAP = 22;
  const KEY_GAP = resolvedKeyGap * 2;
  const LIST_COL_GAP = 10;
  const LIST_ROW_HEIGHT = 30;
  const LIST_ROW_GAP = 6;

  const elements: string[] = [];
  let cursorY = PADDING_Y;

  // 顶部纯信息标题栏（无按钮、无搜索框）
  const visibleBindingTotal = layers.reduce(
    (sum, mods) => sum + getBindingsForLayer(keymap, mods).length,
    0,
  );
  const rawAppTitle =
    projectedView.activeLayerIndex > 0
      ? locale === "en"
        ? `${keymap.app} · Layer ${projectedView.activeLayerIndex}`
        : `${keymap.app} · 层 ${projectedView.activeLayerIndex}`
      : keymap.app;
  const appTitleText = truncateTextToWidth(
    rawAppTitle,
    INNER_WIDTH - 140,
    18,
    keyActionFamily,
    measureTextWidth,
  );
  elements.push(
    `<text x="${PADDING_X}" y="${cursorY + 18}" fill="${palette.title}" font-family="${escapeXml(keyActionFamily)}" font-size="18" font-weight="700">${escapeXml(appTitleText)}</text>`,
  );
  const summaryText =
    locale === "en"
      ? `${visibleBindingTotal} shortcuts · ${layers.length} ${
          layers.length === 1 ? "layer" : "layers"
        }`
      : `共 ${visibleBindingTotal} 条快捷键 · ${layers.length} 层`;
  elements.push(
    `<text x="${CANVAS_WIDTH - PADDING_X}" y="${cursorY + 17}" text-anchor="end" fill="${palette.subtitle}" font-family="${escapeXml(listFamily)}" font-size="12">${escapeXml(summaryText)}</text>`,
  );
  cursorY += HEADER_HEIGHT + 8;

  for (let layerIdx = 0; layerIdx < layers.length; layerIdx += 1) {
    const mods = layers[layerIdx]!;
    const layerBindings = getBindingsForLayer(keymap, mods);
    const bindingByCode = new Map<string, Binding>();
    for (const b of layerBindings) {
      bindingByCode.set(b.code, b);
    }
    const activeModSet = new Set(mods);

    // 轻量层标题（无折叠箭头）
    const layerTitle =
      locale === "en"
        ? `${formatLayerLabel(mods, locale)} · ${layerBindings.length}`
        : `${formatLayerLabel(mods, locale)} · ${layerBindings.length} 条`;
    elements.push(
      `<text x="${PADDING_X}" y="${cursorY + 15}" fill="${palette.sectionTitle}" font-family="${escapeXml(listFamily)}" font-size="13" font-weight="600">${escapeXml(layerTitle)}</text>`,
    );
    cursorY += SECTION_TITLE_HEIGHT;

    const planBindings =
      projectedView.activeLayerIndex > 0 && compactMode
        ? (() => {
            const nativeCodes = new Set<string>();
            for (const k of layout.keys) {
              if (k.d === true) continue;
              if (
                k.id &&
                (projectedView.transparentKeyIds.has(k.id) ||
                  projectedView.blockedKeyIds.has(k.id) ||
                  k.id in projectedView.triggerKeyStates)
              ) {
                continue;
              }
              nativeCodes.add(k.code);
            }
            return layerBindings.filter((b) => nativeCodes.has(b.code));
          })()
        : layerBindings;
    const plan = resolveLayerDisplayPlan(layout, mods, planBindings, {
      fullKeyboard: !compactMode,
      sparseLayerCompact,
      sparseLayerThreshold: clampSparseLayerThreshold(sparseLayerThreshold),
    });

    if (plan.mode === "mouse-only") {
      // 仅含鼠标绑定：不绘制空键盘，直接交由下方鼠标键帽条（附带修饰键前缀）展示
    } else if (plan.mode === "sparse") {
      // 稀疏层紧凑排列：统一键帽高度，可比标准键宽，按内容自适应宽度并自动换行，修饰键标蓝不计入绑定数
      const SPARSE_KEY_H = 56;
      const SPARSE_GAP = Math.max(6, resolvedKeyGap * 2 + 2);
      const SPARSE_MIN_W = 78;
      const SPARSE_MAX_W = 168;
      const calcW = (s: string, size: number, fam: string) =>
        measureTextWidth ? measureTextWidth(s, size, fam) : estimateTextWidth(s, size);
      const sparseLabelSize = Math.max(9, Math.min(baseKeyLabelSize - 2, 12));
      const sparseActionSize = Math.max(10, Math.min(baseKeyActionSize + 1, 13));

      let curX = PADDING_X;
      let curY = cursorY;

      // 修饰键标蓝（作为前缀徽章，不计入绑定数）
      for (const mod of mods) {
        const modText = formatModifierLabel(mod, layout);
        const modW = Math.max(44, Math.ceil(calcW(modText, sparseLabelSize, keyLabelFamily) + 20));
        if (curX > PADDING_X && curX + modW > PADDING_X + INNER_WIDTH) {
          curX = PADDING_X;
          curY += SPARSE_KEY_H + SPARSE_GAP;
        }
        elements.push(
          `<rect x="${curX.toFixed(1)}" y="${curY.toFixed(1)}" width="${modW.toFixed(1)}" height="${SPARSE_KEY_H}" rx="${resolvedKeycapRadius}" fill="${palette.modBg}" stroke="${palette.modBorder}" stroke-width="1.2"/>`,
        );
        elements.push(
          `<text x="${(curX + modW / 2).toFixed(1)}" y="${(curY + SPARSE_KEY_H / 2 + sparseLabelSize * 0.35).toFixed(1)}" text-anchor="middle" fill="${palette.modText}" font-family="${escapeXml(keyLabelFamily)}" font-size="${sparseLabelSize}" font-weight="700">${escapeXml(modText)}</text>`,
        );
        curX += modW + SPARSE_GAP;
      }

      for (const { keyDef, binding } of plan.sparseItems) {
        const rawLabel = getKeyDisplayLabel(keyDef);
        const displayAction = resolveBindingDisplayAction(
          binding,
          locale,
          fourCharMode,
        );
        const hasExplicitShort = Boolean(binding.i18n?.[locale]?.short?.trim());
        const actionLayout =
          fourCharMode && hasExplicitShort
            ? resolveKeycapActionLines(binding, locale)
            : formatKeycapActionLines(displayAction, fourCharMode);
        const longestLine =
          actionLayout.lines.reduce(
            (max, line) => Math.max(max, calcW(line, sparseActionSize, keyActionFamily)),
            0,
          ) || calcW(displayAction, sparseActionSize, keyActionFamily);
        const labelW = calcW(rawLabel, sparseLabelSize, keyLabelFamily);
        const keyW = Math.min(
          SPARSE_MAX_W,
          Math.max(SPARSE_MIN_W, Math.ceil(Math.max(longestLine, labelW) + 22)),
        );

        if (curX > PADDING_X && curX + keyW > PADDING_X + INNER_WIDTH) {
          curX = PADDING_X;
          curY += SPARSE_KEY_H + SPARSE_GAP;
        }

        const customHex = keymap.categoryColors?.[binding.category.trim()];
        const hasCustomHex = Boolean(customHex && isValidHexColor(customHex));
        const useCatColor =
          hasCustomHex || (showCategoryColors && binding.category.trim().length > 0);
        const catSurface = useCatColor
          ? resolveBindingCategorySurface(binding.category, theme, {
              categoryColors: keymap.categoryColors,
              slotOverride: categorySlotMap[binding.category.trim()],
              darkStageBgHex: palette.bg,
              keyBgHex: palette.keyBg,
            })
          : null;
        const accentColor = hasCustomHex
          ? customHex!
          : (catSurface?.textFg ?? palette.boundBg);
        let fill = palette.boundBg;
        let stroke = palette.boundBorder;
        let skirtFill = palette.boundBorder;
        let labelFill = palette.boundLabel;
        let actionFill = palette.boundText;
        let tintOverlayFill: string | null = null;
        let accentBarColor: string | null = null;

        if (boundKeyStyle === "tinted") {
          fill = palette.keyBg;
          tintOverlayFill = accentColor;
          stroke =
            keycapStyle === "sculpted" && catSurface
              ? catSurface.border
              : accentColor;
          skirtFill = catSurface ? catSurface.skirt : palette.keyBorder;
          labelFill = catSurface ? catSurface.textFg : palette.subtitle;
          actionFill = catSurface ? catSurface.textFg : palette.title;
        } else if (boundKeyStyle === "accent-bar") {
          if (keycapStyle === "outlined") {
            // 方案 B（极简蓝图）：取消底部横线，改为分类色线框描边 + 中性文字
            fill = "none";
            stroke = accentColor;
            accentBarColor = null;
          } else {
            fill = palette.keyBg;
            stroke = palette.keyBorder;
            skirtFill = palette.keyBorder;
            accentBarColor = accentColor;
          }
          labelFill = palette.subtitle;
          actionFill = palette.title;
        } else if (hasCustomHex) {
          fill = customHex!;
          stroke = customHex!;
          skirtFill =
            theme === "dark"
              ? mixSrgbHex(customHex!, KEYCAP_SURFACE_MIX_WEIGHTS.dark.skirtBgPct, palette.bg)
              : mixSrgbHex(customHex!, KEYCAP_SURFACE_MIX_WEIGHTS.light.skirtBgPct, "#111827");
          const contrast = getContrastTextColor(customHex!);
          actionFill = contrast;
          labelFill =
            contrast === "#ffffff"
              ? "rgba(255,255,255,0.82)"
              : "rgba(17,24,39,0.78)";
        } else if (catSurface) {
          fill = catSurface.topBg;
          stroke = catSurface.border;
          skirtFill = catSurface.skirt;
          labelFill = catSurface.textFg;
          actionFill = catSurface.textFg;
        }

        const sparseStrokeW =
          keycapStyle === "outlined" ? "1.5" : "1";
        if (keycapStyle === "sculpted") {
          elements.push(
            `<rect x="${curX.toFixed(1)}" y="${curY.toFixed(1)}" width="${keyW.toFixed(1)}" height="${SPARSE_KEY_H}" rx="${resolvedKeycapRadius}" fill="${skirtFill}" stroke="${stroke}" stroke-width="1"/>`,
          );
          const topRx = Math.max(1, resolvedKeycapRadius - 1);
          elements.push(
            `<rect x="${(curX + 1).toFixed(1)}" y="${(curY + 0.5).toFixed(1)}" width="${Math.max(10, keyW - 2).toFixed(1)}" height="${(SPARSE_KEY_H - 3.5).toFixed(1)}" rx="${topRx}" fill="${fill}"/>`,
          );
        } else {
          elements.push(
            `<rect x="${curX.toFixed(1)}" y="${curY.toFixed(1)}" width="${keyW.toFixed(1)}" height="${SPARSE_KEY_H}" rx="${resolvedKeycapRadius}" fill="${fill}" stroke="${stroke}" stroke-width="${sparseStrokeW}"/>`,
          );
        }
        if (tintOverlayFill) {
          elements.push(
            `<rect x="${(curX + 0.5).toFixed(1)}" y="${(curY + 0.5).toFixed(1)}" width="${(keyW - 1).toFixed(1)}" height="${(keycapStyle === "sculpted" ? SPARSE_KEY_H - 4 : SPARSE_KEY_H - 1).toFixed(1)}" rx="${Math.max(1, resolvedKeycapRadius - 0.5)}" fill="${tintOverlayFill}" fill-opacity="${theme === "dark" ? "0.24" : "0.14"}"/>`,
          );
        }
        if (accentBarColor) {
          const sparseBarY =
            keycapStyle === "sculpted"
              ? curY + SPARSE_KEY_H - 6.5
              : curY + SPARSE_KEY_H - 4.5;
          elements.push(
            `<rect x="${(curX + 6).toFixed(1)}" y="${sparseBarY.toFixed(1)}" width="${Math.max(8, keyW - 12).toFixed(1)}" height="2" rx="1" fill="${accentBarColor}"/>`,
          );
        }

        const fittedLabel = truncateTextToWidth(
          rawLabel,
          keyW - 12,
          sparseLabelSize,
          keyLabelFamily,
          measureTextWidth,
        );
        elements.push(
          `<text x="${(curX + 7).toFixed(1)}" y="${(curY + sparseLabelSize + 5).toFixed(1)}" fill="${labelFill}" font-family="${escapeXml(keyLabelFamily)}" font-size="${sparseLabelSize}" font-weight="600">${escapeXml(fittedLabel)}</text>`,
        );

        let renderLines: readonly string[];
        if (actionLayout.twoLine && actionLayout.lines.length >= 2) {
          renderLines = [
            truncateTextToWidth(
              actionLayout.lines[0]!,
              keyW - 12,
              sparseActionSize - 1,
              keyActionFamily,
              measureTextWidth,
              "…",
            ),
            truncateTextToWidth(
              actionLayout.lines[1]!,
              keyW - 12,
              sparseActionSize - 1,
              keyActionFamily,
              measureTextWidth,
              "…",
            ),
          ];
        } else {
          renderLines = wrapWordToTwoLinesByWidth(
            actionLayout.lines[0] ?? displayAction,
            keyW - 12,
            sparseActionSize - 1,
            keyActionFamily,
            measureTextWidth,
          );
        }

        const sparseBarSafeBottom = accentBarColor
          ? keycapStyle === "sculpted"
            ? 5
            : 3
          : 0;
        if (renderLines.length >= 2) {
          const lineSize = sparseActionSize - 1;
          const lineGap = lineSize + 2;
          const line2Y = curY + SPARSE_KEY_H - 7 - sparseBarSafeBottom;
          const line1Y = line2Y - lineGap;
          elements.push(
            `<text x="${(curX + keyW / 2).toFixed(1)}" y="${line1Y.toFixed(1)}" text-anchor="middle" fill="${actionFill}" font-family="${escapeXml(keyActionFamily)}" font-size="${lineSize}" font-weight="600">${escapeXml(renderLines[0]!)}</text>`,
          );
          elements.push(
            `<text x="${(curX + keyW / 2).toFixed(1)}" y="${line2Y.toFixed(1)}" text-anchor="middle" fill="${actionFill}" font-family="${escapeXml(keyActionFamily)}" font-size="${lineSize}" font-weight="600">${escapeXml(renderLines[1]!)}</text>`,
          );
        } else {
          elements.push(
            `<text x="${(curX + keyW / 2).toFixed(1)}" y="${(curY + SPARSE_KEY_H - 11 - sparseBarSafeBottom).toFixed(1)}" text-anchor="middle" fill="${actionFill}" font-family="${escapeXml(keyActionFamily)}" font-size="${sparseActionSize}" font-weight="600">${escapeXml(renderLines[0] ?? "")}</text>`,
          );
        }

        curX += keyW + SPARSE_GAP;
      }

      cursorY = curY + SPARSE_KEY_H + 10;
    } else {
    // 键盘区域（完整键盘或按键区精简）：按 INNER_WIDTH 等比缩放
    const unitCap = keyboardScale ? resolveKeyboardUnitPx(keyboardScale) : 58;
    const unitPx = Math.min(INNER_WIDTH / plan.widthUnits, unitCap);
    const kbWidthPx = plan.widthUnits * unitPx;
    const kbHeightPx = plan.heightUnits * unitPx;
    const kbOriginX = PADDING_X + (INNER_WIDTH - kbWidthPx) / 2;
    const kbOriginY = cursorY;

    const scaleRatio = unitPx / 52;
    const rawLabelSize = Math.round(baseKeyLabelSize * scaleRatio);
    const rawActionSize = Math.round(baseKeyActionSize * scaleRatio);

    for (const key of plan.visibleKeys) {
      const x = kbOriginX + (key.x - plan.xOffsetUnits) * unitPx + KEY_GAP / 2;
      const y = kbOriginY + (key.y - plan.yOffsetUnits) * unitPx + KEY_GAP / 2;
      const w = Math.max(12, key.w * unitPx - KEY_GAP);
      const h = Math.max(12, key.h * unitPx - KEY_GAP);

      // 过大字号时按单个键帽高度自动缩放，保证文字不溢出键帽边界
      const labelSize = Math.max(7, Math.min(rawLabelSize, Math.floor(h * 0.28)));
      const actionSize = Math.max(7, Math.min(rawActionSize, Math.floor(h * 0.32)));

      const isDecal = key.d === true;
      const triggerKind = key.id
        ? projectedView.triggerKeyStates[key.id]
        : undefined;
      const isLayerTrigger = Boolean(triggerKind);
      const isTransparentKey =
        Boolean(key.id) && projectedView.transparentKeyIds.has(key.id!);
      const isBlockedKey =
        Boolean(key.id) && projectedView.blockedKeyIds.has(key.id!);
      const isHeldMod = isKeyHeldAsModifier(key, activeModSet);
      const suppressTransparentBinding =
        activeLayoutLayer > 0 &&
        isTransparentKey &&
        options.showTransparentBindings !== true;
      const binding =
        isDecal ||
        isHeldMod ||
        isLayerTrigger ||
        isBlockedKey ||
        suppressTransparentBinding
          ? undefined
          : bindingByCode.get(key.code);

      let fill = keycapStyle === "outlined" ? "none" : palette.keyBg;
      let stroke = palette.keyBorder;
      let skirtFill = palette.keyBorder;
      let labelFill = palette.keyText;
      let actionFill = palette.boundText;
      let accentColor = palette.boundBg;
      let tintOverlayFill: string | null = null;
      let accentBarColor: string | null = null;
      if (isDecal || isBlockedKey) {
        fill = "none";
        stroke = palette.keyBorder;
        skirtFill = palette.keyBorder;
        labelFill = palette.subtitle;
      } else if (binding) {
        const customHex = keymap.categoryColors?.[binding.category.trim()];
        const hasCustomHex = Boolean(customHex && isValidHexColor(customHex));
        const useCatColor =
          hasCustomHex || (showCategoryColors && binding.category.trim().length > 0);
        const catSurface = useCatColor
          ? resolveBindingCategorySurface(binding.category, theme, {
              categoryColors: keymap.categoryColors,
              slotOverride: categorySlotMap[binding.category.trim()],
              darkStageBgHex: palette.bg,
              keyBgHex: palette.keyBg,
            })
          : null;
        accentColor = hasCustomHex
          ? customHex!
          : (catSurface?.textFg ?? palette.boundBg);
        if (boundKeyStyle === "tinted") {
          fill = palette.keyBg;
          tintOverlayFill = accentColor;
          stroke =
            keycapStyle === "sculpted" && catSurface
              ? catSurface.border
              : accentColor;
          skirtFill = catSurface ? catSurface.skirt : palette.keyBorder;
          labelFill = catSurface ? catSurface.textFg : palette.subtitle;
          actionFill = catSurface ? catSurface.textFg : palette.title;
        } else if (boundKeyStyle === "accent-bar") {
          if (keycapStyle === "outlined") {
            // 方案 B（极简蓝图）：取消底部横线，改为分类色线框描边 + 中性文字
            fill = "none";
            stroke = accentColor;
            accentBarColor = null;
          } else {
            fill = palette.keyBg;
            stroke = palette.keyBorder;
            skirtFill = palette.keyBorder;
            accentBarColor = accentColor;
          }
          labelFill = palette.subtitle;
          actionFill = palette.title;
        } else if (hasCustomHex) {
          fill = customHex!;
          stroke = customHex!;
          skirtFill =
            theme === "dark"
              ? mixSrgbHex(customHex!, KEYCAP_SURFACE_MIX_WEIGHTS.dark.skirtBgPct, palette.bg)
              : mixSrgbHex(customHex!, KEYCAP_SURFACE_MIX_WEIGHTS.light.skirtBgPct, "#111827");
          const contrast = getContrastTextColor(customHex!);
          actionFill = contrast;
          labelFill =
            contrast === "#ffffff"
              ? "rgba(255,255,255,0.82)"
              : "rgba(17,24,39,0.78)";
        } else if (catSurface) {
          fill = catSurface.topBg;
          stroke = catSurface.border;
          skirtFill = catSurface.skirt;
          labelFill = catSurface.textFg;
          actionFill = catSurface.textFg;
        } else {
          fill = palette.boundBg;
          stroke = palette.boundBorder;
          skirtFill = palette.boundBorder;
          labelFill = palette.boundLabel;
          actionFill = palette.boundText;
        }
      } else if (isHeldMod || isLayerTrigger) {
        fill = palette.modBg;
        stroke = palette.modBorder;
        skirtFill = palette.modBorder;
        labelFill = palette.modText;
      } else if (isTransparentKey) {
        labelFill = palette.subtitle;
      }

      const rawLabel = getKeyDisplayLabel(key);
      const fittedLabel = truncateTextToWidth(
        rawLabel,
        w - 10,
        labelSize,
        keyLabelFamily,
        measureTextWidth,
      );

      const hasRotation = typeof key.r === "number" && key.r !== 0;
      const rotCx = kbOriginX + ((key.rx ?? 0) - plan.xOffsetUnits) * unitPx;
      const rotCy = kbOriginY + ((key.ry ?? 0) - plan.yOffsetUnits) * unitPx;
      if (hasRotation) {
        elements.push(
          `<g transform="rotate(${key.r} ${rotCx.toFixed(1)} ${rotCy.toFixed(1)})">`,
        );
      }

      const rx = Math.min(resolvedKeycapRadius, Math.floor(Math.min(w, h) / 2));
      const strokeWidth = isHeldMod || boundKeyStyle === "tinted" && binding ? "1.5" : keycapStyle === "outlined" ? "1.25" : "1";

      const hasSecondary =
        key.x2 !== undefined ||
        key.y2 !== undefined ||
        key.w2 !== undefined ||
        key.h2 !== undefined;
      if (hasSecondary) {
        const x2 = x + (key.x2 ?? 0) * unitPx;
        const y2 = y + (key.y2 ?? 0) * unitPx;
        const w2 = Math.max(12, (key.w2 ?? key.w) * unitPx - KEY_GAP);
        const h2 = Math.max(12, (key.h2 ?? key.h) * unitPx - KEY_GAP);
        elements.push(
          `<rect x="${x2.toFixed(1)}" y="${y2.toFixed(1)}" width="${w2.toFixed(1)}" height="${h2.toFixed(1)}" rx="${rx}" fill="${fill}" stroke="${stroke}" stroke-width="${strokeWidth}"/>`,
        );
      }

      if (keycapStyle === "sculpted" && !isDecal) {
        // 拟真机械键帽底座同色相暗一档裙边 + 抬升顶面
        elements.push(
          `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="${rx}" fill="${skirtFill}" stroke="${stroke}" stroke-width="1"/>`,
        );
        const topH = Math.max(10, h - 3.5);
        const topRx = Math.max(1, rx - 1);
        elements.push(
          `<rect x="${(x + 1).toFixed(1)}" y="${(y + 0.5).toFixed(1)}" width="${Math.max(10, w - 2).toFixed(1)}" height="${topH.toFixed(1)}" rx="${topRx}" fill="${fill}"/>`,
        );
      } else {
        elements.push(
          `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="${rx}" fill="${fill}" stroke="${stroke}" stroke-width="${strokeWidth}"${isDecal ? ' stroke-dasharray="3 2"' : ""}/>`,
        );
      }

      if (tintOverlayFill) {
        elements.push(
          `<rect x="${(x + 0.75).toFixed(1)}" y="${(y + 0.75).toFixed(1)}" width="${Math.max(10, w - 1.5).toFixed(1)}" height="${Math.max(10, (keycapStyle === "sculpted" ? h - 4 : h - 1.5)).toFixed(1)}" rx="${Math.max(1, rx - 1)}" fill="${tintOverlayFill}" fill-opacity="${theme === "dark" ? "0.24" : "0.14"}"/>`,
        );
      }

      if (accentBarColor) {
        const barY = keycapStyle === "sculpted" ? y + h - 5.5 : y + h - 3.5;
        elements.push(
          `<rect x="${(x + 5).toFixed(1)}" y="${barY.toFixed(1)}" width="${Math.max(6, w - 10).toFixed(1)}" height="2" rx="1" fill="${accentBarColor}"/>`,
        );
      }

      if (binding && keycapGrid) {
        // 网格排版：按 keycapGrid 的 label/symbol/action 方框与版式渲染
        const grid = keycapGrid;
        const widthRule = resolveWidthRuleForKey(grid, key.w);
        const effectiveBoxes = resolveEffectiveGridBoxes(widthRule, {
          hasSymbol:
            Boolean(showSubLabels) &&
            typeof key.subLabel === "string" &&
            key.subLabel.trim().length > 0,
          hasAction: true,
        });
        const displayAction = resolveBindingDisplayAction(
          binding,
          locale,
          fourCharMode,
        );
        const actionLayout =
          fourCharMode === false
            ? formatKeycapActionLines(displayAction, false)
            : resolveKeycapActionLines(binding, locale);
        const actionTexts =
          actionLayout.twoLine && actionLayout.lines.length >= 2
            ? [actionLayout.lines[0]!, actionLayout.lines[1]!]
            : actionLayout.lines.length >= 1
              ? [actionLayout.lines[0]!]
              : [];

        for (const box of effectiveBoxes) {
          const typo = grid.elements[box.kind];
          const family = formatFontFamily(
            typo.family,
            box.kind === "label" ? DEFAULT_MONO_FONT : DEFAULT_SANS_FONT,
          );
          const sizePx = Math.max(
            6,
            Math.min(Math.round(typo.sizePx * scaleRatio), Math.floor(h * 0.4)),
          );
          const barSafeBottom = accentBarColor
            ? keycapStyle === "sculpted"
              ? 8
              : 6
            : 0;
          const usableH = Math.max(10, h - barSafeBottom);
          const boxX = x + (box.leftPct / 100) * w;
          const boxY = y + (box.topPct / 100) * usableH;
          const boxW = (box.widthPct / 100) * w;
          const boxH = (box.heightPct / 100) * usableH;

          let lines: string[] = [];
          if (box.kind === "label") {
            lines = [fittedLabel];
          } else if (box.kind === "symbol") {
            lines = key.subLabel ? [key.subLabel] : [];
          } else {
            lines = actionTexts;
          }
          const visible = lines.filter((l) => l.trim().length > 0);
          if (visible.length === 0) continue;

          const textFill = box.kind === "label" ? labelFill : actionFill;
          const anchor =
            box.hAlign === "left"
              ? "start"
              : box.hAlign === "right"
                ? "end"
                : "middle";
          const textX =
            anchor === "start"
              ? boxX + 2
              : anchor === "end"
                ? boxX + boxW - 2
                : boxX + boxW / 2;

          let renderLines: readonly string[] = visible;
          let renderSizePx = sizePx;
          if (box.kind === "action") {
            const uiUnitPx = resolveKeyboardUnitPx(keyboardScale);
            const svgScale = unitPx / uiUnitPx;
            const logicalBoxW =
              computeKeycapInnerWidthPx(key.w, uiUnitPx, resolvedKeyGap) *
              (box.widthPct / 100);
            const fittedAction = fitKeycapActionText({
              initialLines: visible,
              initialTwoLine: actionLayout.twoLine && visible.length >= 2,
              maxWidthPx: Math.max(10, logicalBoxW),
              baseFontSizePx: typo.sizePx,
              minFontSizePx: 8,
              fontFamily: family,
              measureTextWidth,
              ellipsis: ".",
            });
            renderLines = fittedAction.lines;
            renderSizePx = Math.max(
              6,
              Number((fittedAction.fontSizePx * svgScale).toFixed(1)),
            );
          } else {
            renderLines = visible.map((line) =>
              truncateTextToWidth(line, Math.max(4, boxW - 4), sizePx, family, measureTextWidth),
            );
          }
          const lineHeightPx = renderSizePx + 1;
          const blockH = renderLines.length * lineHeightPx;
          const baselineStart =
            box.vAlign === "top"
              ? boxY + renderSizePx
              : box.vAlign === "bottom"
                ? boxY + boxH - 2 - (renderLines.length - 1) * lineHeightPx
                : boxY + boxH / 2 - blockH / 2 + renderSizePx * 0.9;
          renderLines.forEach((line, idx) => {
            elements.push(
              `<text x="${textX.toFixed(1)}" y="${(baselineStart + idx * lineHeightPx).toFixed(1)}" text-anchor="${anchor}" fill="${textFill}" font-family="${escapeXml(family)}" font-size="${renderSizePx}" font-weight="${typo.weight}">${escapeXml(line)}</text>`,
            );
          });
        }
      } else if (binding) {
        // 已绑定键：左上角显示键帽名，中下半区显示当前语言操作名（支持简化描述）
        elements.push(
          `<text x="${(x + 5).toFixed(1)}" y="${(y + labelSize + 4).toFixed(1)}" fill="${labelFill}" font-family="${escapeXml(keyLabelFamily)}" font-size="${labelSize}" font-weight="500">${escapeXml(fittedLabel)}</text>`,
        );
        const displayAction = resolveBindingDisplayAction(
          binding,
          locale,
          fourCharMode,
        );
        const actionLayout = formatKeycapActionLines(
          displayAction,
          fourCharMode,
        );
        const twoLineSize = Math.max(
          7,
          Math.min(actionSize, Math.floor((h - labelSize - 10) / 2.2)),
        );
        let renderLines: readonly string[];
        if (actionLayout.twoLine && actionLayout.lines.length >= 2) {
          renderLines = [
            truncateTextToWidth(
              actionLayout.lines[0]!,
              w - 6,
              twoLineSize,
              keyActionFamily,
              measureTextWidth,
            ),
            truncateTextToWidth(
              actionLayout.lines[1]!,
              w - 6,
              twoLineSize,
              keyActionFamily,
              measureTextWidth,
            ),
          ];
        } else if (actionLayout.wrapSingleWord && actionLayout.lines[0]) {
          renderLines = wrapWordToTwoLinesByWidth(
            actionLayout.lines[0],
            w - 6,
            twoLineSize,
            keyActionFamily,
            measureTextWidth,
          );
        } else {
          const singleText = actionLayout.lines[0] ?? displayAction;
          renderLines = [
            truncateTextToWidth(
              singleText,
              w - 8,
              actionSize,
              keyActionFamily,
              measureTextWidth,
            ),
          ];
        }

        const barSafeBottom = accentBarColor
          ? keycapStyle === "sculpted"
            ? 5
            : 3
          : 0;
        if (renderLines.length >= 2) {
          const lineGap = Math.max(twoLineSize + 2, 10);
          const line2Y = y + h - 5 - barSafeBottom;
          const line1Y = line2Y - lineGap;
          elements.push(
            `<text x="${(x + w / 2).toFixed(1)}" y="${line1Y.toFixed(1)}" text-anchor="middle" fill="${actionFill}" font-family="${escapeXml(keyActionFamily)}" font-size="${twoLineSize}" font-weight="600">${escapeXml(renderLines[0]!)}</text>`,
          );
          elements.push(
            `<text x="${(x + w / 2).toFixed(1)}" y="${line2Y.toFixed(1)}" text-anchor="middle" fill="${actionFill}" font-family="${escapeXml(keyActionFamily)}" font-size="${twoLineSize}" font-weight="600">${escapeXml(renderLines[1]!)}</text>`,
          );
        } else {
          elements.push(
            `<text x="${(x + w / 2).toFixed(1)}" y="${(y + h - 7 - barSafeBottom).toFixed(1)}" text-anchor="middle" fill="${actionFill}" font-family="${escapeXml(keyActionFamily)}" font-size="${actionSize}" font-weight="600">${escapeXml(renderLines[0] ?? "")}</text>`,
          );
        }
      } else if (isLayerTrigger && triggerKind && fittedLabel) {
        // 激活的换层键：顶部显示键帽名，底部按键宽自动切换紧凑/完整状态文案并严格截断，避免双端裁切
        const rawState = formatLayerSwitchState(triggerKind, locale, {
          compact: key.w <= 1.25,
        });
        const fittedState = truncateTextToWidth(
          rawState,
          Math.max(8, w - 8),
          actionSize,
          keyActionFamily,
          measureTextWidth,
        );
        elements.push(
          `<text x="${(x + w / 2).toFixed(1)}" y="${(y + labelSize + 5).toFixed(1)}" text-anchor="middle" fill="${labelFill}" font-family="${escapeXml(keyLabelFamily)}" font-size="${labelSize}" font-weight="700">${escapeXml(fittedLabel)}</text>`,
        );
        elements.push(
          `<text x="${(x + w / 2).toFixed(1)}" y="${(y + h - 7).toFixed(1)}" text-anchor="middle" fill="${labelFill}" font-family="${escapeXml(keyActionFamily)}" font-size="${actionSize}" font-weight="600">${escapeXml(fittedState)}</text>`,
        );
      } else if (fittedLabel) {
        // 未绑定键 / 修饰键 / 装饰键：居中显示键帽名
        elements.push(
          `<text x="${(x + w / 2).toFixed(1)}" y="${(y + h / 2 + labelSize * 0.36).toFixed(1)}" text-anchor="middle" fill="${labelFill}" font-family="${escapeXml(keyLabelFamily)}" font-size="${labelSize}" font-weight="${isHeldMod ? "700" : "500"}">${escapeXml(fittedLabel)}</text>`,
        );
      }

      if (hasRotation) {
        elements.push(`</g>`);
      }
    }

    cursorY += Math.ceil(kbHeightPx) + 10;
    }

    // 若本层存在鼠标按键绑定，在键盘图下方补充紧凑鼠标键帽条（确保纯键盘图导出也完整包含鼠标快捷键）
    const mouseLayerBindings = layerBindings.filter((b) => isMouseActionCode(b.code));
    if (mouseLayerBindings.length > 0) {
      const useMouseIcons = options.showMouseIcons !== false;
      const mKeyH = 42;
      const mGap = 8;
      let mX = PADDING_X;
      let mRow = 0;

      // 仅鼠标层时，在鼠标条最左侧补齐修饰键前缀徽章
      if (plan.mode === "mouse-only" && mods.length > 0) {
        for (const mod of mods) {
          const modText = formatModifierLabel(mod, layout);
          const modW = Math.max(40, Math.ceil(estimateTextWidth(modText, 11) + 18));
          elements.push(
            `<rect x="${mX.toFixed(1)}" y="${cursorY.toFixed(1)}" width="${modW.toFixed(1)}" height="${mKeyH}" rx="${Math.min(resolvedKeycapRadius, 8)}" fill="${palette.modBg}" stroke="${palette.modBorder}" stroke-width="1.2" />`,
            `<text x="${(mX + modW / 2).toFixed(1)}" y="${(cursorY + mKeyH / 2 + 4).toFixed(1)}" text-anchor="middle" fill="${palette.modText}" font-family="${escapeXml(keyLabelFamily)}" font-size="11" font-weight="700">${escapeXml(modText)}</text>`,
          );
          mX += modW + mGap;
        }
      }

      for (const b of mouseLayerBindings) {
        const mLabel = formatMouseActionLabel(b.code, locale, false);
        const mAction = resolveBindingDisplayAction(b, locale, fourCharMode);
        const labelW = useMouseIcons ? 18 : estimateTextWidth(mLabel, 10.5);
        const actionW = estimateTextWidth(mAction, 11.5);
        const cardW = Math.min(220, Math.max(88, Math.ceil(Math.max(labelW, actionW) + 24)));
        if (mX > PADDING_X && mX + cardW > PADDING_X + INNER_WIDTH) {
          mRow += 1;
          mX = PADDING_X;
        }
        const cardY = cursorY + mRow * (mKeyH + mGap);
        const catSurface = showCategoryColors
          ? resolveBindingCategorySurface(b.category, theme, {
              categoryColors: keymap.categoryColors,
              slotOverride: categorySlotMap[b.category.trim()],
              darkStageBgHex: palette.bg,
              keyBgHex: palette.keyBg,
            })
          : null;
        const fill = catSurface ? catSurface.topBg : palette.boundBg;
        const stroke = catSurface ? catSurface.border : palette.boundBorder;
        const textFg = catSurface ? catSurface.textFg : palette.boundText;
        elements.push(
          `<rect x="${mX.toFixed(1)}" y="${cardY.toFixed(1)}" width="${cardW.toFixed(1)}" height="${mKeyH}" rx="${Math.min(resolvedKeycapRadius, 8)}" fill="${fill}" stroke="${stroke}" stroke-width="1.2" />`,
        );
        if (useMouseIcons) {
          elements.push(
            renderMouseActionIconSvg(b.code, textFg, mX + cardW / 2 - 6.1, cardY + 3.5, 14),
          );
        } else {
          elements.push(
            `<text x="${(mX + cardW / 2).toFixed(1)}" y="${(cardY + 15).toFixed(1)}" text-anchor="middle" fill="${textFg}" opacity="0.82" font-family="${escapeXml(keyLabelFamily)}" font-size="10.5" font-weight="600">${escapeXml(mLabel)}</text>`,
          );
        }
        elements.push(
          `<text x="${(mX + cardW / 2).toFixed(1)}" y="${(cardY + 33).toFixed(1)}" text-anchor="middle" fill="${textFg}" font-family="${escapeXml(keyActionFamily)}" font-size="11.5" font-weight="600">${escapeXml(truncateTextToWidth(mAction, cardW - 14, 11.5, keyActionFamily, measureTextWidth))}</text>`,
        );
        mX += cardW + mGap;
      }
      cursorY += (mRow + 1) * (mKeyH + mGap) + 6;
    }

    // 可选本层快捷键列表（跟随视图模式与紧凑/列对齐/列表样式/分组排序设置）
    if (includeList && layerBindings.length > 0) {
      const orderedListBindings = listViewOptions
        ? organizeLayerBindings({
            bindings: layerBindings,
            layout: rawLayout,
            activeMods: mods,
            options: listViewOptions,
            locale,
          }).orderedAllBindings
        : layerBindings;
      const badgeFontSize = Math.max(10, listFontSize - 1);
      const calcWidth = (s: string, size: number, family: string) =>
        measureTextWidth ? measureTextWidth(s, size, family) : estimateTextWidth(s, size);
      const itemRx = listItemStyle === "pill" ? 15 : 6;
      const badgeRx = listItemStyle === "pill" ? 10 : 4;
      const dotExtraW = showCategoryDot ? 11 : 0;

      const resolveDotColor = (b: Binding): string => {
        const customHex = keymap.categoryColors?.[b.category.trim()];
        if (customHex && isValidHexColor(customHex)) return customHex;
        if (showCategoryColors && b.category.trim().length > 0) {
          const surface = resolveBindingCategorySurface(b.category, theme, {
            slotOverride: categorySlotMap[b.category.trim()],
            darkStageBgHex: palette.bg,
            keyBgHex: palette.keyBg,
          });
          if (surface) return surface.textFg;
        }
        return palette.boundBg;
      };

      const pushListItem = (
        itemX: number,
        itemY: number,
        itemW: number,
        badgeW: number,
        badgeText: string,
        fittedDetail: string,
        b: Binding,
      ) => {
        if (listItemStyle !== "minimal") {
          elements.push(
            `<rect x="${itemX.toFixed(1)}" y="${itemY.toFixed(1)}" width="${itemW.toFixed(1)}" height="${LIST_ROW_HEIGHT}" rx="${itemRx}" fill="${palette.listBg}" stroke="${palette.listBorder}" stroke-width="1"/>`,
          );
        }
        const dotOffset = showCategoryDot ? 11 : 0;
        if (showCategoryDot) {
          elements.push(
            `<circle cx="${(itemX + 10).toFixed(1)}" cy="${(itemY + LIST_ROW_HEIGHT / 2).toFixed(1)}" r="3.2" fill="${resolveDotColor(b)}"/>`,
          );
        }
        const badgeX = itemX + 5 + dotOffset;
        elements.push(
          `<rect x="${badgeX.toFixed(1)}" y="${(itemY + 4).toFixed(1)}" width="${badgeW.toFixed(1)}" height="${LIST_ROW_HEIGHT - 8}" rx="${badgeRx}" fill="${palette.listKeyBg}"/>`,
        );
        elements.push(
          `<text x="${(badgeX + badgeW / 2).toFixed(1)}" y="${(itemY + LIST_ROW_HEIGHT / 2 + badgeFontSize * 0.34).toFixed(1)}" text-anchor="middle" fill="${palette.listKeyText}" font-family="${escapeXml(keyLabelFamily)}" font-size="${badgeFontSize}" font-weight="600">${escapeXml(badgeText)}</text>`,
        );
        const textStartX = badgeX + badgeW + 9;
        elements.push(
          `<text x="${textStartX.toFixed(1)}" y="${(itemY + LIST_ROW_HEIGHT / 2 + listFontSize * 0.35).toFixed(1)}" fill="${palette.listAction}" font-family="${escapeXml(listFamily)}" font-size="${listFontSize}" font-weight="500">${escapeXml(fittedDetail)}</text>`,
        );
      };

      if (compactList) {
        let curX = PADDING_X;
        let rowIdx = 0;

        for (const b of orderedListBindings) {
          const isMouse = isMouseActionCode(b.code);
          const keyDef = isMouse ? undefined : findKeyDef(rawLayout, b.code);
          const shortcutStr = formatLayerShortcut(
            b.mods,
            isMouse ? formatMouseActionLabel(b.code, locale) : (keyDef?.label ?? b.code),
            omitModifierPrefix,
            rawLayout,
          );
          const bindingRes = isMouse
            ? ({ status: "direct" } as const)
            : resolveBindingInLayout(rawLayout, b.code, b.mods);
          const pathSuffix =
            bindingRes.status === "layered"
              ? ` ⟨${formatAccessPathLabel(bindingRes.primary)}⟩`
              : "";
          const badgeText = truncateTextToWidth(
            shortcutStr,
            132,
            badgeFontSize,
            keyLabelFamily,
            measureTextWidth,
          );
          const badgeW = Math.min(
            144,
            Math.max(32, Math.ceil(calcWidth(badgeText, badgeFontSize, keyLabelFamily) + 14)),
          );
          const listAction = resolveBindingDisplayAction(b, locale, fourCharMode);
          const listNote = resolveBindingNote(b, locale, keymap).trim();
          const baseDetail =
            !fourCharMode && showNotes && listNote.length > 0
              ? `${listAction} · ${listNote}`
              : listAction;
          const detailText = `${baseDetail}${pathSuffix}`;
          const naturalDetailW = Math.ceil(
            calcWidth(detailText, listFontSize, listFamily),
          );
          const itemW = Math.min(
            INNER_WIDTH,
            Math.max(
              badgeW + dotExtraW + 32,
              5 + dotExtraW + badgeW + 9 + naturalDetailW + 12,
            ),
          );

          if (curX > PADDING_X && curX + itemW > PADDING_X + INNER_WIDTH) {
            rowIdx += 1;
            curX = PADDING_X;
          }

          const itemX = curX;
          const itemY = cursorY + rowIdx * (LIST_ROW_HEIGHT + LIST_ROW_GAP);
          const availTextW = Math.max(24, itemW - badgeW - dotExtraW - 22);
          const fittedDetail = truncateTextToWidth(
            detailText,
            availTextW,
            listFontSize,
            listFamily,
            measureTextWidth,
          );

          pushListItem(itemX, itemY, itemW, badgeW, badgeText, fittedDetail, b);
          curX += itemW + LIST_COL_GAP;
        }

        cursorY += (rowIdx + 1) * (LIST_ROW_HEIGHT + LIST_ROW_GAP);
      } else {
        const cols = resolvedListColumns;
        const colWidth = (INNER_WIDTH - LIST_COL_GAP * (cols - 1)) / cols;
        const rows = Math.ceil(orderedListBindings.length / cols);
        const maxBadgeW = Math.min(144, Math.max(38, Math.floor(colWidth * 0.45)));

        for (let idx = 0; idx < orderedListBindings.length; idx += 1) {
          const b = orderedListBindings[idx]!;
          const col = idx % cols;
          const row = Math.floor(idx / cols);
          const itemX = PADDING_X + col * (colWidth + LIST_COL_GAP);
          const itemY = cursorY + row * (LIST_ROW_HEIGHT + LIST_ROW_GAP);

          const isMouse = isMouseActionCode(b.code);
          const keyDef = isMouse ? undefined : findKeyDef(rawLayout, b.code);
          const shortcutStr = formatLayerShortcut(
            b.mods,
            isMouse ? formatMouseActionLabel(b.code, locale) : (keyDef?.label ?? b.code),
            omitModifierPrefix,
            rawLayout,
          );
          const bindingRes = isMouse
            ? ({ status: "direct" } as const)
            : resolveBindingInLayout(rawLayout, b.code, b.mods);
          const pathSuffix =
            bindingRes.status === "layered"
              ? ` ⟨${formatAccessPathLabel(bindingRes.primary)}⟩`
              : "";
          const badgeText = truncateTextToWidth(
            shortcutStr,
            Math.max(28, maxBadgeW - 12),
            badgeFontSize,
            keyLabelFamily,
            measureTextWidth,
          );
          const badgeW = Math.min(
            maxBadgeW,
            Math.max(34, Math.ceil(calcWidth(badgeText, badgeFontSize, keyLabelFamily) + 14)),
          );

          const availTextW = Math.max(24, colWidth - badgeW - dotExtraW - 18);
          const listAction = resolveBindingDisplayAction(b, locale, fourCharMode);
          const listNote = resolveBindingNote(b, locale, keymap).trim();
          const baseDetail =
            !fourCharMode && showNotes && listNote.length > 0
              ? `${listAction} · ${listNote}`
              : listAction;
          const detailText = `${baseDetail}${pathSuffix}`;
          const fittedDetail = truncateTextToWidth(
            detailText,
            availTextW,
            listFontSize,
            listFamily,
            measureTextWidth,
          );

          pushListItem(itemX, itemY, colWidth, badgeW, badgeText, fittedDetail, b);
        }

        cursorY += rows * (LIST_ROW_HEIGHT + LIST_ROW_GAP);
      }
    }

    if (layerIdx < layers.length - 1) {
      cursorY += LAYER_GAP;
    }
  }

  const totalHeight = Math.ceil(cursorY + PADDING_Y);
  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${CANVAS_WIDTH}" height="${totalHeight}" viewBox="0 0 ${CANVAS_WIDTH} ${totalHeight}">`,
    `<rect x="0.5" y="0.5" width="${CANVAS_WIDTH - 1}" height="${totalHeight - 1}" rx="12" fill="${palette.bg}" stroke="${palette.border}" stroke-width="1"/>`,
    ...elements,
    `</svg>`,
  ].join("\n");

  return {
    svg,
    width: CANVAS_WIDTH,
    height: totalHeight,
    layerCount: layers.length,
  };
}
