import { resolveBindingFullAction } from "./bindingText.js";
import type { ResolvedLocale } from "./i18n.js";
import { findKeyDef } from "./layouts/index.js";
import { formatLayerLabel, formatShortcut, getLayerKey, normalizeModifiers } from "./modifiers.js";
import { formatMouseActionLabel, getMouseActionDef } from "./mouseActions.js";
import type { StoreIndexEntry } from "./storeSchema.js";
import type { Binding, KeyboardLayout, Keymap, Modifier } from "./types.js";

export const ACTIVITY_STATS_SCHEMA_VERSION = 1 as const;
export const ACTIVITY_STATS_FILE_NAME = "activity-stats.json";
export const ACTIVITY_STATS_SHARD_PREFIX = "activity-stats.";
export const MAX_UNDO_WINDOW_EDITS = 50;
export const DEFAULT_SUGGESTED_DECK_LIMIT = 15;
export const MAX_RECENT_RESULTS = 5;
export const MAX_APPLIED_EVENT_IDS = 1200;

export type ActivityEventKind =
  | "keymap_edit"
  | "practice"
  | "store_import"
  | "layout_change"
  | "system";

export type ActivityStorageMode = "single" | "sharded";
export type ShortcutStatStatus = "active" | "orphaned";

export interface DailyAppStats {
  readonly answered: number;
  readonly correct: number;
  readonly edits: number;
}

export interface DailyStatsEntry {
  readonly date: string;
  readonly practiceSessions: number;
  readonly questionsAnswered: number;
  readonly questionsCorrect: number;
  readonly editsAdded: number;
  readonly editsRemoved: number;
  readonly editsUpdated: number;
  readonly snapshotsCreated: number;
  readonly byApp: Readonly<Record<string, DailyAppStats>>;
}

export interface ShortcutPracticeStat {
  readonly key: string;
  readonly appId: string;
  readonly appNameSnapshot: string;
  readonly layerKey: string;
  readonly code: string;
  readonly layoutLayerIndex?: number;
  readonly actionLabelSnapshot: string;
  readonly correctCount: number;
  readonly wrongCount: number;
  /** 最近最多 5 次判定结果（1=正确，0=错误/跳过/提示） */
  readonly recentResults: readonly (0 | 1)[];
  readonly streak: number;
  readonly lastPracticedAt: string;
  readonly lastWrongAt?: string;
  readonly nextReviewAt?: string;
  readonly status: ShortcutStatStatus;
}

export interface StoreImportRecord {
  readonly appFile: string;
  readonly appName: string;
  readonly storeId: string;
  readonly appId?: string;
  readonly appVersion?: string;
  readonly revision: number;
  readonly updatedAt?: string;
  readonly contentHash?: string;
  readonly importedAt: string;
  readonly bindingCount: number;
  readonly localEditedAfterImport?: boolean;
}

export type KeypressCountsByCode = Readonly<Record<string, number>>;
export type DailyKeypressMap = Readonly<Record<string, KeypressCountsByCode>>;

export interface ActivityStatsFile {
  readonly schemaVersion: typeof ACTIVITY_STATS_SCHEMA_VERSION;
  readonly trackingStartedAt: string;
  readonly backfilledFromLog?: boolean;
  readonly deviceId?: string;
  /** 默认 false：仅按天聚合标准 KeyboardEvent.code 按压次数，不记录文本、顺序或窗口标题 */
  readonly keypressTrackingEnabled?: boolean;
  /** 按天聚合的按键按压次数：YYYY-MM-DD -> { KeyboardEvent.code: count } */
  readonly dailyKeypresses?: DailyKeypressMap;
  readonly dailyStats: Readonly<Record<string, DailyStatsEntry>>;
  readonly shortcutStats: Readonly<Record<string, ShortcutPracticeStat>>;
  readonly storeImports: Readonly<Record<string, StoreImportRecord>>;
  readonly appliedEventIds: readonly string[];
}

export interface ActivityStatsFsAdapter {
  getDataDir(): Promise<string>;
  listActivityFiles(): Promise<{
    readonly dataDir: string;
    readonly entries: readonly string[];
    readonly hasSyncMarker: boolean;
  }>;
  readActivityFile(fileName: string): Promise<string | null>;
  writeActivityFile(fileName: string, content: string): Promise<void>;
  renameActivityFile(fromName: string, toName: string): Promise<void>;
}

export interface ActivityUndoPatch {
  readonly layerKey: string;
  readonly mods: readonly Modifier[];
  readonly code: string;
  readonly before: Binding | null;
  readonly after: Binding | null;
  readonly beforeSnapshotId?: string;
}

export interface ActivityEventLike {
  readonly id: string;
  readonly timestamp: string;
  readonly kind: ActivityEventKind;
  readonly appFile?: string;
  readonly appName?: string;
  readonly editSubtype?: "binding" | "clear-layer" | "cleanup-orphans" | "store-overwrite-merge" | "custom-mod" | "restore";
  readonly layerKey?: string;
  readonly code?: string;
  readonly affectedKeys?: readonly string[];
  readonly customModCode?: string;
  readonly undoPatch?: ActivityUndoPatch;
}

export function formatLocalDateKey(isoOrMs: string | number = Date.now()): string {
  const d = typeof isoOrMs === "number" ? new Date(isoOrMs) : new Date(isoOrMs);
  if (Number.isNaN(d.getTime())) {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  }
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function buildShortcutStatKey(
  appId: string,
  mods: readonly Modifier[],
  code: string,
  layoutLayerIndex?: number,
): string {
  const layerKey = getLayerKey(normalizeModifiers(mods));
  const combo = layerKey ? `${layerKey}+${code}` : code;
  const prefix = layoutLayerIndex && layoutLayerIndex > 0 ? `L${layoutLayerIndex}:` : "";
  return `${appId}::${prefix}${combo}`;
}

export function createEmptyActivityStats(
  trackingStartedAt: string = new Date().toISOString(),
  deviceId?: string,
): ActivityStatsFile {
  return {
    schemaVersion: ACTIVITY_STATS_SCHEMA_VERSION,
    trackingStartedAt,
    ...(deviceId ? { deviceId } : {}),
    dailyStats: {},
    shortcutStats: {},
    storeImports: {},
    appliedEventIds: [],
  };
}

function emptyDailyEntry(date: string): DailyStatsEntry {
  return {
    date,
    practiceSessions: 0,
    questionsAnswered: 0,
    questionsCorrect: 0,
    editsAdded: 0,
    editsRemoved: 0,
    editsUpdated: 0,
    snapshotsCreated: 0,
    byApp: {},
  };
}

function appendEventId(existing: readonly string[], eventId?: string): readonly string[] {
  if (!eventId) return existing;
  if (existing.includes(eventId)) return existing;
  const next = [...existing, eventId];
  return next.length > MAX_APPLIED_EVENT_IDS ? next.slice(next.length - MAX_APPLIED_EVENT_IDS) : next;
}

const INTERVAL_DAYS_BY_STREAK = [1, 3, 7, 14, 30] as const;

export function getReviewIntervalDays(streak: number): number {
  const idx = Math.max(0, Math.min(INTERVAL_DAYS_BY_STREAK.length - 1, Math.floor(streak)));
  return INTERVAL_DAYS_BY_STREAK[idx] ?? 1;
}

export interface RecordPracticeAnswerInput {
  readonly appId: string;
  readonly appName: string;
  readonly mods: readonly Modifier[];
  readonly code: string;
  readonly layoutLayerIndex?: number;
  readonly actionLabel: string;
  readonly correct: boolean;
  readonly timestamp?: string;
  readonly eventId?: string;
}

export function recordPracticeAnswerInStats(
  stats: ActivityStatsFile,
  input: RecordPracticeAnswerInput,
): ActivityStatsFile {
  if (input.eventId && stats.appliedEventIds.includes(input.eventId)) return stats;
  const ts = input.timestamp ?? new Date().toISOString();
  const tsMs = Date.parse(ts);
  const nowMs = Number.isNaN(tsMs) ? Date.now() : tsMs;
  const dateKey = formatLocalDateKey(nowMs);
  const modsNorm = normalizeModifiers(input.mods);
  const layerKey = getLayerKey(modsNorm);
  const key = buildShortcutStatKey(input.appId, modsNorm, input.code, input.layoutLayerIndex);
  const prev = stats.shortcutStats[key];
  const prevStreak = prev?.streak ?? 0;
  const nextStreak = input.correct ? prevStreak + 1 : 0;
  const nextRecent = [...(prev?.recentResults ?? []), input.correct ? 1 : 0].slice(
    -MAX_RECENT_RESULTS,
  ) as readonly (0 | 1)[];
  const intervalDays = getReviewIntervalDays(nextStreak);
  const nextReviewAt = new Date(nowMs + intervalDays * 86_400_000).toISOString();

  const updatedShortcut: ShortcutPracticeStat = {
    key,
    appId: input.appId,
    appNameSnapshot: input.appName,
    layerKey,
    code: input.code,
    ...(input.layoutLayerIndex && input.layoutLayerIndex > 0
      ? { layoutLayerIndex: input.layoutLayerIndex }
      : {}),
    actionLabelSnapshot: input.actionLabel,
    correctCount: (prev?.correctCount ?? 0) + (input.correct ? 1 : 0),
    wrongCount: (prev?.wrongCount ?? 0) + (input.correct ? 0 : 1),
    recentResults: nextRecent,
    streak: nextStreak,
    lastPracticedAt: ts,
    ...(!input.correct
      ? { lastWrongAt: ts }
      : prev?.lastWrongAt
        ? { lastWrongAt: prev.lastWrongAt }
        : {}),
    nextReviewAt,
    status: "active",
  };

  const prevDay = stats.dailyStats[dateKey] ?? emptyDailyEntry(dateKey);
  const prevApp = prevDay.byApp[input.appId] ?? { answered: 0, correct: 0, edits: 0 };
  const updatedDay: DailyStatsEntry = {
    ...prevDay,
    questionsAnswered: prevDay.questionsAnswered + 1,
    questionsCorrect: prevDay.questionsCorrect + (input.correct ? 1 : 0),
    byApp: {
      ...prevDay.byApp,
      [input.appId]: {
        answered: prevApp.answered + 1,
        correct: prevApp.correct + (input.correct ? 1 : 0),
        edits: prevApp.edits,
      },
    },
  };

  return {
    ...stats,
    dailyStats: { ...stats.dailyStats, [dateKey]: updatedDay },
    shortcutStats: { ...stats.shortcutStats, [key]: updatedShortcut },
    appliedEventIds: appendEventId(stats.appliedEventIds, input.eventId),
  };
}

export function recordPracticeSessionCompletedInStats(
  stats: ActivityStatsFile,
  input: { readonly timestamp?: string; readonly eventId?: string },
): ActivityStatsFile {
  if (input.eventId && stats.appliedEventIds.includes(input.eventId)) return stats;
  const dateKey = formatLocalDateKey(input.timestamp ?? Date.now());
  const prevDay = stats.dailyStats[dateKey] ?? emptyDailyEntry(dateKey);
  return {
    ...stats,
    dailyStats: { ...stats.dailyStats, [dateKey]: { ...prevDay, practiceSessions: prevDay.practiceSessions + 1 } },
    appliedEventIds: appendEventId(stats.appliedEventIds, input.eventId),
  };
}

export function recordEditInStats(
  stats: ActivityStatsFile,
  input: {
    readonly appId: string;
    readonly kind: "added" | "removed" | "updated";
    readonly mods?: readonly Modifier[];
    readonly code?: string;
    readonly layoutLayerIndex?: number;
    readonly actionLabel?: string;
    readonly timestamp?: string;
    readonly eventId?: string;
  },
): ActivityStatsFile {
  if (input.eventId && stats.appliedEventIds.includes(input.eventId)) return stats;
  const dateKey = formatLocalDateKey(input.timestamp ?? Date.now());
  const prevDay = stats.dailyStats[dateKey] ?? emptyDailyEntry(dateKey);
  const prevApp = prevDay.byApp[input.appId] ?? { answered: 0, correct: 0, edits: 0 };
  const updatedDay: DailyStatsEntry = {
    ...prevDay,
    editsAdded: prevDay.editsAdded + (input.kind === "added" ? 1 : 0),
    editsRemoved: prevDay.editsRemoved + (input.kind === "removed" ? 1 : 0),
    editsUpdated: prevDay.editsUpdated + (input.kind === "updated" ? 1 : 0),
    byApp: { ...prevDay.byApp, [input.appId]: { ...prevApp, edits: prevApp.edits + 1 } },
  };
  let shortcutStats = stats.shortcutStats;
  if (input.code) {
    const key = buildShortcutStatKey(input.appId, input.mods ?? [], input.code, input.layoutLayerIndex);
    const ex = shortcutStats[key];
    if (ex) {
      if (input.kind === "removed") {
        shortcutStats = { ...shortcutStats, [key]: { ...ex, status: "orphaned" } };
      } else if (input.kind === "updated" && input.actionLabel !== undefined) {
        shortcutStats = { ...shortcutStats, [key]: { ...ex, actionLabelSnapshot: input.actionLabel, status: "active" } };
      } else if (input.kind === "added" && ex.status === "orphaned") {
        shortcutStats = { ...shortcutStats, [key]: { ...ex, status: "active", ...(input.actionLabel ? { actionLabelSnapshot: input.actionLabel } : {}) } };
      }
    }
  }
  return {
    ...stats,
    dailyStats: { ...stats.dailyStats, [dateKey]: updatedDay },
    shortcutStats,
    appliedEventIds: appendEventId(stats.appliedEventIds, input.eventId),
  };
}

export function recordSnapshotCreatedInStats(stats: ActivityStatsFile, timestamp?: string): ActivityStatsFile {
  const dateKey = formatLocalDateKey(timestamp ?? Date.now());
  const prevDay = stats.dailyStats[dateKey] ?? emptyDailyEntry(dateKey);
  return { ...stats, dailyStats: { ...stats.dailyStats, [dateKey]: { ...prevDay, snapshotsCreated: prevDay.snapshotsCreated + 1 } } };
}

export function markAppShortcutsOrphaned(stats: ActivityStatsFile, appId: string, removeStats = false): ActivityStatsFile {
  const next: Record<string, ShortcutPracticeStat> = {};
  let changed = false;
  for (const [key, item] of Object.entries(stats.shortcutStats)) {
    if (item.appId === appId) { changed = true; if (!removeStats) next[key] = { ...item, status: "orphaned" }; }
    else next[key] = item;
  }
  return changed ? { ...stats, shortcutStats: next } : stats;
}

export function recordStoreImportInStats(stats: ActivityStatsFile, record: StoreImportRecord): ActivityStatsFile {
  return { ...stats, storeImports: { ...stats.storeImports, [record.appFile]: record } };
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isSafeKey = (k: string) => k !== "__proto__" && k !== "constructor" && k !== "prototype";
const KEYPRESS_CODE_RE = /^[A-Za-z][A-Za-z0-9]{0,23}$/;
const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isValidKeypressCode(code: string): boolean {
  return isSafeKey(code) && KEYPRESS_CODE_RE.test(code);
}

export function setKeypressTrackingEnabledInStats(
  stats: ActivityStatsFile,
  enabled: boolean,
): ActivityStatsFile {
  if (Boolean(stats.keypressTrackingEnabled) === enabled) return stats;
  return {
    ...stats,
    keypressTrackingEnabled: enabled,
  };
}

export function recordKeypressBatchInStats(
  stats: ActivityStatsFile,
  counts: Readonly<Record<string, number>>,
  timestamp: string | number = Date.now(),
): ActivityStatsFile {
  const entries = Object.entries(counts);
  if (entries.length === 0) return stats;
  const dateKey = formatLocalDateKey(timestamp);
  const prevMap = stats.dailyKeypresses?.[dateKey] ?? {};
  let nextDay: Record<string, number> | null = null;
  for (const [code, raw] of entries) {
    if (!isValidKeypressCode(code)) continue;
    const delta = typeof raw === "number" && Number.isFinite(raw) ? Math.floor(raw) : 0;
    if (delta <= 0) continue;
    if (!nextDay) nextDay = { ...prevMap };
    nextDay[code] = (nextDay[code] ?? 0) + delta;
  }
  if (!nextDay) return stats;
  return {
    ...stats,
    dailyKeypresses: {
      ...(stats.dailyKeypresses ?? {}),
      [dateKey]: nextDay,
    },
  };
}

export function clearKeypressStatsInStats(stats: ActivityStatsFile): ActivityStatsFile {
  if (!stats.dailyKeypresses || Object.keys(stats.dailyKeypresses).length === 0) {
    return stats;
  }
  return {
    ...stats,
    dailyKeypresses: {},
  };
}

export interface KeypressRankItem {
  readonly code: string;
  readonly count: number;
  readonly sharePct: number;
}

export interface KeypressDailyPoint {
  readonly date: string;
  readonly count: number;
}

export interface KeypressAggregation {
  readonly total: number;
  readonly byCode: Readonly<Record<string, number>>;
  readonly activeKeys: number;
  readonly topKey: KeypressRankItem | null;
  readonly peakDay: KeypressDailyPoint | null;
  readonly dailySeries: readonly KeypressDailyPoint[];
  readonly ranked: readonly KeypressRankItem[];
}

function getDateWindowSet(rangeDays: number | null, todayKey: string): Set<string> | null {
  if (!rangeDays || rangeDays <= 0) return null;
  const todayMs = Date.parse(`${todayKey}T00:00:00Z`);
  if (Number.isNaN(todayMs)) return null;
  const set = new Set<string>();
  for (let i = 0; i < rangeDays; i += 1) {
    set.add(new Date(todayMs - i * 86_400_000).toISOString().slice(0, 10));
  }
  return set;
}

export function aggregateKeypresses(
  dailyKeypresses: DailyKeypressMap | undefined,
  options: {
    readonly rangeDays?: 1 | 7 | 30 | null;
    readonly todayKey?: string;
    readonly chartDays?: number;
  } = {},
): KeypressAggregation {
  const todayKey = options.todayKey ?? formatLocalDateKey(Date.now());
  const windowSet = getDateWindowSet(options.rangeDays ?? null, todayKey);
  const byCode: Record<string, number> = {};
  let total = 0;
  let peakDay: KeypressDailyPoint | null = null;
  const dayTotals: Record<string, number> = {};

  if (dailyKeypresses) {
    for (const [dk, map] of Object.entries(dailyKeypresses)) {
      if (!DATE_KEY_RE.test(dk) || !isObj(map)) continue;
      if (windowSet && !windowSet.has(dk)) continue;
      let daySum = 0;
      for (const [code, raw] of Object.entries(map)) {
        if (!isValidKeypressCode(code)) continue;
        const c = typeof raw === "number" && Number.isFinite(raw) ? Math.max(0, Math.floor(raw)) : 0;
        if (c <= 0) continue;
        byCode[code] = (byCode[code] ?? 0) + c;
        daySum += c;
      }
      if (daySum > 0) {
        dayTotals[dk] = daySum;
        total += daySum;
        if (!peakDay || daySum > peakDay.count || (daySum === peakDay.count && dk > peakDay.date)) {
          peakDay = { date: dk, count: daySum };
        }
      }
    }
  }

  const ranked: KeypressRankItem[] = Object.entries(byCode)
    .map(([code, count]) => ({
      code,
      count,
      sharePct: total > 0 ? Math.round((count / total) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.count - a.count || a.code.localeCompare(b.code));

  const chartDays = options.chartDays ?? (options.rangeDays === 7 ? 7 : options.rangeDays === 30 ? 30 : 14);
  const todayMs = Date.parse(`${todayKey}T00:00:00Z`);
  const dailySeries: KeypressDailyPoint[] = [];
  if (!Number.isNaN(todayMs)) {
    for (let i = chartDays - 1; i >= 0; i -= 1) {
      const dk = new Date(todayMs - i * 86_400_000).toISOString().slice(0, 10);
      const dayMap = dailyKeypresses?.[dk];
      let cnt = 0;
      if (dayMap && isObj(dayMap)) {
        for (const [code, raw] of Object.entries(dayMap)) {
          if (!isValidKeypressCode(code)) continue;
          const v = typeof raw === "number" && Number.isFinite(raw) ? Math.max(0, Math.floor(raw)) : 0;
          cnt += v;
        }
      }
      dailySeries.push({ date: dk, count: cnt });
    }
  }

  return {
    total,
    byCode,
    activeKeys: ranked.length,
    topKey: ranked[0] ?? null,
    peakDay,
    dailySeries,
    ranked,
  };
}

export function getSingleKeyDailySeries(
  dailyKeypresses: DailyKeypressMap | undefined,
  code: string,
  days = 7,
  todayKey: string = formatLocalDateKey(Date.now()),
): KeypressDailyPoint[] {
  if (!isValidKeypressCode(code)) return [];
  const todayMs = Date.parse(`${todayKey}T00:00:00Z`);
  if (Number.isNaN(todayMs)) return [];
  const out: KeypressDailyPoint[] = [];
  for (let i = days - 1; i >= 0; i -= 1) {
    const dk = new Date(todayMs - i * 86_400_000).toISOString().slice(0, 10);
    const raw = dailyKeypresses?.[dk]?.[code];
    const count = typeof raw === "number" && Number.isFinite(raw) ? Math.max(0, Math.floor(raw)) : 0;
    out.push({ date: dk, count });
  }
  return out;
}

const KEYPRESS_LABEL_MAP: Readonly<Record<string, string>> = {
  Escape: "Esc",
  Backquote: "`",
  Minus: "-",
  Equal: "=",
  Backspace: "Back",
  BracketLeft: "[",
  BracketRight: "]",
  Backslash: "\\",
  CapsLock: "Caps",
  Semicolon: ";",
  Quote: "'",
  Enter: "Enter",
  ShiftLeft: "LShift",
  ShiftRight: "RShift",
  ControlLeft: "LCtrl",
  ControlRight: "RCtrl",
  AltLeft: "LAlt",
  AltRight: "RAlt",
  MetaLeft: "LWin",
  MetaRight: "RWin",
  ContextMenu: "Menu",
  Space: "Space",
  Comma: ",",
  Period: ".",
  Slash: "/",
  Insert: "Ins",
  Delete: "Del",
  Home: "Home",
  End: "End",
  PageUp: "PgUp",
  PageDown: "PgDn",
  ArrowUp: "↑",
  ArrowDown: "↓",
  ArrowLeft: "←",
  ArrowRight: "→",
  PrintScreen: "PrtSc",
  ScrollLock: "ScrLk",
  Pause: "Pause",
  NumpadAdd: "Num+",
  NumpadSubtract: "Num-",
  NumpadMultiply: "Num*",
  NumpadDivide: "Num/",
  NumpadDecimal: "Num.",
};

export function formatKeypressDisplayLabel(code: string): string {
  const mapped = KEYPRESS_LABEL_MAP[code];
  if (mapped) return mapped;
  if (/^Key[A-Z]$/.test(code)) return code.slice(3);
  if (/^Digit[0-9]$/.test(code)) return code.slice(5);
  if (/^Numpad[0-9]$/.test(code)) return `Num${code.slice(6)}`;
  return code;
}

export function parseActivityStatsJson(raw: string): ActivityStatsFile | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isObj(parsed) || parsed["schemaVersion"] !== ACTIVITY_STATS_SCHEMA_VERSION) return null;
    const ts = typeof parsed["trackingStartedAt"] === "string" && parsed["trackingStartedAt"]
      ? parsed["trackingStartedAt"] : new Date().toISOString();
    const dailyStats: Record<string, DailyStatsEntry> = {};
    if (isObj(parsed["dailyStats"])) {
      for (const [dk, v] of Object.entries(parsed["dailyStats"])) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(dk) || !isObj(v)) continue;
        const byApp: Record<string, DailyAppStats> = {};
        if (isObj(v["byApp"])) {
          for (const [aid, av] of Object.entries(v["byApp"])) {
            if (!isObj(av) || !isSafeKey(aid)) continue;
            byApp[aid] = { answered: Number(av["answered"]) || 0, correct: Number(av["correct"]) || 0, edits: Number(av["edits"]) || 0 };
          }
        }
        dailyStats[dk] = {
          date: dk, practiceSessions: Number(v["practiceSessions"]) || 0,
          questionsAnswered: Number(v["questionsAnswered"]) || 0, questionsCorrect: Number(v["questionsCorrect"]) || 0,
          editsAdded: Number(v["editsAdded"]) || 0, editsRemoved: Number(v["editsRemoved"]) || 0,
          editsUpdated: Number(v["editsUpdated"]) || 0, snapshotsCreated: Number(v["snapshotsCreated"]) || 0, byApp,
        };
      }
    }
    const shortcutStats: Record<string, ShortcutPracticeStat> = {};
    if (isObj(parsed["shortcutStats"])) {
      for (const [k, s] of Object.entries(parsed["shortcutStats"])) {
        if (!isObj(s) || !isSafeKey(k) || typeof s["appId"] !== "string" || typeof s["code"] !== "string") continue;
        const rr = Array.isArray(s["recentResults"]) ? (s["recentResults"].filter((x) => x === 0 || x === 1).slice(-MAX_RECENT_RESULTS) as (0 | 1)[]) : [];
        shortcutStats[k] = {
          key: k, appId: s["appId"], appNameSnapshot: typeof s["appNameSnapshot"] === "string" ? s["appNameSnapshot"] : s["appId"],
          layerKey: typeof s["layerKey"] === "string" ? s["layerKey"] : "", code: s["code"],
          ...(typeof s["layoutLayerIndex"] === "number" && s["layoutLayerIndex"] > 0 ? { layoutLayerIndex: s["layoutLayerIndex"] } : {}),
          actionLabelSnapshot: typeof s["actionLabelSnapshot"] === "string" ? s["actionLabelSnapshot"] : "",
          correctCount: Number(s["correctCount"]) || 0, wrongCount: Number(s["wrongCount"]) || 0, recentResults: rr,
          streak: Number(s["streak"]) || 0, lastPracticedAt: typeof s["lastPracticedAt"] === "string" ? s["lastPracticedAt"] : ts,
          ...(typeof s["lastWrongAt"] === "string" ? { lastWrongAt: s["lastWrongAt"] } : {}),
          ...(typeof s["nextReviewAt"] === "string" ? { nextReviewAt: s["nextReviewAt"] } : {}),
          status: s["status"] === "orphaned" ? "orphaned" : "active",
        };
      }
    }

    const storeImports: Record<string, StoreImportRecord> = {};
    if (isObj(parsed["storeImports"])) {
      for (const [af, iv] of Object.entries(parsed["storeImports"])) {
        if (!isObj(iv) || !isSafeKey(af) || typeof iv["storeId"] !== "string" || typeof iv["importedAt"] !== "string") continue;
        storeImports[af] = {
          appFile: typeof iv["appFile"] === "string" ? iv["appFile"] : af,
          appName: typeof iv["appName"] === "string" ? iv["appName"] : af,
          storeId: iv["storeId"],
          ...(typeof iv["appId"] === "string" ? { appId: iv["appId"] } : {}),
          ...(typeof iv["appVersion"] === "string" ? { appVersion: iv["appVersion"] } : {}),
          revision: Number(iv["revision"]) || 0,
          ...(typeof iv["updatedAt"] === "string" ? { updatedAt: iv["updatedAt"] } : {}),
          ...(typeof iv["contentHash"] === "string" ? { contentHash: iv["contentHash"] } : {}),
          importedAt: iv["importedAt"], bindingCount: Number(iv["bindingCount"]) || 0,
          ...(typeof iv["localEditedAfterImport"] === "boolean" ? { localEditedAfterImport: iv["localEditedAfterImport"] } : {}),
        };
      }
    }
    const appliedEventIds = Array.isArray(parsed["appliedEventIds"])
      ? parsed["appliedEventIds"].filter((x): x is string => typeof x === "string").slice(-MAX_APPLIED_EVENT_IDS) : [];
    let dailyKeypresses: Record<string, Record<string, number>> | undefined;
    if (isObj(parsed["dailyKeypresses"])) {
      const parsedKp: Record<string, Record<string, number>> = {};
      for (const [dk, v] of Object.entries(parsed["dailyKeypresses"])) {
        if (!DATE_KEY_RE.test(dk) || !isObj(v)) continue;
        const dayMap: Record<string, number> = {};
        let hasValid = false;
        for (const [code, rawCnt] of Object.entries(v)) {
          if (!isValidKeypressCode(code)) continue;
          const cnt = typeof rawCnt === "number" && Number.isFinite(rawCnt) ? Math.floor(rawCnt) : 0;
          if (cnt > 0) {
            dayMap[code] = cnt;
            hasValid = true;
          }
        }
        if (hasValid) parsedKp[dk] = dayMap;
      }
      dailyKeypresses = parsedKp;
    }
    return {
      schemaVersion: ACTIVITY_STATS_SCHEMA_VERSION, trackingStartedAt: ts,
      ...(parsed["backfilledFromLog"] === true ? { backfilledFromLog: true } : {}),
      ...(typeof parsed["deviceId"] === "string" ? { deviceId: parsed["deviceId"] } : {}),
      ...(typeof parsed["keypressTrackingEnabled"] === "boolean" ? { keypressTrackingEnabled: parsed["keypressTrackingEnabled"] } : {}),
      ...(dailyKeypresses ? { dailyKeypresses } : {}),
      dailyStats, shortcutStats, storeImports, appliedEventIds,
    };
  } catch { return null; }
}
export function serializeActivityStatsJson(stats: ActivityStatsFile): string { return JSON.stringify(stats, null, 2); }

export function mergeActivityStats(files: readonly ActivityStatsFile[], preferredDeviceId?: string): ActivityStatsFile {
  if (files.length === 0) return createEmptyActivityStats(undefined, preferredDeviceId);
  let acc = files[0]!;
  for (let i = 1; i < files.length; i += 1) {
    const b = files[i]!;
    const aIds = new Set(acc.appliedEventIds);
    const overlap = b.appliedEventIds.some((id) => aIds.has(id));
    const comb = (x: number, y: number) => (overlap ? Math.max(x, y) : x + y);
    const dailyStats: Record<string, DailyStatsEntry> = { ...acc.dailyStats };
    for (const [dk, bd] of Object.entries(b.dailyStats)) {
      const ad = dailyStats[dk];
      if (!ad) { dailyStats[dk] = bd; continue; }
      const byApp: Record<string, DailyAppStats> = { ...ad.byApp };
      for (const [aid, ba] of Object.entries(bd.byApp)) {
        const aa = byApp[aid];
        byApp[aid] = aa ? { answered: comb(aa.answered, ba.answered), correct: comb(aa.correct, ba.correct), edits: comb(aa.edits, ba.edits) } : ba;
      }
      dailyStats[dk] = {
        date: dk,
        practiceSessions: comb(ad.practiceSessions, bd.practiceSessions),
        questionsAnswered: comb(ad.questionsAnswered, bd.questionsAnswered),
        questionsCorrect: comb(ad.questionsCorrect, bd.questionsCorrect),
        editsAdded: comb(ad.editsAdded, bd.editsAdded),
        editsRemoved: comb(ad.editsRemoved, bd.editsRemoved),
        editsUpdated: comb(ad.editsUpdated, bd.editsUpdated),
        snapshotsCreated: comb(ad.snapshotsCreated, bd.snapshotsCreated),
        byApp,
      };
    }
    const shortcutStats: Record<string, ShortcutPracticeStat> = { ...acc.shortcutStats };
    for (const [k, bs] of Object.entries(b.shortcutStats)) {
      const as = shortcutStats[k];
      if (!as) { shortcutStats[k] = bs; continue; }
      const newer = Date.parse(bs.lastPracticedAt) >= Date.parse(as.lastPracticedAt) ? bs : as;
      const lastWrongAt = [as.lastWrongAt, bs.lastWrongAt].filter((x): x is string => Boolean(x)).sort().pop();
      shortcutStats[k] = { ...newer, correctCount: comb(as.correctCount, bs.correctCount), wrongCount: comb(as.wrongCount, bs.wrongCount), ...(lastWrongAt ? { lastWrongAt } : {}) };
    }
    const storeImports: Record<string, StoreImportRecord> = { ...acc.storeImports };
    for (const [af, bi] of Object.entries(b.storeImports)) {
      const ai = storeImports[af];
      if (!ai || Date.parse(bi.importedAt) >= Date.parse(ai.importedAt)) storeImports[af] = bi;
    }
    const earliest = Date.parse(b.trackingStartedAt) < Date.parse(acc.trackingStartedAt) ? b.trackingStartedAt : acc.trackingStartedAt;
    const unionIds = Array.from(new Set([...acc.appliedEventIds, ...b.appliedEventIds])).slice(-MAX_APPLIED_EVENT_IDS);
    const sameDevice = Boolean(acc.deviceId && b.deviceId && acc.deviceId === b.deviceId);
    const kpComb = (x: number, y: number) => (sameDevice || overlap ? Math.max(x, y) : x + y);
    let mergedKeypresses: Record<string, Record<string, number>> | undefined;
    if (acc.dailyKeypresses || b.dailyKeypresses) {
      mergedKeypresses = {};
      const allDates = new Set([
        ...Object.keys(acc.dailyKeypresses ?? {}),
        ...Object.keys(b.dailyKeypresses ?? {}),
      ]);
      for (const dk of allDates) {
        const ad = acc.dailyKeypresses?.[dk];
        const bd = b.dailyKeypresses?.[dk];
        if (ad && !bd) {
          mergedKeypresses[dk] = { ...ad };
        } else if (!ad && bd) {
          mergedKeypresses[dk] = { ...bd };
        } else if (ad && bd) {
          const day: Record<string, number> = {};
          for (const code of new Set([...Object.keys(ad), ...Object.keys(bd)])) {
            const val = kpComb(ad[code] ?? 0, bd[code] ?? 0);
            if (val > 0) day[code] = val;
          }
          if (Object.keys(day).length > 0) mergedKeypresses[dk] = day;
        }
      }
    }
    const mergedEnabled =
      acc.keypressTrackingEnabled !== undefined || b.keypressTrackingEnabled !== undefined
        ? Boolean(acc.keypressTrackingEnabled || b.keypressTrackingEnabled)
        : undefined;
    acc = {
      schemaVersion: ACTIVITY_STATS_SCHEMA_VERSION, trackingStartedAt: earliest,
      ...((acc.backfilledFromLog || b.backfilledFromLog) ? { backfilledFromLog: true } : {}),
      ...(preferredDeviceId ? { deviceId: preferredDeviceId } : (acc.deviceId ? { deviceId: acc.deviceId } : {})),
      ...(mergedEnabled !== undefined ? { keypressTrackingEnabled: mergedEnabled } : {}),
      ...(mergedKeypresses ? { dailyKeypresses: mergedKeypresses } : {}),
      dailyStats, shortcutStats, storeImports, appliedEventIds: unionIds,
    };
  }
  return acc;
}
