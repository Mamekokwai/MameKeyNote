import type { CSSProperties } from "react";
import {
  formatKeycapActionLines,
  getLayerKey,
  isKeyHeldAsModifier,
  type Binding,
  type KeyboardLayout,
  type Modifier,
  type SearchMatch,
} from "@mamekeynote/core";
import { getCategoryColorVars } from "../utils/categoryColor.js";

export interface KeyboardViewProps {
  layout: KeyboardLayout;
  activeMods: readonly Modifier[];
  layerBindings: readonly Binding[];
  selectedCode: string | null;
  searchMatches: readonly SearchMatch[];
  onSelectKey: (code: string) => void;
  disabled?: boolean;
  fourCharMode?: boolean;
  categoryColors?: Readonly<Record<string, string>>;
  themeVariant?: "light" | "dark";
}

export function KeyboardView({
  layout,
  activeMods,
  layerBindings,
  selectedCode,
  searchMatches,
  onSelectKey,
  disabled = false,
  fourCharMode = false,
  categoryColors,
  themeVariant = "light",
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
        className="qp-keyboard-canvas"
        style={{
          aspectRatio: `${layout.width} / ${layout.height}`,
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
          const isActiveModKey = isKeyHeldAsModifier(keyDef, activeModSet);

          const stateClasses: string[] = ["qp-keycap"];
          if (isSelected) {
            stateClasses.push("qp-keycap-selected");
          } else if (isCurrentMatch) {
            stateClasses.push("qp-keycap-match-current");
          } else if (isOtherMatch) {
            stateClasses.push("qp-keycap-match-other");
          } else if (isActiveModKey && !binding) {
            stateClasses.push("qp-keycap-mod-active");
          }

          let keyStyle: CSSProperties | undefined;
          if (binding) {
            const catColors = getCategoryColorVars(
              binding.category,
              categoryColors,
              themeVariant,
            );
            keyStyle = {
              backgroundColor: catColors.bgVar,
              color: catColors.fgVar,
            };
          }

          const fullTitle = binding
            ? `${keyDef.label} (${keyDef.code})：${binding.action || "（未命名操作）"}${
                binding.category ? ` [${binding.category}]` : ""
              }${binding.note ? `\n${binding.note}` : ""}`
            : `${keyDef.label} (${keyDef.code})`;

          const isDecal = keyDef.d === true;
          const hasRot = typeof keyDef.r === "number" && keyDef.r !== 0;
          const originX =
            hasRot && keyDef.rx !== undefined
              ? `${((keyDef.rx - keyDef.x) / keyDef.w) * 100}%`
              : "0%";
          const originY =
            hasRot && keyDef.ry !== undefined
              ? `${((keyDef.ry - keyDef.y) / keyDef.h) * 100}%`
              : "0%";

          return (
            <div
              key={`${keyDef.code}-${keyDef.x}-${keyDef.y}`}
              className="absolute p-[2px]"
              style={{
                left: `${(keyDef.x / layout.width) * 100}%`,
                top: `${(keyDef.y / layout.height) * 100}%`,
                width: `${(keyDef.w / layout.width) * 100}%`,
                height: `${(keyDef.h / layout.height) * 100}%`,
                transform: hasRot ? `rotate(${keyDef.r}deg)` : undefined,
                transformOrigin: hasRot ? `${originX} ${originY}` : undefined,
              }}
            >
              {isDecal ? (
                <div
                  aria-hidden="true"
                  className="flex h-full w-full items-center justify-center rounded border border-dashed text-[10px] opacity-60"
                  style={{ borderColor: "var(--qp-border-default)" }}
                >
                  <span className="truncate">{keyDef.label}</span>
                </div>
              ) : (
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
                title={fullTitle}
                onClick={() => onSelectKey(keyDef.code)}
                className={stateClasses.join(" ")}
                style={keyStyle}
              >
                <div className="flex w-full items-start justify-between gap-0.5">
                  <span className="truncate text-[10px] font-medium leading-none opacity-85">
                    {keyDef.label}
                  </span>
                  {isOtherMatch && otherMatchLayers ? (
                    <span
                      className="max-w-[65%] truncate rounded px-1 py-[1px] text-[8px] font-medium leading-none"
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

                {binding ? (() => {
                  const actionLayout = formatKeycapActionLines(
                    binding.action || "（未命名）",
                    fourCharMode,
                  );
                  if (actionLayout.twoLine && actionLayout.lines.length >= 2) {
                    return (
                      <span className="flex w-full flex-col items-center justify-end text-center text-[10px] font-semibold leading-[1.15]">
                        <span className="max-w-full truncate">
                          {actionLayout.lines[0]}
                        </span>
                        <span className="max-w-full truncate">
                          {actionLayout.lines[1]}
                        </span>
                      </span>
                    );
                  }
                  return (
                    <span className="w-full truncate text-[11px] font-semibold leading-tight">
                      {actionLayout.lines[0] ?? "（未命名）"}
                    </span>
                  );
                })() : (
                  <span
                    className="truncate text-[9px] leading-none"
                    style={{ color: "var(--qp-text-tertiary)" }}
                  >
                    {keyDef.subLabel ?? ""}
                  </span>
                )}
              </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
