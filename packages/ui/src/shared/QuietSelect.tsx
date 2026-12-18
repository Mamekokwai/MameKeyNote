import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { Check, ChevronDown, Search } from "lucide-react";
import { pickText, useLocale } from "../i18n/index.js";

export interface QuietSelectOption<T extends string = string> {
  readonly value: T;
  readonly label: string;
}

export interface QuietSelectProps<T extends string = string> {
  readonly label?: string;
  readonly value: T;
  readonly options: readonly QuietSelectOption<T>[];
  readonly placeholder?: string;
  readonly onChange: (value: T) => void;
  readonly searchable?: boolean;
  readonly searchPlaceholder?: string;
  readonly disabled?: boolean;
  readonly id?: string;
  readonly className?: string;
  readonly ariaLabel?: string;
  /** 菜单底部固定扩展项插槽（如「导入 KLE」），不参与选项过滤与键盘高亮。 */
  readonly footerSlot?: ReactNode;
  readonly renderOptionActions?: (
    option: QuietSelectOption<T>,
    closeMenu: () => void,
  ) => ReactNode;
}

export function QuietSelect<T extends string = string>({
  label,
  value,
  options,
  placeholder,
  onChange,
  searchable = false,
  searchPlaceholder,
  disabled = false,
  id,
  className = "",
  ariaLabel,
  footerSlot,
  renderOptionActions,
}: QuietSelectProps<T>) {
  const locale = useLocale();
  const resolvedPlaceholder =
    placeholder ?? pickText(locale, "请选择", "Select");
  const resolvedSearchPlaceholder =
    searchPlaceholder ?? pickText(locale, "搜索...", "Search...");
  const noMatchText = pickText(locale, "无匹配选项", "No matching options");

  const autoId = useId();
  const selectId = id ?? autoId;
  const containerRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const [open, setOpen] = useState(false);
  const [openUpward, setOpenUpward] = useState(false);
  const [query, setQuery] = useState("");
  const [highlight, setHighlight] = useState(0);

  const selectedOption = options.find((opt) => opt.value === value);

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLocaleLowerCase();
    if (!searchable || !q) return options;
    return options.filter(
      (opt) =>
        opt.label.toLocaleLowerCase().includes(q) ||
        opt.value.toLocaleLowerCase().includes(q),
    );
  }, [options, searchable, query]);

  const closeMenu = (restoreFocus = true) => {
    setOpen(false);
    setQuery("");
    // 关闭后把焦点还给触发器，键盘用户不会丢失位置；
    // footerSlot 可能打开新弹窗，此时不能抢回焦点。
    if (restoreFocus) {
      window.setTimeout(() => triggerRef.current?.focus(), 0);
    }
  };

  useEffect(() => {
    if (!open) {
      setQuery("");
      return;
    }
    // 打开时默认高亮当前选中项。
    const selectedIdx = filteredOptions.findIndex((o) => o.value === value);
    setHighlight(selectedIdx >= 0 ? selectedIdx : 0);
    if (searchable) {
      window.setTimeout(() => searchInputRef.current?.focus(), 10);
    }
    const onPointerDown = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
        setQuery("");
      }
    };
    window.addEventListener("mousedown", onPointerDown);
    return () => window.removeEventListener("mousedown", onPointerDown);
  }, [open, searchable]); // eslint-disable-line react-hooks/exhaustive-deps -- 仅在展开或切换可搜索态时绑定外部点击关闭与聚焦

  // 过滤结果变化时把高亮夹在合法范围内。
  useEffect(() => {
    setHighlight((prev) =>
      filteredOptions.length === 0
        ? 0
        : Math.min(prev, filteredOptions.length - 1),
    );
  }, [filteredOptions.length]);

  const toggleOpen = () => {
    if (disabled) return;
    if (!open && containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      const estimatedMenuHeight = Math.min(
        260,
        options.length * 32 + (searchable ? 44 : 12),
      );
      const spaceBelow = window.innerHeight - rect.bottom;
      setOpenUpward(
        spaceBelow < estimatedMenuHeight && rect.top > estimatedMenuHeight,
      );
    }
    setOpen((prev) => !prev);
  };

  const handleTriggerKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) {
        toggleOpen();
        return;
      }
      if (filteredOptions.length === 0) return;
      const next =
        e.key === "ArrowDown"
          ? (highlight + 1) % filteredOptions.length
          : (highlight - 1 + filteredOptions.length) % filteredOptions.length;
      setHighlight(next);
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      const active = filteredOptions[highlight];
      if (open && active) {
        onChange(active.value);
        closeMenu();
      } else {
        toggleOpen();
      }
    } else if (e.key === "Escape") {
      e.preventDefault();
      if (open) closeMenu();
    }
  };

  const handleMenuKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (filteredOptions.length === 0) return;
      const next =
        e.key === "ArrowDown"
          ? (highlight + 1) % filteredOptions.length
          : (highlight - 1 + filteredOptions.length) % filteredOptions.length;
      setHighlight(next);
    } else if (e.key === "Enter") {
      e.preventDefault();
      const opt = filteredOptions[highlight];
      if (opt) {
        onChange(opt.value);
        closeMenu();
      }
    } else if (e.key === "Escape") {
      e.preventDefault();
      closeMenu();
    }
  };

  return (
    <div ref={containerRef} className={`qp-field ${className}`.trim()}>
      {label ? (
        <label htmlFor={selectId} className="qp-field-label">
          {label}
        </label>
      ) : null}
      <div className="relative">
        <button
          ref={triggerRef}
          id={selectId}
          type="button"
          role="combobox"
          aria-expanded={open}
          aria-controls={open ? `${selectId}-listbox` : undefined}
          aria-haspopup="listbox"
          aria-label={ariaLabel ?? label}
          disabled={disabled}
          onClick={toggleOpen}
          onKeyDown={handleTriggerKeyDown}
          className="qp-select-trigger"
        >
          <span className="min-w-0 truncate">
            {selectedOption ? selectedOption.label : resolvedPlaceholder}
          </span>
          <ChevronDown
            size={14}
            className={`shrink-0 transition-transform ${open ? "rotate-180" : ""}`}
            aria-hidden="true"
          />
        </button>

        {open ? (
          <div
            id={`${selectId}-listbox`}
            role="listbox"
            aria-label={ariaLabel ?? label}
            aria-activedescendant={
              filteredOptions[highlight]
                ? `${selectId}-opt-${highlight}`
                : undefined
            }
            onKeyDown={handleMenuKeyDown}
            className={`qp-select-menu ${
              openUpward ? "bottom-full mb-1" : "top-full mt-1"
            }`}
          >
            {searchable ? (
              <div className="relative mb-1">
                <Search
                  size={13}
                  className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 opacity-60"
                  aria-hidden="true"
                />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setHighlight(0);
                  }}
                  placeholder={resolvedSearchPlaceholder}
                  aria-label={resolvedSearchPlaceholder}
                  className="qp-input qp-input-sm qp-input-with-icon"
                />
              </div>
            ) : null}

            <div className="max-h-56 overflow-y-auto">
              {filteredOptions.length === 0 ? (
                <div className="qp-caption px-2 py-2 text-center">
                  {noMatchText}
                </div>
              ) : (
                filteredOptions.map((opt, idx) => {
                  const isSelected = opt.value === value;
                  const isHighlighted = idx === highlight;
                  const actions = renderOptionActions
                    ? renderOptionActions(opt, closeMenu)
                    : null;
                  return (
                    <div
                      key={opt.value}
                      className={`qp-select-row ${
                        isSelected ? "qp-select-option-active" : ""
                      } ${isHighlighted ? "qp-select-option-highlight" : ""}`}
                    >
                      <button
                        id={`${selectId}-opt-${idx}`}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onClick={() => {
                          onChange(opt.value);
                          closeMenu();
                        }}
                        onMouseEnter={() => setHighlight(idx)}
                        className="qp-select-option min-w-0 flex-1"
                      >
                        <span className="min-w-0 truncate">{opt.label}</span>
                        {isSelected ? (
                          <Check
                            size={14}
                            className="shrink-0"
                            aria-hidden="true"
                          />
                        ) : null}
                      </button>
                      {actions ? (
                        <div className="flex shrink-0 items-center gap-0.5 pr-1">
                          {actions}
                        </div>
                      ) : null}
                    </div>
                  );
                })
              )}
            </div>

            {footerSlot ? (
              <div
                className="qp-select-footer"
                role="group"
                onClick={() => closeMenu(false)}
              >
                {footerSlot}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
