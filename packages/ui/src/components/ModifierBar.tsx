import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type TouchEvent as ReactTouchEvent,
} from "react";
import { ArrowRight, Plus, Trash2, X } from "lucide-react";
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
import {
  QuietButton,
  QuietContextMenu,
  QuietTooltip,
  type QuietContextMenuItem,
} from "../shared/index.js";
import { pickText, useLocale } from "../i18n/index.js";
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
  /** 搜索或分类筛选模式：为 true 时，各层显示命中数并将无结果层暗淡 */
  searchActive?: boolean;
  /** 命中层是否显示搜索强调边框（搜索态 true；纯分类筛选态 false 以与搜索区分） */
  emphasizeMatchedLayers?: boolean;
  /** 搜索或分类筛选模式下各修饰层（getLayerKey）的命中条数 */
  matchedLayerKeys?: ReadonlyMap<string, number>;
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

interface PendingDeleteLayer {
  readonly mods: Modifier[];
  readonly label: string;
  readonly count: number;
}

interface LayerContextMenuState {
  readonly x: number;
  readonly y: number;
  readonly items: readonly QuietContextMenuItem[];
  readonly ariaLabel: string;
}

export function ModifierBar({
  activeMods,
  allBindings,
  customModifiers = [],
  layout,
  onSelectLayer,
  onClearMods,
  onAddCustomModifier,
  onRemoveCustomModifier,
  onDeleteLayer,
  searchActive = false,
  emphasizeMatchedLayers = true,
  matchedLayerKeys,
  disabled = false,
}: ModifierBarProps) {
  const locale = useLocale();
  const t = (zh: string, en: string) => pickText(locale, zh, en);
  const getSearchLayerClass = (layerKey: string): string | undefined => {
    if (!searchActive) return undefined;
    const hitCount = matchedLayerKeys?.get(layerKey) ?? 0;
    if (hitCount > 0) {
      return emphasizeMatchedLayers ? "qp-search-hit" : undefined;
    }
    return "qp-search-dimmed";
  };
  const getDisplayCount = (layerKey: string, totalCount: number): number =>
    searchActive ? (matchedLayerKeys?.get(layerKey) ?? 0) : totalCount;
  const getSearchLayerMatchAttr = (layerKey: string): string | undefined => {
    if (!searchActive) return undefined;
    return (matchedLayerKeys?.get(layerKey) ?? 0) > 0 ? "hit" : "dim";
  };
  const countTitle = (count: number) =>
    t(`${count} 条绑定（右键管理）`, `${count} ${count === 1 ? "binding" : "bindings"} (right-click for actions)`);
  const activeLayerKey = getLayerKey(activeMods);

  const [addModOpen, setAddModOpen] = useState(false);
  const [comboDraft, setComboDraft] = useState<Modifier[]>([]);
  const [pendingDeleteLayer, setPendingDeleteLayer] = useState<PendingDeleteLayer | null>(null);
  const [contextMenu, setContextMenu] = useState<LayerContextMenuState | null>(null);
  const [recordingMod, setRecordingMod] = useState(false);
  const addModRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!addModOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (addModRef.current && !addModRef.current.contains(target)) {
        setAddModOpen(false);
        setRecordingMod(false);
      }
    };
    window.addEventListener("mousedown", onMouseDown);
    return () => window.removeEventListener("mousedown", onMouseDown);
  }, [addModOpen]);

  useEffect(() => {
    if (!pendingDeleteLayer) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setPendingDeleteLayer(null);
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [pendingDeleteLayer]);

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

  const { layerCounts, comboLayers, usedCustomModSet } = useMemo(() => {
    const counts = new Map<string, number>();
    const comboMap = new Map<string, Modifier[]>();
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
    }

    return {
      layerCounts: counts,
      comboLayers: Array.from(comboMap.entries()).map(([key, mods]) => ({
        key,
        mods,
        label: mods.map((m) => formatModifierLabel(m, layout)).join("+"),
        count: counts.get(key) ?? 0,
      })),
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

  const openLayerContextMenuAt = (
    clientX: number,
    clientY: number,
    options: {
      mods: Modifier[];
      label: string;
      count: number;
      isCurrent: boolean;
      customModCode?: string;
      isEmptyCombo?: boolean;
    },
  ) => {
    if (disabled) return;

    const items: QuietContextMenuItem[] = [];
    if (!options.isCurrent) {
      items.push({
        id: "switch",
        label: t("切换", "Switch"),
        title: t(`切换到「${options.label}」层`, `Switch to "${options.label}"`),
        ariaLabel: t(`切换到「${options.label}」层`, `Switch to "${options.label}"`),
        icon: <ArrowRight size={13} />,
        onSelect: () => {
          if (options.mods.length === 0) {
            onClearMods();
          } else {
            onSelectLayer(options.mods);
          }
        },
      });
    }

    if (options.isEmptyCombo) {
      items.push({
        id: "close-empty",
        label: t("关闭", "Close"),
        title: t("关闭空组合层", "Close empty combo layer"),
        ariaLabel: t("关闭空组合层", "Close empty combo layer"),
        icon: <X size={13} />,
        separatorBefore: items.length > 0,
        onSelect: () => onClearMods(),
      });
    }

    if (
      options.customModCode &&
      onRemoveCustomModifier &&
      !usedCustomModSet.has(options.customModCode)
    ) {
      const code = options.customModCode;
      items.push({
        id: "remove-custom-mod",
        label: t("移除", "Remove"),
        title: t(`移除自定义修饰键「${options.label}」`, `Remove custom modifier "${options.label}"`),
        ariaLabel: t(`移除自定义修饰键「${options.label}」`, `Remove custom modifier "${options.label}"`),
        icon: <Trash2 size={13} />,
        danger: true,
        separatorBefore: items.length > 0,
        onSelect: () => onRemoveCustomModifier(code),
      });
    }

    if (options.count > 0 && onDeleteLayer) {
      items.push({
        id: "delete-layer",
        label: t("删除", "Delete"),
        title: t(
          `清空该层快捷键（将删除 ${options.count} 条）`,
          `Clear layer (will delete ${options.count} shortcuts)`,
        ),
        ariaLabel: t(
          `删除「${options.label}」层（将删除 ${options.count} 条快捷键）`,
          `Delete "${options.label}" layer (${options.count} shortcuts)`,
        ),
        icon: <Trash2 size={13} />,
        danger: true,
        separatorBefore: items.length > 0,
        onSelect: () =>
          setPendingDeleteLayer({
            mods: options.mods,
            label: options.label,
            count: options.count,
          }),
      });
    }

    if (items.length === 0) return;

    setContextMenu({
      x: clientX,
      y: clientY,
      items,
      ariaLabel: t(`${options.label} 层操作菜单`, `${options.label} layer menu`),
    });
  };

  const openLayerContextMenu = (
    event: ReactMouseEvent,
    options: {
      mods: Modifier[];
      label: string;
      count: number;
      isCurrent: boolean;
      customModCode?: string;
      isEmptyCombo?: boolean;
    },
  ) => {
    if (disabled) return;
    event.preventDefault();
    event.stopPropagation();
    openLayerContextMenuAt(event.clientX, event.clientY, options);
  };

  const longPressTimerRef = useRef<number | null>(null);
  const longPressOriginRef = useRef<{ x: number; y: number } | null>(null);

  const clearLongPressTimer = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    longPressOriginRef.current = null;
  };

  useEffect(() => clearLongPressTimer, []);

  const makeTouchLongPressHandlers = (options: {
    mods: Modifier[];
    label: string;
    count: number;
    isCurrent: boolean;
    customModCode?: string;
    isEmptyCombo?: boolean;
  }) => ({
    onTouchStart: (event: ReactTouchEvent) => {
      if (disabled || event.touches.length !== 1) return;
      const touch = event.touches[0]!;
      longPressOriginRef.current = { x: touch.clientX, y: touch.clientY };
      clearLongPressTimer();
      longPressTimerRef.current = window.setTimeout(() => {
        longPressTimerRef.current = null;
        openLayerContextMenuAt(touch.clientX, touch.clientY, options);
      }, 500);
    },
    onTouchMove: (event: ReactTouchEvent) => {
      const origin = longPressOriginRef.current;
      const touch = event.touches[0];
      if (!origin || !touch) return;
      if (
        Math.abs(touch.clientX - origin.x) > 10 ||
        Math.abs(touch.clientY - origin.y) > 10
      ) {
        clearLongPressTimer();
      }
    },
    onTouchEnd: clearLongPressTimer,
    onTouchCancel: clearLongPressTimer,
  });

  return (
    <div
      className="flex shrink-0 flex-wrap items-center gap-2"
      role="region"
      aria-label={t("修饰键层切换", "Modifier layers")}
    >
      <div
        className="flex flex-wrap items-center gap-1.5"
        data-modifier-items="true"
      >
        <QuietTooltip label={baseCount > 0 || activeMods.length > 0 ? t("切回默认层（右键管理）", "Switch to Default layer (right-click for actions)") : t("当前为默认层", "Default layer")} actionId="app.clearLayer">
          <QuietButton
            size="sm"
            variant={activeMods.length === 0 ? "primary" : "secondary"}
            disabled={disabled}
            onClick={onClearMods}
            onContextMenu={(e) =>
              openLayerContextMenu(e, {
                mods: [],
                label: t("默认", "Base"),
                count: baseCount,
                isCurrent: activeMods.length === 0,
              })
            }
            {...makeTouchLongPressHandlers({
              mods: [],
              label: t("默认", "Base"),
              count: baseCount,
              isCurrent: activeMods.length === 0,
            })}
            aria-pressed={activeMods.length === 0}
            className={getSearchLayerClass("")}
            data-search-layer={getSearchLayerMatchAttr("")}
          >
            <span>{t("默认", "Base")}</span>
            <span
              className="qp-mono opacity-80"
              title={countTitle(getDisplayCount("", baseCount))}
            >
              {getDisplayCount("", baseCount)}
            </span>
          </QuietButton>
        </QuietTooltip>

        {MODIFIER_ORDER.filter((mod) => {
          const isActive = activeMods.length === 1 && activeMods[0] === mod;
          const count = layerCounts.get(mod) ?? 0;
          const hasSearchHit = Boolean(searchActive && (matchedLayerKeys?.get(mod) ?? 0) > 0);
          return count > 0 || isActive || hasSearchHit;
        }).map((mod) => {
          const isActive = activeMods.length === 1 && activeMods[0] === mod;
          const count = layerCounts.get(mod) ?? 0;
          const hasActions = count > 0 || !isActive;
          return (
            <QuietTooltip
              key={mod}
              label={
                hasActions
                  ? t(`切换到 ${mod} 层（右键管理）`, `Switch to ${mod} layer (right-click for actions)`)
                  : t(`${mod} 层`, `${mod} layer`)
              }
              actionId={MOD_ACTION_IDS[mod]}
            >
              <QuietButton
                size="sm"
                variant={isActive ? "primary" : "secondary"}
                disabled={disabled}
                onClick={() => onSelectLayer(isActive ? [] : [mod])}
                onContextMenu={(e) =>
                  openLayerContextMenu(e, {
                    mods: [mod],
                    label: mod,
                    count,
                    isCurrent: isActive,
                  })
                }
                {...makeTouchLongPressHandlers({
                  mods: [mod],
                  label: mod,
                  count,
                  isCurrent: isActive,
                })}
                aria-pressed={isActive}
                className={getSearchLayerClass(mod)}
                data-search-layer={getSearchLayerMatchAttr(mod)}
              >
                <span>{mod}</span>
                <span
                  className="qp-mono opacity-80"
                  title={countTitle(getDisplayCount(mod, count))}
                >
                  {getDisplayCount(mod, count)}
                </span>
              </QuietButton>
            </QuietTooltip>
          );
        })}

        {customModifiers.map((modCode) => {
          const isActive = activeMods.length === 1 && activeMods[0] === modCode;
          const count = layerCounts.get(modCode) ?? 0;
          const label = formatModifierLabel(modCode, layout);
          return (
            <QuietTooltip
              key={modCode}
              label={t(`切换到 ${label} 层（右键管理或移除）`, `Switch to ${label} layer (right-click to manage)`)}
            >
              <QuietButton
                size="sm"
                variant={isActive ? "primary" : "secondary"}
                disabled={disabled}
                onClick={() => onSelectLayer(isActive ? [] : [modCode])}
                onContextMenu={(e) =>
                  openLayerContextMenu(e, {
                    mods: [modCode],
                    label,
                    count,
                    isCurrent: isActive,
                    customModCode: modCode,
                  })
                }
                {...makeTouchLongPressHandlers({
                  mods: [modCode],
                  label,
                  count,
                  isCurrent: isActive,
                  customModCode: modCode,
                })}
                aria-pressed={isActive}
                className={getSearchLayerClass(modCode)}
                data-search-layer={getSearchLayerMatchAttr(modCode)}
              >
                <span>{label}</span>
                <span
                  className="qp-mono opacity-80"
                  title={countTitle(getDisplayCount(modCode, count))}
                >
                  {getDisplayCount(modCode, count)}
                </span>
              </QuietButton>
            </QuietTooltip>
          );
        })}

        {displayedCombos.map((combo) => {
          const isCurrent = activeLayerKey === combo.key;
          const isEmptyCombo = combo.count === 0;
          return (
            <div
              key={combo.key}
              className="relative inline-flex items-center"
            >
              <QuietTooltip
                label={
                  isEmptyCombo
                    ? t("空组合层（点击右侧 × 可关闭）", "Empty combo layer (click × to close)")
                    : t("右键可清空该组合层快捷键", "Right-click to clear this combo layer")
                }
              >
                <QuietButton
                  size="sm"
                  variant={isCurrent ? "primary" : "secondary"}
                  disabled={disabled}
                  onClick={() => onSelectLayer(combo.mods)}
                  onContextMenu={(e) =>
                    openLayerContextMenu(e, {
                      mods: combo.mods,
                      label: combo.label,
                      count: combo.count,
                      isCurrent,
                      isEmptyCombo,
                    })
                  }
                  {...makeTouchLongPressHandlers({
                    mods: combo.mods,
                    label: combo.label,
                    count: combo.count,
                    isCurrent,
                    isEmptyCombo,
                  })}
                  aria-pressed={isCurrent}
                  data-search-layer={getSearchLayerMatchAttr(combo.key)}
                  className={[
                    isEmptyCombo ? "rounded-r-none border-r-0" : "",
                    getSearchLayerClass(combo.key) ?? "",
                  ]
                    .filter(Boolean)
                    .join(" ") || undefined}
                >
                  <span>{combo.label}</span>
                  <span
                    className="qp-mono opacity-80"
                    title={countTitle(getDisplayCount(combo.key, combo.count))}
                  >
                    {getDisplayCount(combo.key, combo.count)}
                  </span>
                </QuietButton>
              </QuietTooltip>
              {isEmptyCombo ? (
                <button
                  type="button"
                  disabled={disabled}
                  aria-label={t(`关闭空组合层 ${combo.label}`, `Close empty combo layer ${combo.label}`)}
                  title={t("关闭空组合层", "Close empty combo layer")}
                  onClick={onClearMods}
                  className={`qp-btn qp-btn-sm rounded-l-none px-1 ${
                    isCurrent ? "qp-btn-primary" : "qp-btn-secondary"
                  }`}
                >
                  <X size={11} aria-hidden="true" />
                </button>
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
                  {t("修饰层 / 组合层（单选或多选后切换）", "Modifier / combo layer")}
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
                  disabled={comboDraft.length < 1}
                  className="w-full"
                  onClick={() => {
                    onSelectLayer(normalizeModifiers(comboDraft));
                    setAddModOpen(false);
                    setRecordingMod(false);
                  }}
                >
                  {comboDraft.length >= 1
                    ? t(
                        `切换到 ${comboDraft.map((m) => formatModifierLabel(m, layout)).join("+")}`,
                        `Switch to ${comboDraft.map((m) => formatModifierLabel(m, layout)).join("+")}`,
                      )
                    : t("请选择修饰键", "Select modifier(s)")}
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

      {contextMenu ? (
        <QuietContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          items={contextMenu.items}
          ariaLabel={contextMenu.ariaLabel}
          onClose={() => setContextMenu(null)}
        />
      ) : null}

      {pendingDeleteLayer ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: "var(--qp-backdrop)" }}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setPendingDeleteLayer(null);
          }}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-label={t("确认清空修饰键层", "Confirm clear modifier layer")}
            className="qp-panel flex w-full max-w-sm flex-col gap-3 p-5"
            style={{ boxShadow: "var(--qp-shadow-overlay)" }}
          >
            <div className="text-sm font-semibold">
              {t(
                `确定清空「${pendingDeleteLayer.label}」层？`,
                `Clear all shortcuts in "${pendingDeleteLayer.label}"?`,
              )}
            </div>
            <p className="qp-caption text-xs leading-relaxed">
              {t(
                `将删除 ${pendingDeleteLayer.count} 条快捷键，清空后可通过撤销（Ctrl+Z）或历史版本恢复。`,
                `This will delete ${pendingDeleteLayer.count} shortcuts. You can restore them via Undo (Ctrl+Z) or Version History.`,
              )}
            </p>
            <div className="flex items-center justify-end gap-2 pt-1">
              <QuietButton
                size="sm"
                variant="secondary"
                onClick={() => setPendingDeleteLayer(null)}
              >
                {t("取消", "Cancel")}
              </QuietButton>
              <QuietButton
                size="sm"
                variant="danger"
                onClick={() => {
                  const targetMods = pendingDeleteLayer.mods;
                  setPendingDeleteLayer(null);
                  onDeleteLayer?.(targetMods);
                }}
              >
                {t("确认清空", "Clear layer")}
              </QuietButton>
            </div>
          </div>
        </div>
      ) : null}

      <span className="sr-only" data-testid="active-layer-label">
        {formatLayerLabel(activeMods, locale, layout)}
      </span>
    </div>
  );
}
