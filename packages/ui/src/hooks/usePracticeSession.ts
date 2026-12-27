import { useCallback, useEffect, useRef, useState } from "react";
import {
  collectCustomModifiers,
  findKeyDef,
  formatShortcut,
  type KeyboardLayout,
  type Keymap,
  type Modifier,
  type ResolvedLocale,
} from "@mamekeynote/core";
import { pickText } from "../i18n/index.js";
import type { PracticeFeedback } from "../components/PracticeSessionBar.js";
import {
  buildPracticeDeck,
  extractPhysicalCombo,
  isEditableEventTarget,
  isPracticeComboMatch,
  type PracticeItem,
  type PracticeScope,
} from "../utils/practiceEngine.js";

export interface PracticeAnswerEvent {
  readonly item: PracticeItem;
  readonly correct: boolean;
  readonly reason: "match" | "wrong" | "hint" | "skip";
  readonly elapsedMs: number;
}

export interface UsePracticeSessionOptions {
  readonly keymap: Keymap | null;
  readonly layout: KeyboardLayout;
  readonly activeMods?: readonly Modifier[];
  readonly locale: ResolvedLocale;
  readonly defaultScope?: PracticeScope;
  /** 当显示提示或进入下一题时，可选通知宿主切换到对应层 */
  readonly onRevealLayer?: (mods: readonly Modifier[]) => void;
  /** 当显示提示涉及多层配列时，可选通知宿主切换到对应配列层（0 为基础层） */
  readonly onRevealLayoutLayer?: (layerIndex: number) => void;
  readonly onAnswer?: (event: PracticeAnswerEvent) => void;
}

export interface PracticeSessionState {
  readonly active: boolean;
  readonly scope: PracticeScope;
  readonly deck: readonly PracticeItem[];
  readonly currentIndex: number;
  readonly currentItem: PracticeItem | null;
  readonly completed: boolean;
  readonly streak: number;
  readonly bestStreak: number;
  readonly correctCount: number;
  readonly attemptCount: number;
  readonly avgMs: number | null;
  readonly missedCount: number;
  readonly hintShown: boolean;
  readonly feedback: PracticeFeedback | null;
  readonly wrongKey: { readonly layerKey: string; readonly code: string } | null;
  readonly hintKey: { readonly layerKey: string; readonly code: string } | null;
  readonly start: (scopeOverride?: PracticeScope, customDeck?: readonly PracticeItem[]) => void;
  readonly stop: () => void;
  readonly setScope: (next: PracticeScope) => void;
  readonly submitCombo: (mods: readonly Modifier[], code: string) => void;
  readonly requestHint: () => void;
  readonly skipCurrent: () => void;
  readonly restart: () => void;
  readonly retryMissed: () => void;
}

export const MAX_PRACTICE_DECK_SIZE = 20;

export function usePracticeSession({
  keymap,
  layout,
  activeMods = [],
  locale,
  defaultScope = "all",
  onRevealLayer,
  onRevealLayoutLayer,
  onAnswer,
}: UsePracticeSessionOptions): PracticeSessionState {
  const [active, setActive] = useState(false);
  const [scope, setScopeState] = useState<PracticeScope>(defaultScope);
  const [deck, setDeck] = useState<PracticeItem[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [completed, setCompleted] = useState(false);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [attemptCount, setAttemptCount] = useState(0);
  const [totalMs, setTotalMs] = useState(0);
  const [missedIds, setMissedIds] = useState<Set<string>>(() => new Set());
  const [hintShown, setHintShown] = useState(false);
  const [feedback, setFeedback] = useState<PracticeFeedback | null>(null);
  const [wrongKey, setWrongKey] = useState<{
    layerKey: string;
    code: string;
  } | null>(null);

  const itemStartAtRef = useRef<number>(Date.now());
  const wrongTimerRef = useRef<number | null>(null);
  const heldCustomModsRef = useRef<Set<string>>(new Set());

  const clearWrongTimer = useCallback(() => {
    if (wrongTimerRef.current !== null && typeof window !== "undefined") {
      window.clearTimeout(wrongTimerRef.current);
      wrongTimerRef.current = null;
    }
  }, []);

  const initSessionWithDeck = useCallback(
    (nextDeck: PracticeItem[]) => {
      clearWrongTimer();
      setDeck(nextDeck);
      setCurrentIndex(0);
      setCompleted(false);
      setStreak(0);
      setBestStreak(0);
      setCorrectCount(0);
      setAttemptCount(0);
      setTotalMs(0);
      setMissedIds(new Set());
      setHintShown(false);
      setFeedback(null);
      setWrongKey(null);
      itemStartAtRef.current = Date.now();
    },
    [clearWrongTimer],
  );

  const start = useCallback(
    (scopeOverride?: PracticeScope, customDeck?: readonly PracticeItem[]) => {
      if (!keymap) return;
      const targetScope = scopeOverride ?? scope;
      setScopeState(targetScope);
      const nextDeck = customDeck ? [...customDeck] : buildPracticeDeck(keymap, layout, {
        scope: targetScope,
        activeMods,
        locale,
      });
      initSessionWithDeck(nextDeck.slice(0, MAX_PRACTICE_DECK_SIZE));
      setActive(true);
    },
    [activeMods, initSessionWithDeck, keymap, layout, locale, scope],
  );

  const stop = useCallback(() => {
    clearWrongTimer();
    heldCustomModsRef.current.clear();
    setActive(false);
    setWrongKey(null);
    setFeedback(null);
    setHintShown(false);
  }, [clearWrongTimer]);

  const setScope = useCallback(
    (next: PracticeScope) => {
      setScopeState(next);
      if (!active || !keymap) return;
      const nextDeck = buildPracticeDeck(keymap, layout, {
        scope: next,
        activeMods,
        locale,
      });
      initSessionWithDeck(nextDeck.slice(0, MAX_PRACTICE_DECK_SIZE));
    },
    [active, activeMods, initSessionWithDeck, keymap, layout, locale],
  );

  const currentItem =
    active && !completed && currentIndex < deck.length
      ? (deck[currentIndex] ?? null)
      : null;

  const advance = useCallback(
    (nextIdx: number) => {
      setHintShown(false);
      setWrongKey(null);
      if (nextIdx >= deck.length) {
        setCompleted(true);
      } else {
        setCurrentIndex(nextIdx);
        itemStartAtRef.current = Date.now();
      }
    },
    [deck.length],
  );

  const submitCombo = useCallback(
    (mods: readonly Modifier[], code: string) => {
      if (!active || completed || !currentItem) return;
      const pressedLayerKey = mods.length > 0 ? mods.join("+") : "";
      setAttemptCount((n) => n + 1);

      if (
        isPracticeComboMatch(
          { layerKey: pressedLayerKey, code },
          currentItem,
        )
      ) {
        const elapsed = Math.max(0, Date.now() - itemStartAtRef.current);
        setTotalMs((sum) => sum + elapsed);
        setCorrectCount((n) => n + 1);
        setStreak((prev) => {
          const next = prev + 1;
          setBestStreak((best) => Math.max(best, next));
          return next;
        });
        const pathTag = currentItem.accessPathLabel
          ? ` ⟨${currentItem.accessPathLabel}⟩`
          : "";
        setFeedback({
          tone: "correct",
          message: pickText(
            locale,
            `正确！${currentItem.shortcutText}${pathTag} (${elapsed}ms)`,
            `Correct! ${currentItem.shortcutText}${pathTag} (${elapsed}ms)`,
          ),
        });
        onAnswer?.({ item: currentItem, correct: true, reason: "match", elapsedMs: elapsed });
        onRevealLayoutLayer?.(0);
        advance(currentIndex + 1);
      } else {
        const pressedDef = findKeyDef(layout, code);
        const pressedText = formatShortcut(
          mods,
          pressedDef?.label ?? code,
          layout,
        );
        setStreak(0);
        setMissedIds((prev) => {
          const next = new Set(prev);
          next.add(currentItem.id);
          return next;
        });
        onAnswer?.({ item: currentItem, correct: false, reason: "wrong", elapsedMs: Math.max(0, Date.now() - itemStartAtRef.current) });
        setWrongKey({ layerKey: pressedLayerKey, code });
        setFeedback({
          tone: "wrong",
          message: pickText(
            locale,
            `按成了 ${pressedText}，请重试或点击「提示」`,
            `Pressed ${pressedText}. Try again or click Hint.`,
          ),
        });
        clearWrongTimer();
        if (typeof window !== "undefined") {
          wrongTimerRef.current = window.setTimeout(() => {
            setWrongKey(null);
          }, 500);
        }
      }
    },
    [
      active,
      advance,
      clearWrongTimer,
      completed,
      currentIndex,
      currentItem,
      layout,
      locale,
      onAnswer,
      onRevealLayoutLayer,
    ],
  );

  const requestHint = useCallback(() => {
    if (!currentItem) return;
    setHintShown(true);
    setMissedIds((prev) => {
      const next = new Set(prev);
      next.add(currentItem.id);
      return next;
    });
    onAnswer?.({ item: currentItem, correct: false, reason: "hint", elapsedMs: Math.max(0, Date.now() - itemStartAtRef.current) });
    onRevealLayer?.(currentItem.binding.mods);
    onRevealLayoutLayer?.(currentItem.accessLayerIndex ?? 0);
  }, [currentItem, onAnswer, onRevealLayer, onRevealLayoutLayer]);

  const skipCurrent = useCallback(() => {
    if (!currentItem) return;
    setStreak(0);
    setMissedIds((prev) => {
      const next = new Set(prev);
      next.add(currentItem.id);
      return next;
    });
    const pathTag = currentItem.accessPathLabel
      ? ` ⟨${currentItem.accessPathLabel}⟩`
      : "";
    setFeedback({
      tone: "wrong",
      message: pickText(
        locale,
        `已跳过，正确答案：${currentItem.shortcutText}${pathTag}`,
        `Skipped. Answer: ${currentItem.shortcutText}${pathTag}`,
      ),
    });
    onAnswer?.({ item: currentItem, correct: false, reason: "skip", elapsedMs: Math.max(0, Date.now() - itemStartAtRef.current) });
    onRevealLayoutLayer?.(0);
    advance(currentIndex + 1);
  }, [advance, currentIndex, currentItem, locale, onAnswer, onRevealLayoutLayer]);

  const restart = useCallback(() => {
    start(scope);
  }, [scope, start]);

  const retryMissed = useCallback(() => {
    if (missedIds.size === 0) {
      restart();
      return;
    }
    const retryDeck = deck.filter((item) => missedIds.has(item.id));
    initSessionWithDeck(retryDeck);
  }, [deck, initSessionWithDeck, missedIds, restart]);

  // 练习模式激活时捕获物理键盘事件（Esc 退出，常规组合键即时判题）
  useEffect(() => {
    if (!active || !keymap) return;
    const customModSet = new Set(collectCustomModifiers(keymap));

    const onKeyDown = (e: KeyboardEvent) => {
      if (isEditableEventTarget(e.target)) return;
      if (e.code === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        stop();
        return;
      }
      if (e.code === "AltLeft" || e.code === "AltRight") {
        e.preventDefault();
        return;
      }
      if (customModSet.has(e.code)) {
        heldCustomModsRef.current.add(e.code);
        return;
      }
      if (completed || !currentItem) return;
      // 练习辅助热键：纯 Tab 显示提示，纯 Enter 跳过当前题（不计入错误判题）
      if (!e.ctrlKey && !e.altKey && !e.metaKey && !e.shiftKey) {
        if (e.code === "Tab") {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          requestHint();
          return;
        }
        if (e.code === "Enter") {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          skipCurrent();
          return;
        }
      }
      const combo = extractPhysicalCombo(e, heldCustomModsRef.current);
      if (!combo) return;
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      submitCombo(combo.mods, combo.code);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if ((e.code === "AltLeft" || e.code === "AltRight") && !isEditableEventTarget(e.target)) {
        e.preventDefault();
      }
      if (customModSet.has(e.code)) {
        heldCustomModsRef.current.delete(e.code);
      }
    };

    const onBlur = () => {
      heldCustomModsRef.current.clear();
    };

    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("keyup", onKeyUp, true);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("keyup", onKeyUp, true);
      window.removeEventListener("blur", onBlur);
    };
  }, [active, completed, currentItem, keymap, requestHint, skipCurrent, stop, submitCombo]);

  useEffect(() => () => clearWrongTimer(), [clearWrongTimer]);

  // 切换软件时自动退出练习模式
  const keymapApp = keymap?.app;
  useEffect(() => {
    setActive(false);
  }, [keymapApp]);

  const avgMs =
    correctCount > 0 ? Math.round(totalMs / correctCount) : null;
  const hintKey =
    hintShown && currentItem
      ? { layerKey: currentItem.layerKey, code: currentItem.binding.code }
      : null;

  return {
    active,
    scope,
    deck,
    currentIndex,
    currentItem,
    completed,
    streak,
    bestStreak,
    correctCount,
    attemptCount,
    avgMs,
    missedCount: missedIds.size,
    hintShown,
    feedback,
    wrongKey,
    hintKey,
    start,
    stop,
    setScope,
    submitCombo,
    requestHint,
    skipCurrent,
    restart,
    retryMissed,
  };
}
