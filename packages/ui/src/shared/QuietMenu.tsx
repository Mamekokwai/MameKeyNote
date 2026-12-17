import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";

export interface QuietMenuItem {
  readonly key: string;
  readonly label: ReactNode;
  readonly onSelect: () => void;
  readonly disabled?: boolean;
  readonly ariaLabel?: string;
  /** 可选前置图标。 */
  readonly icon?: ReactNode;
}

export interface QuietMenuProps {
  readonly items: readonly QuietMenuItem[];
  readonly ariaLabel?: string;
  readonly onClose?: () => void;
  readonly className?: string;
}

/** 统一弹层菜单：键盘上下切换、Enter 执行、Esc 关闭并归还焦点。 */
export function QuietMenu({
  items,
  ariaLabel,
  onClose,
  className = "",
}: QuietMenuProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [highlight, setHighlight] = useState(() => {
    const firstEnabled = items.findIndex((item) => !item.disabled);
    return firstEnabled >= 0 ? firstEnabled : 0;
  });

  // 仅在挂载时聚焦一次；父组件传内联 items 时不要因重渲染抢焦点/重置高亮。
  useEffect(() => {
    rootRef.current?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const move = (delta: number) => {
    if (items.length === 0) return;
    for (let step = 1; step <= items.length; step += 1) {
      const next = (highlight + delta * step + items.length * 2) % items.length;
      if (!items[next]?.disabled) {
        setHighlight(next);
        return;
      }
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      move(1);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      move(-1);
    } else if (e.key === "Enter") {
      e.preventDefault();
      const item = items[highlight];
      if (item && !item.disabled) {
        item.onSelect();
        onClose?.();
      }
    } else if (e.key === "Escape") {
      e.preventDefault();
      onClose?.();
    }
  };

  return (
    <div
      ref={rootRef}
      role="menu"
      aria-label={ariaLabel}
      tabIndex={-1}
      onKeyDown={handleKeyDown}
      className={`qp-menu ${className}`.trim()}
    >
      {items.map((item, idx) => (
        <button
          key={item.key}
          type="button"
          role="menuitem"
          disabled={item.disabled}
          aria-label={item.ariaLabel}
          onClick={() => {
            item.onSelect();
            onClose?.();
          }}
          onMouseEnter={() => setHighlight(idx)}
          className={`qp-menu-item ${idx === highlight ? "qp-menu-item-highlight" : ""}`.trim()}
        >
          {item.icon ? (
            <span className="qp-menu-item-icon" aria-hidden="true">
              {item.icon}
            </span>
          ) : null}
          <span className="min-w-0 truncate">{item.label}</span>
        </button>
      ))}
    </div>
  );
}
