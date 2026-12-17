import type { ReactNode } from "react";

export interface QuietSectionProps {
  readonly title: ReactNode;
  readonly description?: ReactNode;
  /** 标题行右侧操作区（如「恢复默认」）。 */
  readonly action?: ReactNode;
  readonly children: ReactNode;
  readonly className?: string;
}

/** 设置分区：分组标题 + 一组设置行，仅一层容器，避免卡片套卡片。 */
export function QuietSection({
  title,
  description,
  action,
  children,
  className = "",
}: QuietSectionProps) {
  return (
    <section className={`qp-section ${className}`.trim()}>
      <div className="qp-section-head">
        <div className="flex items-center justify-between gap-3">
          <h3 className="qp-section-title m-0">{title}</h3>
          {action}
        </div>
        {description ? (
          <p className="qp-section-description m-0">{description}</p>
        ) : null}
      </div>
      <div className="qp-section-rows">{children}</div>
    </section>
  );
}
