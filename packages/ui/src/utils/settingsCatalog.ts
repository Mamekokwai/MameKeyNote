import {
  searchGlobalTextItems,
  type GlobalSearchTextItem,
} from "@mamekeynote/core";

export type SettingsSection =
  | "appearance"
  | "keycaps"
  | "export"
  | "data"
  | "shortcuts";

/**
 * 兼容旧版设置分区名（personalization → keycaps，fonts → export），
 * 避免历史书签、测试或外部调用失效。
 */
export function normalizeSettingsSection(
  raw: string | undefined,
): SettingsSection {
  if (
    raw === "appearance" ||
    raw === "keycaps" ||
    raw === "export" ||
    raw === "data" ||
    raw === "shortcuts"
  ) {
    return raw;
  }
  if (raw === "personalization") return "keycaps";
  if (raw === "fonts") return "export";
  return "appearance";
}

/**
 * 设置项统一目录：设置页筛选、全局搜索设置组共用同一份元数据，避免文案与关键词漂移。
 * 重组分区后保留全部历史 id 与原有中英文关键词，确保旧搜索词 100% 仍能命中。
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
    keywords: ["language", "locale", "中文", "英文", "语言", "界面"],
  },
  {
    id: "appearance.variant",
    group: "settings",
    section: "appearance",
    title: "外观模式",
    titleEn: "Appearance",
    description: "浅色或深色外观",
    descriptionEn: "Light or dark theme",
    keywords: ["theme", "dark", "light", "深色", "浅色", "主题", "外观", "界面"],
  },
  {
    id: "appearance.scheme",
    group: "settings",
    section: "appearance",
    title: "主题配色",
    titleEn: "Theme colors",
    description: "选择强调色与配色方案（含 Argus Fluent）",
    descriptionEn: "Choose the accent color scheme (including Argus Fluent)",
    keywords: ["color", "scheme", "accent", "argus", "fluent", "配色", "颜色", "主题"],
  },
  {
    id: "appearance.navPosition",
    group: "settings",
    section: "appearance",
    title: "导航栏位置",
    titleEn: "Navigation bar",
    description: "切换侧边伸缩导航栏或顶部横向标签栏",
    descriptionEn: "Switch between collapsible side rail and top horizontal tab bar",
    keywords: ["nav", "navigation", "side", "top", "rail", "导航", "侧边栏", "顶栏"],
  },
  {
    id: "appearance.autoCheckUpdates",
    group: "settings",
    section: "appearance",
    title: "启动时自动检查并下载更新",
    titleEn: "Auto-check & download updates",
    description: "进入桌面端后后台静默检查并下载新版本，就绪后在顶栏显示「安装新版本」",
    descriptionEn: "Silently check and download updates on startup and highlight Install Update in the titlebar",
    keywords: ["update", "auto", "download", "version", "自动更新", "检查更新", "下载更新", "新版本"],
  },
  {
    id: "appearance.closeWindowBehavior",
    group: "settings",
    section: "appearance",
    title: "关闭窗口时的行为",
    titleEn: "When closing window",
    description: "选择点击关闭按钮时每次询问、最小化到系统托盘，还是直接退出程序",
    descriptionEn: "Choose whether closing the window asks each time, minimizes to system tray, or exits",
    keywords: ["close", "tray", "minimize", "quit", "exit", "关闭", "托盘", "最小化", "退出", "询问"],
  },
  {
    id: "appearance.autostart",
    group: "settings",
    section: "appearance",
    title: "开机自动启动",
    titleEn: "Launch on system startup",
    description: "Windows 登录系统时自动启动 MameKeyNote",
    descriptionEn: "Automatically launch MameKeyNote when you sign in to Windows",
    keywords: ["autostart", "startup", "boot", "login", "开机", "自启", "自启动", "启动"],
  },
  {
    id: "appearance.autostartSilent",
    group: "settings",
    section: "appearance",
    title: "自启时静默最小化到托盘",
    titleEn: "Start minimized to tray on startup",
    description: "开机自启动时不弹出主窗口，直接驻留系统托盘等待热键唤起",
    descriptionEn: "Hide the main window into the system tray when launched automatically at startup",
    keywords: ["silent", "tray", "autostart", "minimized", "静默", "托盘", "自启", "隐藏"],
  },
  {
    id: "appearance.uiScale",
    group: "settings",
    section: "appearance",
    title: "界面缩放",
    titleEn: "Interface scale",
    description: "整体调节软件界面文字与层级缩放（80%–150%）",
    descriptionEn: "Scale application typography and hierarchy (80%–150%)",
    keywords: ["scale", "zoom", "dpi", "缩放", "比例", "界面"],
  },
  {
    id: "appearance.uiFontSize",
    group: "settings",
    section: "appearance",
    title: "全局基础字号",
    titleEn: "Base font size",
    description: "设置全局基准字号（11–18 px，默认 13 px）",
    descriptionEn: "Set global baseline font size (11–18 px, default 13 px)",
    keywords: ["font", "size", "base", "全局字号", "基础字号", "字号"],
  },
  {
    id: "appearance.uiFontFamily",
    group: "settings",
    section: "appearance",
    title: "界面字体",
    titleEn: "Interface font",
    description: "设置整个软件界面菜单、按钮与面板使用的字体",
    descriptionEn: "Choose the global interface font family",
    keywords: ["ui", "font", "interface", "界面字体", "全局字体", "软件字体"],
  },
  {
    id: "appearance.monoFontFamily",
    group: "settings",
    section: "appearance",
    title: "等宽字体",
    titleEn: "Monospace font",
    description: "设置物理键码、路径与快捷键胶囊使用的等宽字体",
    descriptionEn: "Choose the monospace font for key codes and paths",
    keywords: ["mono", "monospace", "code", "等宽", "等宽字体", "键码"],
  },
  {
    id: "reference.edgeDock",
    group: "settings",
    section: "appearance",
    title: "贴边收成细条",
    titleEn: "Dock to screen edge",
    description: "默认关闭；拖到屏幕左右边缘时自动收起为细条或半截胶囊，点击或鼠标移入展开",
    descriptionEn: "Off by default; collapses to an edge strip or half-pill when dragged to screen edges",
    keywords: ["edge", "dock", "strip", "pill", "collapse", "贴边", "细条", "胶囊", "吸附", "悬浮窗"],
  },
  {
    id: "reference.edgeDockStyle",
    group: "settings",
    section: "appearance",
    title: "贴边样式",
    titleEn: "Edge dock style",
    description: "选择贴边收起时的外观：细条（6–8px 抓手）或露出半截胶囊（带软件图标）",
    descriptionEn: "Choose edge dock appearance: slim strip or half-pill with app icon",
    keywords: ["edge", "dock", "style", "strip", "half-pill", "贴边样式", "细条", "半截胶囊"],
  },
  {
    id: "personalization.preset",
    group: "settings",
    section: "keycaps",
    title: "视觉预设",
    titleEn: "Visual presets",
    description: "一键切换经典克制、拟真机械、极简蓝图、柔和胶囊风格",
    descriptionEn: "Apply curated Quiet Pro, Mechanical, Blueprint, or Soft Pill presets",
    keywords: ["preset", "personalization", "style", "keycaps", "预设", "个性化", "机械", "蓝图", "键帽"],
  },
  {
    id: "personalization.keycapStyle",
    group: "settings",
    section: "keycaps",
    title: "键帽造型",
    titleEn: "Keycap style",
    description: "切换扁平、拟真机械或极简线框键帽",
    descriptionEn: "Switch between flat, sculpted mechanical, and outlined keycaps",
    keywords: ["keycap", "sculpted", "flat", "outlined", "personalization", "键帽", "造型", "机械", "个性化"],
  },
  {
    id: "personalization.boundKeyStyle",
    group: "settings",
    section: "keycaps",
    title: "已绑定键样式",
    titleEn: "Bound key style",
    description: "实心高亮、护眼浅底描边或底部色条（线框造型下为分类色描边）",
    descriptionEn: "Solid fill, tinted outline, or bottom accent bar (colored border in outlined style)",
    keywords: ["bound", "accent", "bar", "tinted", "绑定", "高亮", "色条"],
  },
  {
    id: "personalization.keycapRadius",
    group: "settings",
    section: "keycaps",
    title: "键帽圆角",
    titleEn: "Keycap corner radius",
    description: "自由调节键帽圆角弧度（2–12 px）",
    descriptionEn: "Adjust keycap corner rounding (2–12 px)",
    keywords: ["radius", "corner", "round", "圆角", "弧度", "键帽"],
  },
  {
    id: "personalization.keyGap",
    group: "settings",
    section: "keycaps",
    title: "按键间距",
    titleEn: "Key spacing",
    description: "自由调节键帽之间的间距档位（1–5）",
    descriptionEn: "Adjust spacing between keycaps (1–5)",
    keywords: ["gap", "spacing", "density", "间距", "密度", "键帽"],
  },
  {
    id: "fonts.keycapGrid",
    group: "settings",
    section: "keycaps",
    title: "键帽网格与基准尺寸",
    titleEn: "Keycap Grid & Base Size",
    description: "选择小/中/大固定键帽尺寸，并在 N×N 等分网格内拖拽排布按键、符号与描述及字重",
    descriptionEn: "Pick S/M/L fixed keycap scale and design keycap grid boxes, font weights, and alignments",
    keywords: ["grid", "keycap", "weight", "scale", "font", "网格", "九宫格", "字重", "粗细", "键帽", "大小", "字体"],
  },
  {
    id: "fonts.showSubLabels",
    group: "settings",
    section: "keycaps",
    title: "显示副符号",
    titleEn: "Show sub-labels",
    description: "键帽右上角显示 ! @ # 等副符号",
    descriptionEn: "Show secondary symbols such as ! @ #",
    keywords: ["sublabel", "symbol", "副符号", "符号", "键帽"],
  },
  {
    id: "fonts.fourCharMode",
    group: "settings",
    section: "keycaps",
    title: "键帽简化描述断行",
    titleEn: "Keycap short-label wrapping",
    description: "开启时键帽按简化描述自动两行排布；关闭则单行显示完整操作名",
    descriptionEn: "Wrap short labels onto two lines on keycaps; turn off for single-line full actions",
    keywords: ["fourCharMode", "short", "wrap", "line", "四字", "简化", "断行", "两行", "键帽"],
  },
  {
    id: "fonts.compactModifierBadge",
    group: "settings",
    section: "keycaps",
    title: "修饰键在键帽上简化",
    titleEn: "Compact modifier badge on keycaps",
    description: "搜索时键帽右上角的跨层修饰键提示仅取首字母显示；关闭则显示完整修饰键名",
    descriptionEn: "Show single-letter initials in cross-layer search badges on keycaps; turn off for full names",
    keywords: ["compactModifierBadge", "modifier", "badge", "修饰键", "简化", "首字母", "圆点", "搜索", "键帽"],
  },
  {
    id: "fonts.showMouseIcons",
    group: "settings",
    section: "keycaps",
    title: "鼠标按键显示图标",
    titleEn: "Show mouse button icons",
    description: "默认使用鼠标图案标识左/右/中键、滚轮与侧键；关闭则显示文字名称",
    descriptionEn: "Use visual mouse icons for clicks, wheel, and side buttons; turn off for text labels",
    keywords: ["mouse", "icon", "鼠标", "图标", "图案", "右键", "滚轮"],
  },
  {
    id: "keycaps.showTransparentBindings",
    group: "settings",
    section: "keycaps",
    title: "显示穿透键的快捷键",
    titleEn: "Show shortcuts on transparent keys",
    description: "在非默认配列层中，是否在透明穿透键上标注默认层快捷键（默认关闭）",
    descriptionEn: "Show base-layer shortcuts on transparent keys in non-base layout layers (off by default)",
    keywords: ["transparent", "layer", "穿透", "透明", "配列层", "基础层", "快捷键"],
  },
  {
    id: "fonts.compactMode",
    group: "settings",
    section: "keycaps",
    title: "紧凑键盘",
    titleEn: "Compact keyboard",
    description: "隐藏无绑定的功能键、导航与方向键区",
    descriptionEn: "Hide unused function/nav/arrow keys",
    keywords: ["compact", "keyboard", "紧凑", "键盘", "功能键"],
  },
  {
    id: "personalization.sparseLayerCompact",
    group: "settings",
    section: "keycaps",
    title: "少量快捷键时紧凑显示",
    titleEn: "Compact sparse layers",
    description: "非完整键盘模式下，绑定数不超过阈值时只紧凑渲染已绑定按键",
    descriptionEn: "When Full Keyboard is off and bindings are at or below threshold, render bound keys compactly",
    keywords: ["sparse", "compact", "layer", "稀疏", "少量", "紧凑", "精简"],
  },
  {
    id: "personalization.sparseLayerThreshold",
    group: "settings",
    section: "keycaps",
    title: "稀疏层阈值",
    titleEn: "Sparse layer threshold",
    description: "设置触发紧凑显示的快捷键数量上限（1–12，默认 6）",
    descriptionEn: "Maximum bound keys per layer to trigger compact sparse rendering (1–12, default 6)",
    keywords: ["sparse", "threshold", "limit", "阈值", "数量", "稀疏"],
  },
  {
    id: "personalization.listItemStyle",
    group: "settings",
    section: "keycaps",
    title: "列表项样式",
    titleEn: "List item style",
    description: "切换卡片、胶囊或极简无框列表项",
    descriptionEn: "Switch between card, pill, and minimal list items",
    keywords: ["list", "pill", "card", "minimal", "列表", "胶囊", "卡片"],
  },
  {
    id: "fonts.compactList",
    group: "settings",
    section: "keycaps",
    title: "紧凑列表",
    titleEn: "Compact list",
    description: "按内容自适应宽度流式排布",
    descriptionEn: "Auto-width flowing layout",
    keywords: ["compact", "list", "紧凑", "列表", "自适应"],
  },
  {
    id: "fonts.listColumns",
    group: "settings",
    section: "keycaps",
    title: "列表列数",
    titleEn: "List columns",
    description: "列对齐模式下的列表列数",
    descriptionEn: "Column count in aligned list mode",
    keywords: ["columns", "grid", "列表", "列数"],
  },
  {
    id: "fonts.list",
    group: "settings",
    section: "keycaps",
    title: "快捷键列表字体",
    titleEn: "Shortcut list font",
    description: "本层快捷键列表的字体与字号",
    descriptionEn: "Font and size for the shortcut list",
    keywords: ["font", "list", "字体", "列表", "快捷键"],
  },
  {
    id: "personalization.omitModifierPrefix",
    group: "settings",
    section: "keycaps",
    title: "省略组合键前置修饰键",
    titleEn: "Omit modifier prefix in combo lists",
    description: "修饰键层下方列表显示 + A 节省横向空间",
    descriptionEn: "Show compact + A in modifier layers to save horizontal space",
    keywords: ["omit", "prefix", "modifier", "combo", "省略", "前置", "组合键"],
  },
  {
    id: "personalization.showCategoryDot",
    group: "settings",
    section: "keycaps",
    title: "列表显示分类色圆点",
    titleEn: "Show category dots in list",
    description: "在每条快捷键列表项旁显示分类颜色标识圆点",
    descriptionEn: "Show category color indicator dot beside each shortcut item",
    keywords: ["category", "dot", "color", "分类", "圆点", "颜色"],
  },
  {
    id: "personalization.showLayerCounts",
    group: "settings",
    section: "keycaps",
    title: "显示层快捷键统计",
    titleEn: "Show per-layer shortcut counts",
    description: "在修饰键层标题旁显示绑定条数",
    descriptionEn: "Show shortcut count next to each layer heading",
    keywords: ["count", "layer", "统计", "条数", "层"],
  },
  {
    id: "personalization.portable",
    group: "settings",
    section: "keycaps",
    title: "跨端个性化配置导入/导出",
    titleEn: "Portable personalization import/export",
    description: "复制或导入个性化 JSON，在 Obsidian、桌面端与网页端同步外观",
    descriptionEn: "Copy or import personalization JSON across Obsidian, Desktop, and Web",
    keywords: ["import", "export", "portable", "json", "同步", "移植", "导入", "导出"],
  },
  {
    id: "fonts.exportScale",
    group: "settings",
    section: "export",
    title: "默认导出倍率",
    titleEn: "Default export scale",
    description: "导出图片的像素倍率",
    descriptionEn: "Pixel scale for exported images",
    keywords: ["export", "scale", "png", "导出", "倍率", "图片"],
  },
  {
    id: "fonts.exportTheme",
    group: "settings",
    section: "export",
    title: "默认导出背景",
    titleEn: "Default export theme",
    description: "导出图片使用浅色或深色背景",
    descriptionEn: "Light or dark background for exports",
    keywords: ["export", "theme", "background", "导出", "背景", "深色"],
  },
  {
    id: "fonts.showNotes",
    group: "settings",
    section: "export",
    title: "导出列表时显示备注",
    titleEn: "Include notes in exported lists",
    description: "导出图片时保留备注文字",
    descriptionEn: "Keep note text in exported images",
    keywords: ["export", "note", "导出", "备注"],
  },
  {
    id: "data.dir",
    group: "settings",
    section: "data",
    title: "快捷键数据存储目录",
    titleEn: "Keymap data directory",
    description: "快捷键 JSON 文件所在文件夹",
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
    id: "data.autoSnapshot",
    group: "settings",
    section: "data",
    title: "自动历史快照",
    titleEn: "Automatic history snapshots",
    description: "在破坏性操作前、删除前与定时保存历史快照到隐藏目录",
    descriptionEn: "Save automatic snapshots before destructive edits and periodically",
    keywords: ["snapshot", "history", "backup", "restore", "快照", "历史", "备份", "恢复"],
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
