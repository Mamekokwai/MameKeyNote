import {
  searchGlobalTextItems,
  type GlobalSearchTextItem,
} from "@mamekeynote/core";

export type SettingsSection =
  | "appearance"
  | "personalization"
  | "data"
  | "fonts"
  | "shortcuts";

/**
 * 设置项统一目录：设置页筛选、全局搜索设置组共用同一份元数据，避免文案与关键词漂移。
 */
export interface SettingsCatalogItem extends GlobalSearchTextItem {
  readonly id: string;
  readonly section: SettingsSection;
  readonly title: string;
  readonly titleEn: string;
  readonly description: string;
  readonly descriptionEn: string;
  readonly keywords: readonly string[];
}

export const SETTINGS_CATALOG: readonly SettingsCatalogItem[] = [
  {
    id: "appearance.locale",
    group: "settings",
    section: "appearance",
    title: "界面语言",
    titleEn: "Interface language",
    description: "自动跟随系统，或切换中文 / English",
    descriptionEn: "Follow system or pick a language.",
    keywords: ["language", "locale", "中文", "英文", "语言"],
  },
  {
    id: "appearance.variant",
    group: "settings",
    section: "appearance",
    title: "外观模式",
    titleEn: "Appearance",
    description: "浅色或深色外观",
    descriptionEn: "Light or dark theme",
    keywords: ["theme", "dark", "light", "深色", "浅色", "主题", "外观"],
  },
  {
    id: "appearance.scheme",
    group: "settings",
    section: "appearance",
    title: "主题配色",
    titleEn: "Theme colors",
    description: "选择强调色与配色方案",
    descriptionEn: "Choose the accent color scheme",
    keywords: ["color", "scheme", "accent", "配色", "颜色", "主题"],
  },
  {
    id: "personalization.preset",
    group: "settings",
    section: "personalization",
    title: "视觉预设",
    titleEn: "Visual presets",
    description: "一键切换经典克制、拟真机械、极简蓝图、柔和胶囊风格",
    descriptionEn: "Apply curated Quiet Pro, Mechanical, Blueprint, or Soft Pill presets",
    keywords: ["preset", "personalization", "style", "预设", "个性化", "机械", "蓝图"],
  },
  {
    id: "personalization.keycapStyle",
    group: "settings",
    section: "personalization",
    title: "键帽造型",
    titleEn: "Keycap style",
    description: "切换扁平、拟真机械或极简线框键帽",
    descriptionEn: "Switch between flat, sculpted mechanical, and outlined keycaps",
    keywords: ["keycap", "sculpted", "flat", "outlined", "键帽", "造型", "机械"],
  },
  {
    id: "personalization.boundKeyStyle",
    group: "settings",
    section: "personalization",
    title: "已绑定键样式",
    titleEn: "Bound key style",
    description: "实心高亮、护眼浅底描边或底部色条",
    descriptionEn: "Solid fill, tinted outline, or bottom accent bar",
    keywords: ["bound", "accent", "bar", "tinted", "绑定", "高亮", "色条"],
  },
  {
    id: "personalization.keycapRadius",
    group: "settings",
    section: "personalization",
    title: "键帽圆角",
    titleEn: "Keycap corner radius",
    description: "自由调节键帽圆角弧度（2–12 px）",
    descriptionEn: "Adjust keycap corner rounding (2–12 px)",
    keywords: ["radius", "corner", "round", "圆角", "弧度", "键帽"],
  },
  {
    id: "personalization.keyGap",
    group: "settings",
    section: "personalization",
    title: "按键间距",
    titleEn: "Key spacing",
    description: "自由调节键帽之间的间距档位（1–5）",
    descriptionEn: "Adjust spacing between keycaps (1–5)",
    keywords: ["gap", "spacing", "density", "间距", "密度", "键帽"],
  },
  {
    id: "personalization.listItemStyle",
    group: "settings",
    section: "personalization",
    title: "列表项样式",
    titleEn: "List item style",
    description: "切换卡片、胶囊或极简无框列表项",
    descriptionEn: "Switch between card, pill, and minimal list items",
    keywords: ["list", "pill", "card", "minimal", "列表", "胶囊", "卡片"],
  },
  {
    id: "personalization.omitModifierPrefix",
    group: "settings",
    section: "personalization",
    title: "省略组合键前置修饰键",
    titleEn: "Omit modifier prefix in combo lists",
    description: "修饰键层下方列表显示 + A 节省横向空间",
    descriptionEn: "Show compact + A in modifier layers to save horizontal space",
    keywords: ["omit", "prefix", "modifier", "combo", "省略", "前置", "组合键"],
  },
  {
    id: "personalization.showCategoryDot",
    group: "settings",
    section: "personalization",
    title: "列表显示分类色圆点",
    titleEn: "Show category dots in list",
    description: "在每条快捷键列表项旁显示分类颜色标识圆点",
    descriptionEn: "Show category color indicator dot beside each shortcut item",
    keywords: ["category", "dot", "color", "分类", "圆点", "颜色"],
  },
  {
    id: "personalization.showLayerCounts",
    group: "settings",
    section: "personalization",
    title: "显示层快捷键统计",
    titleEn: "Show per-layer shortcut counts",
    description: "在修饰键层标题旁显示绑定条数",
    descriptionEn: "Show shortcut count next to each layer heading",
    keywords: ["count", "layer", "统计", "条数", "层"],
  },
  {
    id: "personalization.portable",
    group: "settings",
    section: "personalization",
    title: "跨端个性化配置导入/导出",
    titleEn: "Portable personalization import/export",
    description: "复制或导入个性化 JSON，在 Obsidian、桌面端与网页端同步外观",
    descriptionEn: "Copy or import personalization JSON across Obsidian, Desktop, and Web",
    keywords: ["import", "export", "portable", "json", "同步", "移植", "导入", "导出"],
  },
  {
    id: "data.dir",
    group: "settings",
    section: "data",
    title: "快捷键数据存储目录",
    titleEn: "Keymap data directory",
    description: "快捷键 JSON 档案所在文件夹",
    descriptionEn: "Folder that stores keymap JSON profiles",
    keywords: ["data", "folder", "vault", "目录", "数据", "文件夹", "仓库"],
  },
  {
    id: "data.choose",
    group: "settings",
    section: "data",
    title: "选择数据目录",
    titleEn: "Choose folder",
    description: "指向 Obsidian 仓库内的文件夹",
    descriptionEn: "Point to a folder inside your Obsidian vault",
    keywords: ["choose", "folder", "browse", "选择", "目录"],
  },
  {
    id: "data.reset",
    group: "settings",
    section: "data",
    title: "恢复默认目录",
    titleEn: "Reset folder",
    description: "回到默认应用数据目录",
    descriptionEn: "Return to the default app data directory",
    keywords: ["reset", "default", "folder", "恢复", "默认", "目录"],
  },
  {
    id: "fonts.keyLabel",
    group: "settings",
    section: "fonts",
    title: "键帽按键名",
    titleEn: "Keycap label",
    description: "键帽左上角键名使用的字体与字号",
    descriptionEn: "Font and size for key names",
    keywords: ["font", "keycap", "label", "字体", "键帽", "按键"],
  },
  {
    id: "fonts.keyAction",
    group: "settings",
    section: "fonts",
    title: "键帽操作名",
    titleEn: "Keycap action",
    description: "键帽中央操作名使用的字体与字号",
    descriptionEn: "Font and size for action labels",
    keywords: ["font", "action", "keycap", "字体", "操作", "键帽"],
  },
  {
    id: "fonts.list",
    group: "settings",
    section: "fonts",
    title: "快捷键列表",
    titleEn: "Shortcut list",
    description: "本层快捷键列表的字体与字号",
    descriptionEn: "Font and size for the shortcut list",
    keywords: ["font", "list", "字体", "列表", "快捷键"],
  },
  {
    id: "fonts.compactMode",
    group: "settings",
    section: "fonts",
    title: "紧凑键盘",
    titleEn: "Compact keyboard",
    description: "隐藏无绑定的功能键、导航与方向键区",
    descriptionEn: "Hide unused function/nav/arrow keys",
    keywords: ["compact", "keyboard", "紧凑", "键盘", "功能键"],
  },
  {
    id: "fonts.fourCharMode",
    group: "settings",
    section: "fonts",
    title: "简化描述",
    titleEn: "Short labels",
    description: "键帽上中文最多 4 个字，英文最多 2 个单词",
    descriptionEn: "Up to 4 Chinese characters or 2 English words on keycaps",
    keywords: ["four", "chars", "two-line", "short", "简化描述", "简化", "双排", "四字", "键帽"],
  },
  {
    id: "fonts.showSubLabels",
    group: "settings",
    section: "fonts",
    title: "显示副符号",
    titleEn: "Show sub-labels",
    description: "键帽右上角显示 ! @ # 等副符号",
    descriptionEn: "Show secondary symbols such as ! @ #",
    keywords: ["sublabel", "symbol", "副符号", "符号", "键帽"],
  },
  {
    id: "fonts.compactList",
    group: "settings",
    section: "fonts",
    title: "紧凑列表",
    titleEn: "Compact list",
    description: "按内容自适应宽度流式排布",
    descriptionEn: "Auto-width flowing layout",
    keywords: ["compact", "list", "紧凑", "列表", "自适应"],
  },
  {
    id: "fonts.listColumns",
    group: "settings",
    section: "fonts",
    title: "列表列数",
    titleEn: "List columns",
    description: "列对齐模式下的列表列数",
    descriptionEn: "Column count in aligned list mode",
    keywords: ["columns", "grid", "列表", "列数"],
  },
  {
    id: "fonts.exportScale",
    group: "settings",
    section: "fonts",
    title: "默认导出倍率",
    titleEn: "Default export scale",
    description: "导出图片的像素倍率",
    descriptionEn: "Pixel scale for exported images",
    keywords: ["export", "scale", "png", "导出", "倍率", "图片"],
  },
  {
    id: "fonts.exportTheme",
    group: "settings",
    section: "fonts",
    title: "默认导出背景",
    titleEn: "Default export theme",
    description: "导出图片使用浅色或深色背景",
    descriptionEn: "Light or dark background for exports",
    keywords: ["export", "theme", "background", "导出", "背景", "深色"],
  },
  {
    id: "fonts.showNotes",
    group: "settings",
    section: "fonts",
    title: "导出列表时显示备注",
    titleEn: "Include notes in exported lists",
    description: "导出图片时保留备注文字",
    descriptionEn: "Keep note text in exported images",
    keywords: ["export", "note", "导出", "备注"],
  },
  {
    id: "shortcuts.customize",
    group: "settings",
    section: "shortcuts",
    title: "应用快捷键自定义",
    titleEn: "App keyboard shortcuts",
    description: "点击按键胶囊后按下组合键完成录制",
    descriptionEn: "Click a shortcut pill and press a combo to record",
    keywords: ["shortcut", "keyboard", "快捷键", "改键", "自定义"],
  },
  {
    id: "shortcuts.globalSearch",
    group: "settings",
    section: "shortcuts",
    title: "打开全局搜索",
    titleEn: "Open global search",
    description: "默认 Ctrl+K，在任意输入焦点下均可打开",
    descriptionEn: "Ctrl+K by default, works even while typing",
    keywords: ["ctrl+k", "global", "search", "全局搜索", "搜索", "快捷键"],
  },
  {
    id: "shortcuts.reset",
    group: "settings",
    section: "shortcuts",
    title: "恢复默认快捷键",
    titleEn: "Reset shortcuts",
    description: "将所有应用快捷键恢复为默认值",
    descriptionEn: "Restore all app shortcuts to defaults",
    keywords: ["reset", "shortcut", "default", "恢复", "默认", "快捷键"],
  },
];

export function findSettingsCatalogItem(
  id: string,
): SettingsCatalogItem | undefined {
  return SETTINGS_CATALOG.find((item) => item.id === id);
}

/** 设置页内筛选：标题、说明与关键词走同一套模糊匹配。 */
export function filterSettingsCatalog(
  query: string,
): SettingsCatalogItem[] {
  if (!query.trim()) return [];
  return searchGlobalTextItems(query, SETTINGS_CATALOG).map(
    (match) => match.item as SettingsCatalogItem,
  );
}
