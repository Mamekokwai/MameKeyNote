/**
 * 本地活动历史记录（参考 Patina / Argus 时间线设计）：
 * - 100% 存储在当前设备 localStorage，绝不联网、绝不污染同步目录；
 * - 仅记录高价值事件（键位变更与快照、练习成绩与错题、商店导入、配列变更、数据目录切换），
 *   滚动上限 500 条防止无限增长。
 */

import type { ActivityUndoPatch } from "@mamekeynote/core";

export type ActivityEventKind =
  | "keymap_edit"
  | "practice"
  | "store_import"
  | "layout_change"
  | "system";

export interface PracticeActivityMeta {
  readonly total: number;
  readonly correct: number;
  readonly accuracyPct: number;
  readonly missedShortcuts?: readonly string[];
}

export interface ActivityEvent {
  readonly id: string;
  readonly timestamp: string;
  readonly kind: ActivityEventKind;
  readonly title: string;
  readonly titleEn?: string;
  readonly detail?: string;
  readonly detailEn?: string;
  readonly appFile?: string;
  readonly appName?: string;
  readonly practice?: PracticeActivityMeta;
  readonly editSubtype?: "binding" | "clear-layer" | "cleanup-orphans" | "store-overwrite-merge" | "custom-mod" | "restore";
  readonly layerKey?: string;
  readonly code?: string;
  readonly affectedKeys?: readonly string[];
  readonly customModCode?: string;
  readonly undoPatch?: ActivityUndoPatch;
}

export type NewActivityEvent = Omit<ActivityEvent, "id" | "timestamp"> & {
  readonly timestamp?: string;
};

const STORAGE_KEY = "mamekeynote.activity-history.v1";
export const MAX_ACTIVITY_HISTORY_ITEMS = 500;

const VALID_KINDS = new Set<ActivityEventKind>([
  "keymap_edit",
  "practice",
  "store_import",
  "layout_change",
  "system",
]);

type Listener = () => void;
const listeners = new Set<Listener>();

function emitChange(): void {
  for (const fn of listeners) {
    try {
      fn();
    } catch {
      // ignore subscriber errors
    }
  }
}

export function subscribeActivityHistory(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function isValidEvent(raw: unknown): raw is ActivityEvent {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return false;
  const rec = raw as Record<string, unknown>;
  return (
    typeof rec["id"] === "string" &&
    typeof rec["timestamp"] === "string" &&
    typeof rec["kind"] === "string" &&
    VALID_KINDS.has(rec["kind"] as ActivityEventKind) &&
    typeof rec["title"] === "string"
  );
}

export function loadActivityHistory(): ActivityEvent[] {
  if (typeof localStorage === "undefined") return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isValidEvent).slice(0, MAX_ACTIVITY_HISTORY_ITEMS);
  } catch {
    return [];
  }
}

function saveActivityHistory(events: readonly ActivityEvent[]): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(events.slice(0, MAX_ACTIVITY_HISTORY_ITEMS)),
    );
  } catch {
    // ignore storage quota errors
  }
}

export function recordActivityEvent(input: NewActivityEvent): ActivityEvent {
  const nowIso = input.timestamp ?? new Date().toISOString();
  const entry: ActivityEvent = {
    id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    timestamp: nowIso,
    kind: input.kind,
    title: input.title,
    ...(input.titleEn ? { titleEn: input.titleEn } : {}),
    ...(input.detail ? { detail: input.detail } : {}),
    ...(input.detailEn ? { detailEn: input.detailEn } : {}),
    ...(input.appFile ? { appFile: input.appFile } : {}),
    ...(input.appName ? { appName: input.appName } : {}),
    ...(input.practice ? { practice: input.practice } : {}),
    ...(input.editSubtype ? { editSubtype: input.editSubtype } : {}),
    ...(input.layerKey !== undefined ? { layerKey: input.layerKey } : {}),
    ...(input.code ? { code: input.code } : {}),
    ...(input.affectedKeys ? { affectedKeys: input.affectedKeys } : {}),
    ...(input.customModCode ? { customModCode: input.customModCode } : {}),
    ...(input.undoPatch ? { undoPatch: input.undoPatch } : {}),
  };
  const next = [entry, ...loadActivityHistory()].slice(
    0,
    MAX_ACTIVITY_HISTORY_ITEMS,
  );
  saveActivityHistory(next);
  emitChange();
  return entry;
}

export function clearActivityHistory(): void {
  if (typeof localStorage !== "undefined") {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
  }
  emitChange();
}

export function exportActivityHistoryJson(
  events: readonly ActivityEvent[],
): string {
  return JSON.stringify(
    {
      version: 1,
      exportedAt: new Date().toISOString(),
      count: events.length,
      events,
    },
    null,
    2,
  );
}

export interface ActivityHistoryStats {
  readonly totalCount: number;
  readonly practiceCount: number;
  readonly averageAccuracyPct: number | null;
  readonly activeAppCount: number;
  readonly topMissedShortcuts: readonly { readonly label: string; readonly count: number }[];
}

export function computeActivityStats(
  events: readonly ActivityEvent[],
): ActivityHistoryStats {
  let practiceCount = 0;
  let accuracySum = 0;
  const appSet = new Set<string>();
  const missedMap = new Map<string, number>();

  for (const ev of events) {
    if (ev.appName) appSet.add(ev.appName);
    else if (ev.appFile) appSet.add(ev.appFile);
    if (ev.kind === "practice" && ev.practice) {
      practiceCount += 1;
      accuracySum += ev.practice.accuracyPct;
      for (const m of ev.practice.missedShortcuts ?? []) {
        missedMap.set(m, (missedMap.get(m) ?? 0) + 1);
      }
    }
  }

  const topMissedShortcuts = Array.from(missedMap.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 6)
    .map(([label, count]) => ({ label, count }));

  return {
    totalCount: events.length,
    practiceCount,
    averageAccuracyPct:
      practiceCount > 0 ? Math.round(accuracySum / practiceCount) : null,
    activeAppCount: appSet.size,
    topMissedShortcuts,
  };
}
