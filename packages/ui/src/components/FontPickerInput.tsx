import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, X } from "lucide-react";
import { pickText, useLocale } from "../i18n/index.js";

export interface FontPickerInputProps {
  readonly ariaLabel: string;
  readonly value: string;
  readonly fonts: readonly string[];
  readonly placeholder?: string;
  readonly onChange: (nextFamily: string) => void;
}

/**
 * 可滚动、可搜索的字体选择器（替代原生无法滚动的 <datalist>），
 * 同时支持直接手动输入任意字体名与鼠标滚轮浏览本机系统字体。
 */
export function FontPickerInput({
  ariaLabel,
  value,
  fonts,
  placeholder,
  onChange,
}: FontPickerInputProps) {
  const locale = useLocale();
  const t = (zh: string, en: string) => pickText(locale, zh, en);
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onMouseDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
      }
    };
    window.addEventListener("mousedown", onMouseDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("mousedown", onMouseDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const filtered = useMemo(() => {
    const q = value.trim().toLowerCase();
    if (!q) return fonts;
    return fonts.filter((f) => f.toLowerCase().includes(q));
  }, [fonts, value]);

  return (
    <div ref={wrapRef} className="relative w-full min-w-0">
      <div className="relative flex w-full items-center">
        <input
          type="text"
          aria-label={ariaLabel}
          placeholder={placeholder}
          value={value}
          onFocus={() => {
            if (fonts.length > 0) setOpen(true);
          }}
          onChange={(e) => {
            onChange(e.target.value);
            if (fonts.length > 0) setOpen(true);
          }}
          className="qp-input w-full pr-12"
        />
        <div className="absolute right-1.5 flex items-center gap-0.5">
          {value ? (
            <button
              type="button"
              aria-label={t(`清空${ariaLabel}`, `Clear ${ariaLabel}`)}
              onClick={() => onChange("")}
              className="qp-btn qp-btn-ghost h-5 w-5 p-0"
            >
              <X size={11} aria-hidden="true" />
            </button>
          ) : null}
          {fonts.length > 0 ? (
            <button
              type="button"
              aria-label={t(`展开${ariaLabel}列表`, `Expand ${ariaLabel} list`)}
              aria-expanded={open}
              onClick={() => setOpen((prev) => !prev)}
              className="qp-btn qp-btn-ghost h-5 w-5 p-0"
            >
              <ChevronDown size={12} aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </div>

      {open && fonts.length > 0 ? (
        <div
          role="listbox"
          aria-label={t(`${ariaLabel}候选列表`, `${ariaLabel} candidates`)}
          className="qp-select-menu top-full right-0 left-0 z-40 mt-1 max-h-56 overflow-y-auto"
        >
          <button
            type="button"
            role="option"
            aria-selected={value === ""}
            onClick={() => {
              onChange("");
              setOpen(false);
            }}
            className="qp-select-option text-xs"
          >
            {t("默认字体（自动回退）", "Default font (auto fallback)")}
          </button>
          {filtered.length === 0 ? (
            <div className="qp-caption px-2.5 py-2">
              {t("无匹配系统字体，可直接回车保留手动输入", "No matching system font; press Enter to keep manual input")}
            </div>
          ) : (
            filtered.map((font) => (
              <button
                key={font}
                type="button"
                role="option"
                aria-selected={value === font}
                onClick={() => {
                  onChange(font);
                  setOpen(false);
                }}
                className="qp-select-option truncate text-xs"
                style={{ fontFamily: `"${font}", sans-serif` }}
              >
                {font}
              </button>
            ))
          )}
        </div>
      ) : null}
    </div>
  );
}
