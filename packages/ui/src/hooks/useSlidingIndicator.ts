import { useLayoutEffect, useRef, type RefObject } from "react";
import { isUiMotionReduced } from "../utils/iconMotion.js";

export type SlidingAxis = "x" | "y";

/**
 * FLIP 滑动指示器 Hook（对标 Argus 导航竖条与分段滑块）：
 * 当 `activeKey` 变化时，测量容器内 `[data-indicator-active="true"]` 相对上次位置的偏移，
 * 使用原生 WAAPI 在 220ms `--qp-ease-move` 内平滑滑移到新位置，静止时归零无残留变换。
 */
export function useSlidingIndicator(
  containerRef: RefObject<HTMLElement | null>,
  activeKey: string,
  axis: SlidingAxis = "y",
  indicatorSelector = "[data-sliding-indicator='true']",
): void {
  const prevRectRef = useRef<{ left: number; top: number; width: number; height: number } | null>(null);
  const prevKeyRef = useRef<string>(activeKey);

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const activeEl = container.querySelector<HTMLElement>("[data-indicator-active='true']");
    if (!activeEl) return;

    const target =
      activeEl.querySelector<HTMLElement>(indicatorSelector) ?? activeEl;
    const rect = target.getBoundingClientRect();
    const prev = prevRectRef.current;
    const keyChanged = prevKeyRef.current !== activeKey;

    prevRectRef.current = {
      left: rect.left,
      top: rect.top,
      width: rect.width,
      height: rect.height,
    };
    prevKeyRef.current = activeKey;

    if (!keyChanged || !prev || isUiMotionReduced() || typeof target.animate !== "function") {
      return;
    }

    const dx = axis === "x" ? prev.left - rect.left : 0;
    const dy = axis === "y" ? prev.top - rect.top : 0;
    if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) return;

    target.animate(
      [
        { transform: `translate(${dx}px, ${dy}px)` },
        { transform: "translate(0px, 0px)" },
      ],
      {
        duration: 220,
        easing: "cubic-bezier(0.33, 0, 0.1, 1)",
      },
    );
  }, [containerRef, activeKey, axis, indicatorSelector]);
}
