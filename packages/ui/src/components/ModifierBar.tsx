import { useEffect, useMemo, useRef, useState } from "react";
import { Plus, RotateCcw, X } from "lucide-react";
import {
  CUSTOM_MODIFIER_PRESETS,
  formatLayerLabel,
  formatModifierLabel,
  getLayerKey,
  isStandardModifier,
  isValidCustomModifierCode,
  MODIFIER_ORDER,
  normalizeModifiers,
  type Binding,
  type KeyboardLayout,
  type Modifier,
  type StandardModifier,
} from "@mamekeynote/core";
import { QuietButton, QuietTooltip } from "../shared/index.js";
import { pickText, useLocale } from "../i18n/index.js";
import {
  CATEGORY_COLOR_SWATCHES,
  getCategoryColorVars,
} from "../utils/categoryColor.js";
import type { AppShortcutActionId } from "../utils/shortcutStore.js";

export interface ModifierBarProps {
  activeMods: readonly Modifier[];
  allBindings: readonly Binding[];
  customModifiers?: readonly string[];
  categoryColors?: Readonly<Record<string, string>>;
  themeVariant?: "light" | "dark";
  layout?: KeyboardLayout;
  onToggleMod: (mod: Modifier) => void;
  onSelectLayer: (mods: Modifier[]) => void;
  onClearMods: () => void;
  onAddCustomModifier?: (code: string) => void;
  onRemoveCustomModifier?: (code: string) => void;
  onChangeCategoryColor?: (category: string, hexColor: string | null) => void;
  disabled?: boolean;
}

const MOD_ACTION_IDS: Record<StandardModifier, AppShortcutActionId> = {
  Ctrl: "app.toggleCtrl",
  Shift: "app.toggleShift",
  Alt: "app.toggleAlt",
  Meta: "app.toggleMeta",
};

const STANDARD_KEY_CODES = new Set([
  "ControlLeft",
  "ControlRight",
  "ShiftLeft",
  "ShiftRight",
  "AltLeft",
  "AltRight",
  "MetaLeft",
  "MetaRight",
]);

export function ModifierBar({
  activeMods,
  allBindings,
  customModifiers = [],
  categoryColors,
  themeVariant = "light",
  layout,
  onToggleMod,
  onSelectLayer,
  onClearMods,
  onAddCustomModifier,
  onRemoveCustomModifier,
  onChangeCategoryColor,
  disabled = false,
}: ModifierBarProps) {
  const locale = useLocale();
  const t = (zh: string, en: string) => pickText(locale, zh, en);
  const activeSet = new Set(activeMods);
  const activeLayerKey = getLayerKey(activeMods);

  const [addModOpen, setAddModOpen] = useState(false);
  const [recordingMod, setRecordingMod] = useState(false);
  const [editingColorCat, setEditingColorCat] = useState<string | null>(null);
  const addModRef = useRef<HTMLDivElement | null>(null);
  const colorPopoverRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!addModOpen && !editingColorCat) return;
    const onMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (addModOpen && addModRef.current && !addModRef.current.contains(target)) {
        setAddModOpen(false);
        setRecordingMod(false);
      }
      if (
        editingColorCat &&
        colorPopoverRef.current &&
        !colorPopoverRef.current.contains(target)
      ) {
        setEditingColorCat(null);
      }
    };
    window.addEventListener("mousedown", onMouseDown);
    return () => window.removeEventListener("mousedown", onMouseDown);
  }, [addModOpen, editingColorCat]);

  useEffect(() => {
    if (!recordingMod || !onAddCustomModifier) return;
    const onKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.code === "Escape") {
        setRecordingMod(false);
        return;
      }
      if (STANDARD_KEY_CODES.has(e.code)) return;
      if (isValidCustomModifierCode(e.code)) {
        onAddCustomModifier(e.code);
        setRecordingMod(false);
        setAddModOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [recordingMod, onAddCustomModifier]);

  const { layerCounts, comboLayers, categories, usedCustomModSet } = useMemo(() => {
    const counts = new Map<string, number>();
    const comboMap = new Map<string, Modifier[]>();
    const catSet = new Set<string>();
    const usedCustom = new Set<string>();

    for (const binding of allBindings) {
      const normalized = normalizeModifiers(binding.mods);
      const key = getLayerKey(normalized);
      counts.set(key, (counts.get(key) ?? 0) + 1);
      if (normalized.length > 1 && !comboMap.has(key)) {
        comboMap.set(key, normalized);
      }
      for (const m of normalized) {
        if (!isStandardModifier(m)) {
          usedCustom.add(m);
        }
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
        label: mods.map((m) => formatModifierLabel(m, layout)).join("+"),
        count: counts.get(key) ?? 0,
      })),
      categories: Array.from(catSet),
      usedCustomModSet: usedCustom,
    };
  }, [allBindings, layout]);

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

        {customModifiers.map((modCode) => {
          const isActive = activeSet.has(modCode);
          const count = layerCounts.get(modCode) ?? 0;
          const label = formatModifierLabel(modCode, layout);
          const canRemove =
            Boolean(onRemoveCustomModifier) && !usedCustomModSet.has(modCode);
          return (
            <div key={modCode} className="inline-flex items-center">
              <QuietButton
                size="sm"
                variant={isActive ? "primary" : "secondary"}
                disabled={disabled}
                onClick={() => onToggleMod(modCode)}
                aria-pressed={isActive}
                className={canRemove ? "rounded-r-none border-r-0" : undefined}
              >
                <span>{label}</span>
                <span className="qp-mono opacity-80">{count}</span>
              </QuietButton>
              {canRemove ? (
                <button
                  type="button"
                  disabled={disabled}
                  aria-label={t(`移除自定义修饰键 ${label}`, `Remove custom modifier ${label}`)}
                  title={t("移除未使用的自定义修饰键", "Remove unused custom modifier")}
                  onClick={() => onRemoveCustomModifier?.(modCode)}
                  className="qp-btn qp-btn-secondary qp-btn-sm rounded-l-none px-1"
                >
                  <X size={11} aria-hidden="true" />
                </button>
              ) : null}
            </div>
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

        {onAddCustomModifier ? (
          <div ref={addModRef} className="relative inline-flex">
            <QuietButton
              size="sm"
              variant="ghost"
              disabled={disabled}
              icon={<Plus size={12} />}
              onClick={() => {
                setAddModOpen((prev) => !prev);
                setRecordingMod(false);
              }}
              aria-expanded={addModOpen}
              aria-haspopup="dialog"
            >
              {t("修饰键", "Mod")}
            </QuietButton>
            {addModOpen ? (
              <div
                role="dialog"
                aria-label={t("添加自定义修饰键", "Add custom modifier key")}
                className="qp-select-menu top-full left-0 z-30 mt-1 flex w-60 flex-col gap-2 p-2.5"
              >
                <div className="qp-caption text-[11px]">
                  {t(
                    "选择常用键作为长按修饰层（如 Space），或按下任意实体键录入：",
                    "Pick a preset hold-modifier key (e.g. Space), or press any physical key:",
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {CUSTOM_MODIFIER_PRESETS.map((code) => {
                    const alreadyAdded = customModifiers.includes(code);
                    return (
                      <QuietButton
                        key={code}
                        size="sm"
                        variant={alreadyAdded ? "primary" : "secondary"}
                        disabled={alreadyAdded}
                        onClick={() => {
                          onAddCustomModifier(code);
                          setAddModOpen(false);
                        }}
                      >
                        {formatModifierLabel(code, layout)}
                      </QuietButton>
                    );
                  })}
                </div>
                <QuietButton
                  size="sm"
                  variant={recordingMod ? "primary" : "secondary"}
                  onClick={() => setRecordingMod((prev) => !prev)}
                  className="w-full"
                >
                  {recordingMod
                    ? t("请按下任意按键（Esc 取消）...", "Press any key (Esc to cancel)...")
                    : t("按实体键录入其他修饰键", "Record any physical key")}
                </QuietButton>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      <span className="sr-only" data-testid="active-layer-label">
        {formatLayerLabel(activeMods, locale, layout)}
      </span>

      {/* Category Color Legend (click any chip to customize its color) */}
      {categories.length > 0 ? (
        <div
          className="ml-auto flex flex-wrap items-center gap-2.5"
          aria-label={t("分类图例", "Category legend")}
        >
          {categories.map((cat) => {
            const colors = getCategoryColorVars(cat, categoryColors, themeVariant);
            const activeHex = categoryColors?.[cat];
            const isEditing = editingColorCat === cat;
            return (
              <div
                key={cat}
                ref={isEditing ? colorPopoverRef : undefined}
                className="relative inline-flex items-center"
              >
                <button
                  type="button"
                  disabled={disabled || !onChangeCategoryColor}
                  onClick={() =>
                    setEditingColorCat((prev) => (prev === cat ? null : cat))
                  }
                  title={
                    onChangeCategoryColor
                      ? t(`点击自定义「${cat}」颜色`, `Click to customize "${cat}" color`)
                      : cat
                  }
                  className="inline-flex cursor-pointer items-center gap-1 rounded px-1 py-0.5 text-xs font-medium"
                  style={{
                    color: colors.fgVar,
                    backgroundColor: "transparent",
                    border: "none",
                  }}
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
                </button>

                {isEditing && onChangeCategoryColor ? (
                  <div
                    role="dialog"
                    aria-label={t(`设置「${cat}」颜色`, `Set color for ${cat}`)}
                    className="qp-select-menu top-full right-0 left-auto z-30 mt-1 flex w-56 flex-col gap-2 p-2.5"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs font-medium">
                      <span className="truncate">{cat}</span>
                      {activeHex ? (
                        <button
                          type="button"
                          onClick={() => {
                            onChangeCategoryColor(cat, null);
                            setEditingColorCat(null);
                          }}
                          className="qp-btn qp-btn-ghost h-5 px-1.5 text-[11px]"
                        >
                          <RotateCcw size={11} aria-hidden="true" />
                          <span>{t("自动", "Auto")}</span>
                        </button>
                      ) : null}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {CATEGORY_COLOR_SWATCHES.map((swatch) => (
                        <button
                          key={swatch}
                          type="button"
                          aria-label={`${cat} ${swatch}`}
                          onClick={() => {
                            onChangeCategoryColor(cat, swatch);
                            setEditingColorCat(null);
                          }}
                          className="h-5 w-5 cursor-pointer rounded-full border p-0"
                          style={{
                            backgroundColor: swatch,
                            borderColor:
                              activeHex === swatch
                                ? "var(--qp-text-primary)"
                                : "transparent",
                          }}
                        />
                      ))}
                      <input
                        type="color"
                        aria-label={t(`自定义「${cat}」色值`, `Custom hex for ${cat}`)}
                        value={activeHex ?? "#2f5fa7"}
                        onChange={(e) => onChangeCategoryColor(cat, e.target.value)}
                        className="h-5 w-6 cursor-pointer rounded border-0 bg-transparent p-0"
                      />
                    </div>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
