import type { ReactNode } from "react";

export interface QuietSettingRowProps {
  readonly title: ReactNode;
  readonly description?: ReactNode;
  readonly control: ReactNode;
  readonly htmlFor?: string;
  /** 设置行稳定 id，供全局搜索定位与高亮。 */
  readonly id?: string;
  /** 与 id 对应的语义属性，便于 DOM 查询与测试断言。 */
  readonly dataSettingId?: string;
  readonly className?: string;
}

/** 统一设置行：左侧「名称 + 可选一行说明」，右侧控件；细分隔线，仅一层容器。 */
export function QuietSettingRow({
  title,
  description,
  control,
  htmlFor,
  id,
  dataSettingId,
  className = "",
}: QuietSettingRowProps) {
  return (
    <div
      id={id}
      data-setting-id={dataSettingId}
      className={`qp-setting-row ${className}`.trim()}
    >
      <div className="qp-setting-row-text">
        {htmlFor ? (
          <label htmlFor={htmlFor} className="qp-setting-row-title">
            {title}
          </label>
        ) : (
          <div className="qp-setting-row-title">{title}</div>
        )}
        {description ? (
          <div className="qp-setting-row-description">{description}</div>
        ) : null}
      </div>
      <div className="qp-setting-row-control">{control}</div>
    </div>
  );
}
