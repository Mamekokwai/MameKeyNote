import type { ReactNode } from "react";

export interface QuietKbdProps {
  readonly children: ReactNode;
  readonly className?: string;
}

/** 统一按键标签样式，替代散落的 .qp-kbd 手写写法。 */
export function QuietKbd({ children, className = "" }: QuietKbdProps) {
  return <kbd className={`qp-kbd ${className}`.trim()}>{children}</kbd>;
}
