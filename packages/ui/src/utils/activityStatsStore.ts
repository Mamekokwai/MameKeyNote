import {
  ACTIVITY_STATS_FILE_NAME,
  createEmptyActivityStats,
  getShardFileName,
  loadAndMaybeMigrateActivityStats,
  migrateLegacyActivityLog,
  migrateShardsToSingleFile,
  parseActivityStatsJson,
  serializeActivityStatsJson,
  type ActivityStatsFile,
  type ActivityStatsFsAdapter,
  type ActivityStorageMode,
  type StoreIndex,
  parseStoreIndexJson,
} from "@mamekeynote/core";
import { loadActivityHistory } from "./activityHistory.js";

const DEVICE_ID_KEY = "mamekeynote.activity-device-id.v1";
const STATS_FALLBACK_KEY = "mamekeynote.activity-stats.v1";
const STORE_INDEX_CACHE_KEY = "mamekeynote.store.index.v1";

export interface ActivityStatsSnapshot {
  readonly stats: ActivityStatsFile;
  readonly mode: ActivityStorageMode;
  readonly migratedToSharded: boolean;
  readonly migrationReason?: "sync-dir" | "conflict-copy";
  readonly corruptedFiles: readonly string[];
  readonly usingFallbackStorage: boolean;
}

type Listener = () => void;
const listeners = new Set<Listener>();
function emit(): void {
  for (const fn of listeners) { try { fn(); } catch { /* ignore */ } }
}
export function subscribeActivityStats(listener: Listener): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function getOrCreateDeviceId(): string {
  if (typeof localStorage === "undefined") return "mem1";
  try {
    const existing = localStorage.getItem(DEVICE_ID_KEY);
    if (existing && /^[a-zA-Z0-9_-]{4,24}$/.test(existing)) return existing;
    const next = `d${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-4)}`;
    localStorage.setItem(DEVICE_ID_KEY, next);
    return next;
  } catch {
    return "local1";
  }
}

export function loadCachedStoreIndex(): StoreIndex | null {
  if (typeof localStorage === "undefined") return null;
  try {
    const raw = localStorage.getItem(STORE_INDEX_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { index?: unknown };
    if (parsed && parsed.index) return parseStoreIndexJson(JSON.stringify(parsed.index));
    return null;
  } catch {
    return null;
  }
}

let cachedSnapshot: ActivityStatsSnapshot | null = null;
let activeAdapter: ActivityStatsFsAdapter | null = null;

function saveFallback(s: ActivityStatsFile): void {
  if (typeof localStorage === "undefined") return;
  try { localStorage.setItem(STATS_FALLBACK_KEY, serializeActivityStatsJson(s)); } catch { /* ignore */ }
}
function loadFallback(): ActivityStatsFile {
  if (typeof localStorage !== "undefined") {
    try { const r = localStorage.getItem(STATS_FALLBACK_KEY); if (r) { const x = parseActivityStatsJson(r); if (x) return x; } } catch { /* ignore */ }
  }
  const leg = loadActivityHistory();
  if (leg.length > 0) { const m = migrateLegacyActivityLog(leg); saveFallback(m); return m; }
  return createEmptyActivityStats();
}
export function getActivityStatsSnapshot(): ActivityStatsSnapshot {
  if (!cachedSnapshot) cachedSnapshot = { stats: loadFallback(), mode: "single", migratedToSharded: false, corruptedFiles: [], usingFallbackStorage: true };
  return cachedSnapshot;
}
async function persistStats(s: ActivityStatsFile, m: ActivityStorageMode, ad: ActivityStatsFsAdapter | null): Promise<void> {
  if (!ad) { saveFallback(s); return; }
  await ad.writeActivityFile(m === "sharded" ? getShardFileName(s.deviceId ?? getOrCreateDeviceId()) : ACTIVITY_STATS_FILE_NAME, serializeActivityStatsJson(s));
}
export async function initActivityStatsStore(ad: ActivityStatsFsAdapter | null): Promise<ActivityStatsSnapshot> {
  activeAdapter = ad;
  if (!ad) { cachedSnapshot = { stats: loadFallback(), mode: "single", migratedToSharded: false, corruptedFiles: [], usingFallbackStorage: true }; emit(); return cachedSnapshot; }
  const devId = getOrCreateDeviceId();
  try {
    const ld = await loadAndMaybeMigrateActivityStats(ad, devId);
    const has = Object.keys(ld.stats.dailyStats).length > 0 || Object.keys(ld.stats.shortcutStats).length > 0 || Object.keys(ld.stats.storeImports).length > 0;
    let stats = ld.stats;
    if (!has) { const leg = loadActivityHistory(); if (leg.length > 0) { stats = { ...migrateLegacyActivityLog(leg), deviceId: devId }; await persistStats(stats, ld.mode, ad); } }
    cachedSnapshot = { stats, mode: ld.mode, migratedToSharded: ld.migratedToSharded, ...(ld.migrationReason ? { migrationReason: ld.migrationReason } : {}), corruptedFiles: ld.corruptedFiles, usingFallbackStorage: false };
    emit(); return cachedSnapshot;
  } catch { cachedSnapshot = { stats: loadFallback(), mode: "single", migratedToSharded: false, corruptedFiles: [], usingFallbackStorage: true }; emit(); return cachedSnapshot; }
}

export function updateActivityStats(updater: (prev: ActivityStatsFile) => ActivityStatsFile): ActivityStatsFile {
  const cur = getActivityStatsSnapshot();
  const next = updater(cur.stats);
  if (next === cur.stats) return next;
  cachedSnapshot = { ...cur, stats: next };
  emit();
  void persistStats(next, cur.mode, cur.usingFallbackStorage ? null : activeAdapter).catch(() => saveFallback(next));
  return next;
}
export async function clearActivityStatsData(): Promise<void> {
  const cur = getActivityStatsSnapshot();
  const em = createEmptyActivityStats(new Date().toISOString(), cur.mode === "sharded" ? getOrCreateDeviceId() : undefined);
  cachedSnapshot = { ...cur, stats: em, migratedToSharded: false };
  saveFallback(em);
  emit();
  if (activeAdapter && !cur.usingFallbackStorage) {
    try { await persistStats(em, cur.mode, activeAdapter); } catch { /* ignore */ }
  }
}
export async function switchShardsBackToSingleFile(): Promise<boolean> {
  if (!activeAdapter) return false;
  const cur = getActivityStatsSnapshot();
  const merged = await migrateShardsToSingleFile(activeAdapter);
  cachedSnapshot = { ...cur, stats: merged, mode: "single", migratedToSharded: false };
  emit();
  return true;
}
