import { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

export interface KeycapHoverTooltipData {
  readonly anchorEl: HTMLElement;
  readonly shortcut: string;
  readonly code?: string;
  readonly action?: string;
  readonly category?: string;
  readonly note?: string;
  readonly statusHint?: string;
}

export interface KeycapHoverTooltipProps {
  readonly data: KeycapHoverTooltipData | null;
}

const VIEWPORT_MARGIN = 8;
const TOOLTIP_GAP = 8;

/**
 * 统一的 Quiet Pro 键帽悬浮气泡（Portal 渲染，单一实例挂载在键盘容器级，零原生 title 违和感）。
 */
export function KeycapHoverTooltip({ data }: KeycapHoverTooltipProps) {
  const tipRef = useRef<HTMLDivElement | null>(null);
  const [coords, setCoords] = useState<{
    readonly left: number;
    readonly top: number;
    readonly ready: boolean;
  }>({ left: 0, top: 0, ready: false });

  useLayoutEffect(() => {
    if (!data) {
      setCoords((prev) => (prev.ready ? { ...prev, ready: false } : prev));
      return;
    }
    const tip = tipRef.current;
    if (!tip) return;

    const aRect = data.anchorEl.getBoundingClientRect();
    const tipRect = tip.getBoundingClientRect();

    let top = aRect.top - TOOLTIP_GAP - tipRect.height;
    if (top < VIEWPORT_MARGIN) {
      top = aRect.bottom + TOOLTIP_GAP;
    }
    const maxTop = Math.max(
      VIEWPORT_MARGIN,
      window.innerHeight - tipRect.height - VIEWPORT_MARGIN,
    );
    const clampedTop = Math.min(maxTop, Math.max(VIEWPORT_MARGIN, top));

    const rawLeft = aRect.left + aRect.width / 2 - tipRect.width / 2;
    const maxLeft = Math.max(
      VIEWPORT_MARGIN,
      window.innerWidth - tipRect.width - VIEWPORT_MARGIN,
    );
    const clampedLeft = Math.min(maxLeft, Math.max(VIEWPORT_MARGIN, rawLeft));

    setCoords({ left: clampedLeft, top: clampedTop, ready: true });
  }, [data]);

  if (!data || typeof document === "undefined") {
    return null;
  }

  return createPortal(
    <div
      ref={tipRef}
      role="tooltip"
      className="qp-keycap-tooltip"
      style={{
        left: `${coords.left}px`,
        top: `${coords.top}px`,
        visibility: coords.ready ? "visible" : "hidden",
      }}
    >
      <div className="qp-keycap-tooltip-head">
        <span className="qp-kbd">{data.shortcut}</span>
        {data.code ? (
          <span className="qp-keycap-tooltip-code">{data.code}</span>
        ) : null}
        {data.category ? (
          <span className="qp-keycap-tooltip-cat">{data.category}</span>
        ) : null}
      </div>
      {data.action ? (
        <div className="qp-keycap-tooltip-action">{data.action}</div>
      ) : data.statusHint ? (
        <div className="qp-keycap-tooltip-note">{data.statusHint}</div>
      ) : null}
      {data.note ? (
        <div className="qp-keycap-tooltip-note">{data.note}</div>
      ) : null}
    </div>,
    document.body,
  );
}
