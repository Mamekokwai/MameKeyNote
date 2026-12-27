import { resolveBindingFullAction } from "./bindingText.js";
import type { ResolvedLocale } from "./i18n.js";
import { getLayerKey, normalizeModifiers } from "./modifiers.js";
import type { Binding, Keymap } from "./types.js";
import {
  buildShortcutStatKey,
  createEmptyActivityStats,
  DEFAULT_SUGGESTED_DECK_LIMIT,
  formatLocalDateKey,
  getReviewIntervalDays,
  type ActivityStatsFile,
  type DailyStatsEntry,
  type ShortcutPracticeStat,
} from "./activityStats.js";

export interface SuggestedPracticeItem {
  readonly binding: Binding;
  readonly layerKey: string;
  readonly statKey: string;
  readonly reason: "recent-miss" | "due-review" | "new-key" | "first-time";
}

export interface SuggestedPracticePlan {
  readonly items: readonly SuggestedPracticeItem[];
  readonly recentMissCount: number;
  readonly dueCount: number;
  readonly newCount: number;
  readonly isFirstTimeApp: boolean;
  readonly capNewCount: number;
}

export function isShortcutMastered(stat: ShortcutPracticeStat): boolean {
  if (stat.status !== "active") return false;
  const recent = stat.recentResults.slice(-3);
  if (recent.length < 2) return false;
  const hits = recent.filter((x) => x === 1).length;
  return hits >= 2 && stat.streak >= 1;
}

export function isRecentUnresolvedMiss(stat: ShortcutPracticeStat, nowMs: number): boolean {
  if (stat.status !== "active" || stat.wrongCount <= 0 || !stat.lastWrongAt) return false;
  const wrongMs = Date.parse(stat.lastWrongAt);
  if (Number.isNaN(wrongMs) || nowMs - wrongMs > 7 * 86_400_000) return false;
  const rr = stat.recentResults;
  return !(rr.length >= 2 && rr[rr.length - 1] === 1 && rr[rr.length - 2] === 1);
}

export function isReviewDue(stat: ShortcutPracticeStat, nowMs: number): boolean {
  if (stat.status !== "active") return false;
  if (stat.nextReviewAt) {
    const dueMs = Date.parse(stat.nextReviewAt);
    if (!Number.isNaN(dueMs)) return nowMs >= dueMs;
  }
  const lastMs = Date.parse(stat.lastPracticedAt);
  if (Number.isNaN(lastMs)) return true;
  return nowMs - lastMs >= getReviewIntervalDays(stat.streak) * 86_400_000;
}

export function buildSuggestedPracticePlan(
  keymap: Keymap,
  appId: string,
  stats: ActivityStatsFile,
  options: { readonly locale?: ResolvedLocale; readonly limit?: number; readonly nowMs?: number } = {},
): SuggestedPracticePlan {
  const locale = options.locale ?? "zh";
  const limit = Math.max(1, options.limit ?? DEFAULT_SUGGESTED_DECK_LIMIT);
  const nowMs = options.nowMs ?? Date.now();
  const todayKey = formatLocalDateKey(nowMs);
  const capNew = Math.floor(limit / 3);

  const candidates = keymap.bindings
    .filter((b) => resolveBindingFullAction(b, locale).trim().length > 0)
    .map((binding) => {
      const layerKey = getLayerKey(normalizeModifiers(binding.mods));
      const statKey = buildShortcutStatKey(appId, binding.mods, binding.code);
      return { binding, layerKey, statKey, stat: stats.shortcutStats[statKey] };
    });

  const practiced = candidates.filter((c) => c.stat && c.stat.status === "active" && (c.stat.correctCount + c.stat.wrongCount) > 0);
  if (practiced.length === 0) {
    const items = candidates.slice(0, limit).map((c) => ({ binding: c.binding, layerKey: c.layerKey, statKey: c.statKey, reason: "first-time" as const }));
    return { items, recentMissCount: 0, dueCount: 0, newCount: items.length, isFirstTimeApp: true, capNewCount: limit };
  }

  const recentMiss: SuggestedPracticeItem[] = [];
  const due: { item: SuggestedPracticeItem; lastMs: number }[] = [];
  const fresh: SuggestedPracticeItem[] = [];
  const passedToday: SuggestedPracticeItem[] = [];

  for (const c of candidates) {
    const st = c.stat;
    if (!st || st.status !== "active" || (st.correctCount + st.wrongCount) === 0) {
      fresh.push({ binding: c.binding, layerKey: c.layerKey, statKey: c.statKey, reason: "new-key" });
      continue;
    }
    const isTodayPassed = formatLocalDateKey(st.lastPracticedAt) === todayKey && st.recentResults[st.recentResults.length - 1] === 1;
    if (isRecentUnresolvedMiss(st, nowMs)) {
      recentMiss.push({ binding: c.binding, layerKey: c.layerKey, statKey: c.statKey, reason: "recent-miss" });
    } else if (isTodayPassed) {
      passedToday.push({ binding: c.binding, layerKey: c.layerKey, statKey: c.statKey, reason: "due-review" });
    } else if (isReviewDue(st, nowMs)) {
      due.push({ item: { binding: c.binding, layerKey: c.layerKey, statKey: c.statKey, reason: "due-review" }, lastMs: Date.parse(st.lastPracticedAt) || 0 });
    }
  }
  due.sort((a, b) => a.lastMs - b.lastMs);

  const picked: SuggestedPracticeItem[] = [];
  for (const it of recentMiss) { if (picked.length >= limit) break; picked.push(it); }
  const rCnt = picked.length;
  for (const d of due) { if (picked.length >= limit) break; picked.push(d.item); }
  const dCnt = picked.length - rCnt;
  let nCnt = 0;
  for (const it of fresh) { if (picked.length >= limit || nCnt >= capNew) break; picked.push(it); nCnt += 1; }
  for (const it of passedToday) { if (picked.length >= limit) break; picked.push(it); }
  return { items: picked, recentMissCount: rCnt, dueCount: dCnt, newCount: nCnt, isFirstTimeApp: false, capNewCount: capNew };
}

export interface StreakSummary { readonly current: number; readonly best: number; }

export function computeStreakDays(dailyStats: Readonly<Record<string, DailyStatsEntry>>, todayKey: string = formatLocalDateKey()): StreakSummary {
  const active = Object.values(dailyStats).filter((d) => d.questionsAnswered > 0 || d.practiceSessions > 0).map((d) => d.date).sort();
  if (active.length === 0) return { current: 0, best: 0 };
  const set = new Set(active);
  const toDay = (dk: string) => Math.floor(Date.parse(`${dk}T00:00:00Z`) / 86_400_000);
  let best = 0, run = 0, prev = -999999;
  for (const dk of active) { const day = toDay(dk); run = day === prev + 1 ? run + 1 : 1; if (run > best) best = run; prev = day; }
  let current = 0, cursor = set.has(todayKey) ? toDay(todayKey) : toDay(todayKey) - 1;
  while (set.has(new Date(cursor * 86_400_000).toISOString().slice(0, 10))) { current += 1; cursor -= 1; }
  return { current, best };
}

export function computeTopMissedShortcuts(stats: ActivityStatsFile, limit = 10): ShortcutPracticeStat[] {
  return Object.values(stats.shortcutStats)
    .filter((s) => s.status === "active" && s.wrongCount > 0)
    .sort((a, b) => b.wrongCount - a.wrongCount || (b.lastWrongAt ?? "").localeCompare(a.lastWrongAt ?? "") || a.key.localeCompare(b.key))
    .slice(0, limit);
}

export interface AppMasterySummary {
  readonly appId: string; readonly appName: string; readonly mastered: number; readonly practiced: number;
  readonly totalAttempts: number; readonly correctAttempts: number; readonly accuracyPct: number; readonly masteryPct: number; readonly storeId?: string;
}

export function computeMasteryByApp(stats: ActivityStatsFile): AppMasterySummary[] {
  const map = new Map<string, { name: string; m: number; p: number; t: number; c: number }>();
  for (const s of Object.values(stats.shortcutStats)) {
    if (s.status !== "active") continue;
    let cur = map.get(s.appId);
    if (!cur) { cur = { name: s.appNameSnapshot, m: 0, p: 0, t: 0, c: 0 }; map.set(s.appId, cur); }
    cur.p += 1; cur.t += s.correctCount + s.wrongCount; cur.c += s.correctCount;
    if (isShortcutMastered(s)) cur.m += 1;
  }
  return Array.from(map.entries()).map(([appId, v]) => ({
    appId, appName: v.name, mastered: v.m, practiced: v.p, totalAttempts: v.t, correctAttempts: v.c,
    accuracyPct: v.t > 0 ? Math.round((v.c / v.t) * 100) : 0,
    masteryPct: v.p > 0 ? Math.round((v.m / v.p) * 100) : 0,
    ...(stats.storeImports[appId]?.storeId ? { storeId: stats.storeImports[appId]!.storeId } : {}),
  })).sort((a, b) => b.practiced - a.practiced || a.appName.localeCompare(b.appName));
}

export function migrateLegacyActivityLog(
  legacyEvents: readonly {
    readonly id: string;
    readonly timestamp: string;
    readonly kind: string;
    readonly appFile?: string;
    readonly practice?: { readonly total: number; readonly correct: number };
  }[],
  nowIso: string = new Date().toISOString(),
): ActivityStatsFile {
  const base = createEmptyActivityStats(nowIso);
  if (legacyEvents.length === 0) return base;
  const dailyStats: Record<string, DailyStatsEntry> = {};
  const appliedIds: string[] = [];
  for (const ev of legacyEvents) {
    if (appliedIds.includes(ev.id)) continue;
    appliedIds.push(ev.id);
    const dk = formatLocalDateKey(ev.timestamp);
    const cur = dailyStats[dk] ?? { date: dk, practiceSessions: 0, questionsAnswered: 0, questionsCorrect: 0, editsAdded: 0, editsRemoved: 0, editsUpdated: 0, snapshotsCreated: 0, byApp: {} };
    if (ev.kind === "practice" && ev.practice) {
      const aid = ev.appFile ?? "unknown";
      const prevA = cur.byApp[aid] ?? { answered: 0, correct: 0, edits: 0 };
      dailyStats[dk] = {
        ...cur,
        practiceSessions: cur.practiceSessions + 1,
        questionsAnswered: cur.questionsAnswered + (ev.practice.total || 0),
        questionsCorrect: cur.questionsCorrect + (ev.practice.correct || 0),
        byApp: { ...cur.byApp, [aid]: { answered: prevA.answered + (ev.practice.total || 0), correct: prevA.correct + (ev.practice.correct || 0), edits: prevA.edits } },
      };
    } else if (ev.kind === "keymap_edit") {
      dailyStats[dk] = { ...cur, editsUpdated: cur.editsUpdated + 1 };
    }
  }
  return { ...base, backfilledFromLog: true, dailyStats, appliedEventIds: appliedIds.slice(-1200) };
}
