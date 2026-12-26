import { isValidHexColor, normalizeHexColor } from "./modifiers.js";

/**
 * 12 档高对比分类语义色板（浅色/深色主题共用单一事实源）。
 * - 后续调整配色只需修改本文件，然后运行 `node scripts/sync-category-palette.mjs`；
 * - C0..C7 为高区分度优先色相（常规 <= 8 分类软件默认优先落入），C8..C11 为扩展色槽；
 * - C9 采用橄榄绿（Olive），与蓝/紫/青/橙拉开色差，避免 Premiere 内「项目面板」与「编辑/播放」撞红；
 * - 所有槽位均满足：浅色/深色胶囊文字 vs 底色 >= 4.5:1，色点 vs 面板底色 >= 3.0:1；
 * - 用户自定义的 categoryColors 永远优先，不受本色板影响。
 */
export interface CategoryPaletteSlot {
  readonly index: number;
  readonly name: string;
  readonly lightFg: string;
  readonly lightBg: string;
  readonly darkFg: string;
  readonly darkBg: string;
}

export const CATEGORY_PALETTE_12: readonly CategoryPaletteSlot[] = [
  { index: 0, name: "blue", lightFg: "#1d4f91", lightBg: "#dbe8fb", darkFg: "#7aa7e8", darkBg: "#162840" },
  { index: 1, name: "orange", lightFg: "#9a3412", lightBg: "#ffedd5", darkFg: "#f59e0b", darkBg: "#331d0c" },
  { index: 2, name: "violet", lightFg: "#5b21b6", lightBg: "#ede9fe", darkFg: "#a78bfa", darkBg: "#24153d" },
  { index: 3, name: "green", lightFg: "#15803d", lightBg: "#dcfce7", darkFg: "#4ade80", darkBg: "#112e1d" },
  { index: 4, name: "rose", lightFg: "#be123c", lightBg: "#ffe4e6", darkFg: "#fb7185", darkBg: "#38121e" },
  { index: 5, name: "teal", lightFg: "#0f766e", lightBg: "#ccfbf1", darkFg: "#2dd4bf", darkBg: "#0e2e2c" },
  { index: 6, name: "amber", lightFg: "#a16207", lightBg: "#fef9c3", darkFg: "#facc15", darkBg: "#2e260c" },
  { index: 7, name: "slate", lightFg: "#334155", lightBg: "#e2e8f0", darkFg: "#94a3b8", darkBg: "#1c2430" },
  { index: 8, name: "sky", lightFg: "#0369a1", lightBg: "#e0f2fe", darkFg: "#38bdf8", darkBg: "#0e293b" },
  { index: 9, name: "olive", lightFg: "#4d5d2b", lightBg: "#edf2e1", darkFg: "#a3b86c", darkBg: "#212915" },
  { index: 10, name: "magenta", lightFg: "#86198f", lightBg: "#fae8ff", darkFg: "#e879f9", darkBg: "#311235" },
  { index: 11, name: "crimson", lightFg: "#b91c1c", lightBg: "#fee2e2", darkFg: "#f87171", darkBg: "#361313" },
] as const;

export const CATEGORY_SLOT_COUNT = CATEGORY_PALETTE_12.length;

/** 精选高可读分类色板（供颜色选择器色块展示） */
export const CATEGORY_COLOR_SWATCHES: readonly string[] = CATEGORY_PALETTE_12.map(
  (s) => s.lightFg,
);

/**
 * 已知分类的固定锚定槽位（跨软件稳定映射）。
 * 同一软件内若出现冲突，由 allocateCategorySlots() 按分类 key 稳定排序后顺延到空闲槽位；
 * 若某个软件内存在低色差组合，仅在该软件内做确定性槽位互换（见 APP_CATEGORY_SLOT_OVERRIDES）。
 */
export const ANCHORED_CATEGORY_SLOTS: Readonly<Record<string, number>> = {
  文件: 0,
  编辑: 1,
  视图: 2,
  工具: 3,
  变换: 3,
  重构: 3,
  标签页: 3,
  建模: 4,
  图层: 4,
  调试: 4,
  播放: 4,
  物体: 5,
  调色: 5,
  导航: 5,
  标记: 5,
  选择: 6,
  选区: 6,
  搜索: 6,
  时间轴: 6,
  草图: 3,
  动画: 7,
  终端: 7,
  剪辑: 7,
  效果: 10,
  项目面板: 9,
};

/**
 * 单软件内确定性槽位互换规则（仅在某软件需要偏离 ANCHORED_CATEGORY_SLOTS 默认锚点时声明）。
 * Premiere 的「效果(C10)」「项目面板(C9)」已在 ANCHORED_CATEGORY_SLOTS 中直接锚定，此处不重复声明。
 */
export const APP_CATEGORY_SLOT_OVERRIDES: Readonly<
  Record<string, Readonly<Record<string, number>>>
> = {};

/**
 * 键帽分类表面同色相混色权重常量（与 packages/ui/src/styles/theme.css 和 apps/obsidian/src/embed.css 的
 * color-mix(in srgb, ...) 保持逐百分比严格一致）。
 */
export const KEYCAP_SURFACE_MIX_WEIGHTS = {
  light: {
    /** 边框：82% 顶面色 + 18% 前景色（同色相柔和边界） */
    borderBgPct: 82,
    /** 机械裙边：72% 顶面色 + 28% 前景色（同色相暗一档） */
    skirtBgPct: 72,
  },
  dark: {
    /** 深色边框：78% 顶面色 + 22% 前景色（同色相微提亮边界） */
    borderBgPct: 78,
    /** 深色机械裙边：62% 顶面色 + 38% 舞台底色（同色相暗一档） */
    skirtBgPct: 62,
  },
} as const;

export const DEFAULT_DARK_STAGE_BG_HEX = "#171717" as const;

export function hashCategoryName(name: string): number {
  let hash = 2166136261;
  for (let i = 0; i < name.length; i += 1) {
    hash ^= name.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) % CATEGORY_SLOT_COUNT;
}

export function resolveCategorySlot(category: string): number {
  const trimmed = category.trim();
  if (!trimmed) return -1;
  return ANCHORED_CATEGORY_SLOTS[trimmed] ?? hashCategoryName(trimmed);
}

/**
 * 为同一软件内的分类集合分配可复现的槽位（0..11）。
 */
export function allocateCategorySlots(
  categories: readonly string[],
  appName?: string,
): Record<string, number> {
  const normalizedApp = (appName ?? "").trim().toLowerCase();
  const appOverrides = APP_CATEGORY_SLOT_OVERRIDES[normalizedApp];

  const uniqueKeys = Array.from(
    new Set(categories.map((c) => c.trim()).filter((c) => c.length > 0)),
  ).sort((a, b) => a.localeCompare(b, "zh-Hans-CN"));

  const used = new Set<number>();
  const result: Record<string, number> = {};

  for (const key of uniqueKeys) {
    let slot =
      appOverrides?.[key] ??
      ANCHORED_CATEGORY_SLOTS[key] ??
      hashCategoryName(key);
    slot = ((slot % CATEGORY_SLOT_COUNT) + CATEGORY_SLOT_COUNT) % CATEGORY_SLOT_COUNT;

    if (uniqueKeys.length <= CATEGORY_SLOT_COUNT) {
      let guard = 0;
      while (used.has(slot) && guard < CATEGORY_SLOT_COUNT) {
        slot = (slot + 1) % CATEGORY_SLOT_COUNT;
        guard += 1;
      }
    }
    used.add(slot);
    result[key] = slot;
  }

  return result;
}

export function parseHexRgb(hex: string): readonly [number, number, number] {
  const clean = normalizeHexColor(hex).slice(1);
  return [
    Number.parseInt(clean.slice(0, 2), 16),
    Number.parseInt(clean.slice(2, 4), 16),
    Number.parseInt(clean.slice(4, 6), 16),
  ] as const;
}

export function formatRgbHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  const h = (v: number) => clamp(v).toString(16).padStart(2, "0");
  return `#${h(r)}${h(g)}${h(b)}`;
}

/**
 * 与 CSS `color-mix(in srgb, hexA weightAPct%, hexB)` 等价的 sRGB 线性通道混合纯函数。
 */
export function mixSrgbHex(
  hexA: string,
  weightAPct: number,
  hexB: string,
): string {
  const [r1, g1, b1] = parseHexRgb(hexA);
  const [r2, g2, b2] = parseHexRgb(hexB);
  const w1 = Math.max(0, Math.min(100, weightAPct)) / 100;
  const w2 = 1 - w1;
  return formatRgbHex(
    r1 * w1 + r2 * w2,
    g1 * w1 + g2 * w2,
    b1 * w1 + b2 * w2,
  );
}

function relativeLuminanceHex(hex: string): number {
  const [r, g, b] = parseHexRgb(hex);
  const toLinear = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

export function contrastRatioHex(hex1: string, hex2: string): number {
  const l1 = relativeLuminanceHex(hex1);
  const l2 = relativeLuminanceHex(hex2);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * 保证前景色相对背景色的 WCAG 对比度达到 minRatio（默认 4.5:1）：
 * - 若原色已达标则原样返回（绝不改变旧的高对比自定义色）；
 * - 否则保持色相，按主题向深色（#111827）或浅色（#ffffff）最小幅度插值直到达标。
 */
export function ensureContrastTextHex(
  fgHex: string,
  bgHex: string,
  theme: "light" | "dark",
  minRatio = 4.5,
): string {
  const normalizedFg = normalizeHexColor(fgHex);
  const normalizedBg = normalizeHexColor(bgHex);
  if (contrastRatioHex(normalizedFg, normalizedBg) >= minRatio) {
    return normalizedFg;
  }
  const target = theme === "dark" ? "#ffffff" : "#111827";
  let lo = 0;
  let hi = 100;
  let best = target;
  for (let i = 0; i < 12; i += 1) {
    const mid = (lo + hi) / 2;
    const candidate = mixSrgbHex(normalizedFg, 100 - mid, target);
    if (contrastRatioHex(candidate, normalizedBg) >= minRatio) {
      best = candidate;
      hi = mid;
    } else {
      lo = mid;
    }
  }
  return best;
}

export interface CategoryKeycapSurface {
  /** 键帽顶面底色（与 --qp-cat-N-bg 一致） */
  readonly topBg: string;
  /** 键帽文字与描边基准色（与 --qp-cat-N-fg 一致） */
  readonly textFg: string;
  /** 同色相柔和边框色（与 CSS color-mix 边框一致） */
  readonly border: string;
  /** 同色相暗一档机械裙边色（与 CSS color-mix 裙边一致） */
  readonly skirt: string;
}

/**
 * 根据分类色板槽位（或自定义十六进制色）与主题计算键帽顶面、柔和边框与暗一档机械裙边色。
 * 与前端 `theme.css` / `embed.css` 中的 `color-mix(in srgb, ...)` 公式严格同源。
 */
export function resolveCategoryKeycapSurface(
  catBgHex: string,
  catFgHex: string,
  theme: "light" | "dark" = "light",
  darkStageBgHex: string = DEFAULT_DARK_STAGE_BG_HEX,
): CategoryKeycapSurface {
  const topBg = normalizeHexColor(catBgHex);
  const textFg = normalizeHexColor(catFgHex);
  if (theme === "dark") {
    const { borderBgPct, skirtBgPct } = KEYCAP_SURFACE_MIX_WEIGHTS.dark;
    return {
      topBg,
      textFg,
      border: mixSrgbHex(topBg, borderBgPct, textFg),
      skirt: mixSrgbHex(topBg, skirtBgPct, normalizeHexColor(darkStageBgHex)),
    };
  }
  const { borderBgPct, skirtBgPct } = KEYCAP_SURFACE_MIX_WEIGHTS.light;
  return {
    topBg,
    textFg,
    border: mixSrgbHex(topBg, borderBgPct, textFg),
    skirt: mixSrgbHex(topBg, skirtBgPct, textFg),
  };
}

/**
 * 若给定 hex 命中内置 12 档高对比分类色板（匹配 lightFg 或 darkFg），返回对应槽位索引 0..11；否则返回 -1。
 */
export function findCategoryPaletteSlotByHex(hex: string): number {
  if (!isValidHexColor(hex)) return -1;
  const normalized = normalizeHexColor(hex);
  return CATEGORY_PALETTE_12.findIndex(
    (slot) =>
      slot.lightFg.toLowerCase() === normalized ||
      slot.darkFg.toLowerCase() === normalized,
  );
}

/**
 * 解析指定分类名在给定主题下的默认或自定义键帽表面色。
 * 若分类名为空则返回 null。
 */
export function resolveBindingCategorySurface(
  category: string,
  theme: "light" | "dark",
  options?: {
    readonly categoryColors?: Readonly<Record<string, string>>;
    readonly slotOverride?: number;
    readonly darkStageBgHex?: string;
    readonly keyBgHex?: string;
  },
): CategoryKeycapSurface | null {
  const trimmed = category.trim();
  if (!trimmed) return null;

  const rawCustom = options?.categoryColors?.[trimmed];
  if (rawCustom && isValidHexColor(rawCustom)) {
    const customHex = normalizeHexColor(rawCustom);
    const matchedSlot = findCategoryPaletteSlotByHex(customHex);
    if (matchedSlot >= 0) {
      const paletteSlot = CATEGORY_PALETTE_12[matchedSlot]!;
      return resolveCategoryKeycapSurface(
        theme === "dark" ? paletteSlot.darkBg : paletteSlot.lightBg,
        theme === "dark" ? paletteSlot.darkFg : paletteSlot.lightFg,
        theme,
        options?.darkStageBgHex ?? DEFAULT_DARK_STAGE_BG_HEX,
      );
    }
    const baseBg = options?.keyBgHex ?? (theme === "dark" ? "#2d2d2d" : "#ffffff");
    const bg =
      theme === "dark"
        ? mixSrgbHex(customHex, 28, baseBg)
        : mixSrgbHex(customHex, 14, baseBg);
    const rawFg =
      theme === "dark" ? mixSrgbHex(customHex, 58, "#ffffff") : customHex;
    const fg = ensureContrastTextHex(rawFg, bg, theme, 4.5);
    return resolveCategoryKeycapSurface(
      bg,
      fg,
      theme,
      options?.darkStageBgHex ?? DEFAULT_DARK_STAGE_BG_HEX,
    );
  }

  const slot =
    typeof options?.slotOverride === "number" &&
    options.slotOverride >= 0 &&
    options.slotOverride < CATEGORY_SLOT_COUNT
      ? options.slotOverride
      : resolveCategorySlot(trimmed);
  const paletteSlot = CATEGORY_PALETTE_12[slot] ?? CATEGORY_PALETTE_12[0]!;
  return resolveCategoryKeycapSurface(
    theme === "dark" ? paletteSlot.darkBg : paletteSlot.lightBg,
    theme === "dark" ? paletteSlot.darkFg : paletteSlot.lightFg,
    theme,
    options?.darkStageBgHex ?? DEFAULT_DARK_STAGE_BG_HEX,
  );
}
