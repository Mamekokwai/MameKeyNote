import { useId, type Ref, type TextareaHTMLAttributes } from "react";

export interface QuietTextareaProps
  extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  readonly label?: string;
  readonly hint?: string;
  /** 等宽代码字体（用于 JSON / KLE / VIA 源码输入） */
  readonly mono?: boolean;
  /** 是否允许纵向拉伸高度（默认 true；仅开放 Y 轴并强制最小/最大高度） */
  readonly resizable?: boolean;
  /** 最小高度（px，默认 84，防止被拖扁） */
  readonly minHeight?: number;
  /** 最大高度（CSS 长度，默认 "45vh"） */
  readonly maxHeight?: string;
  readonly textareaRef?: Ref<HTMLTextAreaElement>;
  readonly textareaClassName?: string;
}

export function QuietTextarea({
  label,
  hint,
  mono = false,
  resizable = true,
  minHeight = 84,
  maxHeight = "45vh",
  id,
  className = "",
  textareaClassName = "",
  textareaRef,
  style,
  ...rest
}: QuietTextareaProps) {
  const autoId = useId();
  const textareaId = id ?? autoId;

  const coreClass = [
    "qp-textarea w-full max-w-full",
    resizable ? "resize-y" : "resize-none",
    mono ? "qp-mono text-xs" : "",
    label || hint ? textareaClassName : className,
  ]
    .filter(Boolean)
    .join(" ");

  const coreStyle = {
    minHeight: `${minHeight}px`,
    maxHeight,
    resize: resizable ? ("vertical" as const) : ("none" as const),
    ...style,
  };

  const textareaEl = (
    <textarea
      ref={textareaRef}
      id={textareaId}
      className={coreClass}
      style={coreStyle}
      {...rest}
    />
  );

  if (!label && !hint) {
    return textareaEl;
  }

  return (
    <div className={`qp-field ${className}`.trim()}>
      {label ? (
        <label htmlFor={textareaId} className="qp-field-label">
          {label}
        </label>
      ) : null}
      {textareaEl}
      {hint ? <span className="qp-caption">{hint}</span> : null}
    </div>
  );
}
