import { memo, useMemo, type CSSProperties, type MouseEvent as ReactMouseEvent } from "react";
import { Mouse } from "lucide-react";
import {
  formatMouseActionLabel,
  formatShortcut,
  MOUSE_ACTION_KEYS,
  resolveBindingDisplayAction,
  resolveBindingFullAction,
  resolveBindingNote,
  type Binding,
  type KeyboardLayout,
  type Modifier,
  type ResolvedLocale,
} from "@mamekeynote/core";
import { getCategoryColorVars } from "../utils/categoryColor.js";
import { pickText, useLocale } from "../i18n/index.js";
import { MouseActionIcon } from "../shared/index.js";

export interface MouseActionStripProps {
  readonly layout: KeyboardLayout;
  readonly activeMods: readonly Modifier[];
  readonly layerBindings: readonly Binding[];
  readonly selectedCode: string | null;
  readonly onSelectKey: (code: string) => void;
  readonly onKeyContextMenu?: (code: string, event: ReactMouseEvent) => void;
  readonly disabled?: boolean;
  readonly fourCharMode?: boolean;
  readonly defaultLocale?: ResolvedLocale;
  readonly showCategoryColors?: boolean;
  readonly showMouseIcons?: boolean;
  readonly categoryColors?: Readonly<Record<string, string>>;
  readonly categorySlots?: Readonly<Record<string, number>>;
  readonly themeVariant?: "light" | "dark";
  readonly selectedCategories?: readonly string[];
  readonly searchActive?: boolean;
  readonly matchedCodes?: ReadonlySet<string>;
  readonly hideBindingActions?: boolean;
}

export const MouseActionStrip = memo(function MouseActionStrip({
  layout,
  activeMods,
  layerBindings,
  selectedCode,
  onSelectKey,
  onKeyContextMenu,
  disabled = false,
  fourCharMode = false,
  defaultLocale,
  showCategoryColors = true,
  showMouseIcons = true,
  categoryColors,
  categorySlots,
  themeVariant = "light",
  selectedCategories,
  searchActive = false,
  matchedCodes,
  hideBindingActions = false,
}: MouseActionStripProps) {
  const locale = useLocale();
  const t = (zh: string, en: string) => pickText(locale, zh, en);

  const bindingByCode = useMemo(() => {
    const map = new Map<string, Binding>();
    for (const b of layerBindings) {
      map.set(b.code, b);
    }
    return map;
  }, [layerBindings]);

  const selectedCategorySet = useMemo(
    () => new Set(selectedCategories ?? []),
    [selectedCategories],
  );
  const hasCategoryFilter = selectedCategorySet.size > 0;

  return (
    <div
      className="mt-2.5 flex flex-wrap items-center gap-2 border-t pt-2.5"
      style={{ borderColor: "var(--qp-border-subtle)" }}
      role="region"
      aria-label={t("鼠标按键绑定", "Mouse action bindings")}
      data-testid="mouse-action-strip"
    >
      <span className="qp-caption inline-flex shrink-0 items-center gap-1 text-[11px] font-medium">
        <Mouse size={13} aria-hidden="true" />
        <span>{t("鼠标", "Mouse")}</span>
      </span>

      <div className="flex flex-wrap items-center gap-1.5">
        {MOUSE_ACTION_KEYS.map((item) => {
          const binding = bindingByCode.get(item.code);
          const isSelected = selectedCode === item.code;
          const shortLabel = formatMouseActionLabel(item.code, locale, true);
          const fullLabel = formatMouseActionLabel(item.code, locale, false);
          const shortcutLabel = formatShortcut(activeMods, fullLabel, layout);
          const displayAction =
            binding && !hideBindingActions
              ? resolveBindingDisplayAction(binding, locale, fourCharMode)
              : "";
          const fullAction =
            binding && !hideBindingActions
              ? resolveBindingFullAction(binding, locale)
              : "";
          const note =
            binding && !hideBindingActions
              ? resolveBindingNote(binding, locale, { defaultLocale })
              : "";

          const catKey = binding?.category.trim() ?? "";
          const isCategoryDimmed =
            hasCategoryFilter &&
            Boolean(binding) &&
            !selectedCategorySet.has(catKey || "__uncategorized__");
          const isSearchHit = Boolean(searchActive && matchedCodes?.has(item.code));
          const isSearchDimmed = Boolean(searchActive && !isSearchHit && !isSelected);

          let cardStyle: CSSProperties = {
            minWidth: "68px",
            maxWidth: "152px",
            opacity: isSearchDimmed ? 0.26 : isCategoryDimmed ? 0.38 : 1,
          };

          if (binding && showCategoryColors && catKey) {
            const vars = getCategoryColorVars(
              catKey,
              categoryColors,
              themeVariant,
              categorySlots?.[catKey],
            );
            cardStyle = {
              ...cardStyle,
              backgroundColor: vars.bgVar,
              borderColor: vars.fgVar,
              color: vars.fgVar,
            };
          } else if (binding) {
            cardStyle = {
              ...cardStyle,
              backgroundColor: "var(--qp-accent-muted)",
              borderColor: "var(--qp-accent-default)",
              color: "var(--qp-accent-default)",
            };
          } else {
            cardStyle = {
              ...cardStyle,
              backgroundColor: "var(--qp-surface-card)",
              borderColor: "var(--qp-border-default)",
              color: "var(--qp-text-secondary)",
            };
          }

          const titleParts = [shortcutLabel];
          if (fullAction) titleParts.push(fullAction);
          if (note) titleParts.push(note);
          if (!binding) {
            titleParts.push(t("点击绑定鼠标快捷键", "Click to bind mouse shortcut"));
          }

          return (
            <button
              key={item.code}
              type="button"
              disabled={disabled}
              data-key-code={item.code}
              aria-pressed={isSelected}
              title={titleParts.join(" · ")}
              onClick={() => onSelectKey(item.code)}
              onContextMenu={
                onKeyContextMenu
                  ? (event) => onKeyContextMenu(item.code, event)
                  : undefined
              }
              className={`flex flex-col items-center justify-center rounded-md border px-2 py-1 text-center transition-colors ${
                isSelected ? "ring-2 ring-[var(--qp-focus-ring)]" : ""
              } ${isSearchHit ? "qp-search-hit" : ""}`}
              style={cardStyle}
            >
              <span
                className="inline-flex items-center gap-1 text-[10px] font-medium leading-tight opacity-85"
                aria-label={shortLabel}
              >
                {showMouseIcons ? (
                  <MouseActionIcon code={item.code} size={15} />
                ) : null}
                <span>{shortLabel}</span>
              </span>
              {displayAction ? (
                <span className="mt-0.5 max-w-full truncate text-[11px] font-semibold leading-tight">
                  {displayAction}
                </span>
              ) : (
                <span className="mt-0.5 text-[10px] leading-tight opacity-45">
                  —
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
});
