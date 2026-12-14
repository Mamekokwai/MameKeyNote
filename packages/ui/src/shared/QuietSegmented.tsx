export interface QuietSegmentedOption<T extends string = string> {
  readonly value: T;
  readonly label: string;
}

export interface QuietSegmentedProps<T extends string = string> {
  readonly value: T;
  readonly options: readonly QuietSegmentedOption<T>[];
  readonly onChange: (value: T) => void;
  readonly ariaLabel?: string;
  readonly disabled?: boolean;
}

export function QuietSegmented<T extends string = string>({
  value,
  options,
  onChange,
  ariaLabel,
  disabled = false,
}: QuietSegmentedProps<T>) {
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className="qp-segmented"
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={active}
            disabled={disabled}
            onClick={() => onChange(opt.value)}
            className={`qp-segmented-item ${
              active ? "qp-segmented-item-active" : ""
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
