import { useMemo } from "react";
import {
  formatLayerLabel,
  getLayerKey,
  MODIFIER_ORDER,
  normalizeModifiers,
  type Binding,
  type Modifier,
} from "@mamekeynote/core";
import { QuietButton, QuietTooltip } from "../shared/index.js";
import { pickText, useLocale } from "../i18n/index.js";
import { getCategoryColorVars } from "../utils/categoryColor.js";
import type { AppShortcutActionId } from "../utils/shortcutStore.js";

export interface ModifierBarProps {
  activeMods: readonly Modifier[];
  allBindings: readonly Binding[];
  onToggleMod: (mod: Modifier) => void;
  onSelectLayer: (mods: Modifier[]) => void;
  onClearMods: () => void;
  disabled?: boolean;
}

const MOD_ACTION_IDS: Record<Modifier, AppShortcutActionId> = {
  Ctrl: "app.toggleCtrl",
  Shift: "app.toggleShift",
  Alt: "app.toggleAlt",
  Meta: "app.toggleMeta",
};

export function ModifierBar({
  activeMods,
  allBindings,
  onToggleMod,
  onSelectLayer,
  onClearMods,
  disabled = false,
}: ModifierBarProps) {
  const locale = useLocale();
  const t = (zh: string, en: string) => pickText(locale, zh, en);
  const activeSet = new Set(activeMods);
  const activeLayerKey = getLayerKey(activeMods);

  const { layerCounts, comboLayers, categories } = useMemo(() => {
    const counts = new Map<string, number>();
    const comboMap = new Map<string, Modifier[]>();
    const catSet = new Set<string>();

    for (const binding of allBindings) {
      const normalized = normalizeModifiers(binding.mods);
      const key = getLayerKey(normalized);
      counts.set(key, (counts.get(key) ?? 0) + 1);
      if (normalized.length > 1 && !comboMap.has(key)) {
        comboMap.set(key, normalized);
      }
      const trimmedCat = binding.category.trim();
      if (trimmedCat) {
        catSet.add(trimmedCat);
      }
    }

    return {
      layerCounts: counts,
      comboLayers: Array.from(comboMap.entries()).map(([key, mods]) => ({
        key,
        mods,
        label: mods.join("+"),
        count: counts.get(key) ?? 0,
      })),
      categories: Array.from(catSet),
    };
  }, [allBindings]);

  const baseCount = layerCounts.get("") ?? 0;

  return (
    <div
      className="flex shrink-0 flex-wrap items-center gap-2"
      role="region"
      aria-label={t("修饰键层切换", "Modifier layers")}
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <QuietTooltip label={t("切回默认层", "Switch to Base layer")} actionId="app.clearLayer">
          <QuietButton
            size="sm"
            variant={activeMods.length === 0 ? "primary" : "secondary"}
            disabled={disabled}
            onClick={onClearMods}
            aria-pressed={activeMods.length === 0}
          >
            <span>{t("默认", "Base")}</span>
            <span className="qp-mono opacity-80">{baseCount}</span>
          </QuietButton>
        </QuietTooltip>

        {MODIFIER_ORDER.map((mod) => {
          const isActive = activeSet.has(mod);
          const count = layerCounts.get(mod) ?? 0;
          return (
            <QuietTooltip
              key={mod}
              label={t(
                `切换 ${mod} 修饰键（支持多选组合）`,
                `Toggle ${mod} modifier (multi-select supported)`,
              )}
              actionId={MOD_ACTION_IDS[mod]}
            >
              <QuietButton
                size="sm"
                variant={isActive ? "primary" : "secondary"}
                disabled={disabled}
                onClick={() => onToggleMod(mod)}
                aria-pressed={isActive}
              >
                <span>{mod}</span>
                <span className="qp-mono opacity-80">{count}</span>
              </QuietButton>
            </QuietTooltip>
          );
        })}

        {comboLayers.map((combo) => {
          const isCurrent = activeLayerKey === combo.key;
          return (
            <QuietButton
              key={combo.key}
              size="sm"
              variant={isCurrent ? "primary" : "secondary"}
              disabled={disabled}
              onClick={() => onSelectLayer(combo.mods)}
              aria-pressed={isCurrent}
            >
              <span>{combo.label}</span>
              <span className="qp-mono opacity-80">{combo.count}</span>
            </QuietButton>
          );
        })}
      </div>

      <span className="sr-only" data-testid="active-layer-label">
        {formatLayerLabel(activeMods, locale)}
      </span>

      {/* Category Color Legend */}
      {categories.length > 0 ? (
        <div
          className="ml-auto flex flex-wrap items-center gap-3"
          aria-label={t("分类图例", "Category legend")}
        >
          {categories.map((cat) => {
            const colors = getCategoryColorVars(cat);
            return (
              <span
                key={cat}
                className="inline-flex items-center gap-1 text-xs font-medium"
                style={{ color: colors.fgVar }}
              >
                <span
                  className="inline-block h-2.5 w-2.5 rounded-[3px]"
                  style={{
                    backgroundColor: colors.bgVar,
                    border: `1px solid ${colors.fgVar}`,
                  }}
                  aria-hidden="true"
                />
                <span>{cat}</span>
              </span>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
