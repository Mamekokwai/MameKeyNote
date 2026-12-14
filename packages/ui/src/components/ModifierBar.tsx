import {
  formatLayerLabel,
  MODIFIER_ORDER,
  type Modifier,
} from "@mamekeynote/core";

export interface ModifierBarProps {
  activeMods: readonly Modifier[];
  onToggleMod: (mod: Modifier) => void;
  onClearMods: () => void;
  disabled?: boolean;
}

export function ModifierBar({
  activeMods,
  onToggleMod,
  onClearMods,
  disabled = false,
}: ModifierBarProps) {
  const activeSet = new Set(activeMods);

  return (
    <div
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-2.5 shadow-xs"
      role="region"
      aria-label="修饰键层切换"
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-slate-500">修饰键层：</span>
        <button
          type="button"
          disabled={disabled}
          onClick={onClearMods}
          aria-pressed={activeMods.length === 0}
          className={`rounded-lg border px-3 py-1 text-xs font-medium transition-colors ${
            activeMods.length === 0
              ? "border-indigo-600 bg-indigo-600 text-white"
              : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
          }`}
        >
          默认层
        </button>

        {MODIFIER_ORDER.map((mod) => {
          const isActive = activeSet.has(mod);
          return (
            <button
              key={mod}
              type="button"
              disabled={disabled}
              onClick={() => onToggleMod(mod)}
              aria-pressed={isActive}
              className={`rounded-lg border px-3 py-1 text-xs font-semibold transition-colors ${
                isActive
                  ? "border-indigo-600 bg-indigo-600 text-white shadow-xs"
                  : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50"
              }`}
            >
              {mod}
            </button>
          );
        })}
      </div>

      <div className="text-xs text-slate-500">
        当前层：
        <span
          data-testid="active-layer-label"
          className="ml-1 inline-flex items-center rounded-md bg-indigo-50 px-2 py-0.5 font-semibold text-indigo-700"
        >
          {formatLayerLabel(activeMods)}
        </span>
      </div>
    </div>
  );
}
