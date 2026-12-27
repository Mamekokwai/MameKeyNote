import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, Check } from "lucide-react";
import {
  formatLayerListSortLabel,
  formatLayerListViewSummary,
  type LayerListSortBy,
  type LayerListSortDirection,
  type LayerListViewOptions,
  type ResolvedLocale,
} from "@mamekeynote/core";
import { pickText } from "../i18n/index.js";

const SORT_BY_OPTIONS: readonly LayerListSortBy[] = [
  "position",
  "key",
  "action",
  "order",
];

export interface ListViewOptionsMenuProps {
  readonly value: LayerListViewOptions;
  readonly locale: ResolvedLocale;
  readonly onChange: (next: LayerListViewOptions) => void;
}

/**
 * 本层快捷键列表右侧「分组与排序」触发按钮 + 轻量菜单：
 * 按钮直接显示当前状态（如“分组：分类 · 排序：添加顺序 ↑”），支持键盘 Esc/Tab/Enter 操作。
 */
export function ListViewOptionsMenu({
  value,
  locale,
  onChange,
}: ListViewOptionsMenuProps) {
  const t = (zh: string, en: string) => pickText(locale, zh, en);
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const summary = formatLayerListViewSummary(value, locale);

  return (
    <div ref={containerRef} className="relative inline-flex min-w-0 shrink">
      <button
        ref={triggerRef}
        type="button"
        data-testid="layer-list-sort-btn"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={t(`列表分组与排序：${summary}`, `List group & sort: ${summary}`)}
        title={summary}
        onClick={() => setOpen((prev) => !prev)}
        className="qp-list-sort-trigger"
      >
        <ArrowUpDown size={12} aria-hidden="true" className="shrink-0 opacity-70" />
        <span className="min-w-0 truncate">{summary}</span>
      </button>

      {open ? (
        <div
          role="dialog"
          aria-label={t("列表分组与排序设置", "List group and sort options")}
          data-testid="layer-list-sort-menu"
          className="qp-menu qp-menu-popover qp-list-sort-popover top-full right-0 mt-1"
        >
          {/* 分组开关 */}
          <div className="qp-list-sort-section">
            <span className="qp-list-sort-heading">
              {t("分组", "Grouping")}
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={value.groupByCategory}
              data-testid="layer-list-group-toggle"
              onClick={() =>
                onChange({ ...value, groupByCategory: !value.groupByCategory })
              }
              className={`qp-menu-item justify-between ${
                value.groupByCategory ? "qp-list-sort-item-active" : ""
              }`}
            >
              <span>{t("按分类分组", "Group by category")}</span>
              <span className="qp-caption">
                {value.groupByCategory
                  ? t("开启", "On")
                  : t("不分组", "Off")}
              </span>
            </button>
          </div>

          <div className="qp-list-sort-divider" role="separator" />

          {/* 排序依据（单选） */}
          <div
            className="qp-list-sort-section"
            role="radiogroup"
            aria-label={t("排序依据", "Sort by")}
          >
            <span className="qp-list-sort-heading">
              {t("排序依据", "Sort by")}
            </span>
            {SORT_BY_OPTIONS.map((opt) => {
              const checked = value.sortBy === opt;
              return (
                <button
                  key={opt}
                  type="button"
                  role="radio"
                  aria-checked={checked}
                  data-testid={`layer-list-sort-${opt}`}
                  onClick={() => onChange({ ...value, sortBy: opt })}
                  className={`qp-menu-item justify-between ${
                    checked ? "qp-list-sort-item-active" : ""
                  }`}
                >
                  <span className="truncate">
                    {formatLayerListSortLabel(opt, locale)}
                  </span>
                  <span className="inline-flex w-3.5 shrink-0 justify-center">
                    {checked ? <Check size={12} aria-hidden="true" /> : null}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="qp-list-sort-divider" role="separator" />

          {/* 排序方向 */}
          <div
            className="qp-list-sort-section"
            role="radiogroup"
            aria-label={t("排序方向", "Direction")}
          >
            <span className="qp-list-sort-heading">
              {t("方向", "Direction")}
            </span>
            <div className="grid grid-cols-2 gap-1 px-1 pt-0.5">
              {(["asc", "desc"] as const).map((dir: LayerListSortDirection) => {
                const checked = value.direction === dir;
                return (
                  <button
                    key={dir}
                    type="button"
                    role="radio"
                    aria-checked={checked}
                    data-testid={`layer-list-dir-${dir}`}
                    onClick={() => onChange({ ...value, direction: dir })}
                    className={`qp-list-dir-btn ${
                      checked ? "qp-list-dir-btn-active" : ""
                    }`}
                  >
                    {dir === "asc" ? (
                      <ArrowUp size={11} aria-hidden="true" />
                    ) : (
                      <ArrowDown size={11} aria-hidden="true" />
                    )}
                    <span>
                      {dir === "asc"
                        ? t("正序", "Asc")
                        : t("倒序", "Desc")}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
