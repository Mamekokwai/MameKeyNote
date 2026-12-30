import {
  clampKeycapRadius,
  clampKeyGap,
  clampListColumns,
  clampReferenceWindowScale,
  clampSparseLayerThreshold,
  DEFAULT_KEYCAP_GRID_CONFIG,
  DEFAULT_KEYCAP_RADIUS,
  DEFAULT_KEY_GAP,
  DEFAULT_LAYER_LIST_VIEW_OPTIONS,
  DEFAULT_LIST_COLUMNS,
  DEFAULT_SEARCH_BINDING_SCOPES,
  DEFAULT_SPARSE_LAYER_THRESHOLD,
  normalizeKeycapGridConfig,
  normalizeLayerListViewOptions,
  type AppLocale,
  type BoundKeyVisualStyle,
  type ExportSvgTheme,
  type KeycapGridConfig,
  type KeyboardScalePreset,
  type KeycapVisualStyle,
  type LayerListViewOptions,
  type ListItemVisualStyle,
  type ProcessMatchPreference,
  type SearchBindingScopes,
} from "@mamekeynote/core";

export type ExportImageScale = 1 | 2 | 3;
export type ExportImageTheme = "auto" | "light" | "dark";
export type DefaultEmbedView = "keyboard-and-list" | "keyboard-only";

export type NavPosition = "side" | "top";
export type UiMotionPreference = "auto" | "on" | "off";
/** 桌面端点击关闭按钮时的行为：ask=弹窗询问（首次默认），tray=最小化到托盘，exit=直接退出 */
export type CloseWindowBehavior = "ask" | "tray" | "exit";

/** 全局基础字号范围（px）：11–18，默认 13（等比派生基准）。 */
export const MIN_UI_FONT_SIZE = 11;
export const MAX_UI_FONT_SIZE = 18;
export const DEFAULT_UI_FONT_SIZE = 13;

/** 界面缩放范围（%）：80–150，默认 100。 */
export const MIN_UI_SCALE = 80;
export const MAX_UI_SCALE = 150;
export const DEFAULT_UI_SCALE = 100;

/** 非有限数回退默认字号，四舍五入后钳制到 11..18。 */
export function clampUiFontSize(v: unknown): number {
  if (typeof v !== "number" || !Number.isFinite(v)) {
    return DEFAULT_UI_FONT_SIZE;
  }
  return Math.min(
    MAX_UI_FONT_SIZE,
    Math.max(MIN_UI_FONT_SIZE, Math.round(v)),
  );
}

/** 非有限数回退默认缩放，四舍五入后钳制到 80..150。 */
export function clampUiScale(v: unknown): number {
  if (typeof v !== "number" || !Number.isFinite(v)) {
    return DEFAULT_UI_SCALE;
  }
  return Math.min(MAX_UI_SCALE, Math.max(MIN_UI_SCALE, Math.round(v)));
}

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
  readonly compactModifierBadge: boolean;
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
  readonly uiFontFamily: string;
  readonly monoFontFamily: string;
  readonly uiFontSize: number;
  readonly uiScale: number;
  readonly navPosition: NavPosition;
  readonly navExpanded: boolean;
  readonly keyboardScale: KeyboardScalePreset;
  readonly keycapGrid: KeycapGridConfig;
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
    descZh: "线框键帽 · 分类色描边 · 4px 硬朗圆角 · 极简列表",
    descEn: "Outlined keys · Colored border · Crisp 4px corners · Minimal list",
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
  /** 本层快捷键列表分组与排序设置（按设备持久化，同步到工作台、内嵌/商店预览与导出图片） */
  readonly listViewOptions: LayerListViewOptions;
  readonly showNotes: boolean;
  /** 双排模式：键帽展示前 4 中文字（上2下2）或两词英文（一上一下）；关闭恢复单行 */
  readonly fourCharMode: boolean;
  /** 搜索时键帽右上角跨层修饰键徽标是否简化为首字母（默认开启 true） */
  readonly compactModifierBadge: boolean;
  /** 键帽副符号（如 ! @ #）：默认隐藏，开启后统一以弱化灰色显示。 */
  readonly showSubLabels: boolean;
  /** 非基础配列层视图下，是否在透明穿透键上重复标注基础层快捷键（默认关闭 false） */
  readonly showTransparentBindings: boolean;
  /** 鼠标按键是否默认使用矢量鼠标图标（默认开启 true；关闭后显示文字名称） */
  readonly showMouseIcons: boolean;
  /** 工作台分类胶囊栏是否折叠（默认展开 false，由设备设置持久化） */
  readonly categoryBarCollapsed: boolean;
  /** 已选择“永久忽略”旧版固件占位键提示的自定义配列 ID 列表 */
  readonly dismissedLegacyNoticeLayoutIds: readonly string[];
  /** 工作台顶栏搜索对象开关（描述 / 分类 / 键值，不互斥） */
  readonly searchScopes: SearchBindingScopes;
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
  /** 全局界面字体（空字符串表示系统主题默认字体） */
  readonly uiFontFamily: string;
  /** 全局等宽字体（键码、路径、快捷键胶囊） */
  readonly monoFontFamily: string;
  /** 全局基础字号（11–18 px，默认 13 px，按比例派生各级文字大小） */
  readonly uiFontSize: number;
  /** 界面缩放百分比（80–150%，默认 100%） */
  readonly uiScale: number;
  /** 导航栏位置：侧边伸缩轨或顶部标签栏 */
  readonly navPosition: NavPosition;
  /** 侧边导航栏是否展开显示名称 */
  readonly navExpanded: boolean;
  /** 界面动画开关：自动跟随系统减弱动画设置，或显式开启/关闭 */
  readonly uiMotion: UiMotionPreference;
  /** 键盘物理 1u 固定基准尺寸档位：small(44px) / medium(54px) / large(64px) */
  readonly keyboardScale: KeyboardScalePreset;
  /** 键帽 N×N 等分网格排版配置（当前激活档位镜像） */
  readonly keycapGrid: KeycapGridConfig;
  /** 小 / 中 / 大三套独立键帽配置档案（切换档位时自动保存旧档并加载目标档位的字体、字号、排布、圆角与间距） */
  readonly keycapProfiles: Readonly<Record<KeyboardScalePreset, KeycapScaleProfile>>;
  /** 是否开启自动历史快照（桌面端默认开启，Obsidian 端默认关闭） */
  readonly autoSnapshotEnabled: boolean;
  /** 单软件最多保留的历史快照份数（5–100，默认 20） */
  readonly autoSnapshotMaxCount: number;
  /** 历史快照目录总容量上限（MB，5–200，默认 20） */
  readonly autoSnapshotMaxTotalMb: number;
  /** 查阅窗口：顶部菜单栏透明度（0–100，默认 100） */
  readonly referenceHeaderOpacity: number;
  /** 查阅窗口：键盘底板/容器透明度（0–100，默认 100；不作用于键帽） */
  readonly referenceContainerOpacity: number;
  /** 查阅窗口：键帽透明度（0–100，默认 100） */
  readonly referenceKeycapOpacity: number;
  /** 查阅窗口：未绑定键帽有效底色下限（0–100，默认 15） */
  readonly referenceUnboundKeycapMinOpacity: number;
  /** 查阅窗口：已绑定键帽有效底色下限（0–100，默认 60） */
  readonly referenceBoundKeycapMinOpacity: number;
  /** 查阅窗口：是否显示容器外框与系统阴影（默认开启；底板或顶栏为 0% 时自动收起系统阴影） */
  readonly referenceShowFrame: boolean;
  /** 查阅窗口：Windows 10/11 原生毛玻璃模式（none / acrylic，默认关闭） */
  readonly referenceWindowEffect: "none" | "acrylic";
  /** 查阅窗口：毛玻璃磨砂浓度（0–100，默认 35；0% 为极淡纯透毛玻璃，不会关闭模糊） */
  readonly referenceFrostStrength: number;
  /** 查阅窗口：毛玻璃高斯模糊半径（0–30px，默认 14；驱动 WinRT HostBackdropBrush GPU 高斯模糊） */
  readonly referenceFrostBlurRadius: number;
  /** 查阅窗口：毛玻璃独立透明度（0–100，默认 100；与全局透明度叠乘直接淡出模糊层本身） */
  readonly referenceFrostOpacity: number;
  /** 查阅窗口：毛玻璃模糊风格（acrylic 亚克力强磨砂 / blur 柔和通透模糊） */
  readonly referenceFrostStyle: "acrylic" | "blur";
  /** 查阅窗口：毛玻璃色调（auto 跟随主题 / light 浅白 / dark 深烟） */
  readonly referenceFrostTint: "auto" | "light" | "dark";
  /** 查阅窗口：毛玻璃窗口圆角（round 大圆角 / small 小圆角 / square 直角） */
  readonly referenceFrostCorner: "round" | "small" | "square";
  /** 查阅窗口：顶部菜单栏独立毛玻璃配置 */
  readonly referenceHeaderGlass: ReferenceLayerGlass;
  /** 查阅窗口：键帽独立毛玻璃配置 */
  readonly referenceKeycapGlass: ReferenceLayerGlass;
  /** 查阅窗口：按压显示开关（开启后所有物理按键按下时实时高亮，支持多键同时显示） */
  readonly referenceLiveKeyPress: boolean;
  /** 查阅窗口：拖到屏幕左右边缘时自动收成细条/半截胶囊（默认关闭） */
  readonly referenceEdgeDock: boolean;
  /** 查阅窗口：贴边收起样式（strip 细条 / half-pill 露出半截胶囊，默认 half-pill） */
  readonly referenceEdgeDockStyle: "strip" | "half-pill";
  /** 查阅窗口：用户手动消歧后记住的「前台进程 exe -> 目标键位表」最高优先级映射 */
  readonly referenceProcessPreferences: Readonly<
    Record<string, ProcessMatchPreference>
  >;
  /** 查阅窗口：按软件名独立的覆盖外观配置（当用户选择「仅当前软件」时写入） */
  readonly referencePerAppAppearance: Readonly<
    Record<string, ReferencePerAppAppearance>
  >;
  /** 启动桌面端时是否自动检查并后台下载新版本（默认开启 true） */
  readonly autoCheckUpdates: boolean;
  /** 桌面端点击关闭窗口时的行为（ask=每次询问，tray=最小化到托盘，exit=直接退出） */
  readonly closeWindowBehavior: CloseWindowBehavior;
  /** 桌面端编辑窗口系统阴影开关（默认开启；关闭后自动增强外边框以清晰区分窗口边界） */
  readonly editorWindowShadow: boolean;
}

export interface KeycapScaleProfile {
  readonly keycapGrid: KeycapGridConfig;
  readonly keyLabelFont: FontSetting;
  readonly keyActionFont: FontSetting;
  readonly keycapRadius: number;
  readonly keyGap: number;
}

function makeDefaultProfileGrid(
  labelSize: number,
  symbolSize: number,
  actionSize: number,
): KeycapGridConfig {
  return {
    ...DEFAULT_KEYCAP_GRID_CONFIG,
    elements: {
      label: { ...DEFAULT_KEYCAP_GRID_CONFIG.elements.label, sizePx: labelSize },
      symbol: { ...DEFAULT_KEYCAP_GRID_CONFIG.elements.symbol, sizePx: symbolSize },
      action: { ...DEFAULT_KEYCAP_GRID_CONFIG.elements.action, sizePx: actionSize },
    },
  };
}

/**
 * 小(44px) / 中(54px) / 大(64px) 三套默认键帽档案：
 * 字号、圆角与间距均按 1u 物理尺寸精确标定，保证 4 字双行中文动作名与左上角键名不遮挡、不穿模。
 */
export const DEFAULT_KEYCAP_SCALE_PROFILES: Readonly<
  Record<KeyboardScalePreset, KeycapScaleProfile>
> = {
  small: {
    keycapGrid: makeDefaultProfileGrid(10, 9, 9),
    keyLabelFont: { family: "", sizePx: 10 },
    keyActionFont: { family: "", sizePx: 9 },
    keycapRadius: 5,
    keyGap: DEFAULT_KEY_GAP,
  },
  medium: {
    keycapGrid: makeDefaultProfileGrid(12, 10, 11),
    keyLabelFont: { family: "", sizePx: 12 },
    keyActionFont: { family: "", sizePx: 11 },
    keycapRadius: DEFAULT_KEYCAP_RADIUS,
    keyGap: DEFAULT_KEY_GAP,
  },
  large: {
    keycapGrid: makeDefaultProfileGrid(14, 11, 13),
    keyLabelFont: { family: "", sizePx: 14 },
    keyActionFont: { family: "", sizePx: 13 },
    keycapRadius: 8,
    keyGap: 3,
  },
};

export interface ReferenceLayerGlass {
  readonly enabled: boolean;
  readonly blurRadius: number;
  readonly opacity: number;
  readonly tint: "auto" | "light" | "dark";
}

export const DEFAULT_HEADER_GLASS: ReferenceLayerGlass = {
  enabled: false,
  blurRadius: 12,
  opacity: 100,
  tint: "auto",
};

export const DEFAULT_KEYCAP_GLASS: ReferenceLayerGlass = {
  enabled: false,
  blurRadius: 10,
  opacity: 100,
  tint: "auto",
};

export interface ReferencePerAppAppearance {
  readonly globalOpacity: number;
  readonly headerOpacity: number;
  readonly containerOpacity: number;
  readonly keycapOpacity: number;
  readonly windowScale: number;
  readonly showFrame: boolean;
}

export interface ResolvedReferenceAppearance extends ReferencePerAppAppearance {
  readonly isPerAppOverride: boolean;
}

/**
 * 应用设备设置补丁，并自动维护小 / 中 / 大三套独立键帽档案的切换与回写：
 * - 切换 `keyboardScale` 时：先将当前档位的字体/排布/圆角/间距保存到旧档，再加载目标档位的独立配置；
 * - 未切换档位而修改键帽属性时：同步更新到当前档位档案，确保下次切回时原样恢复。
 */
export function applyDeviceSettingsPatch(
  prev: DeviceSettings,
  patch: Partial<DeviceSettings>,
): DeviceSettings {
  const prevScale = prev.keyboardScale;
  const nextScale = patch.keyboardScale ?? prevScale;
  const prevProfiles = prev.keycapProfiles ?? DEFAULT_KEYCAP_SCALE_PROFILES;

  if (nextScale !== prevScale) {
    const savedPrevProfile: KeycapScaleProfile = {
      keycapGrid: prev.keycapGrid,
      keyLabelFont: prev.keyLabelFont,
      keyActionFont: prev.keyActionFont,
      keycapRadius: prev.keycapRadius,
      keyGap: prev.keyGap,
    };
    const targetProfile =
      patch.keycapProfiles?.[nextScale] ??
      prevProfiles[nextScale] ??
      DEFAULT_KEYCAP_SCALE_PROFILES[nextScale];

    const resolvedProfile: KeycapScaleProfile = {
      keycapGrid: patch.keycapGrid ?? targetProfile.keycapGrid,
      keyLabelFont: patch.keyLabelFont ?? targetProfile.keyLabelFont,
      keyActionFont: patch.keyActionFont ?? targetProfile.keyActionFont,
      keycapRadius: patch.keycapRadius ?? targetProfile.keycapRadius,
      keyGap: patch.keyGap ?? targetProfile.keyGap,
    };

    return {
      ...prev,
      ...patch,
      keyboardScale: nextScale,
      keycapGrid: resolvedProfile.keycapGrid,
      keyLabelFont: resolvedProfile.keyLabelFont,
      keyActionFont: resolvedProfile.keyActionFont,
      keycapRadius: resolvedProfile.keycapRadius,
      keyGap: resolvedProfile.keyGap,
      keycapProfiles: {
        ...prevProfiles,
        ...(patch.keycapProfiles ?? {}),
        [prevScale]: savedPrevProfile,
        [nextScale]: resolvedProfile,
      },
    };
  }

  const merged: DeviceSettings = { ...prev, ...patch };
  const touchedProfileField =
    patch.keycapGrid !== undefined ||
    patch.keyLabelFont !== undefined ||
    patch.keyActionFont !== undefined ||
    patch.keycapRadius !== undefined ||
    patch.keyGap !== undefined;

  if (!touchedProfileField) {
    return merged;
  }

  return {
    ...merged,
    keycapProfiles: {
      ...prevProfiles,
      ...(patch.keycapProfiles ?? {}),
      [nextScale]: {
        keycapGrid: merged.keycapGrid,
        keyLabelFont: merged.keyLabelFont,
        keyActionFont: merged.keyActionFont,
        keycapRadius: merged.keycapRadius,
        keyGap: merged.keyGap,
      },
    },
  };
}

export function resolveReferenceAppearanceForApp(
  settings: DeviceSettings,
  globalOpacity: number,
  windowScale: number,
  appName?: string | null,
): ResolvedReferenceAppearance {
  const key = appName?.trim() ?? "";
  const override = key ? settings.referencePerAppAppearance[key] : undefined;
  if (override) {
    return {
      ...override,
      isPerAppOverride: true,
    };
  }
  return {
    globalOpacity: clampReferenceLayerOpacity(globalOpacity, 25, 94),
    headerOpacity: settings.referenceHeaderOpacity,
    containerOpacity: settings.referenceContainerOpacity,
    keycapOpacity: settings.referenceKeycapOpacity,
    windowScale: clampReferenceWindowScale(windowScale),
    showFrame: settings.referenceShowFrame,
    isPerAppOverride: false,
  };
}

export function clampReferenceLayerOpacity(
  v: unknown,
  min = 0,
  fallback = 100,
): number {
  if (typeof v !== "number" || !Number.isFinite(v)) return fallback;
  return Math.min(100, Math.max(min, Math.round(v)));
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
  listViewOptions: DEFAULT_LAYER_LIST_VIEW_OPTIONS,
  showNotes: true,
  fourCharMode: true,
  compactModifierBadge: true,
  showSubLabels: false,
  showTransparentBindings: false,
  showMouseIcons: true,
  categoryBarCollapsed: false,
  dismissedLegacyNoticeLayoutIds: [],
  searchScopes: DEFAULT_SEARCH_BINDING_SCOPES,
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
  uiFontFamily: "",
  monoFontFamily: "",
  uiFontSize: DEFAULT_UI_FONT_SIZE,
  uiScale: DEFAULT_UI_SCALE,
  navPosition: "side",
  navExpanded: true,
  uiMotion: "auto",
  keyboardScale: "medium",
  keycapGrid: DEFAULT_KEYCAP_SCALE_PROFILES.medium.keycapGrid,
  keycapProfiles: DEFAULT_KEYCAP_SCALE_PROFILES,
  autoSnapshotEnabled: true,
  autoSnapshotMaxCount: 20,
  autoSnapshotMaxTotalMb: 20,
  referenceHeaderOpacity: 100,
  referenceContainerOpacity: 100,
  referenceKeycapOpacity: 100,
  referenceUnboundKeycapMinOpacity: 15,
  referenceBoundKeycapMinOpacity: 60,
  referenceShowFrame: false,
  referenceWindowEffect: "none",
  referenceFrostStrength: 35,
  referenceFrostBlurRadius: 14,
  referenceFrostOpacity: 100,
  referenceFrostStyle: "acrylic",
  referenceFrostTint: "auto",
  referenceFrostCorner: "round",
  referenceHeaderGlass: DEFAULT_HEADER_GLASS,
  referenceKeycapGlass: DEFAULT_KEYCAP_GLASS,
  referenceLiveKeyPress: false,
  referenceEdgeDock: false,
  referenceEdgeDockStyle: "half-pill",
  referenceProcessPreferences: {},
  referencePerAppAppearance: {},
  autoCheckUpdates: true,
  closeWindowBehavior: "ask",
  editorWindowShadow: true,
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

function isKeyboardScalePreset(v: unknown): v is KeyboardScalePreset {
  return v === "small" || v === "medium" || v === "large";
}

function isNavPosition(v: unknown): v is NavPosition {
  return v === "side" || v === "top";
}

function isUiMotionPreference(v: unknown): v is UiMotionPreference {
  return v === "auto" || v === "on" || v === "off";
}

function resolveMigratedKeycapGrid(
  parsed: Partial<DeviceSettings>,
  normalizedLabelFont: FontSetting,
  normalizedActionFont: FontSetting,
): KeycapGridConfig {
  if (parsed.keycapGrid !== undefined) {
    return normalizeKeycapGridConfig(parsed.keycapGrid);
  }
  const hasLegacyLabel =
    parsed.keyLabelFont !== undefined &&
    (Boolean(normalizedLabelFont.family) ||
      normalizedLabelFont.sizePx !== DEFAULT_DEVICE_SETTINGS.keyLabelFont.sizePx);
  const hasLegacyAction =
    parsed.keyActionFont !== undefined &&
    (Boolean(normalizedActionFont.family) ||
      normalizedActionFont.sizePx !== DEFAULT_DEVICE_SETTINGS.keyActionFont.sizePx);
  if (!hasLegacyLabel && !hasLegacyAction) {
    return DEFAULT_KEYCAP_GRID_CONFIG;
  }
  return {
    ...DEFAULT_KEYCAP_GRID_CONFIG,
    elements: {
      ...DEFAULT_KEYCAP_GRID_CONFIG.elements,
      ...(hasLegacyLabel
        ? {
            label: {
              ...DEFAULT_KEYCAP_GRID_CONFIG.elements.label,
              family: normalizedLabelFont.family,
              sizePx: normalizedLabelFont.sizePx,
            },
          }
        : {}),
      ...(hasLegacyAction
        ? {
            action: {
              ...DEFAULT_KEYCAP_GRID_CONFIG.elements.action,
              family: normalizedActionFont.family,
              sizePx: normalizedActionFont.sizePx,
            },
          }
        : {}),
    },
  };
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
  const normalizedLabelFont = normalizeFont(
    parsed.keyLabelFont,
    DEFAULT_DEVICE_SETTINGS.keyLabelFont,
  );
  const normalizedActionFont = normalizeFont(
    parsed.keyActionFont,
    DEFAULT_DEVICE_SETTINGS.keyActionFont,
  );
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
    listViewOptions: normalizeLayerListViewOptions(parsed.listViewOptions),
    showNotes:
      typeof parsed.showNotes === "boolean"
        ? parsed.showNotes
        : DEFAULT_DEVICE_SETTINGS.showNotes,
    fourCharMode:
      typeof parsed.fourCharMode === "boolean"
        ? parsed.fourCharMode
        : DEFAULT_DEVICE_SETTINGS.fourCharMode,
    compactModifierBadge:
      typeof parsed.compactModifierBadge === "boolean"
        ? parsed.compactModifierBadge
        : DEFAULT_DEVICE_SETTINGS.compactModifierBadge,
    showSubLabels:
      typeof parsed.showSubLabels === "boolean"
        ? parsed.showSubLabels
        : DEFAULT_DEVICE_SETTINGS.showSubLabels,
    showTransparentBindings:
      typeof parsed.showTransparentBindings === "boolean"
        ? parsed.showTransparentBindings
        : DEFAULT_DEVICE_SETTINGS.showTransparentBindings,
    showMouseIcons:
      typeof parsed.showMouseIcons === "boolean"
        ? parsed.showMouseIcons
        : DEFAULT_DEVICE_SETTINGS.showMouseIcons,
    categoryBarCollapsed:
      typeof parsed.categoryBarCollapsed === "boolean"
        ? parsed.categoryBarCollapsed
        : DEFAULT_DEVICE_SETTINGS.categoryBarCollapsed,
    dismissedLegacyNoticeLayoutIds: Array.isArray(parsed.dismissedLegacyNoticeLayoutIds)
      ? Array.from(
          new Set(
            parsed.dismissedLegacyNoticeLayoutIds.filter(
              (id): id is string => typeof id === "string" && id.trim().length > 0,
            ),
          ),
        )
      : DEFAULT_DEVICE_SETTINGS.dismissedLegacyNoticeLayoutIds,
    searchScopes:
      parsed.searchScopes && typeof parsed.searchScopes === "object"
        ? {
            description:
              typeof (parsed.searchScopes as Partial<SearchBindingScopes>).description === "boolean"
                ? (parsed.searchScopes as Partial<SearchBindingScopes>).description!
                : DEFAULT_SEARCH_BINDING_SCOPES.description,
            category:
              typeof (parsed.searchScopes as Partial<SearchBindingScopes>).category === "boolean"
                ? (parsed.searchScopes as Partial<SearchBindingScopes>).category!
                : DEFAULT_SEARCH_BINDING_SCOPES.category,
            key:
              typeof (parsed.searchScopes as Partial<SearchBindingScopes>).key === "boolean"
                ? (parsed.searchScopes as Partial<SearchBindingScopes>).key!
                : DEFAULT_SEARCH_BINDING_SCOPES.key,
          }
        : DEFAULT_SEARCH_BINDING_SCOPES,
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
    keyLabelFont: normalizedLabelFont,
    keyActionFont: normalizedActionFont,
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
    uiFontFamily:
      typeof parsed.uiFontFamily === "string"
        ? parsed.uiFontFamily.trim()
        : DEFAULT_DEVICE_SETTINGS.uiFontFamily,
    monoFontFamily:
      typeof parsed.monoFontFamily === "string"
        ? parsed.monoFontFamily.trim()
        : DEFAULT_DEVICE_SETTINGS.monoFontFamily,
    uiFontSize: clampUiFontSize(parsed.uiFontSize),
    uiScale: clampUiScale(parsed.uiScale),
    navPosition: isNavPosition(parsed.navPosition)
      ? parsed.navPosition
      : DEFAULT_DEVICE_SETTINGS.navPosition,
    navExpanded:
      typeof parsed.navExpanded === "boolean"
        ? parsed.navExpanded
        : DEFAULT_DEVICE_SETTINGS.navExpanded,
    uiMotion: isUiMotionPreference(parsed.uiMotion)
      ? parsed.uiMotion
      : DEFAULT_DEVICE_SETTINGS.uiMotion,
    keyboardScale: isKeyboardScalePreset(parsed.keyboardScale)
      ? parsed.keyboardScale
      : DEFAULT_DEVICE_SETTINGS.keyboardScale,
    keycapGrid: resolveMigratedKeycapGrid(
      parsed,
      normalizedLabelFont,
      normalizedActionFont,
    ),
    keycapProfiles: (() => {
      const activeScale: KeyboardScalePreset = isKeyboardScalePreset(
        parsed.keyboardScale,
      )
        ? parsed.keyboardScale
        : DEFAULT_DEVICE_SETTINGS.keyboardScale;
      const migratedGrid = resolveMigratedKeycapGrid(
        parsed,
        normalizedLabelFont,
        normalizedActionFont,
      );
      const rawProfiles =
        parsed.keycapProfiles && typeof parsed.keycapProfiles === "object"
          ? (parsed.keycapProfiles as Record<string, unknown>)
          : null;
      const parseOne = (scale: KeyboardScalePreset): KeycapScaleProfile => {
        const fallback = DEFAULT_KEYCAP_SCALE_PROFILES[scale];
        const raw = rawProfiles?.[scale];
        if (!raw || typeof raw !== "object") {
          if (scale === activeScale) {
            return {
              keycapGrid: migratedGrid,
              keyLabelFont: normalizedLabelFont,
              keyActionFont: normalizedActionFont,
              keycapRadius: clampKeycapRadius(parsed.keycapRadius),
              keyGap: clampKeyGap(parsed.keyGap),
            };
          }
          return fallback;
        }
        const rec = raw as Record<string, unknown>;
        const lf = normalizeFont(
          rec.keyLabelFont as Partial<FontSetting> | undefined,
          fallback.keyLabelFont,
        );
        const af = normalizeFont(
          rec.keyActionFont as Partial<FontSetting> | undefined,
          fallback.keyActionFont,
        );
        const grid =
          rec.keycapGrid && typeof rec.keycapGrid === "object"
            ? normalizeKeycapGridConfig(rec.keycapGrid)
            : fallback.keycapGrid;
        return {
          keycapGrid: grid,
          keyLabelFont: lf,
          keyActionFont: af,
          keycapRadius:
            typeof rec.keycapRadius === "number"
              ? clampKeycapRadius(rec.keycapRadius)
              : fallback.keycapRadius,
          keyGap:
            typeof rec.keyGap === "number"
              ? clampKeyGap(rec.keyGap)
              : fallback.keyGap,
        };
      };
      return {
        small: parseOne("small"),
        medium: parseOne("medium"),
        large: parseOne("large"),
      };
    })(),
    autoSnapshotEnabled:
      typeof parsed.autoSnapshotEnabled === "boolean"
        ? parsed.autoSnapshotEnabled
        : DEFAULT_DEVICE_SETTINGS.autoSnapshotEnabled,
    autoSnapshotMaxCount:
      typeof parsed.autoSnapshotMaxCount === "number" &&
      Number.isFinite(parsed.autoSnapshotMaxCount)
        ? Math.min(100, Math.max(5, Math.round(parsed.autoSnapshotMaxCount)))
        : DEFAULT_DEVICE_SETTINGS.autoSnapshotMaxCount,
    autoSnapshotMaxTotalMb:
      typeof parsed.autoSnapshotMaxTotalMb === "number" &&
      Number.isFinite(parsed.autoSnapshotMaxTotalMb)
        ? Math.min(200, Math.max(5, Math.round(parsed.autoSnapshotMaxTotalMb)))
        : DEFAULT_DEVICE_SETTINGS.autoSnapshotMaxTotalMb,
    referenceHeaderOpacity: clampReferenceLayerOpacity(
      parsed.referenceHeaderOpacity,
      0,
      DEFAULT_DEVICE_SETTINGS.referenceHeaderOpacity,
    ),
    referenceContainerOpacity: clampReferenceLayerOpacity(
      parsed.referenceContainerOpacity,
      0,
      DEFAULT_DEVICE_SETTINGS.referenceContainerOpacity,
    ),
    referenceKeycapOpacity: clampReferenceLayerOpacity(
      parsed.referenceKeycapOpacity,
      0,
      DEFAULT_DEVICE_SETTINGS.referenceKeycapOpacity,
    ),
    referenceUnboundKeycapMinOpacity: clampReferenceLayerOpacity(
      parsed.referenceUnboundKeycapMinOpacity,
      0,
      DEFAULT_DEVICE_SETTINGS.referenceUnboundKeycapMinOpacity,
    ),
    referenceBoundKeycapMinOpacity: clampReferenceLayerOpacity(
      parsed.referenceBoundKeycapMinOpacity,
      0,
      DEFAULT_DEVICE_SETTINGS.referenceBoundKeycapMinOpacity,
    ),
    referenceShowFrame:
      typeof parsed.referenceShowFrame === "boolean"
        ? parsed.referenceShowFrame
        : DEFAULT_DEVICE_SETTINGS.referenceShowFrame,
    referenceWindowEffect:
      parsed.referenceWindowEffect === "acrylic" ? "acrylic" : "none",
    referenceFrostStrength: clampReferenceLayerOpacity(
      parsed.referenceFrostStrength,
      0,
      DEFAULT_DEVICE_SETTINGS.referenceFrostStrength,
    ),
    referenceFrostBlurRadius:
      typeof parsed.referenceFrostBlurRadius === "number" &&
      Number.isFinite(parsed.referenceFrostBlurRadius)
        ? Math.min(30, Math.max(0, Math.round(parsed.referenceFrostBlurRadius)))
        : DEFAULT_DEVICE_SETTINGS.referenceFrostBlurRadius,
    referenceFrostOpacity: clampReferenceLayerOpacity(
      parsed.referenceFrostOpacity,
      0,
      DEFAULT_DEVICE_SETTINGS.referenceFrostOpacity,
    ),
    referenceFrostStyle:
      parsed.referenceFrostStyle === "blur" ? "blur" : "acrylic",
    referenceFrostTint:
      parsed.referenceFrostTint === "light" || parsed.referenceFrostTint === "dark"
        ? parsed.referenceFrostTint
        : "auto",
    referenceFrostCorner:
      parsed.referenceFrostCorner === "small" ||
      parsed.referenceFrostCorner === "square"
        ? parsed.referenceFrostCorner
        : "round",
    referenceHeaderGlass: (() => {
      const raw = parsed.referenceHeaderGlass as Partial<ReferenceLayerGlass> | undefined;
      if (!raw || typeof raw !== "object") return DEFAULT_HEADER_GLASS;
      return {
        enabled: typeof raw.enabled === "boolean" ? raw.enabled : false,
        blurRadius:
          typeof raw.blurRadius === "number" && Number.isFinite(raw.blurRadius)
            ? Math.min(30, Math.max(0, Math.round(raw.blurRadius)))
            : DEFAULT_HEADER_GLASS.blurRadius,
        opacity: clampReferenceLayerOpacity(raw.opacity, 0, DEFAULT_HEADER_GLASS.opacity),
        tint: raw.tint === "light" || raw.tint === "dark" ? raw.tint : "auto",
      };
    })(),
    referenceKeycapGlass: (() => {
      const raw = parsed.referenceKeycapGlass as Partial<ReferenceLayerGlass> | undefined;
      if (!raw || typeof raw !== "object") return DEFAULT_KEYCAP_GLASS;
      return {
        enabled: typeof raw.enabled === "boolean" ? raw.enabled : false,
        blurRadius:
          typeof raw.blurRadius === "number" && Number.isFinite(raw.blurRadius)
            ? Math.min(30, Math.max(0, Math.round(raw.blurRadius)))
            : DEFAULT_KEYCAP_GLASS.blurRadius,
        opacity: clampReferenceLayerOpacity(raw.opacity, 0, DEFAULT_KEYCAP_GLASS.opacity),
        tint: raw.tint === "light" || raw.tint === "dark" ? raw.tint : "auto",
      };
    })(),
    referenceLiveKeyPress:
      typeof parsed.referenceLiveKeyPress === "boolean"
        ? parsed.referenceLiveKeyPress
        : DEFAULT_DEVICE_SETTINGS.referenceLiveKeyPress,
    referenceEdgeDock:
      typeof parsed.referenceEdgeDock === "boolean"
        ? parsed.referenceEdgeDock
        : DEFAULT_DEVICE_SETTINGS.referenceEdgeDock,
    referenceEdgeDockStyle:
      parsed.referenceEdgeDockStyle === "strip" ||
      parsed.referenceEdgeDockStyle === "half-pill"
        ? parsed.referenceEdgeDockStyle
        : DEFAULT_DEVICE_SETTINGS.referenceEdgeDockStyle,
    referenceProcessPreferences: (() => {
      const raw = parsed.referenceProcessPreferences;
      if (!raw || typeof raw !== "object") return {};
      const out: Record<string, ProcessMatchPreference> = {};
      for (const [k, v] of Object.entries(raw)) {
        const exe = k.trim().toLowerCase();
        if (!exe || !v || typeof v !== "object") continue;
        const rec = v as Partial<ProcessMatchPreference>;
        const source = rec.source === "local" || rec.source === "store" ? rec.source : null;
        const targetId = typeof rec.targetId === "string" ? rec.targetId.trim() : "";
        if (!source || !targetId) continue;
        out[exe] = {
          source,
          targetId,
          ...(typeof rec.name === "string" && rec.name.trim()
            ? { name: rec.name.trim() }
            : {}),
        };
      }
      return out;
    })(),
    referencePerAppAppearance: (() => {
      const raw = parsed.referencePerAppAppearance;
      if (!raw || typeof raw !== "object") return {};
      const out: Record<string, ReferencePerAppAppearance> = {};
      for (const [k, v] of Object.entries(raw)) {
        const trimmed = k.trim();
        if (!trimmed || !v || typeof v !== "object") continue;
        out[trimmed] = {
          globalOpacity: clampReferenceLayerOpacity(v.globalOpacity, 25, 94),
          headerOpacity: clampReferenceLayerOpacity(v.headerOpacity, 0, 100),
          containerOpacity: clampReferenceLayerOpacity(v.containerOpacity, 0, 100),
          keycapOpacity: clampReferenceLayerOpacity(v.keycapOpacity, 20, 100),
          windowScale: clampReferenceWindowScale(v.windowScale),
          showFrame: typeof v.showFrame === "boolean" ? v.showFrame : false,
        };
      }
      return out;
    })(),
    autoCheckUpdates:
      typeof parsed.autoCheckUpdates === "boolean"
        ? parsed.autoCheckUpdates
        : DEFAULT_DEVICE_SETTINGS.autoCheckUpdates,
    editorWindowShadow:
      typeof parsed.editorWindowShadow === "boolean"
        ? parsed.editorWindowShadow
        : DEFAULT_DEVICE_SETTINGS.editorWindowShadow,
    closeWindowBehavior:
      parsed.closeWindowBehavior === "tray" ||
      parsed.closeWindowBehavior === "exit" ||
      parsed.closeWindowBehavior === "ask"
        ? parsed.closeWindowBehavior
        : DEFAULT_DEVICE_SETTINGS.closeWindowBehavior,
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
      compactModifierBadge: settings.compactModifierBadge,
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
      uiFontFamily: settings.uiFontFamily,
      monoFontFamily: settings.monoFontFamily,
      uiFontSize: settings.uiFontSize,
      uiScale: settings.uiScale,
      navPosition: settings.navPosition,
      navExpanded: settings.navExpanded,
      keyboardScale: settings.keyboardScale,
      keycapGrid: settings.keycapGrid,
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
      "compactModifierBadge",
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
    if (typeof source.uiFontFamily === "string") {
      patch.uiFontFamily = source.uiFontFamily.trim();
    }
    if (typeof source.monoFontFamily === "string") {
      patch.monoFontFamily = source.monoFontFamily.trim();
    }
    if (typeof source.uiFontSize === "number") {
      patch.uiFontSize = clampUiFontSize(source.uiFontSize);
    }
    if (typeof source.uiScale === "number") {
      patch.uiScale = clampUiScale(source.uiScale);
    }
    if (isNavPosition(source.navPosition)) {
      patch.navPosition = source.navPosition;
    }
    if (typeof source.navExpanded === "boolean") {
      patch.navExpanded = source.navExpanded;
    }
    if (isKeyboardScalePreset(source.keyboardScale)) {
      patch.keyboardScale = source.keyboardScale;
    }
    if (source.keycapGrid && typeof source.keycapGrid === "object") {
      patch.keycapGrid = normalizeKeycapGridConfig(source.keycapGrid);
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
  const defaultSnapshotEnabled = scopeId !== "obsidian";
  if (
    typeof window === "undefined" ||
    typeof window.localStorage === "undefined"
  ) {
    return normalizeDeviceSettings({
      autoSnapshotEnabled: defaultSnapshotEnabled,
    });
  }
  try {
    const raw = window.localStorage.getItem(buildStorageKey(scopeId));
    if (!raw) {
      return normalizeDeviceSettings({
        autoSnapshotEnabled: defaultSnapshotEnabled,
      });
    }
    const parsed = JSON.parse(raw) as Partial<DeviceSettings>;
    return normalizeDeviceSettings({
      autoSnapshotEnabled: defaultSnapshotEnabled,
      ...parsed,
    });
  } catch {
    return normalizeDeviceSettings({
      autoSnapshotEnabled: defaultSnapshotEnabled,
    });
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
