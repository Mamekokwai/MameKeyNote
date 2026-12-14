import { useId, type InputHTMLAttributes, type Ref } from "react";

export interface QuietInputProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, "size"> {
  readonly label?: string;
  readonly hint?: string;
  readonly inputRef?: Ref<HTMLInputElement>;
}

export function QuietInput({
  label,
  hint,
  id,
  className = "",
  inputRef,
  ...rest
}: QuietInputProps) {
  const autoId = useId();
  const inputId = id ?? autoId;

  return (
    <div className={`qp-field ${className}`.trim()}>
      {label ? (
        <label htmlFor={inputId} className="qp-field-label">
          {label}
        </label>
      ) : null}
      <input ref={inputRef} id={inputId} className="qp-input" {...rest} />
      {hint ? <span className="qp-caption">{hint}</span> : null}
    </div>
  );
}
