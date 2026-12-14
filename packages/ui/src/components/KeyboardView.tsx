import {
  getLayerKey,
  type Binding,
  type KeyboardLayout,
  type Modifier,
  type SearchMatch,
} from "@mamekeynote/core";

export interface KeyboardViewProps {
  layout: KeyboardLayout;
  activeMods: readonly Modifier[];
  layerBindings: readonly Binding[];
  selectedCode: string | null;
  searchMatches: readonly SearchMatch[];
  onSelectKey: (code: string) => void;
  disabled?: boolean;
}

export function KeyboardView({
  layout,
  activeMods,
  layerBindings,
  selectedCode,
  searchMatches,
  onSelectKey,
  disabled = false,
}: KeyboardViewProps) {
  const activeLayerKey = getLayerKey(activeMods);
  const activeModSet = new Set(activeMods);

  const bindingByCode = new Map<string, Binding>();
  for (const binding of layerBindings) {
    bindingByCode.set(binding.code, binding);
  }

  const currentLayerMatchCodes = new Set<string>();
  const otherLayerMatchesByCode = new Map<string, string[]>();
  for (const match of searchMatches) {
    if (match.layerKey === activeLayerKey) {
      currentLayerMatchCodes.add(match.binding.code);
    } else {
      const existing = otherLayerMatchesByCode.get(match.binding.code) ?? [];
      if (!existing.includes(match.layerLabel)) {
        existing.push(match.layerLabel);
      }
      otherLayerMatchesByCode.set(match.binding.code, existing);
    }
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-slate-100/90 p-4 shadow-inner">
      <div
        className="relative w-full select-none"
        style={{
          aspectRatio: `${layout.width} / ${layout.height}`,
          minHeight: "260px",
        }}
        role="group"
        aria-label={`${layout.name} 键盘图`}
      >
        {layout.keys.map((keyDef) => {
          const binding = bindingByCode.get(keyDef.code);
          const isSelected = selectedCode === keyDef.code;
          const isCurrentMatch = currentLayerMatchCodes.has(keyDef.code);
          const otherMatchLayers = otherLayerMatchesByCode.get(keyDef.code);
          const isOtherMatch = Boolean(
            otherMatchLayers && otherMatchLayers.length > 0,
          );
          const isActiveModKey = Boolean(
            keyDef.modifier && activeModSet.has(keyDef.modifier),
          );

          let toneClass =
            "border-slate-300 bg-white text-slate-800 hover:border-indigo-400 hover:bg-indigo-50/40";
          if (isSelected) {
            toneClass =
              "border-indigo-600 bg-indigo-50 text-indigo-950 ring-2 ring-indigo-500/40 z-10";
          } else if (isCurrentMatch) {
            toneClass =
              "border-amber-500 bg-amber-50 text-amber-950 ring-2 ring-amber-400/60 z-10";
          } else if (isOtherMatch) {
            toneClass =
              "border-emerald-500 bg-emerald-50/80 text-emerald-950 ring-1 ring-emerald-400/70";
          } else if (isActiveModKey) {
            toneClass =
              "border-indigo-400 bg-indigo-100/80 text-indigo-900 font-semibold";
          } else if (binding) {
            toneClass =
              "border-sky-300 bg-sky-50/90 text-slate-900 hover:border-sky-500";
          }

          return (
            <div
              key={keyDef.code}
              className="absolute p-[2px]"
              style={{
                left: `${(keyDef.x / layout.width) * 100}%`,
                top: `${(keyDef.y / layout.height) * 100}%`,
                width: `${(keyDef.w / layout.width) * 100}%`,
                height: `${(keyDef.h / layout.height) * 100}%`,
              }}
            >
              <button
                type="button"
                disabled={disabled}
                data-key-code={keyDef.code}
                data-has-binding={binding ? "true" : "false"}
                data-search-match={
                  isCurrentMatch
                    ? "current"
                    : isOtherMatch
                      ? "other"
                      : "none"
                }
                aria-pressed={isSelected}
                title={
                  binding
                    ? `${keyDef.label} (${keyDef.code})：${binding.action}`
                    : `${keyDef.label} (${keyDef.code})`
                }
                onClick={() => onSelectKey(keyDef.code)}
                className={`flex h-full w-full flex-col justify-between overflow-hidden rounded-lg border px-1.5 py-1 text-left shadow-xs transition-all ${toneClass}`}
              >
                <div className="flex w-full items-start justify-between gap-1">
                  <span className="truncate text-[11px] font-semibold leading-none">
                    {keyDef.label}
                  </span>
                  {isOtherMatch && otherMatchLayers ? (
                    <span
                      className="max-w-[70%] truncate rounded bg-emerald-600 px-1 py-[1px] text-[9px] font-medium leading-none text-white"
                      title={`其他层匹配：${otherMatchLayers.join(" / ")}`}
                    >
                      {otherMatchLayers[0]}
                    </span>
                  ) : null}
                </div>

                {binding ? (
                  <span className="line-clamp-2 w-full break-all text-[10px] font-medium leading-tight text-sky-900">
                    {binding.action || "（未命名操作）"}
                  </span>
                ) : (
                  <span className="text-[9px] leading-none text-slate-400">
                    {keyDef.subLabel ?? ""}
                  </span>
                )}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
