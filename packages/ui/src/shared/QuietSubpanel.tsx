import type { ReactNode } from "react";

export interface QuietSubpanelProps {
  readonly title?: string;
  readonly action?: ReactNode;
  readonly inset?: boolean;
  readonly className?: string;
  readonly children: ReactNode;
}

export function QuietSubpanel({
  title,
  action,
  inset = false,
  className = "",
  children,
}: QuietSubpanelProps) {
  return (
    <section
      className={`${inset ? "qp-subpanel-inset" : "qp-subpanel"} ${className}`.trim()}
    >
      {title || action ? (
        <div className="qp-subpanel-header">
          {title ? <h2 className="qp-group-title m-0">{title}</h2> : <span />}
          {action}
        </div>
      ) : null}
      {children}
    </section>
  );
}
