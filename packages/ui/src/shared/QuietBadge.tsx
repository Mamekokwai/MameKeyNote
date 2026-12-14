import type { HTMLAttributes, ReactNode } from "react";

export type QuietBadgeTone =
  | "neutral"
  | "ready"
  | "busy"
  | "warning"
  | "danger";

export interface QuietBadgeProps extends HTMLAttributes<HTMLSpanElement> {
  readonly tone?: QuietBadgeTone;
  readonly children: ReactNode;
}

export function QuietBadge({
  tone = "neutral",
  className = "",
  children,
  ...rest
}: QuietBadgeProps) {
  return (
    <span
      className={`qp-badge qp-badge-${tone} ${className}`.trim()}
      {...rest}
    >
      {children}
    </span>
  );
}
