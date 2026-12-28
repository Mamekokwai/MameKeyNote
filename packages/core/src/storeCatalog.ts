import { resolveBindingDisplayAction } from "./bindingText.js";
import type { ResolvedLocale } from "./i18n.js";
import { formatShortcut } from "./modifiers.js";
import {
  STORE_CATEGORIES,
  type StoreCategory,
  type StoreIndexEntry,
  type StorePlatform,
} from "./storeSchema.js";
import type { Binding, Keymap } from "./types.js";

export type StoreImportFilter = "all" | "imported" | "unimported";

export interface StoreCatalogCriteria {
  readonly query?: string;
  readonly category?: StoreCategory | "all";
  readonly platform?: StorePlatform | "all";
  readonly importStatus?: StoreImportFilter;
}

export interface StoreCategoryGroup {
  readonly category: StoreCategory;
  readonly entries: readonly StoreIndexEntry[];
  readonly totalCount: number;
}

export interface StoreShortcutChip {
  readonly keys: string;
  readonly label: string;
}

interface BilingualShortcutChip {
  readonly keys: string;
  readonly zh: string;
  readonly en: string;
}

const CATEGORY_SEARCH_ALIASES: Readonly<Record<StoreCategory, readonly string[]>> = {
  video: ["视频剪辑", "视频", "video", "editing"],
  design: ["平面设计", "设计", "design", "ui", "graphics"],
  "3d-cad": ["3d", "cad", "建模", "3d / cad", "3d-cad"],
  dev: ["开发工具", "开发", "编程", "dev", "ide", "code"],
  notes: ["笔记效率", "笔记", "效率", "notes", "productivity"],
  office: ["办公套件", "办公", "office", "docs"],
  audio: ["音频宿主", "音频", "音乐", "audio", "daw"],
  other: ["其他", "other", "system", "browser"],
};

/** 常用软件跨领域精选顺序（按稳定 ID 匹配，不修改商店数据格式） */
export const FEATURED_STORE_APP_IDS: readonly string[] = [
  "vscode",
  "blender-4",
  "premiere-pro-2022",
  "figma",
  "photoshop",
  "obsidian",
  "davinci-resolve",
  "excel",
  "after-effects",
  "autocad",
  "intellij-idea",
  "ableton-live",
];

/**
 * 尚未拉取详情 JSON 时用于卡片/列表展示的轻量代表性快捷键表（不改动商店 index.json 格式）。
 * 拉取过详情或本地已导入的软件会自动优先使用真实 bindings 提取结果。
 */
const CURATED_REPRESENTATIVE_SHORTCUTS: Readonly<
  Record<string, readonly BilingualShortcutChip[]>
> = {
  vscode: [
    { keys: "Ctrl+P", zh: "快开文件", en: "Quick Open" },
    { keys: "Ctrl+Shift+P", zh: "命令面板", en: "Command Palette" },
    { keys: "Ctrl+D", zh: "多选匹配", en: "Select Next" },
  ],
  "blender-4": [
    { keys: "G", zh: "移动", en: "Grab" },
    { keys: "R", zh: "旋转", en: "Rotate" },
    { keys: "S", zh: "缩放", en: "Scale" },
  ],
  "premiere-pro-2022": [
    { keys: "C", zh: "剃刀", en: "Razor" },
    { keys: "V", zh: "选择", en: "Select" },
    { keys: "Space", zh: "播放停止", en: "Play/Stop" },
  ],
  figma: [
    { keys: "F", zh: "画板", en: "Frame" },
    { keys: "Shift+A", zh: "自动布局", en: "Auto Layout" },
    { keys: "Ctrl+G", zh: "编组", en: "Group" },
  ],
  photoshop: [
    { keys: "B", zh: "画笔", en: "Brush" },
    { keys: "V", zh: "移动", en: "Move" },
    { keys: "Ctrl+T", zh: "自由变换", en: "Transform" },
  ],
  illustrator: [
    { keys: "P", zh: "钢笔", en: "Pen" },
    { keys: "V", zh: "选择", en: "Select" },
    { keys: "Shift+M", zh: "形状生成", en: "Shape Builder" },
  ],
  obsidian: [
    { keys: "Ctrl+O", zh: "快速切换", en: "Quick Switcher" },
    { keys: "Ctrl+P", zh: "命令面板", en: "Command Palette" },
    { keys: "Ctrl+E", zh: "切换视图", en: "Toggle View" },
  ],
  "davinci-resolve": [
    { keys: "B", zh: "刀片", en: "Blade" },
    { keys: "A", zh: "选择", en: "Select" },
    { keys: "J/K/L", zh: "穿梭播放", en: "Shuttle" },
  ],
  "after-effects": [
    { keys: "P", zh: "位置", en: "Position" },
    { keys: "U", zh: "关键帧", en: "Keyframes" },
    { keys: "Space", zh: "预览", en: "Preview" },
  ],
  "3ds-max": [
    { keys: "W", zh: "移动", en: "Move" },
    { keys: "E", zh: "旋转", en: "Rotate" },
    { keys: "R", zh: "缩放", en: "Scale" },
  ],
  autocad: [
    { keys: "L", zh: "直线", en: "Line" },
    { keys: "F8", zh: "正交", en: "Ortho" },
    { keys: "Ctrl+Z", zh: "撤销", en: "Undo" },
  ],
  "cinema-4d": [
    { keys: "E", zh: "移动", en: "Move" },
    { keys: "R", zh: "旋转", en: "Rotate" },
    { keys: "T", zh: "缩放", en: "Scale" },
  ],
  maya: [
    { keys: "W", zh: "移动", en: "Move" },
    { keys: "E", zh: "旋转", en: "Rotate" },
    { keys: "R", zh: "缩放", en: "Scale" },
  ],
  houdini: [
    { keys: "Tab", zh: "节点菜单", en: "Node Menu" },
    { keys: "Space", zh: "视口导航", en: "Viewport" },
    { keys: "G", zh: "聚焦选中", en: "Frame" },
  ],
  solidworks: [
    { keys: "S", zh: "快捷栏", en: "Shortcut Bar" },
    { keys: "Space", zh: "视图定向", en: "Orientation" },
    { keys: "F", zh: "整屏显示", en: "Zoom Fit" },
  ],
  "fusion-360": [
    { keys: "E", zh: "拉伸", en: "Extrude" },
    { keys: "L", zh: "直线", en: "Line" },
    { keys: "S", zh: "快捷工具", en: "Shortcuts" },
  ],
  freecad: [
    { keys: "V+F", zh: "适配全部", en: "Fit All" },
    { keys: "Space", zh: "显隐对象", en: "Toggle Vis" },
    { keys: "1", zh: "前视图", en: "Front View" },
  ],
  kicad: [
    { keys: "X", zh: "布线", en: "Route" },
    { keys: "M", zh: "移动", en: "Move" },
    { keys: "R", zh: "旋转", en: "Rotate" },
  ],
  sketchup: [
    { keys: "P", zh: "推拉", en: "Push/Pull" },
    { keys: "L", zh: "直线", en: "Line" },
    { keys: "M", zh: "移动", en: "Move" },
  ],
  "rhino-8": [
    { keys: "F10", zh: "控制点", en: "Points On" },
    { keys: "Ctrl+J", zh: "组合", en: "Join" },
    { keys: "Space", zh: "重复命令", en: "Repeat" },
  ],
  "unity-editor": [
    { keys: "W", zh: "移动", en: "Move" },
    { keys: "E", zh: "旋转", en: "Rotate" },
    { keys: "Ctrl+P", zh: "运行", en: "Play" },
  ],
  "unreal-engine-5": [
    { keys: "W", zh: "移动", en: "Translate" },
    { keys: "F", zh: "聚焦对象", en: "Focus" },
    { keys: "Alt+P", zh: "播放关卡", en: "Play" },
  ],
  zbrush: [
    { keys: "B", zh: "笔刷库", en: "Brush" },
    { keys: "S", zh: "笔刷大小", en: "Draw Size" },
    { keys: "X", zh: "对称开关", en: "Symmetry" },
  ],
  capcut: [
    { keys: "Ctrl+B", zh: "分割", en: "Split" },
    { keys: "V", zh: "选择", en: "Select" },
    { keys: "Space", zh: "播放", en: "Play" },
  ],
  "final-cut-pro": [
    { keys: "B", zh: "切割", en: "Blade" },
    { keys: "A", zh: "选择", en: "Select" },
    { keys: "Space", zh: "播放", en: "Play" },
  ],
  "obs-studio": [
    { keys: "Ctrl+D", zh: "居中", en: "Center" },
    { keys: "Ctrl+F", zh: "适配屏幕", en: "Fit Screen" },
    { keys: "Ctrl+R", zh: "重置变换", en: "Reset" },
  ],
  "intellij-idea": [
    { keys: "Alt+Enter", zh: "快速修复", en: "Quick Fix" },
    { keys: "Shift+F6", zh: "重命名", en: "Rename" },
    { keys: "Ctrl+E", zh: "最近文件", en: "Recent" },
  ],
  cursor: [
    { keys: "Ctrl+K", zh: "内联编辑", en: "Inline Edit" },
    { keys: "Ctrl+L", zh: "AI 对话", en: "AI Chat" },
    { keys: "Ctrl+P", zh: "快开文件", en: "Quick Open" },
  ],
  "ableton-live": [
    { keys: "Tab", zh: "切换视图", en: "Toggle View" },
    { keys: "B", zh: "绘制模式", en: "Draw Mode" },
    { keys: "Space", zh: "播放停止", en: "Play/Stop" },
  ],
  "fl-studio": [
    { keys: "F5", zh: "播放列表", en: "Playlist" },
    { keys: "F7", zh: "钢琴卷帘", en: "Piano Roll" },
    { keys: "F9", zh: "混音台", en: "Mixer" },
  ],
  cubase: [
    { keys: "F3", zh: "混音台", en: "MixConsole" },
    { keys: "1", zh: "选择工具", en: "Select" },
    { keys: "3", zh: "剪切工具", en: "Split" },
  ],
  "logic-pro": [
    { keys: "R", zh: "录音", en: "Record" },
    { keys: "X", zh: "混音器", en: "Mixer" },
    { keys: "P", zh: "钢琴卷帘", en: "Piano Roll" },
  ],
  excel: [
    { keys: "F2", zh: "编辑单元格", en: "Edit Cell" },
    { keys: "Ctrl+Shift+L", zh: "筛选开关", en: "Filter" },
    { keys: "Alt+=", zh: "自动求和", en: "AutoSum" },
  ],
  word: [
    { keys: "Ctrl+B", zh: "加粗", en: "Bold" },
    { keys: "Ctrl+H", zh: "查找替换", en: "Replace" },
    { keys: "Ctrl+K", zh: "插入链接", en: "Link" },
  ],
  powerpoint: [
    { keys: "F5", zh: "开始放映", en: "Start Show" },
    { keys: "Ctrl+M", zh: "新建幻灯片", en: "New Slide" },
    { keys: "Ctrl+D", zh: "复制对象", en: "Duplicate" },
  ],
  notion: [
    { keys: "Ctrl+P", zh: "快速查找", en: "Quick Find" },
    { keys: "Ctrl+Shift+L", zh: "深浅切换", en: "Dark Mode" },
    { keys: "Ctrl+/", zh: "块操作", en: "Block Menu" },
  ],
  chrome: [
    { keys: "Ctrl+T", zh: "新建标签", en: "New Tab" },
    { keys: "Ctrl+Shift+T", zh: "恢复关闭", en: "Reopen Tab" },
    { keys: "Ctrl+L", zh: "地址栏", en: "Address Bar" },
  ],
  "windows-11": [
    { keys: "Win+D", zh: "显示桌面", en: "Desktop" },
    { keys: "Win+V", zh: "剪贴板", en: "Clipboard" },
    { keys: "Win+Shift+S", zh: "截图", en: "Snipping" },
  ],
  macos: [
    { keys: "Cmd+Space", zh: "聚焦搜索", en: "Spotlight" },
    { keys: "Cmd+Tab", zh: "切换应用", en: "Switch App" },
    { keys: "Cmd+Shift+4", zh: "区域截图", en: "Screenshot" },
  ],
};

function normalizeMatchKey(value: string): string {
  return value.trim().toLowerCase();
}

export function buildImportedAppSet(existingApps: readonly string[]): Set<string> {
  const set = new Set<string>();
  for (const app of existingApps) {
    const key = normalizeMatchKey(app);
    if (key) set.add(key);
  }
  return set;
}

export function isStoreEntryImported(
  entry: StoreIndexEntry,
  importedSet: ReadonlySet<string>,
): boolean {
  if (importedSet.size === 0) return false;
  return (
    importedSet.has(normalizeMatchKey(entry.app)) ||
    importedSet.has(normalizeMatchKey(entry.name)) ||
    importedSet.has(normalizeMatchKey(entry.nameEn)) ||
    importedSet.has(normalizeMatchKey(entry.id)) ||
    importedSet.has(normalizeMatchKey(entry.appId))
  );
}

function matchesQuery(entry: StoreIndexEntry, q: string): boolean {
  if (!q) return true;
  const categoryAliases = CATEGORY_SEARCH_ALIASES[entry.category] ?? [];
  const haystacks = [
    entry.id,
    entry.app,
    entry.appId,
    entry.name,
    entry.nameEn,
    entry.category,
    entry.author,
    entry.sourceNote,
    ...(entry.sourceNoteEn ? [entry.sourceNoteEn] : []),
    ...categoryAliases,
    ...entry.aliases,
    ...entry.tags,
    ...(entry.tagsEn ?? []),
    ...entry.categories,
    ...(entry.categoriesEn ?? []),
  ];
  return haystacks.some((text) => text.toLowerCase().includes(q));
}

function matchesBaseCriteria(
  entry: StoreIndexEntry,
  q: string,
  platform: StorePlatform | "all",
  importStatus: StoreImportFilter,
  importedSet: ReadonlySet<string>,
): boolean {
  if (platform !== "all" && !entry.platforms.includes(platform)) {
    return false;
  }
  if (importStatus !== "all") {
    const imported = isStoreEntryImported(entry, importedSet);
    if (importStatus === "imported" && !imported) return false;
    if (importStatus === "unimported" && imported) return false;
  }
  return matchesQuery(entry, q);
}

/**
 * 商店纯函数筛选与排序：
 * - 单选分类 + 关键词（名称/别名/分类/标签）+ 平台 + 已导入状态组合筛选；
 * - 已导入到本地的软件稳定排在前面，同组内保持原顺序。
 */
export function filterAndSortStoreEntries(
  entries: readonly StoreIndexEntry[],
  criteria: StoreCatalogCriteria,
  existingApps: readonly string[] = [],
): StoreIndexEntry[] {
  const q = (criteria.query ?? "").trim().toLowerCase();
  const category = criteria.category ?? "all";
  const platform = criteria.platform ?? "all";
  const importStatus = criteria.importStatus ?? "all";
  const importedSet = buildImportedAppSet(existingApps);

  const importedMatches: StoreIndexEntry[] = [];
  const otherMatches: StoreIndexEntry[] = [];

  for (const entry of entries) {
    if (category !== "all" && entry.category !== category) {
      continue;
    }
    if (!matchesBaseCriteria(entry, q, platform, importStatus, importedSet)) {
      continue;
    }
    if (isStoreEntryImported(entry, importedSet)) {
      importedMatches.push(entry);
    } else {
      otherMatches.push(entry);
    }
  }

  return [...importedMatches, ...otherMatches];
}

/**
 * 统计当前搜索词/平台/导入状态下各分类的匹配数量（供分类下拉与标签动态更新计数）。
 */
export function countStoreCategories(
  entries: readonly StoreIndexEntry[],
  criteria: Omit<StoreCatalogCriteria, "category">,
  existingApps: readonly string[] = [],
): Record<StoreCategory | "all", number> {
  const q = (criteria.query ?? "").trim().toLowerCase();
  const platform = criteria.platform ?? "all";
  const importStatus = criteria.importStatus ?? "all";
  const importedSet = buildImportedAppSet(existingApps);

  const counts: Record<StoreCategory | "all", number> = {
    all: 0,
    video: 0,
    design: 0,
    "3d-cad": 0,
    dev: 0,
    notes: 0,
    office: 0,
    audio: 0,
    other: 0,
  };

  for (const entry of entries) {
    if (!matchesBaseCriteria(entry, q, platform, importStatus, importedSet)) {
      continue;
    }
    counts.all += 1;
    counts[entry.category] += 1;
  }

  return counts;
}

/**
 * 顶部“常用软件”一行挑选规则：
 * 1. 从跨领域精选白名单中筛选存在项；
 * 2. 已导入本地的排在前列（同组稳定）；
 * 3. 若不足 limit 条，按原序补齐。
 */
export function pickFeaturedStoreEntries(
  entries: readonly StoreIndexEntry[],
  existingApps: readonly string[] = [],
  limit = 4,
): StoreIndexEntry[] {
  if (limit <= 0 || entries.length === 0) return [];
  const importedSet = buildImportedAppSet(existingApps);
  const byId = new Map<string, StoreIndexEntry>();
  for (const entry of entries) {
    byId.set(entry.id, entry);
  }

  const curated: StoreIndexEntry[] = [];
  const seen = new Set<string>();
  for (const id of FEATURED_STORE_APP_IDS) {
    const found = byId.get(id);
    if (found && !seen.has(found.id)) {
      seen.add(found.id);
      curated.push(found);
    }
  }

  const importedCurated = curated.filter((e) =>
    isStoreEntryImported(e, importedSet),
  );
  const otherCurated = curated.filter(
    (e) => !isStoreEntryImported(e, importedSet),
  );
  const result: StoreIndexEntry[] = [...importedCurated, ...otherCurated].slice(
    0,
    limit,
  );

  if (result.length < limit) {
    const resultIds = new Set(result.map((e) => e.id));
    for (const entry of entries) {
      if (result.length >= limit) break;
      if (!resultIds.has(entry.id)) {
        resultIds.add(entry.id);
        result.push(entry);
      }
    }
  }

  return result;
}

/**
 * “全部”卡片视图按 STORE_CATEGORIES 顺序分组，每组最多预览 maxPerGroup 张卡片并附总条数。
 */
export function groupStoreEntriesByCategory(
  entries: readonly StoreIndexEntry[],
  maxPerGroup = 4,
): StoreCategoryGroup[] {
  const buckets = new Map<StoreCategory, StoreIndexEntry[]>();
  for (const cat of STORE_CATEGORIES) {
    buckets.set(cat, []);
  }
  for (const entry of entries) {
    const list = buckets.get(entry.category);
    if (list) list.push(entry);
  }

  const groups: StoreCategoryGroup[] = [];
  for (const cat of STORE_CATEGORIES) {
    const list = buckets.get(cat) ?? [];
    if (list.length === 0) continue;
    groups.push({
      category: cat,
      entries: list.slice(0, maxPerGroup),
      totalCount: list.length,
    });
  }
  return groups;
}

function scoreBindingForPreview(binding: Binding, actionText: string): number {
  let score = 0;
  // 偏好无修饰键（核心单键工具）与单修饰键 Ctrl 常用操作
  if (binding.mods.length === 0) {
    score += 40;
  } else if (binding.mods.length === 1 && binding.mods[0] === "Ctrl") {
    score += 28;
  } else if (binding.mods.length === 1) {
    score += 18;
  } else {
    score += 8;
  }
  // 偏好简短直观的动作名（2~6 字 / 12 字符内）
  const len = actionText.length;
  if (len >= 2 && len <= 6) {
    score += 20;
  } else if (len > 6 && len <= 12) {
    score += 12;
  } else {
    score += 4;
  }
  // 偏好常见字母/空格/功能键
  if (/^Key[A-Z]$/.test(binding.code) || binding.code === "Space") {
    score += 12;
  } else if (/^F([1-9]|1[0-2])$/.test(binding.code) || binding.code === "Tab") {
    score += 8;
  }
  return score;
}

function truncateChipLabel(text: string, locale: ResolvedLocale): string {
  const trimmed = text.trim();
  const maxLen = locale === "en" ? 14 : 6;
  if (trimmed.length <= maxLen) return trimmed;
  return `${trimmed.slice(0, maxLen - 1)}…`;
}

function formatShortCodeLabel(code: string): string {
  if (/^Key([A-Z])$/.test(code)) return code.slice(3);
  if (/^Digit([0-9])$/.test(code)) return code.slice(5);
  const symbolMap: Readonly<Record<string, string>> = {
    Minus: "-",
    Equal: "=",
    BracketLeft: "[",
    BracketRight: "]",
    Backslash: "\\",
    Semicolon: ";",
    Quote: "'",
    Comma: ",",
    Period: ".",
    Slash: "/",
    Backquote: "`",
    Escape: "Esc",
    ArrowUp: "↑",
    ArrowDown: "↓",
    ArrowLeft: "←",
    ArrowRight: "→",
    Delete: "Del",
    Backspace: "Back",
  };
  return symbolMap[code] ?? code;
}

/**
 * 从已加载的 Keymap 中按确定性规则挑选 3 条代表性快捷键。
 */
export function extractRepresentativeShortcutsFromKeymap(
  keymap: Keymap,
  limit = 3,
  locale: ResolvedLocale = "zh",
): StoreShortcutChip[] {
  if (limit <= 0 || keymap.bindings.length === 0) return [];

  const ranked = keymap.bindings
    .map((binding, index) => {
      const rawAction = resolveBindingDisplayAction(
        binding,
        locale,
        false,
      ).trim();
      return {
        binding,
        index,
        rawAction,
        score: scoreBindingForPreview(binding, rawAction),
      };
    })
    .filter((item) => item.rawAction.length > 0)
    .sort((a, b) => b.score - a.score || a.index - b.index);

  const out: StoreShortcutChip[] = [];
  const seenKeys = new Set<string>();
  const seenActions = new Set<string>();

  for (const item of ranked) {
    if (out.length >= limit) break;
    const keys = formatShortcut(
      item.binding.mods,
      formatShortCodeLabel(item.binding.code),
    );
    const actionKey = item.rawAction.toLowerCase();
    if (seenKeys.has(keys) || seenActions.has(actionKey)) continue;
    seenKeys.add(keys);
    seenActions.add(actionKey);
    out.push({
      keys,
      label: truncateChipLabel(item.rawAction, locale),
    });
  }

  return out;
}

/**
 * 获取商店条目的 3 个代表性快捷键小标签：
 * 1. 若已缓存完整 Keymap，从真实 bindings 提取；
 * 2. 否则查内置轻量代表键位表；
 * 3. 若均无（如未来新增社区软件），回退使用前 3 个分类或标签作为功能提示。
 */
export function getStoreEntryRepresentativeShortcuts(
  entry: StoreIndexEntry,
  cachedKeymap: Keymap | null | undefined,
  locale: ResolvedLocale = "zh",
  limit = 3,
): StoreShortcutChip[] {
  if (cachedKeymap) {
    const fromKeymap = extractRepresentativeShortcutsFromKeymap(
      cachedKeymap,
      limit,
      locale,
    );
    if (fromKeymap.length > 0) return fromKeymap;
  }

  const curated = CURATED_REPRESENTATIVE_SHORTCUTS[entry.id];
  if (curated && curated.length > 0) {
    return curated.slice(0, limit).map((item) => ({
      keys: item.keys,
      label: locale === "en" ? item.en : item.zh,
    }));
  }

  const fallbackLabels =
    locale === "en" && entry.categoriesEn && entry.categoriesEn.length > 0
      ? entry.categoriesEn
      : entry.categories.length > 0
        ? entry.categories
        : locale === "en" && entry.tagsEn && entry.tagsEn.length > 0
          ? entry.tagsEn
          : entry.tags;

  return fallbackLabels.slice(0, limit).map((label) => ({
    keys: "",
    label: truncateChipLabel(label, locale),
  }));
}

export function formatStorePlatformsShort(
  platforms: readonly StorePlatform[],
): string {
  const labels: string[] = [];
  if (platforms.includes("win")) labels.push("Win");
  if (platforms.includes("mac")) labels.push("Mac");
  if (platforms.includes("linux")) labels.push("Linux");
  return labels.join(" / ");
}
