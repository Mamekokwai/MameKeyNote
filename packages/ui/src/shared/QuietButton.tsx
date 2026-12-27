import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { Loader2 } from "lucide-react";

export type QuietButtonVariant = "primary" | "secondary" | "ghost" | "danger";
export type QuietButtonSize = "sm" | "md";

export interface QuietButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement> {
  readonly variant?: QuietButtonVariant;
  readonly size?: QuietButtonSize;
  readonly loading?: boolean;
  readonly icon?: ReactNode;
}

export const QuietButton = forwardRef<HTMLButtonElement, QuietButtonProps>(
  function QuietButton(
    {
      variant = "secondary",
      size = "md",
      loading = false,
      icon,
      disabled,
      className = "",
      children,
      type = "button",
      ...rest
    },
    ref,
  ) {
    const classes = `qp-btn qp-btn-${variant} qp-btn-${size} ${className}`.trim();
    return (
      <button
        ref={ref}
        type={type}
        className={classes}
        disabled={disabled || loading}
        aria-busy={loading || undefined}
        {...rest}
      >
        {loading ? (
          <Loader2 size={14} className="animate-spin" aria-hidden="true" />
        ) : (
          icon
        )}
        {children}
      </button>
    );
  },
);
