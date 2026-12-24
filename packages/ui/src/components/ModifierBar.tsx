import { useEffect, useMemo, useRef, useState } from "react";
import { Plus, X } from "lucide-react";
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
import { getCategoryColorVars } from "../utils/categoryColor.js";
import type { AppShortcutActionId } from "../utils/shortcutStore.js";

export interface ModifierBarProps {
  activeMods: readonly Modifier[];
  allBindings: readonly Binding[];
  customModifiers?: readonly string[];
  categoryColors?: Readonly<Record<string, string>>;
  categorySlots?: Readonly<Record<string, number>>;
  themeVariant?: "light" | "dark";
  layout?: KeyboardLayout;
  onToggleMod?: (mod: Modifier) => void;
  onSelectLayer: (mods: Modifier[]) => void;
  onClearMods: () => void;
  onAddCustomModifier?: (code: string) => void;
  onRemoveCustomModifier?: (code: string) => void;
  onDeleteLayer?: (mods: Modifier[]) => void;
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
  categorySlots,
  themeVariant = "light",
  layout,
  onSelectLayer,
  onClearMods,
  onAddCustomModifier,
  onRemoveCustomModifier,
  onDeleteLayer,
  disabled = false,
}: ModifierBarProps) {
  const locale = useLocale();
  const t = (zh: string, en: string) => pickText(locale, zh, en);
  const countTitle = (count: number) =>
    t(`${count} 条绑定`, `${count} ${count === 1 ? "binding" : "bindings"}`);
  const activeLayerKey = getLayerKey(activeMods);

  const [addModOpen, setAddModOpen] = useState(false);
  const [comboDraft, setComboDraft] = useState<Modifier[]>([]);
  const [confirmDeleteComboKey, setConfirmDeleteComboKey] = useState<string | null>(null);
  const [recordingMod, setRecordingMod] = useState(false);
  const [legendOpen, setLegendOpen] = useState(true);
  const addModRef = useRef<HTMLDivElement | null>(null);
  const comboDeleteRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!addModOpen && !confirmDeleteComboKey) return;
    const onMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (addModOpen && addModRef.current && !addModRef.current.contains(target)) {
        setAddModOpen(false);
        setRecordingMod(false);
      }
      if (
        confirmDeleteComboKey &&
        comboDeleteRef.current &&
        !comboDeleteRef.current.contains(target)
      ) {
        setConfirmDeleteComboKey(null);
      }
    };
    window.addEventListener("mousedown", onMouseDown);
    return () => window.removeEventListener("mousedown", onMouseDown);
  }, [addModOpen, confirmDeleteComboKey]);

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
  const activeCustomCombo =
    activeMods.length > 1 && !comboLayers.some((c) => c.key === activeLayerKey)
      ? {
          key: activeLayerKey,
          mods: [...activeMods],
          label: activeMods.map((m) => formatModifierLabel(m, layout)).join("+"),
          count: layerCounts.get(activeLayerKey) ?? 0,
        }
      : null;
  const displayedCombos = activeCustomCombo
    ? [...comboLayers, activeCustomCombo]
    : comboLayers;

  const toggleComboDraftMod = (mod: Modifier) => {
    setComboDraft((prev) =>
      prev.includes(mod)
        ? prev.filter((item) => item !== mod)
        : normalizeModifiers([...prev, mod]),
    );
  };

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
            <span
              className="qp-mono opacity-80"
              title={countTitle(baseCount)}
            >
              {baseCount}
            </span>
          </QuietButton>
        </QuietTooltip>

        {MODIFIER_ORDER.map((mod) => {
          const isActive = activeMods.length === 1 && activeMods[0] === mod;
          const count = layerCounts.get(mod) ?? 0;
          return (
            <QuietTooltip
              key={mod}
              label={t(`切换到 ${mod} 层`, `Switch to ${mod} layer`)}
              actionId={MOD_ACTION_IDS[mod]}
            >
              <QuietButton
                size="sm"
                variant={isActive ? "primary" : "secondary"}
                disabled={disabled}
                onClick={() => onSelectLayer(isActive ? [] : [mod])}
                aria-pressed={isActive}
              >
                <span>{mod}</span>
                <span
                  className="qp-mono opacity-80"
                  title={countTitle(count)}
                >
                  {count}
                </span>
              </QuietButton>
            </QuietTooltip>
          );
        })}

        {customModifiers.map((modCode) => {
          const isActive = activeMods.length === 1 && activeMods[0] === modCode;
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
                onClick={() => onSelectLayer(isActive ? [] : [modCode])}
                aria-pressed={isActive}
                className={canRemove ? "rounded-r-none border-r-0" : undefined}
              >
                <span>{label}</span>
                <span
                  className="qp-mono opacity-80"
                  title={countTitle(count)}
                >
                  {count}
                </span>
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

        {displayedCombos.map((combo) => {
          const isCurrent = activeLayerKey === combo.key;
          const canDeleteCombo = combo.count === 0 || Boolean(onDeleteLayer);
          const isConfirming = confirmDeleteComboKey === combo.key;
          return (
            <div
              key={combo.key}
              ref={isConfirming ? comboDeleteRef : undefined}
              className="relative inline-flex items-center"
            >
              <QuietButton
                size="sm"
                variant={isCurrent ? "primary" : "secondary"}
                disabled={disabled}
                onClick={() => onSelectLayer(combo.mods)}
                aria-pressed={isCurrent}
                className={canDeleteCombo ? "rounded-r-none border-r-0" : undefined}
              >
                <span>{combo.label}</span>
                <span
                  className="qp-mono opacity-80"
                  title={countTitle(combo.count)}
                >
                  {combo.count}
                </span>
              </QuietButton>
              {canDeleteCombo ? (
                <button
                  type="button"
                  disabled={disabled}
                  aria-label={t(`删除组合层 ${combo.label}`, `Delete combo layer ${combo.label}`)}
                  title={
                    combo.count === 0
                      ? t("关闭空组合层", "Close empty combo layer")
                      : t(
                          `清空 ${combo.label} 层的 ${combo.count} 条绑定`,
                          `Delete ${combo.count} bindings in ${combo.label}`,
                        )
                  }
                  onClick={() => {
                    if (combo.count === 0) {
                      setConfirmDeleteComboKey(null);
                      onClearMods();
                    } else {
                      setConfirmDeleteComboKey((prev) =>
                        prev === combo.key ? null : combo.key,
                      );
                    }
                  }}
                  className={`qp-btn qp-btn-sm rounded-l-none px-1 ${
                    isCurrent ? "qp-btn-primary" : "qp-btn-secondary"
                  }`}
                >
                  <X size={11} aria-hidden="true" />
                </button>
              ) : null}
              {isConfirming ? (
                <div
                  role="dialog"
                  aria-label={t("确认删除组合层", "Confirm delete combo layer")}
                  className="qp-select-menu top-full left-0 z-30 mt-1 flex w-56 flex-col gap-2 p-2.5"
                >
                  <div className="text-xs leading-snug">
                    {t(
                      `确定清空「${combo.label}」层的 ${combo.count} 条快捷键？`,
                      `Delete all ${combo.count} shortcuts in "${combo.label}"?`,
                    )}
                  </div>
                  <div className="flex items-center justify-end gap-1.5">
                    <QuietButton
                      size="sm"
                      variant="ghost"
                      onClick={() => setConfirmDeleteComboKey(null)}
                    >
                      {t("取消", "Cancel")}
                    </QuietButton>
                    <QuietButton
                      size="sm"
                      variant="danger"
                      onClick={() => {
                        setConfirmDeleteComboKey(null);
                        onDeleteLayer?.(combo.mods);
                      }}
                    >
                      {t("删除", "Delete")}
                    </QuietButton>
                  </div>
                </div>
              ) : null}
            </div>
          );
        })}

        <div ref={addModRef} className="relative inline-flex">
          <QuietButton
            size="sm"
            variant="ghost"
            disabled={disabled}
            icon={<Plus size={12} />}
            onClick={() => {
              setAddModOpen((prev) => {
                const next = !prev;
                if (next) {
                  setComboDraft([...activeMods]);
                }
                return next;
              });
              setRecordingMod(false);
            }}
            aria-expanded={addModOpen}
            aria-haspopup="dialog"
          >
            {onAddCustomModifier
              ? t("组合 / 修饰键", "Combo / Mod")
              : t("组合层", "Combo")}
          </QuietButton>
          {addModOpen ? (
            <div
              role="dialog"
              aria-label={t("组合层与自定义修饰键", "Combo layer and custom modifiers")}
              className="qp-select-menu top-full left-0 z-30 mt-1 flex w-64 flex-col gap-2.5 p-2.5"
            >
              <div className="flex flex-col gap-1.5">
                <div className="qp-caption text-[11px] font-medium">
                  {t("组合修饰层（多选后切换）", "Combo modifier layer")}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {[...MODIFIER_ORDER, ...customModifiers].map((mod) => {
                    const checked = comboDraft.includes(mod);
                    return (
                      <QuietButton
                        key={mod}
                        size="sm"
                        variant={checked ? "primary" : "secondary"}
                        onClick={() => toggleComboDraftMod(mod)}
                        aria-pressed={checked}
                      >
                        {formatModifierLabel(mod, layout)}
                      </QuietButton>
                    );
                  })}
                </div>
                <QuietButton
                  size="sm"
                  variant="primary"
                  disabled={comboDraft.length < 2}
                  className="w-full"
                  onClick={() => {
                    onSelectLayer(normalizeModifiers(comboDraft));
                    setAddModOpen(false);
                    setRecordingMod(false);
                  }}
                >
                  {comboDraft.length >= 2
                    ? t(
                        `切换到 ${comboDraft.map((m) => formatModifierLabel(m, layout)).join("+")}`,
                        `Switch to ${comboDraft.map((m) => formatModifierLabel(m, layout)).join("+")}`,
                      )
                    : t("请至少选择 2 个修饰键", "Select at least 2 modifiers")}
                </QuietButton>
              </div>

              {onAddCustomModifier ? (
                <div
                  className="flex flex-col gap-1.5 border-t pt-2"
                  style={{ borderColor: "var(--qp-border-subtle)" }}
                >
                  <div className="qp-caption text-[11px]">
                    {t(
                      "添加长按自定义修饰键（如 Space），或按实体键录入：",
                      "Add a custom hold-modifier key (e.g. Space), or record any key:",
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
      </div>

      <span className="sr-only" data-testid="active-layer-label">
        {formatLayerLabel(activeMods, locale, layout)}
      </span>

      {/* 分类图例：小圆点 + 名称，可折叠；配色在右侧编辑栏调整，弹层不再遮挡键盘 */}
      {categories.length > 0 ? (
        <div className="ml-auto flex items-center gap-1.5">
          <QuietButton
            size="sm"
            variant="ghost"
            aria-expanded={legendOpen}
            onClick={() => setLegendOpen((prev) => !prev)}
          >
            {t("分类", "Categories")}
          </QuietButton>
          {legendOpen ? (
            <div
              className="flex flex-wrap items-center gap-2 select-none"
              aria-label={t("分类图例", "Category legend")}
            >
              {categories.map((cat) => {
                const colors = getCategoryColorVars(
                  cat,
                  categoryColors,
                  themeVariant,
                  categorySlots?.[cat],
                );
                return (
                  <span
                    key={cat}
                    className="inline-flex items-center gap-1 text-xs font-medium"
                    style={{ color: "var(--qp-text-secondary)" }}
                    title={cat}
                  >
                    <span
                      className="inline-block h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: colors.fgVar }}
                      aria-hidden="true"
                    />
                    <span className="max-w-[8ch] truncate">{cat}</span>
                  </span>
                );
              })}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
