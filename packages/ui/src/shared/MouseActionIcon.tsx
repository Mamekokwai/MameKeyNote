import type { MouseActionCode } from "@mamekeynote/core";

export interface MouseActionIconProps {
  readonly code: MouseActionCode;
  readonly size?: number;
  readonly className?: string;
}

/**
 * 7 种鼠标按键的内联 SVG 图标（与 core renderMouseActionIconSvg 几何严格一致）。
 */
export function MouseActionIcon({
  code,
  size = 14,
  className = "",
}: MouseActionIconProps) {
  const width = Math.round((size * 14) / 16);
  const isSideButton = code === "MouseBack" || code === "MouseForward";
  const isWheelScroll = code === "MouseWheelUp" || code === "MouseWheelDown";
  return (
    <svg
      width={width}
      height={size}
      viewBox="0 0 14 16"
      fill="none"
      aria-hidden="true"
      className={`inline-block shrink-0 align-middle ${className}`.trim()}
    >
      {isSideButton ? (
        <>
          <rect
            x="5"
            y="1"
            width="8.2"
            height="14"
            rx="4.1"
            stroke="currentColor"
            strokeWidth="1.25"
          />
          <line
            x1="9.1"
            y1="1"
            x2="9.1"
            y2="6.8"
            stroke="currentColor"
            strokeWidth="1"
            opacity="0.6"
          />
          <line
            x1="5"
            y1="6.8"
            x2="13.2"
            y2="6.8"
            stroke="currentColor"
            strokeWidth="1"
            opacity="0.5"
          />
        </>
      ) : isWheelScroll ? (
        <>
          <rect
            x="0.8"
            y="1"
            width="8.2"
            height="14"
            rx="4.1"
            stroke="currentColor"
            strokeWidth="1.25"
          />
          <line
            x1="4.9"
            y1="1"
            x2="4.9"
            y2="6.8"
            stroke="currentColor"
            strokeWidth="1"
            opacity="0.55"
          />
          <line
            x1="0.8"
            y1="6.8"
            x2="9"
            y2="6.8"
            stroke="currentColor"
            strokeWidth="1"
            opacity="0.5"
          />
        </>
      ) : (
        <>
          <rect
            x="2.5"
            y="1"
            width="9"
            height="14"
            rx="4.5"
            stroke="currentColor"
            strokeWidth="1.25"
          />
          <line
            x1="7"
            y1="1"
            x2="7"
            y2="7"
            stroke="currentColor"
            strokeWidth="1"
            opacity="0.65"
          />
          <line
            x1="2.5"
            y1="7"
            x2="11.5"
            y2="7"
            stroke="currentColor"
            strokeWidth="1"
            opacity="0.55"
          />
        </>
      )}
      {code === "MouseLeft" ? (
        <path
          d="M7 1.3 H6.8 A4.2 4.2 0 0 0 2.8 5.5 V6.8 H7 Z"
          fill="currentColor"
        />
      ) : null}
      {code === "MouseRight" ? (
        <path
          d="M7 1.3 H7.2 A4.2 4.2 0 0 1 11.2 5.5 V6.8 H7 Z"
          fill="currentColor"
        />
      ) : null}
      {code === "MouseMiddle" ? (
        <rect x="5.9" y="2.8" width="2.2" height="3.8" rx="1.1" fill="currentColor" />
      ) : null}
      {code === "MouseWheelUp" ? (
        <>
          <rect x="4" y="2.7" width="1.8" height="3.4" rx="0.9" fill="currentColor" />
          <line
            x1="11.7"
            y1="4.6"
            x2="11.7"
            y2="13.4"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
          <path d="M11.7 1.8 L9.5 5.6 H13.9 Z" fill="currentColor" />
        </>
      ) : null}
      {code === "MouseWheelDown" ? (
        <>
          <rect x="4" y="2.7" width="1.8" height="3.4" rx="0.9" fill="currentColor" />
          <line
            x1="11.7"
            y1="2.6"
            x2="11.7"
            y2="11.4"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
          <path d="M11.7 14.2 L9.5 10.4 H13.9 Z" fill="currentColor" />
        </>
      ) : null}
      {code === "MouseForward" ? (
        <>
          <rect x="0.4" y="3" width="3.2" height="4.4" rx="1.4" fill="currentColor" />
          <rect x="1.6" y="8.6" width="1.8" height="3.6" rx="0.9" fill="currentColor" opacity="0.28" />
        </>
      ) : null}
      {code === "MouseBack" ? (
        <>
          <rect x="1.6" y="3.4" width="1.8" height="3.6" rx="0.9" fill="currentColor" opacity="0.28" />
          <rect x="0.4" y="8.2" width="3.2" height="4.4" rx="1.4" fill="currentColor" />
        </>
      ) : null}
    </svg>
  );
}
