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
    <div className="qp-keyboard-stage">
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

          const stateClasses: string[] = ["qp-keycap"];
          if (isSelected) {
            stateClasses.push("qp-keycap-selected");
          } else if (isCurrentMatch) {
            stateClasses.push("qp-keycap-match-current");
          } else if (isOtherMatch) {
            stateClasses.push("qp-keycap-match-other");
          } else if (isActiveModKey) {
            stateClasses.push("qp-keycap-mod-active");
          } else if (binding) {
            stateClasses.push("qp-keycap-bound");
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
                className={stateClasses.join(" ")}
              >
                <div className="flex w-full items-start justify-between gap-1">
                  <span className="truncate text-[11px] font-semibold leading-none">
                    {keyDef.label}
                  </span>
                  {isOtherMatch && otherMatchLayers ? (
                    <span
                      className="max-w-[70%] truncate rounded px-1 py-[1px] text-[9px] font-medium leading-none"
                      style={{
                        backgroundColor: "var(--qp-status-ready)",
                        color: "var(--qp-text-on-accent)",
                      }}
                      title={`其他层匹配：${otherMatchLayers.join(" / ")}`}
                    >
                      {otherMatchLayers[0]}
                    </span>
                  ) : null}
                </div>

                {binding ? (
                  <span
                    className="line-clamp-2 w-full break-all text-[10px] font-medium leading-tight"
                    style={{ color: "var(--qp-accent-default)" }}
                  >
                    {binding.action || "（未命名操作）"}
                  </span>
                ) : (
                  <span
                    className="text-[9px] leading-none"
                    style={{ color: "var(--qp-text-tertiary)" }}
                  >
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
