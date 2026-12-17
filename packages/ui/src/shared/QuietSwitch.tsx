import type { KeyboardEvent } from "react";

export interface QuietSwitchProps {
  readonly checked: boolean;
  readonly onChange: (next: boolean) => void;
  readonly label?: string;
  readonly disabled?: boolean;
  readonly id?: string;
  readonly className?: string;
}

/**
 * 轻量开关：role="switch" + aria-checked，支持点击与 Space / Enter。
 * 状态与文案由调用方提供，本组件只负责交互与无障碍语义。
 */
export function QuietSwitch({
  checked,
  onChange,
  label,
  disabled = false,
  id,
  className = "",
}: QuietSwitchProps) {
  const handleKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      onChange(!checked);
    }
  };

  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      onKeyDown={handleKeyDown}
      className={`qp-switch ${className}`.trim()}
    >
      <span className="qp-switch-track" aria-hidden="true">
        <span className="qp-switch-thumb" />
      </span>
    </button>
  );
}
