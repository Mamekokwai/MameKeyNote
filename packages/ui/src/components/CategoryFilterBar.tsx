import { ChevronDown, ChevronRight } from "lucide-react";
import {
  resolveCategoryLabel,
  type Keymap,
  type ResolvedLocale,
} from "@mamekeynote/core";
import { pickText } from "../i18n/index.js";
import {
  allocateCategorySlots,
  getCategoryColorVars,
} from "../utils/categoryColor.js";

export interface CategoryFilterChip {
  readonly key: string;
  readonly label: string;
  readonly count: number;
  readonly slot: number;
}

export interface CategoryFilterBarProps {
  readonly appName?: string;
  readonly categoryLabels?: Keymap["categoryLabels"];
  readonly categoryColors?: Keymap["categoryColors"];
  readonly locale: ResolvedLocale;
  readonly themeVariant: "light" | "dark";
  readonly chips: readonly CategoryFilterChip[];
  readonly totalCount: number;
  readonly selectedCategories: readonly string[];
  readonly collapsed: boolean;
  readonly disabled?: boolean;
  readonly onToggleCategory: (categoryKey: string) => void;
  readonly onClearCategories: () => void;
  readonly onCollapsedChange: (collapsed: boolean) => void;
}

export function CategoryFilterBar({
  appName,
  categoryLabels,
  categoryColors,
  locale,
  themeVariant,
  chips,
  totalCount,
  selectedCategories,
  collapsed,
  disabled = false,
  onToggleCategory,
  onClearCategories,
  onCollapsedChange,
}: CategoryFilterBarProps) {
  const t = (zh: string, en: string) => pickText(locale, zh, en);

  if (chips.length === 0) {
    return null;
  }

  const selectedSet = new Set(selectedCategories);
  const allActive = selectedCategories.length === 0;
  const slotMap = allocateCategorySlots(
    chips.map((c) => c.key),
    appName,
  );

  return (
    <div
      role="region"
      aria-label={t("分类筛选栏", "Category filter bar")}
      className="mkn-category-bar flex flex-wrap items-center gap-1"
      data-testid="category-filter-bar"
    >
      <button
        type="button"
        data-testid="category-bar-toggle"
        aria-expanded={!collapsed}
        disabled={disabled}
        onClick={() => onCollapsedChange(!collapsed)}
        className="mkn-category-toggle inline-flex h-6 items-center gap-1 rounded-full border px-2 text-[11px] font-medium leading-none transition-colors duration-100"
        style={{
          borderColor: "var(--qp-border-subtle)",
          backgroundColor: "var(--qp-bg-control)",
          color: "var(--qp-text-secondary)",
        }}
      >
        {collapsed ? (
          <ChevronRight size={11} aria-hidden="true" />
        ) : (
          <ChevronDown size={11} aria-hidden="true" />
        )}
        <span>{t("分类", "Categories")}</span>
        {collapsed ? (
          <span className="mkn-category-summary inline-flex items-center gap-1 pl-0.5">
            {chips.map((chip) => {
              const slot =
                typeof chip.slot === "number" && chip.slot >= 0
                  ? chip.slot
                  : slotMap[chip.key];
              const colors = getCategoryColorVars(
                chip.key,
                categoryColors,
                themeVariant,
                slot,
              );
              return (
                <span
                  key={chip.key}
                  className="inline-block h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: colors.fgVar }}
                  aria-hidden="true"
                />
              );
            })}
            <span className="qp-mono text-[10px] opacity-75">{totalCount}</span>
          </span>
        ) : null}
      </button>

      {!collapsed ? (
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            data-testid="category-chip-all"
            aria-pressed={allActive}
            disabled={disabled}
            onClick={onClearCategories}
            className={`mkn-category-chip inline-flex h-6 items-center gap-1 rounded-full border px-2 text-[11px] font-medium leading-none transition-colors duration-100 ${
              allActive ? "mkn-category-chip-active" : ""
            }`}
            style={{
              borderColor: allActive
                ? "var(--qp-accent-default)"
                : "var(--qp-border-subtle)",
              backgroundColor: allActive
                ? "var(--qp-accent-muted)"
                : "var(--qp-bg-panel)",
              color: allActive
                ? "var(--qp-accent-default)"
                : "var(--qp-text-primary)",
            }}
          >
            <span>{t("全部", "All")}</span>
            <span className="qp-mono text-[10px] opacity-75">{totalCount}</span>
          </button>

          {chips.map((chip) => {
            const isSelected = selectedSet.has(chip.key);
            const isDimmed = !allActive && !isSelected;
            const slot =
              typeof chip.slot === "number" && chip.slot >= 0
                ? chip.slot
                : slotMap[chip.key];
            const colors = getCategoryColorVars(
              chip.key,
              categoryColors,
              themeVariant,
              slot,
            );
            const displayLabel = resolveCategoryLabel(
              chip.key,
              locale,
              categoryLabels,
            );
            return (
              <button
                key={chip.key}
                type="button"
                data-testid={`category-chip-${chip.key}`}
                aria-pressed={isSelected}
                disabled={disabled}
                onClick={() => onToggleCategory(chip.key)}
                className={`mkn-category-chip inline-flex h-6 items-center gap-1 rounded-full border px-2 text-[11px] font-medium leading-none transition-colors duration-100 ${
                  isSelected ? "mkn-category-chip-active" : ""
                } ${isDimmed ? "mkn-category-chip-dimmed" : ""}`}
                style={{
                  borderColor: isSelected
                    ? colors.fgVar
                    : "var(--qp-border-subtle)",
                  backgroundColor: isSelected
                    ? colors.bgVar
                    : "var(--qp-bg-panel)",
                  color: isSelected ? colors.fgVar : "var(--qp-text-primary)",
                  opacity: isDimmed ? 0.45 : 1,
                }}
              >
                <span
                  className="inline-block h-1.5 w-1.5 shrink-0 rounded-full"
                  style={{ backgroundColor: colors.fgVar }}
                  aria-hidden="true"
                />
                <span>{displayLabel}</span>
                <span className="qp-mono text-[10px] opacity-70">
                  {chip.count}
                </span>
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
