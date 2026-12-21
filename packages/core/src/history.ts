import type { Keymap } from "./types.js";

/**
 * 撤销重做栈中的单个历史条目。
 * `keymap` 为进入该状态前的快照；`coalesceKey` 用于把连续输入合并为一条记录；
 * `timestampMs` 用于合并窗口判定。
 */
export interface KeymapHistoryEntry {
  readonly keymap: Keymap;
  readonly coalesceKey?: string;
  readonly timestampMs: number;
}

export interface KeymapHistoryState {
  readonly past: readonly KeymapHistoryEntry[];
  readonly present: Keymap;
  readonly future: readonly KeymapHistoryEntry[];
}

export const DEFAULT_KEYMAP_HISTORY_MAX_DEPTH = 50;
export const DEFAULT_KEYMAP_HISTORY_COALESCE_WINDOW_MS = 600;

export function createKeymapHistory(initial: Keymap): KeymapHistoryState {
  return { past: [], present: initial, future: [] };
}

/**
 * 推入一次新的键盘快照。
 * - 与当前 present 完全相同则原样返回；
 * - 传入非空 coalesceKey 且与栈顶相同、且时间窗内，则合并连续输入（不膨胀 past）；
 * - 否则将当前 present 压入 past（超出 maxDepth 丢弃最旧项），future 清空。
 */
export function pushKeymapHistory(
  state: KeymapHistoryState,
  next: Keymap,
  options?: {
    coalesceKey?: string;
    nowMs?: number;
    coalesceWindowMs?: number;
    maxDepth?: number;
  },
): KeymapHistoryState {
  const maxDepth = options?.maxDepth ?? DEFAULT_KEYMAP_HISTORY_MAX_DEPTH;
  const coalesceWindowMs =
    options?.coalesceWindowMs ?? DEFAULT_KEYMAP_HISTORY_COALESCE_WINDOW_MS;
  const nowMs = options?.nowMs ?? Date.now();
  const coalesceKey =
    typeof options?.coalesceKey === "string" && options.coalesceKey.length > 0
      ? options.coalesceKey
      : undefined;

  if (JSON.stringify(state.present) === JSON.stringify(next)) {
    return state;
  }

  const top = state.past[state.past.length - 1];
  const canCoalesce =
    coalesceKey !== undefined &&
    top !== undefined &&
    top.coalesceKey === coalesceKey &&
    nowMs - top.timestampMs <= coalesceWindowMs;

  if (canCoalesce) {
    const mergedTop: KeymapHistoryEntry = {
      keymap: top.keymap,
      ...(top.coalesceKey !== undefined ? { coalesceKey: top.coalesceKey } : {}),
      timestampMs: nowMs,
    };
    return {
      past: [...state.past.slice(0, -1), mergedTop],
      present: next,
      future: [],
    };
  }

  const entry: KeymapHistoryEntry = {
    keymap: state.present,
    ...(coalesceKey !== undefined ? { coalesceKey } : {}),
    timestampMs: nowMs,
  };
  const past = [...state.past, entry];
  if (past.length > maxDepth) {
    past.splice(0, past.length - maxDepth);
  }
  return { past, present: next, future: [] };
}

export function undoKeymapHistory(
  state: KeymapHistoryState,
): KeymapHistoryState {
  const top = state.past[state.past.length - 1];
  if (!top) return state;
  const futureEntry: KeymapHistoryEntry = {
    keymap: state.present,
    ...(top.coalesceKey !== undefined ? { coalesceKey: top.coalesceKey } : {}),
    timestampMs: top.timestampMs,
  };
  return {
    past: state.past.slice(0, -1),
    present: top.keymap,
    future: [futureEntry, ...state.future],
  };
}

export function redoKeymapHistory(
  state: KeymapHistoryState,
): KeymapHistoryState {
  const next = state.future[0];
  if (!next) return state;
  const pastEntry: KeymapHistoryEntry = {
    keymap: state.present,
    ...(next.coalesceKey !== undefined ? { coalesceKey: next.coalesceKey } : {}),
    timestampMs: next.timestampMs,
  };
  return {
    past: [...state.past, pastEntry],
    present: next.keymap,
    future: state.future.slice(1),
  };
}

export function canUndoKeymap(state: KeymapHistoryState): boolean {
  return state.past.length > 0;
}

export function canRedoKeymap(state: KeymapHistoryState): boolean {
  return state.future.length > 0;
}
