import { describe, expect, it } from "vitest";
import {
  canRedoKeymap,
  canUndoKeymap,
  createKeymapHistory,
  pushKeymapHistory,
  redoKeymapHistory,
  undoKeymapHistory,
  type Keymap,
} from "../src/index.js";

function makeKeymap(app: string): Keymap {
  return {
    version: 1,
    app,
    layout: "ansi-87",
    bindings: [],
  };
}

describe("KeymapHistory (50-step undo/redo stack)", () => {
  it("creates initial state with empty past/future", () => {
    const s = createKeymapHistory(makeKeymap("A"));
    expect(s.present).toEqual(makeKeymap("A"));
    expect(s.past).toEqual([]);
    expect(s.future).toEqual([]);
    expect(canUndoKeymap(s)).toBe(false);
    expect(canRedoKeymap(s)).toBe(false);
  });

  it("returns the same state when next equals present", () => {
    const s = createKeymapHistory(makeKeymap("A"));
    const next = pushKeymapHistory(s, makeKeymap("A"), { nowMs: 100 });
    expect(next).toBe(s);
  });

  it("pushes entries into past and clears future on a normal push", () => {
    let s = createKeymapHistory(makeKeymap("A"));
    s = pushKeymapHistory(s, makeKeymap("B"), { nowMs: 100 });
    expect(s.past).toHaveLength(1);
    expect(s.past[0]!.keymap).toEqual(makeKeymap("A"));
    expect(s.present).toEqual(makeKeymap("B"));
    expect(s.future).toEqual([]);
    expect(canUndoKeymap(s)).toBe(true);
  });

  it("undo restores present and pushes it to future; redo replays", () => {
    let s = createKeymapHistory(makeKeymap("A"));
    s = pushKeymapHistory(s, makeKeymap("B"), { nowMs: 100 });
    s = pushKeymapHistory(s, makeKeymap("C"), { nowMs: 200 });

    const undone = undoKeymapHistory(s);
    expect(undone.present).toEqual(makeKeymap("B"));
    expect(undone.past).toHaveLength(1);
    expect(undone.future).toHaveLength(1);

    const redone = redoKeymapHistory(undone);
    expect(redone.present).toEqual(makeKeymap("C"));
    expect(redone.past).toHaveLength(2);
    expect(redone.future).toHaveLength(0);
  });

  it("undo/redo are no-ops at the boundaries", () => {
    const empty = createKeymapHistory(makeKeymap("A"));
    expect(undoKeymapHistory(empty)).toBe(empty);
    expect(redoKeymapHistory(empty)).toBe(empty);

    let s = createKeymapHistory(makeKeymap("A"));
    s = pushKeymapHistory(s, makeKeymap("B"), { nowMs: 100 });
    expect(redoKeymapHistory(s)).toBe(s);
  });

  it("coalesces consecutive pushes sharing a coalesceKey within the window", () => {
    let s = createKeymapHistory(makeKeymap("A"));
    s = pushKeymapHistory(s, makeKeymap("B"), { nowMs: 100, coalesceKey: "edit" });
    s = pushKeymapHistory(s, makeKeymap("C"), { nowMs: 500, coalesceKey: "edit" });

    // 合并后 past 不膨胀，仍为 1 条，栈顶时间戳更新
    expect(s.past).toHaveLength(1);
    expect(s.past[0]!.keymap).toEqual(makeKeymap("A"));
    expect(s.past[0]!.timestampMs).toBe(500);
    expect(s.present).toEqual(makeKeymap("C"));
    expect(s.future).toEqual([]);
  });

  it("does not coalesce outside the window or with a different key", () => {
    let s = createKeymapHistory(makeKeymap("A"));
    s = pushKeymapHistory(s, makeKeymap("B"), { nowMs: 100, coalesceKey: "edit" });
    // 超出窗口
    s = pushKeymapHistory(s, makeKeymap("C"), { nowMs: 900, coalesceKey: "edit" });
    expect(s.past).toHaveLength(2);

    // 不同 coalesceKey
    s = createKeymapHistory(makeKeymap("A"));
    s = pushKeymapHistory(s, makeKeymap("B"), { nowMs: 100, coalesceKey: "edit" });
    s = pushKeymapHistory(s, makeKeymap("C"), { nowMs: 200, coalesceKey: "rename" });
    expect(s.past).toHaveLength(2);
  });

  it("drops the oldest entry beyond maxDepth (default 50)", () => {
    let s = createKeymapHistory(makeKeymap("K0"));
    for (let i = 1; i <= 60; i += 1) {
      s = pushKeymapHistory(s, makeKeymap(`K${i}`), { nowMs: i });
    }
    expect(s.past).toHaveLength(50);
    expect(s.past[0]!.keymap).toEqual(makeKeymap("K10"));
    expect(s.past[49]!.keymap).toEqual(makeKeymap("K59"));
    expect(s.present).toEqual(makeKeymap("K60"));
  });

  it("honors a custom maxDepth", () => {
    let s = createKeymapHistory(makeKeymap("K0"));
    for (let i = 1; i <= 5; i += 1) {
      s = pushKeymapHistory(s, makeKeymap(`K${i}`), { nowMs: i, maxDepth: 3 });
    }
    expect(s.past).toHaveLength(3);
    expect(s.past[0]!.keymap).toEqual(makeKeymap("K2"));
  });
});
