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
  readonly renderOptionActions?: (
    option: QuietSelectOption<T>,
    closeMenu: () => void,
  ) => ReactNode;
}

export function QuietSelect<T extends string = string>({
  label,
  value,
  options,
  placeholder = "请选择",
  onChange,
  searchable = false,
  searchPlaceholder = "搜索...",
  disabled = false,
  id,
  className = "",
  ariaLabel,
  renderOptionActions,
}: QuietSelectProps<T>) {
  const autoId = useId();
  const selectId = id ?? autoId;
  const containerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const [open, setOpen] = useState(false);
  const [openUpward, setOpenUpward] = useState(false);
  const [query, setQuery] = useState("");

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

  useEffect(() => {
    if (!open) {
      setQuery("");
      return;
    }
    if (searchable) {
      window.setTimeout(() => searchInputRef.current?.focus(), 10);
    }
    const onPointerDown = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, searchable]);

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
      if (options.length === 0) return;
      const idx = options.findIndex((o) => o.value === value);
      const nextIdx =
        e.key === "ArrowDown"
          ? (idx + 1) % options.length
          : (idx - 1 + options.length) % options.length;
      const nextOpt = options[nextIdx];
      if (nextOpt) onChange(nextOpt.value);
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      toggleOpen();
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
          id={selectId}
          type="button"
          role="combobox"
          aria-expanded={open}
          aria-haspopup="listbox"
          aria-label={ariaLabel ?? label}
          disabled={disabled}
          onClick={toggleOpen}
          onKeyDown={handleTriggerKeyDown}
          className="qp-select-trigger"
        >
          <span className="min-w-0 truncate">
            {selectedOption ? selectedOption.label : placeholder}
          </span>
          <ChevronDown
            size={14}
            className={`shrink-0 transition-transform ${open ? "rotate-180" : ""}`}
            aria-hidden="true"
          />
        </button>

        {open ? (
          <div
            role="listbox"
            aria-label={ariaLabel ?? label}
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
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={searchPlaceholder}
                  aria-label={searchPlaceholder}
                  className="qp-input qp-input-sm qp-input-with-icon"
                />
              </div>
            ) : null}

            <div className="max-h-56 overflow-y-auto">
              {filteredOptions.length === 0 ? (
                <div className="qp-caption px-2 py-2 text-center">
                  无匹配选项
                </div>
              ) : (
                filteredOptions.map((opt) => {
                  const isSelected = opt.value === value;
                  const actions = renderOptionActions
                    ? renderOptionActions(opt, () => setOpen(false))
                    : null;
                  return (
                    <div
                      key={opt.value}
                      className={`qp-select-row ${
                        isSelected ? "qp-select-option-active" : ""
                      }`}
                    >
                      <button
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onClick={() => {
                          onChange(opt.value);
                          setOpen(false);
                        }}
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
          </div>
        ) : null}
      </div>
    </div>
  );
}
