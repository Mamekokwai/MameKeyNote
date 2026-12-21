import {
  clampKeycapRadius,
  clampKeyGap,
  clampListColumns,
  clampSparseLayerThreshold,
  DEFAULT_KEYCAP_RADIUS,
  DEFAULT_KEY_GAP,
  DEFAULT_LIST_COLUMNS,
  DEFAULT_SPARSE_LAYER_THRESHOLD,
  type AppLocale,
  type BoundKeyVisualStyle,
  type ExportSvgTheme,
  type KeycapVisualStyle,
  type ListItemVisualStyle,
} from "@mamekeynote/core";

export type ExportImageScale = 1 | 2 | 3;
export type ExportImageTheme = "auto" | "light" | "dark";
export type DefaultEmbedView = "keyboard-and-list" | "keyboard-only";

export interface FontSetting {
  readonly family: string;
  readonly sizePx: number;
}

const CSS_GENERIC_FONT_FAMILIES = new Set([
  "serif",
  "sans-serif",
  "monospace",
  "cursive",
  "fantasy",
  "system-ui",
  "ui-serif",
  "ui-sans-serif",
  "ui-monospace",
  "ui-rounded",
  "emoji",
  "math",
  "fangsong",
  "inherit",
]);

/**
 * 将用户选择或手动输入的字体名安全包装为 CSS font-family 栈（支持中文名与含空格字体名）。
 */
export function formatCssFontStack(family: string, fallback: string): string {
  const trimmed = family.trim();
  if (!trimmed) return fallback;
  const parts = trimmed
    .split(",")
    .map((segment) => {
      const cleaned = segment.trim().replace(/^["']+|["']+$/g, "").replace(/"/g, "");
      if (!cleaned) return "";
      if (
        CSS_GENERIC_FONT_FAMILIES.has(cleaned.toLowerCase()) ||
        cleaned.startsWith("var(")
      ) {
        return cleaned;
      }
      return `"${cleaned}"`;
    })
    .filter(Boolean);
  return parts.length > 0 ? `${parts.join(", ")}, ${fallback}` : fallback;
}

/**
 * 可跨端导入/导出的个性化视觉子集（Obsidian / 桌面端 / 网页端通用）。
 */
export interface PersonalizationVisualSettings {
  readonly keycapStyle: KeycapVisualStyle;
  readonly boundKeyStyle: BoundKeyVisualStyle;
  readonly keycapRadius: number;
  readonly keyGap: number;
  readonly listItemStyle: ListItemVisualStyle;
  readonly omitModifierPrefix: boolean;
  readonly showCategoryDot: boolean;
  readonly showLayerCounts: boolean;
  readonly fourCharMode: boolean;
  readonly showSubLabels: boolean;
  readonly compactMode: boolean;
  readonly sparseLayerCompact: boolean;
  readonly sparseLayerThreshold: number;
  readonly compactList: boolean;
  readonly listColumns: number;
  readonly showNotes: boolean;
  readonly keyLabelFont: FontSetting;
  readonly keyActionFont: FontSetting;
  readonly listFont: FontSetting;
}

export interface PersonalizationPreset {
  readonly id: "quiet-pro" | "mechanical" | "blueprint" | "soft-pill";
  readonly nameZh: string;
  readonly nameEn: string;
  readonly descZh: string;
  readonly descEn: string;
  readonly patch: Pick<
    DeviceSettings,
    | "keycapStyle"
    | "boundKeyStyle"
    | "keycapRadius"
    | "keyGap"
    | "listItemStyle"
    | "showCategoryDot"
    | "omitModifierPrefix"
  >;
}

export const PERSONALIZATION_PRESETS: readonly PersonalizationPreset[] = [
  {
    id: "quiet-pro",
    nameZh: "经典克制",
    nameEn: "Quiet Pro",
    descZh: "扁平键帽 · 实心高亮 · 6px 圆角",
    descEn: "Flat keycaps · Solid bound keys · 6px radius",
    patch: {
      keycapStyle: "flat",
      boundKeyStyle: "solid",
      keycapRadius: 6,
      keyGap: 2,
      listItemStyle: "card",
      showCategoryDot: true,
      omitModifierPrefix: true,
    },
  },
  {
    id: "mechanical",
    nameZh: "拟真机械",
    nameEn: "Mechanical",
    descZh: "立体 PBT 键帽裙边 · 柔和填色 · 清晰触感",
    descEn: "Sculpted PBT keycap skirt · Crisp tactile depth",
    patch: {
      keycapStyle: "sculpted",
      boundKeyStyle: "solid",
      keycapRadius: 6,
      keyGap: 2,
      listItemStyle: "card",
      showCategoryDot: true,
      omitModifierPrefix: true,
    },
  },
  {
    id: "blueprint",
    nameZh: "极简蓝图",
    nameEn: "Blueprint",
    descZh: "线框键帽 · 底部色条 · 4px 硬朗圆角 · 极简列表",
    descEn: "Outlined keys · Accent bar · Crisp 4px corners · Minimal list",
    patch: {
      keycapStyle: "outlined",
      boundKeyStyle: "accent-bar",
      keycapRadius: 4,
      keyGap: 2,
      listItemStyle: "minimal",
      showCategoryDot: true,
      omitModifierPrefix: true,
    },
  },
  {
    id: "soft-pill",
    nameZh: "柔和胶囊",
    nameEn: "Soft Pill",
    descZh: "护眼浅底描边 · 10px 柔和圆角 · 胶囊列表",
    descEn: "Tinted bound keys · Soft 10px corners · Pill list",
    patch: {
      keycapStyle: "flat",
      boundKeyStyle: "tinted",
      keycapRadius: 10,
      keyGap: 3,
      listItemStyle: "pill",
      showCategoryDot: true,
      omitModifierPrefix: true,
    },
  },
];

/**
 * 设备级本地设置（按设备持久化，绝不写入随仓库同步的 data.json 或快捷键 JSON）。
 * 升级时仅对缺失的新字段填充默认值，严格保留用户已保存的任何旧设置，绝不覆盖。
 */
export interface DeviceSettings {
  readonly locale: AppLocale;
  readonly dataDir: string;
  readonly defaultView: DefaultEmbedView;
  readonly compactMode: boolean;
  /** 少量快捷键时紧凑显示：开启后且本层绑定数 <= sparseLayerThreshold 时只渲染已绑定键 */
  readonly sparseLayerCompact: boolean;
  /** 稀疏层判定阈值（1–12，默认 6） */
  readonly sparseLayerThreshold: number;
  /** 紧凑列表：默认开启，按内容自适应宽度流式排布；关闭则按 listColumns 列对齐 */
  readonly compactList: boolean;
  /** 列对齐模式下的列表列数（1–6，默认 2） */
  readonly listColumns: number;
  readonly showNotes: boolean;
  /** 双排模式：键帽展示前 4 中文字（上2下2）或两词英文（一上一下）；关闭恢复单行 */
  readonly fourCharMode: boolean;
  /** 键帽副符号（如 ! @ #）：默认隐藏，开启后统一以弱化灰色显示。 */
  readonly showSubLabels: boolean;
  readonly exportScale: ExportImageScale;
  /** 默认导出背景：默认自动跟随当前深浅色主题，也可固定浅色/深色 */
  readonly exportTheme: ExportImageTheme;
  readonly keyLabelFont: FontSetting;
  readonly keyActionFont: FontSetting;
  readonly listFont: FontSetting;
  /** 组合键层列表中省略前置修饰键，统一显示 `+ A` 节省横向空间 */
  readonly omitModifierPrefix: boolean;
  /** 键帽造型：扁平 / 拟真机械 / 极简线框 */
  readonly keycapStyle: KeycapVisualStyle;
  /** 已绑定键样式：实心 / 浅底描边 / 底部色条 */
  readonly boundKeyStyle: BoundKeyVisualStyle;
  /** 键帽圆角（2–12 px，默认 6） */
  readonly keycapRadius: number;
  /** 按键间距档位（1–5，默认 2） */
  readonly keyGap: number;
  /** 快捷键列表项样式：卡片 / 胶囊 / 极简 */
  readonly listItemStyle: ListItemVisualStyle;
  /** 快捷键列表项是否显示分类色圆点 */
  readonly showCategoryDot: boolean;
  /** 层标题是否展示该层快捷键条数统计 */
  readonly showLayerCounts: boolean;
}

export const DEFAULT_DEVICE_SETTINGS: DeviceSettings = {
  locale: "auto",
  dataDir: "MameKeyNote",
  defaultView: "keyboard-and-list",
  compactMode: true,
  sparseLayerCompact: true,
  sparseLayerThreshold: DEFAULT_SPARSE_LAYER_THRESHOLD,
  compactList: true,
  listColumns: DEFAULT_LIST_COLUMNS,
  showNotes: true,
  fourCharMode: true,
  showSubLabels: false,
  exportScale: 2,
  exportTheme: "auto",
  keyLabelFont: { family: "", sizePx: 14 },
  keyActionFont: { family: "", sizePx: 10 },
  listFont: { family: "", sizePx: 12 },
  omitModifierPrefix: true,
  keycapStyle: "flat",
  boundKeyStyle: "solid",
  keycapRadius: DEFAULT_KEYCAP_RADIUS,
  keyGap: DEFAULT_KEY_GAP,
  listItemStyle: "card",
  showCategoryDot: true,
  showLayerCounts: true,
};

export function resolveExportTheme(
  pref: ExportImageTheme,
  hostVariant?: ExportSvgTheme,
): ExportSvgTheme {
  if (pref === "light" || pref === "dark") {
    return pref;
  }
  if (hostVariant === "light" || hostVariant === "dark") {
    return hostVariant;
  }
  if (typeof document !== "undefined") {
    if (
      document.body?.classList.contains("theme-dark") ||
      document.documentElement?.dataset.theme === "dark"
    ) {
      return "dark";
    }
    if (
      document.body?.classList.contains("theme-light") ||
      document.documentElement?.dataset.theme === "light"
    ) {
      return "light";
    }
  }
  if (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function"
  ) {
    try {
      return window.matchMedia("(prefers-color-scheme: dark)").matches
        ? "dark"
        : "light";
    } catch {
      return "light";
    }
  }
  return "light";
}

function buildStorageKey(scopeId: string): string {
  return `mamekeynote.device-settings.v1:${scopeId || "default"}`;
}

function normalizeFont(
  input: Partial<FontSetting> | undefined,
  fallback: FontSetting,
): FontSetting {
  const family =
    typeof input?.family === "string" ? input.family.trim() : fallback.family;
  const rawSize = input?.sizePx;
  const sizePx =
    typeof rawSize === "number" &&
    Number.isFinite(rawSize) &&
    rawSize >= 8 &&
    rawSize <= 32
      ? Math.round(rawSize)
      : fallback.sizePx;
  return { family, sizePx };
}

function isKeycapVisualStyle(v: unknown): v is KeycapVisualStyle {
  return v === "flat" || v === "sculpted" || v === "outlined";
}

function isBoundKeyVisualStyle(v: unknown): v is BoundKeyVisualStyle {
  return v === "solid" || v === "tinted" || v === "accent-bar";
}

function isListItemVisualStyle(v: unknown): v is ListItemVisualStyle {
  return v === "pill" || v === "card" || v === "minimal";
}

/**
 * 将持久化片段无损归并为完整 DeviceSettings：
 * 已保存的旧字段原样保留，仅对缺失的新字段填充默认值，保证升级永不覆盖用户配置。
 */
export function normalizeDeviceSettings(
  parsed: Partial<DeviceSettings> | null | undefined,
): DeviceSettings {
  if (!parsed || typeof parsed !== "object") {
    return {
      ...DEFAULT_DEVICE_SETTINGS,
      keyLabelFont: { ...DEFAULT_DEVICE_SETTINGS.keyLabelFont },
      keyActionFont: { ...DEFAULT_DEVICE_SETTINGS.keyActionFont },
      listFont: { ...DEFAULT_DEVICE_SETTINGS.listFont },
    };
  }
  return {
    locale:
      parsed.locale === "zh" ||
      parsed.locale === "en" ||
      parsed.locale === "auto"
        ? parsed.locale
        : DEFAULT_DEVICE_SETTINGS.locale,
    dataDir:
      typeof parsed.dataDir === "string" && parsed.dataDir.trim().length > 0
        ? parsed.dataDir.trim().replace(/\\/g, "/").replace(/^\/+|\/+$/g, "")
        : DEFAULT_DEVICE_SETTINGS.dataDir,
    defaultView:
      parsed.defaultView === "keyboard-only"
        ? "keyboard-only"
        : parsed.defaultView === "keyboard-and-list"
          ? "keyboard-and-list"
          : DEFAULT_DEVICE_SETTINGS.defaultView,
    compactMode:
      typeof parsed.compactMode === "boolean"
        ? parsed.compactMode
        : DEFAULT_DEVICE_SETTINGS.compactMode,
    sparseLayerCompact:
      typeof parsed.sparseLayerCompact === "boolean"
        ? parsed.sparseLayerCompact
        : DEFAULT_DEVICE_SETTINGS.sparseLayerCompact,
    sparseLayerThreshold: clampSparseLayerThreshold(parsed.sparseLayerThreshold),
    compactList:
      typeof parsed.compactList === "boolean"
        ? parsed.compactList
        : DEFAULT_DEVICE_SETTINGS.compactList,
    listColumns: clampListColumns(parsed.listColumns),
    showNotes:
      typeof parsed.showNotes === "boolean"
        ? parsed.showNotes
        : DEFAULT_DEVICE_SETTINGS.showNotes,
    fourCharMode:
      typeof parsed.fourCharMode === "boolean"
        ? parsed.fourCharMode
        : DEFAULT_DEVICE_SETTINGS.fourCharMode,
    showSubLabels:
      typeof parsed.showSubLabels === "boolean"
        ? parsed.showSubLabels
        : DEFAULT_DEVICE_SETTINGS.showSubLabels,
    exportScale:
      parsed.exportScale === 1 ||
      parsed.exportScale === 2 ||
      parsed.exportScale === 3
        ? parsed.exportScale
        : DEFAULT_DEVICE_SETTINGS.exportScale,
    exportTheme:
      parsed.exportTheme === "dark" ||
      parsed.exportTheme === "light" ||
      parsed.exportTheme === "auto"
        ? parsed.exportTheme
        : DEFAULT_DEVICE_SETTINGS.exportTheme,
    keyLabelFont: normalizeFont(
      parsed.keyLabelFont,
      DEFAULT_DEVICE_SETTINGS.keyLabelFont,
    ),
    keyActionFont: normalizeFont(
      parsed.keyActionFont,
      DEFAULT_DEVICE_SETTINGS.keyActionFont,
    ),
    listFont: normalizeFont(parsed.listFont, DEFAULT_DEVICE_SETTINGS.listFont),
    omitModifierPrefix:
      typeof parsed.omitModifierPrefix === "boolean"
        ? parsed.omitModifierPrefix
        : DEFAULT_DEVICE_SETTINGS.omitModifierPrefix,
    keycapStyle: isKeycapVisualStyle(parsed.keycapStyle)
      ? parsed.keycapStyle
      : DEFAULT_DEVICE_SETTINGS.keycapStyle,
    boundKeyStyle: isBoundKeyVisualStyle(parsed.boundKeyStyle)
      ? parsed.boundKeyStyle
      : DEFAULT_DEVICE_SETTINGS.boundKeyStyle,
    keycapRadius: clampKeycapRadius(parsed.keycapRadius),
    keyGap: clampKeyGap(parsed.keyGap),
    listItemStyle: isListItemVisualStyle(parsed.listItemStyle)
      ? parsed.listItemStyle
      : DEFAULT_DEVICE_SETTINGS.listItemStyle,
    showCategoryDot:
      typeof parsed.showCategoryDot === "boolean"
        ? parsed.showCategoryDot
        : DEFAULT_DEVICE_SETTINGS.showCategoryDot,
    showLayerCounts:
      typeof parsed.showLayerCounts === "boolean"
        ? parsed.showLayerCounts
        : DEFAULT_DEVICE_SETTINGS.showLayerCounts,
  };
}

export function matchPersonalizationPreset(
  settings: DeviceSettings,
): PersonalizationPreset["id"] | null {
  for (const preset of PERSONALIZATION_PRESETS) {
    const p = preset.patch;
    if (
      settings.keycapStyle === p.keycapStyle &&
      settings.boundKeyStyle === p.boundKeyStyle &&
      settings.keycapRadius === p.keycapRadius &&
      settings.keyGap === p.keyGap &&
      settings.listItemStyle === p.listItemStyle &&
      settings.showCategoryDot === p.showCategoryDot &&
      settings.omitModifierPrefix === p.omitModifierPrefix
    ) {
      return preset.id;
    }
  }
  return null;
}

export function exportPersonalizationJson(settings: DeviceSettings): string {
  const payload: {
    schema: "mamekeynote.personalization.v1";
    settings: PersonalizationVisualSettings;
  } = {
    schema: "mamekeynote.personalization.v1",
    settings: {
      keycapStyle: settings.keycapStyle,
      boundKeyStyle: settings.boundKeyStyle,
      keycapRadius: settings.keycapRadius,
      keyGap: settings.keyGap,
      listItemStyle: settings.listItemStyle,
      omitModifierPrefix: settings.omitModifierPrefix,
      showCategoryDot: settings.showCategoryDot,
      showLayerCounts: settings.showLayerCounts,
      fourCharMode: settings.fourCharMode,
      showSubLabels: settings.showSubLabels,
      compactMode: settings.compactMode,
      sparseLayerCompact: settings.sparseLayerCompact,
      sparseLayerThreshold: settings.sparseLayerThreshold,
      compactList: settings.compactList,
      listColumns: settings.listColumns,
      showNotes: settings.showNotes,
      keyLabelFont: { ...settings.keyLabelFont },
      keyActionFont: { ...settings.keyActionFont },
      listFont: { ...settings.listFont },
    },
  };
  return JSON.stringify(payload, null, 2);
}

export function parsePersonalizationJson(
  raw: string,
): Partial<DeviceSettings> | null {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return null;
    }
    const record = parsed as Record<string, unknown>;
    const source =
      record.schema === "mamekeynote.personalization.v1" &&
      record.settings &&
      typeof record.settings === "object"
        ? (record.settings as Partial<DeviceSettings>)
        : (record as Partial<DeviceSettings>);
    const patch: Record<string, unknown> = {};
    if (isKeycapVisualStyle(source.keycapStyle)) {
      patch.keycapStyle = source.keycapStyle;
    }
    if (isBoundKeyVisualStyle(source.boundKeyStyle)) {
      patch.boundKeyStyle = source.boundKeyStyle;
    }
    if (typeof source.keycapRadius === "number") {
      patch.keycapRadius = clampKeycapRadius(source.keycapRadius);
    }
    if (typeof source.keyGap === "number") {
      patch.keyGap = clampKeyGap(source.keyGap);
    }
    if (isListItemVisualStyle(source.listItemStyle)) {
      patch.listItemStyle = source.listItemStyle;
    }
    for (const boolKey of [
      "omitModifierPrefix",
      "showCategoryDot",
      "showLayerCounts",
      "fourCharMode",
      "showSubLabels",
      "compactMode",
      "sparseLayerCompact",
      "compactList",
      "showNotes",
    ] as const) {
      if (typeof source[boolKey] === "boolean") {
        patch[boolKey] = source[boolKey];
      }
    }
    if (typeof source.sparseLayerThreshold === "number") {
      patch.sparseLayerThreshold = clampSparseLayerThreshold(
        source.sparseLayerThreshold,
      );
    }
    if (typeof source.listColumns === "number") {
      patch.listColumns = clampListColumns(source.listColumns);
    }
    if (source.keyLabelFont && typeof source.keyLabelFont === "object") {
      patch.keyLabelFont = normalizeFont(
        source.keyLabelFont,
        DEFAULT_DEVICE_SETTINGS.keyLabelFont,
      );
    }
    if (source.keyActionFont && typeof source.keyActionFont === "object") {
      patch.keyActionFont = normalizeFont(
        source.keyActionFont,
        DEFAULT_DEVICE_SETTINGS.keyActionFont,
      );
    }
    if (source.listFont && typeof source.listFont === "object") {
      patch.listFont = normalizeFont(
        source.listFont,
        DEFAULT_DEVICE_SETTINGS.listFont,
      );
    }
    return Object.keys(patch).length > 0
      ? (patch as Partial<DeviceSettings>)
      : null;
  } catch {
    return null;
  }
}

/**
 * 读取旧版直接存在 window.localStorage 里的设备设置（仅在存在旧数据时返回，否则返回 null）。
 * 供 Obsidian 端平滑迁移至 app.loadLocalStorage / app.saveLocalStorage，确保升级绝不丢失老用户设置。
 */
export function loadLegacyDeviceSettingsIfPresent(
  scopeId = "default",
): DeviceSettings | null {
  if (
    typeof window === "undefined" ||
    typeof window.localStorage === "undefined"
  ) {
    return null;
  }
  try {
    const raw = window.localStorage.getItem(buildStorageKey(scopeId));
    if (!raw) return null;
    return normalizeDeviceSettings(JSON.parse(raw) as Partial<DeviceSettings>);
  } catch {
    return null;
  }
}

export function loadDeviceSettings(scopeId = "default"): DeviceSettings {
  if (
    typeof window === "undefined" ||
    typeof window.localStorage === "undefined"
  ) {
    return normalizeDeviceSettings(null);
  }
  try {
    const raw = window.localStorage.getItem(buildStorageKey(scopeId));
    if (!raw) return normalizeDeviceSettings(null);
    return normalizeDeviceSettings(JSON.parse(raw) as Partial<DeviceSettings>);
  } catch {
    return normalizeDeviceSettings(null);
  }
}

export function saveDeviceSettings(
  settings: DeviceSettings,
  scopeId = "default",
): void {
  if (
    typeof window === "undefined" ||
    typeof window.localStorage === "undefined"
  ) {
    return;
  }
  try {
    window.localStorage.setItem(
      buildStorageKey(scopeId),
      JSON.stringify(settings),
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function resetDeviceSettings(scopeId = "default"): DeviceSettings {
  const defaults = normalizeDeviceSettings(null);
  saveDeviceSettings(defaults, scopeId);
  return defaults;
}
