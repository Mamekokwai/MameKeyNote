// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import {
  createEmptyActivityStats,
  formatLocalDateKey,
  recordKeypressBatchInStats,
  recordPracticeAnswerInStats,
  recordPracticeSessionCompletedInStats,
  recordStoreImportInStats,
  type Keymap,
  type KeymapSnapshotMeta,
} from "@mamekeynote/core";
import {
  clearActivityStatsData,
  updateActivityStats,
  HistoryView,
} from "../src/index.js";
import { clearActivityHistory, recordActivityEvent } from "../src/utils/activityHistory.js";

function installMemLocalStorage() {
  const store = new Map<string, string>();
  const ls = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => { store.set(k, String(v)); },
    removeItem: (k: string) => { store.delete(k); },
    clear: () => { store.clear(); },
  };
  Object.defineProperty(globalThis, "localStorage", { value: ls, configurable: true });
  if (typeof window !== "undefined") {
    Object.defineProperty(window, "localStorage", { value: ls, configurable: true });
  }
}
function resetAll() {
  installMemLocalStorage();
  clearActivityHistory();
  return clearActivityStatsData();
}

afterEach(() => {
  cleanup();
});

describe("HistoryView redesign", () => {
  it("shows empty guidance without zero stats and keeps privacy note", async () => {
    await resetAll();
    const onStartPractice = vi.fn();
    const onOpenStore = vi.fn();
    render(<HistoryView existingApps={["Blender"]} onStartPractice={onStartPractice} onOpenStore={onOpenStore} />);
    const empty = screen.getByTestId("history-empty-state");
    expect(empty).toHaveTextContent("这里还很安静");
    expect(empty).toHaveTextContent("不联网");
    expect(screen.queryByText("累计关键记录")).toBeNull();
    fireEvent.click(within(empty).getByRole("button", { name: "开始一次练习" }));
    fireEvent.click(within(empty).getByRole("button", { name: "从商店导入软件" }));
    expect(onStartPractice).toHaveBeenCalledTimes(1);
    expect(onOpenStore).toHaveBeenCalledTimes(1);
  });

  it("renders single-row activity toolbar without type badges, clickable app name, and dependency-gated undo", async () => {
    await resetAll();
    const onOpenApp = vi.fn();
    const onUndoEvent = vi.fn(async () => true);
    const binding = { mods: ["Alt"], code: "KeyS", action: "沿法线缩放", note: "", category: "" };
    // Older edit on Shift+D followed by a newer edit on Shift+D -> older cannot be undone
    recordActivityEvent({
      timestamp: "2026-12-27T18:00:00.000Z", kind: "keymap_edit", editSubtype: "binding",
      title: "修改了 Shift+D", appFile: "Blender", appName: "Blender",
      undoPatch: { layerKey: "Shift", mods: ["Shift"], code: "KeyD", before: null, after: binding },
    });
    recordActivityEvent({
      timestamp: "2026-12-27T18:30:00.000Z", kind: "keymap_edit", editSubtype: "binding",
      title: "再次修改了 Shift+D", appFile: "Blender", appName: "Blender",
      undoPatch: { layerKey: "Shift", mods: ["Shift"], code: "KeyD", before: binding, after: binding },
    });
    render(<HistoryView existingApps={["Blender"]} onOpenApp={onOpenApp} onUndoEvent={onUndoEvent} />);
    expect(screen.getAllByTestId("history-day-summary").length).toBeGreaterThanOrEqual(1);
    // No per-row "打开软件" button; clicking app name opens app
    expect(screen.queryByRole("button", { name: "打开软件" })).toBeNull();
    fireEvent.click(screen.getAllByRole("button", { name: "Blender" })[0]!);
    expect(onOpenApp).toHaveBeenCalledWith("Blender");
    // Only the latest Shift+D edit has Undo; the earlier dependent edit hides Undo
    expect(screen.getAllByRole("button", { name: "撤销" })).toHaveLength(1);
  });

  it("renders learning tab with tracking-since date, missed Top 10 click, and suggested card", async () => {
    await resetAll();
    const onPracticeMissedKey = vi.fn();
    const onStartSuggested = vi.fn();
    updateActivityStats(() => {
      let s = createEmptyActivityStats("2026-12-27T00:00:00.000Z");
      s = recordPracticeAnswerInStats(s, {
        appId: "Blender", appName: "Blender", mods: ["Ctrl"], code: "KeyJ",
        actionLabel: "合并网格", correct: false, timestamp: "2026-12-27T10:00:00.000Z",
      });
      return recordPracticeSessionCompletedInStats(s, { timestamp: "2026-12-27T10:05:00.000Z" });
    });
    render(
      <HistoryView
        existingApps={["Blender"]}
        initialTab="learning"
        suggestedSummary={{
          appFile: "Blender", appName: "Blender", totalCount: 1,
          recentMissCount: 1, dueCount: 0, newCount: 0, isFirstTimeApp: false,
        }}
        onStartSuggested={onStartSuggested}
        onPracticeMissedKey={onPracticeMissedKey}
      />,
    );
    expect(screen.getByTestId("history-learning-tab")).toHaveTextContent(/从 12 月 27 日\s*起统计/);
    fireEvent.click(screen.getByTestId("missed-key-row-0"));
    expect(onPracticeMissedKey).toHaveBeenCalledWith("Blender", "Ctrl", "KeyJ");
    fireEvent.click(screen.getByRole("button", { name: "开始今日建议" }));
    expect(onStartSuggested).toHaveBeenCalledWith("Blender");
  });

  it("isolates version restore strictly to the selected app (App A restore never touches App B)", async () => {
    await resetAll();
    const appData = new Map<string, Keymap>([
      ["AppA", { version: 1, app: "AppA", layout: "ansi-87", bindings: [{ mods: [], code: "KeyA", action: "当前A", note: "", category: "" }] }],
      ["AppB", { version: 1, app: "AppB", layout: "ansi-87", bindings: [{ mods: [], code: "KeyB", action: "保留B", note: "", category: "" }] }],
    ]);
    const snaps = new Map<string, Array<{ meta: KeymapSnapshotMeta; data: Keymap }>>([
      ["AppA", [{ meta: { id: "s1", fileName: "AppA", createdAt: "2026-12-26T10:00:00.000Z", reason: "periodic", bindingCount: 1, bytes: 100 }, data: { version: 1, app: "AppA", layout: "ansi-87", bindings: [{ mods: [], code: "KeyA", action: "旧版A", note: "", category: "" }] } }]],
      ["AppB", [{ meta: { id: "b1", fileName: "AppB", createdAt: "2026-12-26T10:00:00.000Z", reason: "periodic", bindingCount: 1, bytes: 100 }, data: { version: 1, app: "AppB", layout: "ansi-87", bindings: [{ mods: [], code: "KeyB", action: "旧版B", note: "", category: "" }] } }]],
    ]);
    const appBJsonBefore = JSON.stringify(appData.get("AppB"));
    const appBSnapsBefore = JSON.stringify(snaps.get("AppB"));
    updateActivityStats((prev) => recordStoreImportInStats(prev, { appFile: "AppA", appName: "AppA", storeId: "app-a", revision: 1, importedAt: "2026-12-20T00:00:00.000Z", bindingCount: 1 }));
    const onRestore = vi.fn(async (file: string, id: string) => {
      const target = appData.get(file)!;
      const list = snaps.get(file) ?? [];
      list.unshift({ meta: { id: "bak-" + id, fileName: file, createdAt: "2026-12-27T12:00:00.000Z", reason: "before-restore", bindingCount: target.bindings.length, bytes: 100 }, data: structuredClone(target) });
      snaps.set(file, list);
      appData.set(file, structuredClone(list.find((x) => x.meta.id === id)!.data));
    });
    render(
      <HistoryView
        existingApps={["AppA", "AppB"]}
        initialTab="versions"
        canUseSnapshots
        listSnapshots={async (f) => (snaps.get(f) ?? []).map((x) => x.meta)}
        loadSnapshot={async (f, id) => snaps.get(f)!.find((x) => x.meta.id === id)!.data}
        loadCurrentApp={async (f) => appData.get(f)!}
        onRestoreSnapshotToApp={onRestore}
      />,
    );
    const snapCard = await screen.findByTestId("version-snap-s1");
    fireEvent.click(within(snapCard).getByRole("button", { name: "展开明细" }));
    await waitFor(() => expect(snapCard.textContent).toContain("修改"));
    fireEvent.click(within(snapCard).getByRole("button", { name: "恢复到此时" }));
    fireEvent.click(within(snapCard).getByRole("button", { name: "确认恢复（先备份）" }));
    await waitFor(() => expect(onRestore).toHaveBeenCalledWith("AppA", "s1"));
    expect(appData.get("AppA")!.bindings[0]!.action).toBe("旧版A");
    expect(snaps.get("AppA")!.some((x) => x.meta.reason === "before-restore")).toBe(true);
    expect(JSON.stringify(appData.get("AppB"))).toBe(appBJsonBefore);
    expect(JSON.stringify(snaps.get("AppB"))).toBe(appBSnapsBefore);
  });

  it("renders keys tab empty state, heatmap counts, search filter, inspector, and isolated clear", async () => {
    await resetAll();
    const onToggle = vi.fn();
    const { rerender } = render(
      <HistoryView
        existingApps={["Blender"]}
        initialTab="keys"
        keypressTrackingScope="global"
        onToggleKeypressTracking={onToggle}
      />,
    );
    expect(screen.getByTestId("history-keypress-empty")).toHaveTextContent("尚未开启按键按压统计");
    fireEvent.click(screen.getByRole("button", { name: "开启按键统计" }));
    expect(onToggle).toHaveBeenCalledWith(true);

    const todayIso = `${formatLocalDateKey(Date.now())}T10:00:00.000Z`;
    updateActivityStats(() => {
      let s = createEmptyActivityStats("2026-12-27T00:00:00.000Z");
      s = recordPracticeSessionCompletedInStats(s, { timestamp: todayIso });
      return recordKeypressBatchInStats(s, { KeyA: 42, Space: 15, ControlLeft: 8 }, todayIso);
    });
    rerender(
      <HistoryView
        existingApps={["Blender"]}
        initialTab="keys"
        keypressTrackingScope="global"
      />,
    );

    expect(screen.getByTestId("kp-total-count")).toHaveTextContent("65");
    expect(screen.getByTestId("kp-top-key")).toHaveTextContent("A");
    expect(screen.getByTestId("kp-key-KeyA")).toHaveTextContent("42");

    fireEvent.click(screen.getByTestId("kp-key-Space"));
    expect(screen.getByTestId("kp-key-inspector")).toHaveTextContent("Space");
    expect(screen.getByTestId("kp-key-inspector")).toHaveTextContent("15");

    fireEvent.change(screen.getByTestId("kp-search-input"), { target: { value: "Ctrl" } });
    expect(screen.getByTestId("kp-rank-ControlLeft")).toBeInTheDocument();
    expect(screen.queryByTestId("kp-rank-KeyA")).toBeNull();

    // Clear keypress stats via inline confirm — does not erase practice stats
    fireEvent.click(screen.getByRole("button", { name: "清空按键统计" }));
    fireEvent.click(screen.getByRole("button", { name: "确认清空" }));
    await waitFor(() => expect(screen.getByTestId("history-keypress-empty")).toBeInTheDocument());
    fireEvent.click(screen.getByTestId("history-tab-learning"));
    expect(screen.getByTestId("history-learning-tab")).toBeInTheDocument();
  });
});
