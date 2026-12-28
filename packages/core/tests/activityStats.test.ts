import { describe, expect, it } from "vitest";
import {
  ACTIVITY_STATS_FILE_NAME,
  aggregateKeypresses,
  buildShortcutStatKey,
  buildSuggestedPracticePlan,
  canUndoActivityEvent,
  clearKeypressStatsInStats,
  compareStoreImportUpdate,
  computeMasteryByApp,
  computeStreakDays,
  computeTopMissedShortcuts,
  createEmptyActivityStats,
  detectActivityStorageMode,
  diffKeymaps,
  formatKeypressDisplayLabel,
  getShardFileName,
  getSingleKeyDailySeries,
  loadAndMaybeMigrateActivityStats,
  markAppShortcutsOrphaned,
  mergeActivityStats,
  migrateShardsToSingleFile,
  parseActivityStatsJson,
  recordEditInStats,
  recordKeypressBatchInStats,
  recordPracticeAnswerInStats,
  recordPracticeSessionCompletedInStats,
  serializeActivityStatsJson,
  setKeypressTrackingEnabledInStats,
  type ActivityStatsFsAdapter,
  type Keymap,
  type StoreIndex,
} from "../src/index.js";

function createMemFs(dataDir: string, initial: Record<string, string>, hasSyncMarker = false): ActivityStatsFsAdapter & { files: Map<string, string>; failNextWrite: boolean } {
  const files = new Map<string, string>(Object.entries(initial));
  const fs = {
    files,
    failNextWrite: false,
    async getDataDir() { return dataDir; },
    async listActivityFiles() { return { dataDir, entries: Array.from(files.keys()).sort(), hasSyncMarker }; },
    async readActivityFile(fn: string) { return files.get(fn) ?? null; },
    async writeActivityFile(fn: string, content: string) {
      if (fs.failNextWrite) { fs.failNextWrite = false; throw new Error("disk full"); }
      files.set(fn, content);
    },
    async renameActivityFile(from: string, to: string) {
      const val = files.get(from);
      if (val !== undefined) { files.delete(from); files.set(to, val); }
    },
  };
  return fs;
}

describe("activityStats core", () => {
  it("supports single-file read/write, corrupt backup, sync detection, and conflict-copy auto sharding", async () => {
    const empty = createEmptyActivityStats("2026-12-27T00:00:00.000Z");
    const s1 = recordPracticeAnswerInStats(empty, {
      appId: "Blender", appName: "Blender", mods: ["Alt"], code: "KeyS",
      actionLabel: "沿法线缩放", correct: false, timestamp: "2026-12-27T10:00:00.000Z", eventId: "ev-1",
    });
    const memSingle = createMemFs("C:\\Users\\Demo\\MameKeyNote", {
      [ACTIVITY_STATS_FILE_NAME]: serializeActivityStatsJson(s1),
    });
    const loaded1 = await loadAndMaybeMigrateActivityStats(memSingle, "devA", Date.parse("2026-12-27T12:00:00Z"));
    expect(loaded1.mode).toBe("single");
    expect(loaded1.migratedToSharded).toBe(false);
    expect(loaded1.stats.shortcutStats[buildShortcutStatKey("Blender", ["Alt"], "KeyS")]?.wrongCount).toBe(1);

    // Conflict copy " (1)" triggers sharding migration & preserves .bak
    const memConflict = createMemFs("C:\\Users\\Demo\\MameKeyNote", {
      [ACTIVITY_STATS_FILE_NAME]: serializeActivityStatsJson(s1),
      "activity-stats (1).json": serializeActivityStatsJson(
        recordPracticeAnswerInStats(empty, {
          appId: "Figma", appName: "Figma", mods: ["Ctrl"], code: "KeyG",
          actionLabel: "编组", correct: true, timestamp: "2026-12-27T11:00:00.000Z", eventId: "ev-2",
        }),
      ),
    });
    const migrated = await loadAndMaybeMigrateActivityStats(memConflict, "devA", 1700000000000);
    expect(migrated.mode).toBe("sharded");
    expect(migrated.migratedToSharded).toBe(true);
    expect(migrated.migrationReason).toBe("conflict-copy");
    expect(memConflict.files.has(getShardFileName("devA"))).toBe(true);
    expect(memConflict.files.has("activity-stats.migrated-1700000000000.bak")).toBe(true);
    expect(memConflict.files.has("activity-stats.conflict-1700000000000-0.bak")).toBe(true);
    expect(Object.keys(migrated.stats.shortcutStats)).toHaveLength(2);

    // Write failure rolls back / keeps original single file untouched
    const memFail = createMemFs("C:\\Users\\Demo\\OneDrive\\MameKeyNote", {
      [ACTIVITY_STATS_FILE_NAME]: serializeActivityStatsJson(s1),
    });
    memFail.failNextWrite = true;
    await expect(loadAndMaybeMigrateActivityStats(memFail, "devB", 1700000000001)).rejects.toThrow(/校验|disk full/);
    expect(memFail.files.has(ACTIVITY_STATS_FILE_NAME)).toBe(true);

    // Shards -> Single file migration
    const memBack = createMemFs("C:\\Local\\MameKeyNote", {
      "activity-stats.devA.json": serializeActivityStatsJson(s1),
      "activity-stats.devB.json": serializeActivityStatsJson(
        recordPracticeSessionCompletedInStats(empty, { timestamp: "2026-12-27T12:00:00.000Z", eventId: "ev-3" }),
      ),
    });
    const detShards = detectActivityStorageMode({ dataDir: "C:\\Local\\MameKeyNote", entries: Array.from(memBack.files.keys()) });
    expect(detShards.mode).toBe("sharded");
    const single = await migrateShardsToSingleFile(memBack, 1700000000002);
    expect(memBack.files.has(ACTIVITY_STATS_FILE_NAME)).toBe(true);
    expect(single.dailyStats["2026-12-27"]?.questionsAnswered).toBe(1);
    expect(single.dailyStats["2026-12-27"]?.practiceSessions).toBe(1);
    expect(memBack.files.has("activity-stats.devA.json.migrated-1700000000002.bak")).toBe(true);
  });

  it("caps new keys at 1/3 in suggested practice plan and ignores cap for first-time app", () => {
    const bindings = Array.from({ length: 18 }, (_, i) => ({
      mods: [] as string[], code: `Key${String.fromCharCode(65 + i)}`, action: `操作${i}`, note: "", category: "常用",
    }));
    const km: Keymap = { version: 1, app: "Demo", layout: "ansi-87", bindings };
    const nowMs = Date.parse("2026-12-27T12:00:00.000Z");

    const first = buildSuggestedPracticePlan(km, "Demo", createEmptyActivityStats(), { limit: 15, nowMs });
    expect(first.isFirstTimeApp).toBe(true);
    expect(first.items).toHaveLength(15);

    let st = createEmptyActivityStats();
    st = recordPracticeAnswerInStats(st, { appId: "Demo", appName: "Demo", mods: [], code: "KeyA", actionLabel: "操作0", correct: false, timestamp: "2026-12-26T10:00:00.000Z" });
    st = recordPracticeAnswerInStats(st, { appId: "Demo", appName: "Demo", mods: [], code: "KeyB", actionLabel: "操作1", correct: true, timestamp: "2026-12-20T10:00:00.000Z" });
    const plan = buildSuggestedPracticePlan(km, "Demo", st, { limit: 15, nowMs });
    expect(plan.isFirstTimeApp).toBe(false);
    expect(plan.recentMissCount).toBe(1);
    expect(plan.dueCount).toBe(1);
    expect(plan.newCount).toBe(5);
    expect(plan.capNewCount).toBe(5);
    expect(plan.items[0]?.binding.code).toBe("KeyA");
  });

  it("handles edit/remove/orphan lifecycle, streak, mastery, diffKeymaps, undo rules, and store update check", () => {
    let st = createEmptyActivityStats("2026-12-27T00:00:00.000Z");
    st = recordPracticeAnswerInStats(st, { appId: "A", appName: "AppA", mods: ["Ctrl"], code: "KeyP", actionLabel: "命令", correct: true, timestamp: "2026-12-26T10:00:00.000Z" });
    st = recordPracticeAnswerInStats(st, { appId: "A", appName: "AppA", mods: ["Ctrl"], code: "KeyP", actionLabel: "命令", correct: true, timestamp: "2026-12-27T10:00:00.000Z", eventId: "m-1" });
    st = recordPracticeAnswerInStats(st, { appId: "A", appName: "AppA", mods: ["Shift"], code: "KeyD", actionLabel: "复制", correct: false, timestamp: "2026-12-27T11:00:00.000Z" });
    expect(computeStreakDays(st.dailyStats, "2026-12-27")).toEqual({ current: 2, best: 2 });
    expect(computeMasteryByApp(st)[0]?.mastered).toBe(1);
    expect(computeTopMissedShortcuts(st)[0]?.code).toBe("KeyD");

    st = recordEditInStats(st, { appId: "A", kind: "updated", mods: ["Ctrl"], code: "KeyP", actionLabel: "命令面板" });
    expect(st.shortcutStats[buildShortcutStatKey("A", ["Ctrl"], "KeyP")]?.actionLabelSnapshot).toBe("命令面板");
    st = recordEditInStats(st, { appId: "A", kind: "removed", mods: ["Shift"], code: "KeyD" });
    expect(computeTopMissedShortcuts(st)).toHaveLength(0);
    expect(markAppShortcutsOrphaned(st, "A", false).shortcutStats[buildShortcutStatKey("A", ["Ctrl"], "KeyP")]?.status).toBe("orphaned");

    const mergedSame = mergeActivityStats([st, st]);
    expect(mergedSame.dailyStats["2026-12-27"]?.questionsAnswered).toBe(2);

    const b1: Keymap = { version: 1, app: "A", layout: "ansi-87", bindings: [{ mods: [], code: "KeyA", action: "旧A", note: "", category: "" }, { mods: [], code: "KeyB", action: "删B", note: "", category: "" }] };
    const b2: Keymap = { version: 1, app: "A", layout: "ansi-87", bindings: [{ mods: [], code: "KeyA", action: "新A", note: "", category: "" }, { mods: [], code: "KeyC", action: "增C", note: "", category: "" }] };
    const diff = diffKeymaps(b1, b2);
    expect(diff.added).toHaveLength(1);
    expect(diff.removed).toHaveLength(1);
    expect(diff.updated).toHaveLength(1);

    const eOld = { id: "e1", timestamp: "2026-12-27T10:00:00Z", kind: "keymap_edit" as const, appFile: "A", undoPatch: { layerKey: "", mods: [], code: "KeyA", before: null, after: b2.bindings[0]! } };
    const eNew = { id: "e2", timestamp: "2026-12-27T11:00:00Z", kind: "keymap_edit" as const, appFile: "A", undoPatch: { layerKey: "", mods: [], code: "KeyA", before: b2.bindings[0]!, after: b1.bindings[0]! } };
    expect(canUndoActivityEvent(eOld, [eNew, eOld], { existingApps: ["A"] }).allowed).toBe(false);
    expect(canUndoActivityEvent(eNew, [eNew, eOld], { existingApps: ["A"] }).allowed).toBe(true);

    const rec = { appFile: "Blender", appName: "Blender", storeId: "blender-4", revision: 2, importedAt: "2026-12-20T00:00:00Z", bindingCount: 50 };
    expect(compareStoreImportUpdate(rec, null).status).toBe("none");
    const idx = { schemaVersion: "1.0", generatedAt: "2026-12-27T00:00:00Z", keymaps: [{ id: "blender-4", revision: 3, appVersion: "4.3", updatedAt: "2026-12-26T00:00:00Z", contentHash: "abc" }] } as unknown as StoreIndex;
    expect(compareStoreImportUpdate(rec, idx).status).toBe("update-available");
    expect(parseActivityStatsJson("{broken")).toBeNull();
  });

  it("aggregates, serializes, merges, and independently clears per-key press counts", () => {
    let st = createEmptyActivityStats("2026-12-27T00:00:00.000Z", "devA");
    expect(st.keypressTrackingEnabled).toBeUndefined();
    st = setKeypressTrackingEnabledInStats(st, true);
    st = recordKeypressBatchInStats(
      st,
      { KeyA: 12, Space: 5, ControlLeft: 3, __proto__: 99, "bad-key!": 4, KeyB: -2 },
      "2026-12-28T10:00:00.000Z",
    );
    st = recordKeypressBatchInStats(
      st,
      { KeyA: 8 },
      "2026-12-20T10:00:00.000Z",
    );

    const parsed = parseActivityStatsJson(serializeActivityStatsJson(st));
    expect(parsed).not.toBeNull();
    expect(parsed!.keypressTrackingEnabled).toBe(true);

    const allAgg = aggregateKeypresses(parsed!.dailyKeypresses, {
      rangeDays: null,
      todayKey: "2026-12-28",
    });
    expect(allAgg.total).toBe(28);
    expect(allAgg.activeKeys).toBe(3);
    expect(allAgg.topKey?.code).toBe("KeyA");
    expect(allAgg.topKey?.count).toBe(20);
    expect(allAgg.peakDay?.date).toBe("2026-12-28");
    expect(formatKeypressDisplayLabel("KeyA")).toBe("A");
    expect(formatKeypressDisplayLabel("ControlLeft")).toBe("LCtrl");

    const weekAgg = aggregateKeypresses(parsed!.dailyKeypresses, {
      rangeDays: 7,
      todayKey: "2026-12-28",
    });
    expect(weekAgg.total).toBe(20);
    expect(weekAgg.byCode["KeyA"]).toBe(12);

    const series = getSingleKeyDailySeries(parsed!.dailyKeypresses, "KeyA", 7, "2026-12-28");
    expect(series).toHaveLength(7);
    expect(series[series.length - 1]?.count).toBe(12);

    // Same device merge is idempotent (max); different devices sum
    const sameMerged = mergeActivityStats([parsed!, parsed!]);
    expect(sameMerged.dailyKeypresses?.["2026-12-28"]?.["KeyA"]).toBe(12);

    const otherDev = recordKeypressBatchInStats(
      createEmptyActivityStats("2026-12-27T00:00:00.000Z", "devB"),
      { KeyA: 4 },
      "2026-12-28T12:00:00.000Z",
    );
    const diffMerged = mergeActivityStats([parsed!, otherDev]);
    expect(diffMerged.dailyKeypresses?.["2026-12-28"]?.["KeyA"]).toBe(16);

    // Clearing keypresses never wipes practice or store stats
    const withPractice = recordPracticeSessionCompletedInStats(parsed!, { timestamp: "2026-12-28T12:00:00.000Z" });
    const cleared = clearKeypressStatsInStats(withPractice);
    expect(Object.keys(cleared.dailyKeypresses ?? {})).toHaveLength(0);
    expect(cleared.dailyStats["2026-12-28"]?.practiceSessions).toBe(1);
  });
});
