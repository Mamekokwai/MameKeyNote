/**
 * 官网统计与软件热门度排行模块（零 PII，客户端本地增量 + 服务端汇总 JSON 融合）。
 *
 * - 下载次数：读取 /downloads/stats.json
 * - 搜索次数与软件点击排行：读取 /downloads/web-stats.json 并与本机 localStorage 增量合并
 * - 初始优先级：按真实软件热门程度分档赋分，点击越多优先级越高
 */

export interface DownloadStatsSummary {
  readonly total: number;
  readonly installer: number;
  readonly portable: number;
  readonly byVersion?: Readonly<Record<string, { readonly total: number }>>;
}

export interface WebUsageStats {
  readonly totalSearches: number;
  readonly appClicks: Readonly<Record<string, number>>;
}

export const WEB_STATS_UPDATED_EVENT = "mkn:web-stats-updated";
const LOCAL_STATS_STORAGE_KEY = "mkn.web.usageStats.v1";

/** 每次有效点击增加的排行权重分 */
export const APP_CLICK_PRIORITY_WEIGHT = 10;

/**
 * 初始软件热门度优先级表（按真实主流使用热度分档）：
 * Tier S (1000–850) / Tier A (840–700) / Tier B (690–450) / Tier C (440–300)
 * 未列出的软件默认基础分为 100。
 */
export const INITIAL_APP_PRIORITY: Readonly<Record<string, number>> = {
  // Tier S: 国民级与绝对高频软件
  vscode: 1000,
  photoshop: 980,
  excel: 960,
  "premiere-pro-2022": 940,
  "blender-4": 920,
  chrome: 900,
  "windows-11": 885,
  obsidian: 875,
  figma: 865,
  word: 855,

  // Tier A: 专业创作与开发主力
  "after-effects": 840,
  "davinci-resolve": 830,
  "intellij-idea": 820,
  autocad: 810,
  notion: 800,
  powerpoint: 790,
  illustrator: 780,
  cursor: 770,
  wechat: 760,
  "wps-office": 750,
  macos: 740,
  capcut: 730,
  "cinema-4d": 720,
  solidworks: 710,
  pycharm: 700,

  // Tier B: 高频专业工具与热门生态
  "vim-neovim": 690,
  unity: 680,
  "unreal-engine-5": 670,
  maya: 660,
  "3ds-max": 650,
  "fl-studio": 640,
  "ableton-live": 630,
  "lightroom-classic": 620,
  "obs-studio": 610,
  discord: 600,
  firefox: 590,
  "microsoft-edge": 580,
  "visual-studio": 570,
  git: 560,
  "android-studio": 550,
  "final-cut-pro": 540,
  webstorm: 530,
  "clip-studio-paint": 520,
  "logic-pro": 510,
  "rhino-8": 500,
  zbrush: 490,
  "fusion-360": 480,
  houdini: 470,
  "substance-3d-painter": 460,
  sketchup: 450,

  // Tier C: 常用效率与垂直专业软件
  "adobe-audition": 440,
  indesign: 430,
  kicad: 420,
  typora: 410,
  postman: 400,
  qq: 390,
  bilibili: 380,
  "feishu-docs": 370,
  yuque: 360,
  "sublime-text": 350,
  "notepad-plus-plus": 340,
  "windows-terminal": 330,
  cubase: 320,
  reaper: 310,
  xcode: 300,
};

export const DEFAULT_APP_PRIORITY = 100;

export function getInitialAppPriority(appId: string): number {
  return INITIAL_APP_PRIORITY[appId] ?? DEFAULT_APP_PRIORITY;
}

export function computeAppRankScore(
  appId: string,
  clickCount: number,
  entryCount = 0,
): number {
  const safeClicks = Math.max(0, Math.floor(clickCount));
  const base = getInitialAppPriority(appId);
  // 极小的条目数加权仅作同分稳定排序，不干扰初始档位与点击排行
  const tieBonus = Math.min(20, Math.max(0, entryCount) * 0.1);
  return base + safeClicks * APP_CLICK_PRIORITY_WEIGHT + tieBonus;
}

export function rankAppsByPopularity<
  T extends { readonly id: string; readonly entryCount?: number },
>(apps: readonly T[], clickCounts: Readonly<Record<string, number>>): T[] {
  return [...apps].sort((a, b) => {
    const scoreA = computeAppRankScore(
      a.id,
      clickCounts[a.id] ?? 0,
      a.entryCount ?? 0,
    );
    const scoreB = computeAppRankScore(
      b.id,
      clickCounts[b.id] ?? 0,
      b.entryCount ?? 0,
    );
    if (scoreB !== scoreA) return scoreB - scoreA;
    return a.id.localeCompare(b.id);
  });
}

function readLocalStats(): WebUsageStats {
  if (typeof window === "undefined") {
    return { totalSearches: 0, appClicks: {} };
  }
  try {
    const raw = window.localStorage.getItem(LOCAL_STATS_STORAGE_KEY);
    if (!raw) return { totalSearches: 0, appClicks: {} };
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const totalSearches =
      typeof parsed.totalSearches === "number" && Number.isFinite(parsed.totalSearches)
        ? Math.max(0, Math.floor(parsed.totalSearches))
        : 0;
    const clicks: Record<string, number> = {};
    if (parsed.appClicks && typeof parsed.appClicks === "object") {
      for (const [k, v] of Object.entries(parsed.appClicks as Record<string, unknown>)) {
        if (typeof v === "number" && Number.isFinite(v) && v > 0) {
          clicks[k] = Math.floor(v);
        }
      }
    }
    return { totalSearches, appClicks: clicks };
  } catch {
    return { totalSearches: 0, appClicks: {} };
  }
}

function writeLocalStats(stats: WebUsageStats): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LOCAL_STATS_STORAGE_KEY, JSON.stringify(stats));
    window.dispatchEvent(new CustomEvent(WEB_STATS_UPDATED_EVENT));
  } catch {
    /* ignore quota errors */
  }
}

export function mergeWebUsageStats(
  server: WebUsageStats | null,
  local: WebUsageStats,
): WebUsageStats {
  const totalSearches = (server?.totalSearches ?? 0) + local.totalSearches;
  const appClicks: Record<string, number> = { ...(server?.appClicks ?? {}) };
  for (const [id, count] of Object.entries(local.appClicks)) {
    appClicks[id] = (appClicks[id] ?? 0) + count;
  }
  return { totalSearches, appClicks };
}

export function getLocalWebUsageStats(): WebUsageStats {
  return readLocalStats();
}

export function recordWebSearch(): void {
  const cur = readLocalStats();
  writeLocalStats({
    totalSearches: cur.totalSearches + 1,
    appClicks: cur.appClicks,
  });
  if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
    try {
      navigator.sendBeacon("/api/metrics/search");
    } catch {
      /* ignore when offline or dev */
    }
  }
}

export function recordWebAppClick(appId: string): void {
  const trimmed = appId.trim();
  if (!trimmed) return;
  const cur = readLocalStats();
  writeLocalStats({
    totalSearches: cur.totalSearches,
    appClicks: {
      ...cur.appClicks,
      [trimmed]: (cur.appClicks[trimmed] ?? 0) + 1,
    },
  });
  if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
    try {
      navigator.sendBeacon(
        `/api/metrics/click?app=${encodeURIComponent(trimmed)}`,
      );
    } catch {
      /* ignore when offline or dev */
    }
  }
}

export async function fetchDownloadStats(
  signal?: AbortSignal,
): Promise<DownloadStatsSummary | null> {
  try {
    const res = await fetch("/downloads/stats.json", { signal });
    if (!res.ok) return null;
    const raw = (await res.json()) as Record<string, unknown>;
    const total =
      typeof raw.total === "number" && Number.isFinite(raw.total)
        ? Math.floor(raw.total)
        : 0;
    if (total <= 0) return null;
    return {
      total,
      installer:
        typeof raw.installer === "number" && Number.isFinite(raw.installer)
          ? Math.floor(raw.installer)
          : total,
      portable:
        typeof raw.portable === "number" && Number.isFinite(raw.portable)
          ? Math.floor(raw.portable)
          : 0,
      byVersion:
        raw.byVersion && typeof raw.byVersion === "object"
          ? (raw.byVersion as Record<string, { total: number }>)
          : undefined,
    };
  } catch {
    return null;
  }
}

export async function fetchServerWebUsageStats(
  signal?: AbortSignal,
): Promise<WebUsageStats | null> {
  try {
    const res = await fetch("/downloads/web-stats.json", { signal });
    if (!res.ok) return null;
    const raw = (await res.json()) as Record<string, unknown>;
    const totalSearches =
      typeof raw.totalSearches === "number" && Number.isFinite(raw.totalSearches)
        ? Math.max(0, Math.floor(raw.totalSearches))
        : 0;
    const appClicks: Record<string, number> = {};
    if (raw.appClicks && typeof raw.appClicks === "object") {
      for (const [k, v] of Object.entries(raw.appClicks as Record<string, unknown>)) {
        if (typeof v === "number" && Number.isFinite(v) && v > 0) {
          appClicks[k] = Math.floor(v);
        }
      }
    }
    return { totalSearches, appClicks };
  } catch {
    return null;
  }
}
