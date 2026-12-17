import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import {
  useShortcuts,
  type AppShortcutActionId,
} from "../utils/shortcutStore.js";
import { pickText, useLocale } from "../i18n/index.js";

export interface QuietTooltipProps {
  readonly label: string;
  readonly actionId?: AppShortcutActionId;
  readonly extraHint?: string;
  readonly placement?: "top" | "bottom";
  readonly delayMs?: number;
  readonly className?: string;
  readonly children: ReactNode;
}

const VIEWPORT_MARGIN = 8;

export function QuietTooltip({
  label,
  actionId,
  extraHint,
  placement = "bottom",
  delayMs = 180,
  className = "",
  children,
}: QuietTooltipProps) {
  const shortcuts = useShortcuts();
  const locale = useLocale();
  const triggerRef = useRef<HTMLSpanElement | null>(null);
  const tooltipRef = useRef<HTMLDivElement | null>(null);
  const timerRef = useRef<number | null>(null);
  const [visible, setVisible] = useState(false);
  const [coords, setCoords] = useState<{
    readonly left: number;
    readonly top: number;
  }>({ left: 0, top: 0 });

  const boundCombo = actionId ? shortcuts[actionId] : undefined;

  const clearTimer = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  useEffect(() => clearTimer, []);

  useLayoutEffect(() => {
    if (!visible) return;
    const trigger = triggerRef.current;
    const tip = tooltipRef.current;
    if (!trigger || !tip) return;

    const tRect = trigger.getBoundingClientRect();
    const tipRect = tip.getBoundingClientRect();

    let place: "top" | "bottom" = placement;
    if (
      place === "bottom" &&
      tRect.bottom + 7 + tipRect.height > window.innerHeight - VIEWPORT_MARGIN
    ) {
      place = "top";
    } else if (
      place === "top" &&
      tRect.top - 7 - tipRect.height < VIEWPORT_MARGIN
    ) {
      place = "bottom";
    }

    const centeredLeft = tRect.left + tRect.width / 2 - tipRect.width / 2;
    const maxLeft = Math.max(
      VIEWPORT_MARGIN,
      window.innerWidth - tipRect.width - VIEWPORT_MARGIN,
    );
    const clampedLeft = Math.min(
      maxLeft,
      Math.max(VIEWPORT_MARGIN, centeredLeft),
    );
    const top =
      place === "top"
        ? Math.max(VIEWPORT_MARGIN, tRect.top - 7 - tipRect.height)
        : Math.min(
            window.innerHeight - tipRect.height - VIEWPORT_MARGIN,
            tRect.bottom + 7,
          );

    setCoords({ left: Math.round(clampedLeft), top: Math.round(top) });
  }, [visible, label, boundCombo, extraHint, placement]);

  const show = () => {
    clearTimer();
    if (delayMs <= 0) {
      setVisible(true);
      return;
    }
    timerRef.current = window.setTimeout(() => {
      setVisible(true);
    }, delayMs);
  };

  const hide = () => {
    clearTimer();
    setVisible(false);
  };

  return (
    <span
      ref={triggerRef}
      className={`inline-flex items-center ${className}`.trim()}
      onMouseEnter={show}
      onMouseLeave={hide}
      onPointerDown={hide}
      onFocus={show}
      onBlur={hide}
    >
      {children}
      {visible && typeof document !== "undefined"
        ? createPortal(
            <div
              ref={tooltipRef}
              role="tooltip"
              className="qp-tooltip"
              style={{ left: coords.left, top: coords.top }}
            >
              <span className="qp-tooltip-label">{label}</span>
              {actionId ? (
                boundCombo ? (
                  <kbd className="qp-kbd">{boundCombo}</kbd>
                ) : (
                  <span className="qp-tooltip-bind-hint">
                    {pickText(locale, "可绑定快捷键", "Shortcut can be bound")}
                  </span>
                )
              ) : null}
              {extraHint ? (
                <span className="qp-tooltip-bind-hint">{extraHint}</span>
              ) : null}
            </div>,
            document.body,
          )
        : null}
    </span>
  );
}
