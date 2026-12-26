import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";

export interface QuietContextMenuItem {
  readonly id: string;
  readonly label: string;
  readonly title?: string;
  readonly ariaLabel?: string;
  readonly icon?: ReactNode;
  readonly danger?: boolean;
  readonly disabled?: boolean;
  readonly separatorBefore?: boolean;
  readonly onSelect: () => void;
}

export interface QuietContextMenuProps {
  readonly x: number;
  readonly y: number;
  readonly items: readonly QuietContextMenuItem[];
  readonly onClose: () => void;
  readonly ariaLabel?: string;
}

const VIEWPORT_MARGIN = 8;

export function QuietContextMenu({
  x,
  y,
  items,
  onClose,
  ariaLabel = "Context menu",
}: QuietContextMenuProps) {
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [pos, setPos] = useState<{ left: number; top: number }>({ left: x, top: y });

  useLayoutEffect(() => {
    const el = menuRef.current;
    if (!el || typeof window === "undefined") {
      setPos({ left: x, top: y });
      return;
    }
    const rect = el.getBoundingClientRect();
    const maxLeft = Math.max(
      VIEWPORT_MARGIN,
      window.innerWidth - rect.width - VIEWPORT_MARGIN,
    );
    const maxTop = Math.max(
      VIEWPORT_MARGIN,
      window.innerHeight - rect.height - VIEWPORT_MARGIN,
    );
    setPos({
      left: Math.min(Math.max(VIEWPORT_MARGIN, x), maxLeft),
      top: Math.min(Math.max(VIEWPORT_MARGIN, y), maxTop),
    });
  }, [x, y, items.length]);

  useEffect(() => {
    const handleMouseDown = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        onClose();
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      }
    };
    const handleDismiss = () => onClose();
    window.addEventListener("mousedown", handleMouseDown, true);
    window.addEventListener("keydown", handleKeyDown, true);
    window.addEventListener("scroll", handleDismiss, true);
    window.addEventListener("blur", handleDismiss);
    return () => {
      window.removeEventListener("mousedown", handleMouseDown, true);
      window.removeEventListener("keydown", handleKeyDown, true);
      window.removeEventListener("scroll", handleDismiss, true);
      window.removeEventListener("blur", handleDismiss);
    };
  }, [onClose]);

  if (items.length === 0) return null;

  return (
    <div
      ref={menuRef}
      role="menu"
      aria-label={ariaLabel}
      className="qp-context-menu"
      style={{
        left: `${pos.left}px`,
        top: `${pos.top}px`,
      }}
      onContextMenu={(event) => {
        event.preventDefault();
        event.stopPropagation();
      }}
    >
      {items.map((item) => (
        <div key={item.id}>
          {item.separatorBefore ? (
            <div
              role="separator"
              className="my-1 border-t"
              style={{ borderColor: "var(--qp-border-subtle)" }}
            />
          ) : null}
          <button
            type="button"
            role="menuitem"
            title={item.title}
            aria-label={item.ariaLabel}
            disabled={item.disabled}
            onClick={() => {
              if (item.disabled) return;
              onClose();
              item.onSelect();
            }}
            className="qp-select-option flex w-full items-center gap-2 whitespace-nowrap text-left text-xs disabled:cursor-not-allowed disabled:opacity-45"
            style={
              item.danger
                ? { color: "var(--qp-status-danger)" }
                : undefined
            }
          >
            {item.icon ? (
              <span className="inline-flex shrink-0 items-center" aria-hidden="true">
                {item.icon}
              </span>
            ) : null}
            <span className="min-w-0 flex-1 truncate">{item.label}</span>
          </button>
        </div>
      ))}
    </div>
  );
}
