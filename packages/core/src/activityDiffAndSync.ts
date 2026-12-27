import { resolveBindingFullAction } from "./bindingText.js";
import type { ResolvedLocale } from "./i18n.js";
import { formatLayerLabel, formatShortcut, getLayerKey, normalizeModifiers } from "./modifiers.js";
import { formatMouseActionLabel, getMouseActionDef } from "./mouseActions.js";
import { findKeyDef } from "./layouts/index.js";
import type { StoreIndex, StoreIndexEntry } from "./storeSchema.js";
import type { Binding, KeyboardLayout, Keymap } from "./types.js";
import {
  ACTIVITY_STATS_FILE_NAME,
  ACTIVITY_STATS_SHARD_PREFIX,
  createEmptyActivityStats,
  mergeActivityStats,
  parseActivityStatsJson,
  serializeActivityStatsJson,
  type ActivityEventLike,
  type ActivityStatsFile,
  type ActivityStatsFsAdapter,
  type ActivityStorageMode,
  type StoreImportRecord,
  MAX_UNDO_WINDOW_EDITS,
} from "./activityStats.js";

const SYNC_DIR_PATH_RE = /(?:^|[\\/])(?:OneDrive(?:\s*-[^\\/]*)?|iCloud(?:Drive)?|Dropbox|Google\s*Drive|My\s*Drive|Nutstore|坚果云)(?:[\\/]|$)/i;
const SYNC_MARKER_NAMES = new Set([".stfolder", ".obsidian", ".dropbox", ".SyncID"]);
const CONFLICT_FILE_RE = /(?:conflict|conflicted copy|\s\(\d+\))\.json$|activity-stats[^/\\]*\.conflict/i;
const SHARD_FILE_RE = /^activity-stats\.([a-zA-Z0-9_-]{4,40})\.json$/;

export interface ActivityStorageDetection {
  readonly mode: ActivityStorageMode;
  readonly reason?: "sync-dir" | "conflict-copy" | "existing-shards";
  readonly conflictFiles: readonly string[];
  readonly shardFiles: readonly string[];
  readonly hasSingleFile: boolean;
}

export function isSyncDataDir(dataDir: string, hasSyncMarker = false): boolean {
  if (hasSyncMarker) return true;
  return SYNC_DIR_PATH_RE.test(dataDir);
}

export function isActivityConflictCopy(fileName: string): boolean {
  if (!/^activity-stats/i.test(fileName)) return false;
  if (fileName === ACTIVITY_STATS_FILE_NAME) return false;
  if (SHARD_FILE_RE.test(fileName)) return false;
  return /conflict/i.test(fileName) || /\(\d+\)/.test(fileName);
}

export function isActivityShardFile(fileName: string): boolean {
  return SHARD_FILE_RE.test(fileName) && !/conflict/i.test(fileName);
}

export function hasSyncMarkerEntry(entries: readonly string[]): boolean {
  return entries.some((name) => SYNC_MARKER_NAMES.has(name));
}

export function getShardFileName(deviceId: string): string {
  const safe = deviceId.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 32) || "local";
  return `${ACTIVITY_STATS_SHARD_PREFIX}${safe}.json`;
}

export function detectActivityStorageMode(input: {
  readonly dataDir: string;
  readonly entries: readonly string[];
  readonly hasSyncMarker?: boolean;
}): ActivityStorageDetection {
  const conflictFiles = input.entries.filter(isActivityConflictCopy);
  const shardFiles = input.entries.filter(isActivityShardFile);
  const hasSingleFile = input.entries.includes(ACTIVITY_STATS_FILE_NAME);
  if (conflictFiles.length > 0) {
    return { mode: "sharded", reason: "conflict-copy", conflictFiles, shardFiles, hasSingleFile };
  }
  if (isSyncDataDir(input.dataDir, Boolean(input.hasSyncMarker || hasSyncMarkerEntry(input.entries)))) {
    return { mode: "sharded", reason: "sync-dir", conflictFiles, shardFiles, hasSingleFile };
  }
  if (shardFiles.length > 0 && !hasSingleFile) {
    return { mode: "sharded", reason: "existing-shards", conflictFiles, shardFiles, hasSingleFile };
  }
  return { mode: "single", conflictFiles, shardFiles, hasSingleFile };
}

export interface KeymapDiffItem {
  readonly kind: "added" | "removed" | "updated";
  readonly layerKey: string;
  readonly layerLabel: string;
  readonly code: string;
  readonly shortcutLabel: string;
  readonly beforeAction?: string;
  readonly afterAction?: string;
}

export interface KeymapDiffSummary {
  readonly added: readonly KeymapDiffItem[];
  readonly removed: readonly KeymapDiffItem[];
  readonly updated: readonly KeymapDiffItem[];
  readonly totalChanges: number;
}

function bindingSig(b: Binding, locale: ResolvedLocale): string {
  return JSON.stringify([resolveBindingFullAction(b, locale), b.note, b.category, b.i18n ?? null]);
}

export function diffKeymaps(
  before: Keymap,
  after: Keymap,
  layout?: KeyboardLayout,
  locale: ResolvedLocale = "zh",
): KeymapDiffSummary {
  const mkId = (b: Binding) => `${getLayerKey(normalizeModifiers(b.mods))}::${b.code}`;
  const mkLabel = (b: Binding) => {
    const keyLabel = getMouseActionDef(b.code)
      ? formatMouseActionLabel(b.code, locale)
      : (layout ? (findKeyDef(layout, b.code)?.label ?? b.code) : b.code);
    return formatShortcut(b.mods, keyLabel, layout);
  };
  const beforeMap = new Map<string, Binding>();
  for (const b of before.bindings) beforeMap.set(mkId(b), b);
  const afterMap = new Map<string, Binding>();
  for (const b of after.bindings) afterMap.set(mkId(b), b);

  const added: KeymapDiffItem[] = [];
  const removed: KeymapDiffItem[] = [];
  const updated: KeymapDiffItem[] = [];

  for (const [id, ab] of afterMap) {
    const bb = beforeMap.get(id);
    const layerKey = getLayerKey(normalizeModifiers(ab.mods));
    const layerLabel = formatLayerLabel(ab.mods, locale, layout);
    if (!bb) {
      added.push({ kind: "added", layerKey, layerLabel, code: ab.code, shortcutLabel: mkLabel(ab), afterAction: resolveBindingFullAction(ab, locale) });
    } else if (bindingSig(bb, locale) !== bindingSig(ab, locale)) {
      updated.push({
        kind: "updated", layerKey, layerLabel, code: ab.code, shortcutLabel: mkLabel(ab),
        beforeAction: resolveBindingFullAction(bb, locale), afterAction: resolveBindingFullAction(ab, locale),
      });
    }
  }
  for (const [id, bb] of beforeMap) {
    if (!afterMap.has(id)) {
      const layerKey = getLayerKey(normalizeModifiers(bb.mods));
      removed.push({
        kind: "removed", layerKey, layerLabel: formatLayerLabel(bb.mods, locale, layout),
        code: bb.code, shortcutLabel: mkLabel(bb), beforeAction: resolveBindingFullAction(bb, locale),
      });
    }
  }
  return { added, removed, updated, totalChanges: added.length + removed.length + updated.length };
}

export interface CanUndoActivityContext {
  readonly existingApps: readonly string[];
  readonly corruptedApps?: readonly string[];
  readonly hasSnapshot?: (snapshotId: string) => boolean;
}

export interface CanUndoActivityResult {
  readonly allowed: boolean;
  readonly reason?: "not-edit" | "no-baseline" | "app-missing" | "app-corrupted" | "outside-window" | "later-dependent-edit" | "later-bulk-op" | "later-layout-or-restore" | "custom-mod-in-use";
}

export function canUndoActivityEvent(
  event: ActivityEventLike,
  allAppEventsNewestFirst: readonly ActivityEventLike[],
  ctx: CanUndoActivityContext,
): CanUndoActivityResult {
  if (event.kind !== "keymap_edit") return { allowed: false, reason: "not-edit" };
  const patch = event.undoPatch;
  if (!patch) return { allowed: false, reason: "no-baseline" };
  if (patch.beforeSnapshotId && ctx.hasSnapshot && !ctx.hasSnapshot(patch.beforeSnapshotId)) {
    return { allowed: false, reason: "no-baseline" };
  }
  if (!event.appFile || !ctx.existingApps.includes(event.appFile)) {
    return { allowed: false, reason: "app-missing" };
  }
  if (ctx.corruptedApps?.includes(event.appFile)) {
    return { allowed: false, reason: "app-corrupted" };
  }

  const appEdits = allAppEventsNewestFirst.filter((e) => e.appFile === event.appFile && e.kind === "keymap_edit");
  const idxInEdits = appEdits.findIndex((e) => e.id === event.id);
  if (idxInEdits === -1 || idxInEdits >= MAX_UNDO_WINDOW_EDITS) {
    return { allowed: false, reason: "outside-window" };
  }

  const eventMs = Date.parse(event.timestamp);
  const targetKey = `${patch.layerKey}::${patch.code}`;
  for (const other of allAppEventsNewestFirst) {
    if (other.id === event.id || other.appFile !== event.appFile) continue;
    const otherMs = Date.parse(other.timestamp);
    if (!Number.isNaN(eventMs) && !Number.isNaN(otherMs) && otherMs <= eventMs) continue;
    if (other.kind === "layout_change" || other.editSubtype === "restore") {
      return { allowed: false, reason: "later-layout-or-restore" };
    }
    if (other.editSubtype === "clear-layer" && other.layerKey === patch.layerKey) {
      return { allowed: false, reason: "later-bulk-op" };
    }
    if ((other.editSubtype === "cleanup-orphans" || other.editSubtype === "store-overwrite-merge") && other.affectedKeys?.includes(targetKey)) {
      return { allowed: false, reason: "later-bulk-op" };
    }
    if (other.kind === "keymap_edit" && other.undoPatch) {
      const otherKey = `${other.undoPatch.layerKey}::${other.undoPatch.code}`;
      if (otherKey === targetKey) return { allowed: false, reason: "later-dependent-edit" };
      if (event.editSubtype === "custom-mod" && event.customModCode && other.undoPatch.mods.includes(event.customModCode)) {
        return { allowed: false, reason: "custom-mod-in-use" };
      }
    }
  }
  return { allowed: true };
}

export interface StoreUpdateCheckResult {
  readonly status: "none" | "up-to-date" | "update-available";
  readonly latestEntry?: StoreIndexEntry;
}

export function compareStoreImportUpdate(record: StoreImportRecord, cachedIndex: StoreIndex | null): StoreUpdateCheckResult {
  if (!cachedIndex) return { status: "none" };
  const entry = cachedIndex.keymaps.find((k) => k.id === record.storeId);
  if (!entry) return { status: "none" };
  if (entry.revision > record.revision) return { status: "update-available", latestEntry: entry };
  if (entry.revision === record.revision) {
    if (record.contentHash && entry.contentHash && record.contentHash.toLowerCase() !== entry.contentHash.toLowerCase()) return { status: "update-available", latestEntry: entry };
    if (record.updatedAt && entry.updatedAt && Date.parse(entry.updatedAt) > Date.parse(record.updatedAt)) return { status: "update-available", latestEntry: entry };
    if (record.appVersion && entry.appVersion && entry.appVersion !== record.appVersion) return { status: "update-available", latestEntry: entry };
  }
  return { status: "up-to-date", latestEntry: entry };
}

export interface LoadedActivityStorage {
  readonly stats: ActivityStatsFile;
  readonly mode: ActivityStorageMode;
  readonly migratedToSharded: boolean;
  readonly migrationReason?: "sync-dir" | "conflict-copy";
  readonly corruptedFiles: readonly string[];
}

export async function loadAndMaybeMigrateActivityStats(
  fsAdapter: ActivityStatsFsAdapter,
  deviceId: string,
  nowMs: number = Date.now(),
): Promise<LoadedActivityStorage> {
  const listing = await fsAdapter.listActivityFiles();
  const det = detectActivityStorageMode(listing);
  const corruptedFiles: string[] = [];
  const parsedFiles: ActivityStatsFile[] = [];
  const readSafe = async (fn: string): Promise<void> => {
    const raw = await fsAdapter.readActivityFile(fn);
    if (!raw) return;
    const p = parseActivityStatsJson(raw);
    if (!p) { corruptedFiles.push(fn); try { await fsAdapter.renameActivityFile(fn, `${fn}.corrupt`); } catch { /* ignore */ } return; }
    parsedFiles.push(p);
  };
  if (det.hasSingleFile) await readSafe(ACTIVITY_STATS_FILE_NAME);
  for (const cf of det.conflictFiles) await readSafe(cf);
  for (const sf of det.shardFiles) await readSafe(sf);
  const merged = parsedFiles.length > 0 ? mergeActivityStats(parsedFiles, deviceId) : createEmptyActivityStats(new Date(nowMs).toISOString(), deviceId);

  if (det.mode === "sharded" && (det.hasSingleFile || det.conflictFiles.length > 0)) {
    const shardName = getShardFileName(deviceId);
    const serialized = serializeActivityStatsJson({ ...merged, deviceId });
    await fsAdapter.writeActivityFile(shardName, serialized);
    const verify = await fsAdapter.readActivityFile(shardName);
    if (!verify || !parseActivityStatsJson(verify)) {
      throw new Error("分片写入校验失败，已保留原始统计文件");
    }
    if (det.hasSingleFile) {
      await fsAdapter.renameActivityFile(ACTIVITY_STATS_FILE_NAME, `activity-stats.migrated-${nowMs}.bak`);
    }
    for (let i = 0; i < det.conflictFiles.length; i += 1) {
      await fsAdapter.renameActivityFile(det.conflictFiles[i]!, `activity-stats.conflict-${nowMs}-${i}.bak`);
    }
    return {
      stats: { ...merged, deviceId },
      mode: "sharded",
      migratedToSharded: true,
      migrationReason: det.reason === "conflict-copy" ? "conflict-copy" : "sync-dir",
      corruptedFiles,
    };
  }

  return { stats: det.mode === "sharded" ? { ...merged, deviceId } : merged, mode: det.mode, migratedToSharded: false, corruptedFiles };
}

export async function migrateShardsToSingleFile(
  fsAdapter: ActivityStatsFsAdapter,
  nowMs: number = Date.now(),
): Promise<ActivityStatsFile> {
  const listing = await fsAdapter.listActivityFiles();
  const det = detectActivityStorageMode(listing);
  const parsedFiles: ActivityStatsFile[] = [];
  if (det.hasSingleFile) {
    const raw = await fsAdapter.readActivityFile(ACTIVITY_STATS_FILE_NAME);
    const p = raw ? parseActivityStatsJson(raw) : null;
    if (p) parsedFiles.push(p);
  }
  for (const sf of det.shardFiles) {
    const raw = await fsAdapter.readActivityFile(sf);
    const p = raw ? parseActivityStatsJson(raw) : null;
    if (p) parsedFiles.push(p);
  }
  const merged = mergeActivityStats(parsedFiles);
  const { deviceId: _omit, ...singlePayload } = merged;
  const serialized = serializeActivityStatsJson(singlePayload);
  await fsAdapter.writeActivityFile(ACTIVITY_STATS_FILE_NAME, serialized);
  const verify = await fsAdapter.readActivityFile(ACTIVITY_STATS_FILE_NAME);
  if (!verify || !parseActivityStatsJson(verify)) {
    throw new Error("单文件合并校验失败，已保留原始分片文件");
  }
  for (let i = 0; i < det.shardFiles.length; i += 1) {
    await fsAdapter.renameActivityFile(det.shardFiles[i]!, `${det.shardFiles[i]!}.migrated-${nowMs}.bak`);
  }
  return singlePayload;
}
