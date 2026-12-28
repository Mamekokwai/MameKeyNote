import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type FocusEvent,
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
  readonly placement?: "top" | "bottom" | "right";
  readonly delayMs?: number;
  readonly className?: string;
  readonly children: ReactNode;
}

const VIEWPORT_MARGIN = 8;
const TOOLTIP_GAP = 7;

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
    readonly ready: boolean;
  }>({ left: 0, top: 0, ready: false });

  const boundCombo = actionId ? shortcuts[actionId] : undefined;

  const [pendingOrVisible, setPendingOrVisible] = useState(false);
  const activeHoverRef = useRef(false);

  const clearTimer = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  useEffect(() => clearTimer, []);

  useEffect(() => {
    if (!visible && !pendingOrVisible) return;
    const dismiss = () => {
      activeHoverRef.current = false;
      clearTimer();
      setPendingOrVisible(false);
      setVisible(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        dismiss();
      }
    };
    const onVisibilityChange = () => {
      if (document.visibilityState !== "visible") {
        dismiss();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("scroll", dismiss, true);
    window.addEventListener("resize", dismiss);
    window.addEventListener("blur", dismiss);
    window.addEventListener("pointerdown", dismiss, true);
    document.addEventListener("visibilitychange", onVisibilityChange);
    document.documentElement.addEventListener("mouseleave", dismiss);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("scroll", dismiss, true);
      window.removeEventListener("resize", dismiss);
      window.removeEventListener("blur", dismiss);
      window.removeEventListener("pointerdown", dismiss, true);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      document.documentElement.removeEventListener("mouseleave", dismiss);
    };
  }, [visible, pendingOrVisible]);

  useLayoutEffect(() => {
    if (!visible) {
      setCoords((prev) => (prev.ready ? { ...prev, ready: false } : prev));
      return;
    }
    const trigger = triggerRef.current;
    const tip = tooltipRef.current;
    if (!trigger || !tip) return;

    const tRect = trigger.getBoundingClientRect();
    const tipRect = tip.getBoundingClientRect();

    let clampedLeft: number;
    let clampedTop: number;

    if (placement === "right") {
      const rightLeft = tRect.right + TOOLTIP_GAP;
      const fitsRight =
        rightLeft + tipRect.width <= window.innerWidth - VIEWPORT_MARGIN;
      const rawLeft = fitsRight
        ? rightLeft
        : tRect.left - TOOLTIP_GAP - tipRect.width;
      const maxLeft = Math.max(
        VIEWPORT_MARGIN,
        window.innerWidth - tipRect.width - VIEWPORT_MARGIN,
      );
      clampedLeft = Math.min(maxLeft, Math.max(VIEWPORT_MARGIN, rawLeft));

      const centeredTop = tRect.top + tRect.height / 2 - tipRect.height / 2;
      const maxTop = Math.max(
        VIEWPORT_MARGIN,
        window.innerHeight - tipRect.height - VIEWPORT_MARGIN,
      );
      clampedTop = Math.min(maxTop, Math.max(VIEWPORT_MARGIN, centeredTop));
    } else {
      let place: "top" | "bottom" = placement;
      if (
        place === "bottom" &&
        tRect.bottom + TOOLTIP_GAP + tipRect.height >
          window.innerHeight - VIEWPORT_MARGIN
      ) {
        place = "top";
      } else if (
        place === "top" &&
        tRect.top - TOOLTIP_GAP - tipRect.height < VIEWPORT_MARGIN
      ) {
        place = "bottom";
      }

      const centeredLeft = tRect.left + tRect.width / 2 - tipRect.width / 2;
      const maxLeft = Math.max(
        VIEWPORT_MARGIN,
        window.innerWidth - tipRect.width - VIEWPORT_MARGIN,
      );
      clampedLeft = Math.min(maxLeft, Math.max(VIEWPORT_MARGIN, centeredLeft));
      clampedTop =
        place === "top"
          ? Math.max(VIEWPORT_MARGIN, tRect.top - TOOLTIP_GAP - tipRect.height)
          : Math.min(
              window.innerHeight - tipRect.height - VIEWPORT_MARGIN,
              tRect.bottom + TOOLTIP_GAP,
            );
    }

    setCoords({
      left: Math.round(clampedLeft),
      top: Math.round(clampedTop),
      ready: true,
    });
  }, [visible, label, boundCombo, extraHint, placement]);

  const show = () => {
    activeHoverRef.current = true;
    clearTimer();
    setPendingOrVisible(true);
    if (delayMs <= 0) {
      setVisible(true);
      return;
    }
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      const el = triggerRef.current;
      if (!el) {
        setPendingOrVisible(false);
        return;
      }
      const isFocused =
        typeof document !== "undefined" &&
        document.activeElement !== null &&
        el.contains(document.activeElement);
      if (activeHoverRef.current || isFocused) {
        setVisible(true);
      } else {
        setPendingOrVisible(false);
      }
    }, delayMs);
  };

  const hide = () => {
    activeHoverRef.current = false;
    clearTimer();
    setPendingOrVisible(false);
    setVisible(false);
  };

  const handleFocus = (event: FocusEvent<HTMLSpanElement>) => {
    // 仅在键盘 Tab 等 :focus-visible 场景下弹出气泡；
    // 鼠标点击按钮或子窗关闭后系统自动把焦点还回主窗按钮时，绝不误弹气泡。
    const target = event.target as HTMLElement | null;
    if (target && typeof target.matches === "function") {
      try {
        if (!target.matches(":focus-visible")) {
          return;
        }
      } catch {
        // 兼容不支持 :focus-visible 选择器的环境
      }
    }
    show();
  };

  return (
    <span
      ref={triggerRef}
      className={`inline-flex items-center ${className}`.trim()}
      onMouseEnter={show}
      onMouseLeave={hide}
      onPointerDown={hide}
      onFocus={handleFocus}
      onBlur={hide}
    >
      {children}
      {visible && typeof document !== "undefined"
        ? createPortal(
            <div
              ref={tooltipRef}
              role="tooltip"
              className="qp-tooltip"
              style={{
                left: coords.left,
                top: coords.top,
                visibility: coords.ready ? "visible" : "hidden",
              }}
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
