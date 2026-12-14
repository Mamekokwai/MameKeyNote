import {
  formatLayerLabel,
  MODIFIER_ORDER,
  type Modifier,
} from "@mamekeynote/core";
import { QuietBadge, QuietButton, QuietTooltip } from "../shared/index.js";
import type { AppShortcutActionId } from "../utils/shortcutStore.js";

export interface ModifierBarProps {
  activeMods: readonly Modifier[];
  onToggleMod: (mod: Modifier) => void;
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
  onToggleMod,
  onClearMods,
  disabled = false,
}: ModifierBarProps) {
  const activeSet = new Set(activeMods);

  return (
    <div
      className="qp-panel flex flex-wrap items-center justify-between gap-3 px-4 py-2.5"
      role="region"
      aria-label="修饰键层切换"
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="qp-caption">修饰键层</span>
        <QuietTooltip label="切回默认层" actionId="app.clearLayer">
          <QuietButton
            size="sm"
            variant={activeMods.length === 0 ? "primary" : "secondary"}
            disabled={disabled}
            onClick={onClearMods}
            aria-pressed={activeMods.length === 0}
          >
            默认层
          </QuietButton>
        </QuietTooltip>

        {MODIFIER_ORDER.map((mod) => {
          const isActive = activeSet.has(mod);
          return (
            <QuietTooltip
              key={mod}
              label={`切换 ${mod} 层`}
              actionId={MOD_ACTION_IDS[mod]}
            >
              <QuietButton
                size="sm"
                variant={isActive ? "primary" : "secondary"}
                disabled={disabled}
                onClick={() => onToggleMod(mod)}
                aria-pressed={isActive}
              >
                {mod}
              </QuietButton>
            </QuietTooltip>
          );
        })}
      </div>

      <div className="flex items-center gap-1.5">
        <span className="qp-caption">当前层</span>
        <QuietBadge data-testid="active-layer-label" tone="busy">
          {formatLayerLabel(activeMods)}
        </QuietBadge>
      </div>
    </div>
  );
}
