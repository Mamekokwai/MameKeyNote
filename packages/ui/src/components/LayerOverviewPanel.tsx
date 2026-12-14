import {
  findKeyDef,
  formatLayerLabel,
  formatShortcut,
  type Binding,
  type KeyboardLayout,
  type Modifier,
} from "@mamekeynote/core";
import { getCategoryColorVars } from "../utils/categoryColor.js";

export interface LayerOverviewPanelProps {
  layout: KeyboardLayout;
  activeMods: readonly Modifier[];
  layerBindings: readonly Binding[];
  selectedCode: string | null;
  onSelectKey: (code: string) => void;
}

export function LayerOverviewPanel({
  layout,
  activeMods,
  layerBindings,
  selectedCode,
  onSelectKey,
}: LayerOverviewPanelProps) {
  const layerLabel = formatLayerLabel(activeMods);

  return (
    <section
      className="qp-overview-panel"
      aria-label="本层快捷键总览"
    >
      <div className="mb-2 flex shrink-0 items-center justify-between gap-2">
        <h2 className="qp-group-title m-0 text-sm">
          本层快捷键（{layerLabel}）
        </h2>
        <span className="qp-caption qp-mono">共 {layerBindings.length} 条</span>
      </div>

      <div className="qp-overview-scroll">
        {layerBindings.length === 0 ? (
          <div className="qp-caption flex h-full min-h-[56px] items-center justify-center">
            当前层暂无快捷键，点击上方键盘任意按键即可录入
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-x-5 sm:grid-cols-2 xl:grid-cols-3">
            {layerBindings.map((binding) => {
              const keyDef = findKeyDef(layout, binding.code);
              const keyLabel = keyDef?.label ?? binding.code;
              const shortcutText = formatShortcut(binding.mods, keyLabel);
              const catColors = getCategoryColorVars(binding.category);
              const isSelected = selectedCode === binding.code;
              const actionText = binding.action || "（未命名操作）";

              return (
                <button
                  key={binding.code}
                  type="button"
                  onClick={() => onSelectKey(binding.code)}
                  title={`${actionText} — ${shortcutText}${
                    binding.category ? ` [${binding.category}]` : ""
                  }`}
                  className={`qp-overview-row min-w-0 ${
                    isSelected ? "qp-overview-row-selected" : ""
                  }`}
                >
                  <span className="flex min-w-0 flex-1 items-center gap-2">
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: catColors.fgVar }}
                      aria-hidden="true"
                    />
                    <span className="min-w-0 truncate text-xs font-medium">
                      {actionText}
                    </span>
                  </span>
                  <span className="qp-caption qp-mono shrink-0">
                    {shortcutText}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
