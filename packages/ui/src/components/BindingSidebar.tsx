import { useEffect, useId, useMemo, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronRight,
  HelpCircle,
  PanelRight,
  Pencil,
  Trash2,
} from "lucide-react";
import {
  buildLayoutKeyIdIndex,
  formatAccessPathLabel,
  formatCompactKeycapLabel,
  formatLayerLabel,
  formatLayerSwitchMode,
  formatMouseActionLabel,
  formatShortcut,
  getOtherLocale,
  isMouseActionCode,
  MODIFIER_ORDER,
  resolveBaseFieldLocale,
  resolveBindingInLayout,
  resolveBindingNote,
  validateShortLabelInput,
  type Binding,
  type CategoryLabelsMap,
  type KeyboardLayout,
  type KeyDef,
  type LayerSwitchKind,
  type ManualKeyMapping,
  type Modifier,
  type ResolvedLocale,
  type StandardModifier,
} from "@mamekeynote/core";
import {
  QuietButton,
  QuietInput,
  QuietTextarea,
  QuietTooltip,
} from "../shared/index.js";
import { pickText, useLocale } from "../i18n/index.js";
import { CategoryPicker } from "./CategoryPicker.js";
import type { SaveStatus } from "./TopBar.js";

export interface BindingLocaleEditPatch {
  readonly locale: ResolvedLocale;
  readonly action?: string;
  readonly short?: string;
  readonly note?: string;
  readonly category?: string;
  readonly categoryLabel?: {
    readonly category: string;
    readonly locale: ResolvedLocale;
    readonly label: string;
  };
}

export interface UnrecognizedLayerKeySelection {
  readonly layerIndex: number;
  readonly keyId: string;
  readonly rawToken?: string;
  readonly label?: string;
}

export interface BindingSidebarProps {
  selectedKey: KeyDef | null;
  /** 当选中了当前配列基础层不存在的绑定（如换层键或缺失键）时的逻辑键码 */
  selectedCode?: string | null;
  /** 可选：当前选中的物理键稳定 id（用于自定义配列精准修改该键输出） */
  selectedKeyId?: string | null;
  /** 可选：当前预览的配列层号（0 为基础层） */
  activeLayoutLayer?: number;
  /** 可选：外部触发打开/关闭「编辑属性（修改此键输出）」面板的信号 */
  keyOutputEditorSignal?: { readonly open: boolean; readonly seq: number };
  /** 可选：选中了配列层中的未识别固件键码时，允许在配列里手动指定输出（不写快捷键文件） */
  unrecognizedKeySelection?: UnrecognizedLayerKeySelection | null;
  layout?: KeyboardLayout;
  activeMods: readonly Modifier[];
  binding: Binding | undefined;
  defaultLocale?: ResolvedLocale;
  categoryLabels?: Readonly<CategoryLabelsMap>;
  existingCategories?: readonly string[];
  saveStatus: SaveStatus;
  disabled?: boolean;
  categoryColors?: Readonly<Record<string, string>>;
  categorySlots?: Readonly<Record<string, number>>;
  themeVariant?: "light" | "dark";
  onChangeCategoryColor?: (category: string, hexColor: string | null) => void;
  onChangeBinding: (patch: BindingLocaleEditPatch) => void;
  onDeleteBinding: () => void;
  /** 可选：仅可编辑工作台传入，为当前自定义配列添加手动换层映射（不修改快捷键文件） */
  onAddManualMapping?: (mapping: ManualKeyMapping) => Promise<void> | void;
  /** 可选：仅可编辑工作台传入，移除当前自定义配列中指定逻辑键的手动换层映射 */
  onRemoveManualMapping?: (code: string) => Promise<void> | void;
  /** 可选：为当前自定义配列指定层的物理键手动指定逻辑输出（写入配列，不写快捷键文件） */
  onAssignLayerKeyOutput?: (payload: {
    readonly layerIndex: number;
    readonly keyId: string;
    readonly code: string;
    readonly mods: readonly StandardModifier[];
    readonly label?: string;
  }) => Promise<void> | void;
  onCollapseInspector?: () => void;
  /** 查看内置软件「MameKeyNote」时穿透跳转到「设置 → 快捷键」。 */
  onOpenBuiltinShortcutSettings?: () => void;
  /** 查看内置软件时用户尝试编辑按键内容，引导并聚焦到顶部「新建软件」按钮。 */
  onAttemptEditBuiltinApp?: () => void;
}

function getSaveStatusView(
  status: SaveStatus,
  locale: ResolvedLocale,
): {
  text: string;
  color: string;
  showCheck?: boolean;
} {
  const t = (zh: string, en: string) => pickText(locale, zh, en);
  switch (status) {
    case "dirty":
      return {
        text: t("待保存...", "Unsaved changes..."),
        color: "var(--qp-status-warning)",
      };
    case "saving":
      return { text: t("正在保存...", "Saving..."), color: "var(--qp-status-busy)" };
    case "saved":
      return {
        text: t("已自动保存", "Auto-saved"),
        color: "var(--qp-status-ready)",
        showCheck: true,
      };
    case "error":
      return {
        text: t("写入失败", "Save failed"),
        color: "var(--qp-status-danger)",
      };
    case "conflict":
      return {
        text: t("检测到外部修改", "External change detected"),
        color: "var(--qp-status-warning)",
      };
    case "corrupted":
      return {
        text: t("文件损坏（只读保护）", "Corrupted file (read-only)"),
        color: "var(--qp-status-danger)",
      };
    default:
      return {
        text: t("已就绪", "Ready"),
        color: "var(--qp-text-secondary)",
        showCheck: true,
      };
  }
}

export function BindingSidebar({
  selectedKey,
  selectedCode = null,
  selectedKeyId = null,
  activeLayoutLayer = 0,
  keyOutputEditorSignal,
  unrecognizedKeySelection = null,
  layout,
  activeMods,
  binding,
  defaultLocale,
  categoryLabels,
  existingCategories = [],
  saveStatus,
  disabled = false,
  categoryColors,
  categorySlots,
  themeVariant = "light",
  onChangeCategoryColor,
  onChangeBinding,
  onDeleteBinding,
  onAddManualMapping,
  onRemoveManualMapping,
  onAssignLayerKeyOutput,
  onCollapseInspector,
  onOpenBuiltinShortcutSettings,
  onAttemptEditBuiltinApp,
}: BindingSidebarProps) {
  const locale = useLocale();
  const otherLocale = getOtherLocale(locale);
  const t = (zh: string, en: string) => pickText(locale, zh, en);
  const statusView = getSaveStatusView(saveStatus, locale);
  const [otherOpen, setOtherOpen] = useState(false);
  const [keyOutputHelpOpen, setKeyOutputHelpOpen] = useState(false);
  const [keyOutputModHelpOpen, setKeyOutputModHelpOpen] = useState(false);
  const keyOutputCodeInputId = useId();
  const keyOutputLabelInputId = useId();

  const [manualOpen, setManualOpen] = useState(false);
  const [manualTriggerKeyId, setManualTriggerKeyId] = useState("");
  const [manualTriggerKind, setManualTriggerKind] =
    useState<LayerSwitchKind>("tt");
  const [manualTargetKeyId, setManualTargetKeyId] = useState("");
  const [manualBusy, setManualBusy] = useState(false);
  const [assignCode, setAssignCode] = useState("");
  const [assignMods, setAssignMods] = useState<StandardModifier[]>([]);
  const [assignBusy, setAssignBusy] = useState(false);

  const [keyOutputOpen, setKeyOutputOpen] = useState(false);
  const [keyOutputCode, setKeyOutputCode] = useState("");
  const [keyOutputLabel, setKeyOutputLabel] = useState("");
  const [keyOutputMods, setKeyOutputMods] = useState<StandardModifier[]>([]);
  const [recordingKeyOutput, setRecordingKeyOutput] = useState(false);
  const [keyOutputBusy, setKeyOutputBusy] = useState(false);

  useEffect(() => {
    setAssignCode("");
    setAssignMods([]);
  }, [unrecognizedKeySelection?.keyId, unrecognizedKeySelection?.layerIndex]);

  const effectiveSelectedCode = selectedKey?.code ?? selectedCode ?? null;
  useEffect(() => {
    setKeyOutputHelpOpen(false);
    setKeyOutputModHelpOpen(false);
  }, [keyOutputOpen, effectiveSelectedCode]);
  const isMouseAction = Boolean(
    effectiveSelectedCode && isMouseActionCode(effectiveSelectedCode),
  );
  const resolvedPhysicalKeyId = useMemo(() => {
    if (selectedKeyId) return selectedKeyId;
    if (selectedKey?.id) return selectedKey.id;
    if (!layout || !effectiveSelectedCode || isMouseAction) return null;
    if (activeLayoutLayer > 0) {
      const layerObj = layout.layers?.find((l) => l.index === activeLayoutLayer);
      if (layerObj) {
        for (const [id, action] of Object.entries(layerObj.keys)) {
          if (action && !action.blocked && !action.transparent && action.code === effectiveSelectedCode) {
            return id;
          }
        }
      }
    }
    const index = buildLayoutKeyIdIndex(layout);
    for (const id of index.orderedIds) {
      const kd = index.byId.get(id);
      if (kd && kd.d !== true && kd.code === effectiveSelectedCode) {
        return id;
      }
    }
    return null;
  }, [activeLayoutLayer, effectiveSelectedCode, isMouseAction, layout, selectedKey?.id, selectedKeyId]);

  const canEditLayoutKeyOutput = Boolean(
    onAssignLayerKeyOutput &&
      layout &&
      layout.id !== "ansi-87" &&
      !isMouseAction &&
      resolvedPhysicalKeyId,
  );

  // 切换选中键或配列层时关闭行内键值编辑面板
  useEffect(() => {
    setKeyOutputOpen(false);
    setRecordingKeyOutput(false);
  }, [effectiveSelectedCode, resolvedPhysicalKeyId, activeLayoutLayer]);

  const initKeyOutputDraft = () => {
    if (!effectiveSelectedCode) return;
    setKeyOutputCode(effectiveSelectedCode);
    const existingAction =
      layout?.layers?.find((l) => l.index === activeLayoutLayer)?.keys[
        resolvedPhysicalKeyId ?? ""
      ];
    setKeyOutputLabel(existingAction?.label ?? selectedKey?.label ?? "");
    setKeyOutputMods(existingAction?.mods ? [...existingAction.mods] : []);
    setRecordingKeyOutput(false);
  };

  // 右键菜单触发外部打开/关闭面板
  useEffect(() => {
    if (!keyOutputEditorSignal || keyOutputEditorSignal.seq <= 0) return;
    if (keyOutputEditorSignal.open && canEditLayoutKeyOutput) {
      initKeyOutputDraft();
      setKeyOutputOpen(true);
    } else {
      setKeyOutputOpen(false);
      setRecordingKeyOutput(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 仅响应外部触发信号递增
  }, [keyOutputEditorSignal?.seq]);

  // 录制实体键输出（支持同时捕获修饰键组合，按 Esc 取消录制）
  useEffect(() => {
    if (!recordingKeyOutput) return;
    const MODIFIER_CODES = new Set([
      "ControlLeft",
      "ControlRight",
      "ShiftLeft",
      "ShiftRight",
      "AltLeft",
      "AltRight",
      "MetaLeft",
      "MetaRight",
    ]);
    const onKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.code === "Escape") {
        setRecordingKeyOutput(false);
        return;
      }
      if (!e.code || MODIFIER_CODES.has(e.code)) return;
      const recordedMods: StandardModifier[] = [];
      if (e.ctrlKey) recordedMods.push("Ctrl");
      if (e.shiftKey) recordedMods.push("Shift");
      if (e.altKey) recordedMods.push("Alt");
      if (e.metaKey) recordedMods.push("Meta");
      setKeyOutputCode(e.code);
      setKeyOutputMods(recordedMods);
      setKeyOutputLabel(formatCompactKeycapLabel(e.code, recordedMods));
      setRecordingKeyOutput(false);
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [recordingKeyOutput]);
  const effectiveSelectedLabel = isMouseAction && effectiveSelectedCode
    ? formatMouseActionLabel(effectiveSelectedCode, locale)
    : (selectedKey?.label ?? binding?.code ?? selectedCode ?? "");

  useEffect(() => {
    setManualOpen(false);
  }, [effectiveSelectedCode]);

  const bindingResolution = useMemo(() => {
    if (!layout || !effectiveSelectedCode || isMouseAction) return null;
    return resolveBindingInLayout(layout, effectiveSelectedCode, activeMods);
  }, [activeMods, effectiveSelectedCode, isMouseAction, layout]);

  const layoutKeyOptions = useMemo(() => {
    if (!layout) return [];
    const index = buildLayoutKeyIdIndex(layout);
    return index.orderedIds
      .map((id) => {
        const kd = index.byId.get(id)!;
        return { id, kd };
      })
      .filter(({ kd }) => kd.d !== true);
  }, [layout]);

  const baseLocale = binding
    ? resolveBaseFieldLocale({ defaultLocale }, binding)
    : null;

  // 当前界面语言字段值（说明按逐字段规则回退：仅显式 "" 才留空；action 未填时若无其他语种判定可回显基础值）
  const currentAction = binding
    ? (binding.i18n?.[locale]?.action ??
        (baseLocale === null || baseLocale === locale ? binding.action : ""))
    : "";
  const currentShort = binding?.i18n?.[locale]?.short ?? "";
  const currentNote = binding
    ? resolveBindingNote(binding, locale, { defaultLocale })
    : "";
  const category = binding?.category ?? "";

  // 另一种语言字段值（默认折叠区）
  const otherAction = binding?.i18n?.[otherLocale]?.action ?? "";
  const otherShort = binding?.i18n?.[otherLocale]?.short ?? "";
  const otherNote = binding?.i18n?.[otherLocale]?.note ?? "";

  const currentShortCheck = validateShortLabelInput(currentShort, locale);
  const otherShortCheck = validateShortLabelInput(otherShort, otherLocale);
  const hasExplicitLocaleAction = Boolean(
    binding?.i18n?.[locale]?.action?.trim(),
  );
  const rawBaseAction = binding?.action.trim() ?? "";
  const fallbackActionHint = (() => {
    if (!binding || hasExplicitLocaleAction || !rawBaseAction) return null;
    if (baseLocale !== null && baseLocale !== locale) {
      return t(
        `当前词条暂无中文翻译（原文：${rawBaseAction}）；直接在此输入即可补充中文`,
        `No English translation yet (original: ${rawBaseAction}). Type above to add English.`,
      );
    }
    if (baseLocale === null) {
      if (locale === "en" && /[\u4e00-\u9fff]/.test(rawBaseAction)) {
        return "No English translation in this file yet — showing original text. Edit above to add English.";
      }
      if (
        locale === "zh" &&
        /[A-Za-z]/.test(rawBaseAction) &&
        !/[\u4e00-\u9fff]/.test(rawBaseAction)
      ) {
        return "当前词条暂无中文翻译，回退显示原文；直接在此输入即可补充中文。";
      }
    }
    return null;
  })();

  return (
    <aside
      className="qp-inspector-rail"
      aria-label={t("快捷键编辑侧栏", "Shortcut inspector")}
    >
      {onCollapseInspector ? (
        <div className="mb-1 flex shrink-0 items-center justify-start">
          <QuietTooltip
            label={t("隐藏右侧编辑栏", "Hide inspector sidebar")}
            placement="bottom"
          >
            <button
              type="button"
              aria-label={t("隐藏右侧编辑栏", "Hide inspector sidebar")}
              aria-pressed={true}
              onClick={onCollapseInspector}
              data-testid="toggle-inspector-btn"
              className="qp-icon-hit-btn"
            >
              <PanelRight size={15} aria-hidden="true" />
            </button>
          </QuietTooltip>
        </div>
      ) : null}
      {onOpenBuiltinShortcutSettings ? (
        <div
          role="status"
          data-testid="builtin-self-app-banner"
          className="qp-subpanel-inset mb-2 shrink-0 px-3 py-2 text-xs"
        >
          <p className="qp-caption m-0 leading-relaxed">
            {t(
              "内置软件「MameKeyNote」实时同步自「设置 → 快捷键」，不可在此直接编辑或删除。",
              'Built-in "MameKeyNote" mirrors Settings → Shortcuts in real time and is read-only here.',
            )}
          </p>
        </div>
      ) : null}
      {unrecognizedKeySelection && !effectiveSelectedCode ? (
        <div
          className="-mx-2 flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-2 py-1"
          data-testid="sidebar-unrecognized-key-panel"
        >
          <div>
            <div className="truncate text-lg font-bold tracking-tight">
              {unrecognizedKeySelection.label ?? unrecognizedKeySelection.rawToken ?? t("未识别按键", "Unrecognized key")}
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <span className="qp-kbd">
                {`L${unrecognizedKeySelection.layerIndex} · ${unrecognizedKeySelection.keyId}`}
              </span>
              {unrecognizedKeySelection.rawToken ? (
                <span className="qp-caption qp-mono">
                  {unrecognizedKeySelection.rawToken}
                </span>
              ) : null}
            </div>
          </div>

          <div className="qp-alert qp-alert-warning text-xs">
            {t(
              "该固件键码无法自动识别（如宏或自定义 QK_* 键码）。你可以在下方为当前配列手动指定此键的实际输出，仅写入配列文件，不修改快捷键文件。",
              "This firmware keycode could not be recognized automatically (e.g., macro or custom QK_*). You can manually assign its output in the layout below without modifying shortcut files.",
            )}
          </div>

          {onAssignLayerKeyOutput && layout && layout.id !== "ansi-87" ? (
            <div className="flex flex-col gap-3">
              <div className="flex flex-col gap-1">
                <span className="qp-field-label m-0">
                  {t("输出附带修饰键", "Output modifiers")}
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {MODIFIER_ORDER.map((mod) => {
                    const active = assignMods.includes(mod);
                    return (
                      <QuietButton
                        key={mod}
                        size="sm"
                        variant={active ? "primary" : "secondary"}
                        disabled={disabled || assignBusy}
                        aria-pressed={active}
                        icon={active ? <Check size={11} aria-hidden="true" /> : undefined}
                        onClick={() =>
                          setAssignMods((prev) =>
                            prev.includes(mod)
                              ? prev.filter((m) => m !== mod)
                              : MODIFIER_ORDER.filter(
                                  (m) => prev.includes(m) || m === mod,
                                ),
                          )
                        }
                      >
                        {mod}
                      </QuietButton>
                    );
                  })}
                </div>
              </div>

              <QuietInput
                label={t("输出逻辑键", "Output logical key")}
                disabled={disabled || assignBusy}
                value={assignCode}
                placeholder={t("如 KeyP、F1", "e.g. KeyP, F1")}
                onChange={(e) => setAssignCode(e.target.value)}
              />

              <QuietButton
                size="sm"
                variant="primary"
                disabled={disabled || assignBusy || !assignCode.trim()}
                data-testid="assign-unrecognized-key-save-btn"
                onClick={async () => {
                  const trimmed = assignCode.trim();
                  if (!trimmed) return;
                  setAssignBusy(true);
                  try {
                    await onAssignLayerKeyOutput({
                      layerIndex: unrecognizedKeySelection.layerIndex,
                      keyId: unrecognizedKeySelection.keyId,
                      code: trimmed,
                      mods: assignMods,
                    });
                  } finally {
                    setAssignBusy(false);
                  }
                }}
              >
                {t("保存到当前配列", "Save to layout")}
              </QuietButton>
            </div>
          ) : null}
        </div>
      ) : !effectiveSelectedCode ? (
        <div className="flex flex-1 flex-col items-center justify-center text-center">
          <p className="qp-caption m-0 max-w-[22ch]">
            {t(
              `选择键帽，编辑「${formatLayerLabel(activeMods, locale)}」快捷键`,
              `Select a key to edit ${formatLayerLabel(activeMods, locale)} shortcuts`,
            )}
          </p>
        </div>
      ) : (
        <div className="-mx-2 flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-2 py-1">
          <div>
            <div className="truncate text-2xl font-bold tracking-tight">
              {formatShortcut(activeMods, effectiveSelectedLabel, layout)}
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <span className="qp-kbd">{effectiveSelectedCode}</span>
              {canEditLayoutKeyOutput ? (
                <QuietTooltip
                  label={t(
                    "修改此键输出（仅当前配列）",
                    "Edit key output (layout only)",
                  )}
                >
                  <button
                    type="button"
                    disabled={disabled}
                    data-testid="edit-layout-key-output-btn"
                    aria-label={t(
                      "修改此键输出（仅当前配列）",
                      "Edit key output (layout only)",
                    )}
                    aria-expanded={keyOutputOpen}
                    onClick={() => {
                      if (keyOutputOpen) {
                        setKeyOutputOpen(false);
                        setRecordingKeyOutput(false);
                      } else {
                        initKeyOutputDraft();
                        setKeyOutputOpen(true);
                      }
                    }}
                    className="qp-icon-hit-btn h-5 w-5"
                  >
                    <Pencil size={11} aria-hidden="true" />
                  </button>
                </QuietTooltip>
              ) : null}
              <span className="qp-caption">
                {formatLayerLabel(activeMods, locale)}
              </span>
            </div>

            {keyOutputOpen && canEditLayoutKeyOutput && resolvedPhysicalKeyId ? (
              <div
                className="mt-3 flex flex-col gap-3 border-t pt-3"
                style={{ borderColor: "var(--qp-border-subtle)" }}
                data-testid="layout-key-output-editor"
              >
                <div className="flex flex-col gap-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold">
                      {t(
                        `修改物理键输出（${activeLayoutLayer === 0 ? "默认层" : `L${activeLayoutLayer}`}）`,
                        `Edit physical key output (${activeLayoutLayer === 0 ? "Base" : `L${activeLayoutLayer}`})`,
                      )}
                    </span>
                    <span
                      className="qp-mono shrink-0 text-[10px] opacity-55"
                      style={{ color: "var(--qp-text-secondary)" }}
                    >
                      {resolvedPhysicalKeyId}
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    <span className="qp-caption text-[11px] leading-snug">
                      {t(
                        "仅修改本软件中的配列显示，不写入硬件",
                        "Display-only in this app; does not flash hardware",
                      )}
                    </span>
                    <QuietTooltip
                      label={t(
                        "仅修改本软件中的配列显示，不会写入键盘硬件，也不影响任何已保存的软件快捷键；后续若重新导入 VIA 备份，将以新备份为准。",
                        "Updates layout display in this app only. Does not flash hardware or alter saved shortcuts; re-importing a VIA backup will overwrite layout keys.",
                      )}
                    >
                      <button
                        type="button"
                        aria-label={t("查看详细说明", "Show details")}
                        aria-expanded={keyOutputHelpOpen}
                        data-testid="layout-key-output-help-btn"
                        onClick={() => setKeyOutputHelpOpen((prev) => !prev)}
                        className="inline-flex h-3 w-3 shrink-0 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent p-0 leading-none opacity-70"
                        style={{ color: "var(--qp-text-secondary)" }}
                      >
                        <HelpCircle size={12} aria-hidden="true" />
                      </button>
                    </QuietTooltip>
                  </div>
                  {keyOutputHelpOpen ? (
                    <p
                      className="qp-caption m-0 rounded-md border px-2 py-1.5 text-[11px] leading-relaxed"
                      style={{
                        borderColor: "var(--qp-border-subtle)",
                        backgroundColor: "var(--qp-bg-subtle)",
                      }}
                      data-testid="layout-key-output-help-detail"
                    >
                      {t(
                        "不会写入键盘硬件，也不影响任何已保存的软件快捷键；后续若重新导入 VIA 备份，将以新备份为准。",
                        "Does not flash hardware or alter saved shortcuts; re-importing a VIA backup will overwrite layout keys.",
                      )}
                    </p>
                  ) : null}
                </div>

                <div className="flex flex-wrap gap-2.5">
                  <div className="qp-field min-w-[160px] flex-1">
                    <label htmlFor={keyOutputCodeInputId} className="qp-field-label">
                      {t("输出逻辑键码", "Output key code")}
                    </label>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <input
                        id={keyOutputCodeInputId}
                        type="text"
                        disabled={disabled || keyOutputBusy}
                        value={keyOutputCode}
                        placeholder={t("如 End、KeyP、F1", "e.g. End, KeyP, F1")}
                        onChange={(e) => setKeyOutputCode(e.target.value)}
                        className="qp-input min-w-[96px] flex-1"
                      />
                      <QuietButton
                        size="sm"
                        variant={recordingKeyOutput ? "primary" : "secondary"}
                        disabled={disabled || keyOutputBusy}
                        data-testid="record-layout-key-output-btn"
                        onClick={() => setRecordingKeyOutput((prev) => !prev)}
                        className="shrink-0"
                      >
                        {recordingKeyOutput
                          ? t("请按键…", "Press key…")
                          : t("按实体键录入", "Record")}
                      </QuietButton>
                    </div>
                  </div>

                  <div className="qp-field min-w-[110px] flex-1">
                    <label htmlFor={keyOutputLabelInputId} className="qp-field-label">
                      {t("键帽显示名", "Keycap label")}
                    </label>
                    <input
                      id={keyOutputLabelInputId}
                      type="text"
                      disabled={disabled || keyOutputBusy}
                      value={keyOutputLabel}
                      placeholder={t("留空自动推导", "Auto-derived if blank")}
                      onChange={(e) => setKeyOutputLabel(e.target.value)}
                      className="qp-input"
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center gap-1">
                    <span className="qp-field-label m-0 leading-none">
                      {t("附带输出修饰键", "Output modifiers")}
                    </span>
                    <QuietTooltip
                      label={t(
                        "当固件把该物理键设成带修饰键的组合输出（如 VIA 的 MEH(KC_P) = Ctrl+Shift+Alt+P）时勾选此处；点击该键将直接编辑对应的组合快捷键。",
                        "Select modifiers if firmware outputs a combo key (e.g. VIA MEH(KC_P) = Ctrl+Shift+Alt+P); clicking this key will edit that combo shortcut directly.",
                      )}
                    >
                      <button
                        type="button"
                        aria-label={t("查看附带输出修饰键说明", "Explain output modifiers")}
                        aria-expanded={keyOutputModHelpOpen}
                        data-testid="layout-key-output-mod-help-btn"
                        onClick={() => setKeyOutputModHelpOpen((prev) => !prev)}
                        className="inline-flex h-3 w-3 shrink-0 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent p-0 leading-none opacity-70"
                        style={{ color: "var(--qp-text-secondary)" }}
                      >
                        <HelpCircle size={12} aria-hidden="true" />
                      </button>
                    </QuietTooltip>
                  </div>
                  {keyOutputModHelpOpen ? (
                    <p
                      className="qp-caption m-0 rounded-md border px-2 py-1.5 text-[11px] leading-relaxed"
                      style={{
                        borderColor: "var(--qp-border-subtle)",
                        backgroundColor: "var(--qp-bg-subtle)",
                      }}
                      data-testid="layout-key-output-mod-help-detail"
                    >
                      {t(
                        "当固件把该物理键设成带修饰键的组合输出（如 VIA 的 MEH(KC_P) = Ctrl+Shift+Alt+P）时勾选此处；点击该键将直接编辑对应的组合快捷键。",
                        "Select modifiers if firmware outputs a combo key (e.g. VIA MEH(KC_P) = Ctrl+Shift+Alt+P); clicking this key will edit that combo shortcut directly.",
                      )}
                    </p>
                  ) : null}
                  <div
                    className="flex flex-wrap gap-1.5"
                    role="group"
                    aria-label={t("附带输出修饰键", "Output modifiers")}
                  >
                    {MODIFIER_ORDER.map((mod) => {
                      const active = keyOutputMods.includes(mod);
                      return (
                        <QuietButton
                          key={mod}
                          size="sm"
                          variant={active ? "primary" : "secondary"}
                          disabled={disabled || keyOutputBusy}
                          aria-pressed={active}
                          icon={active ? <Check size={11} aria-hidden="true" /> : undefined}
                          onClick={() =>
                            setKeyOutputMods((prev) =>
                              prev.includes(mod)
                                ? prev.filter((m) => m !== mod)
                                : MODIFIER_ORDER.filter(
                                    (m) => prev.includes(m) || m === mod,
                                  ),
                            )
                          }
                        >
                          {mod}
                        </QuietButton>
                      );
                    })}
                  </div>
                </div>

                <div className="flex items-center justify-end gap-1.5">
                  <QuietButton
                    size="sm"
                    variant="ghost"
                    disabled={keyOutputBusy}
                    onClick={() => {
                      setKeyOutputOpen(false);
                      setRecordingKeyOutput(false);
                    }}
                  >
                    {t("取消", "Cancel")}
                  </QuietButton>
                  <QuietButton
                    size="sm"
                    variant="primary"
                    disabled={disabled || keyOutputBusy || !keyOutputCode.trim()}
                    data-testid="save-layout-key-output-btn"
                    onClick={async () => {
                      const trimmedCode = keyOutputCode.trim();
                      if (!trimmedCode || !onAssignLayerKeyOutput) return;
                      setKeyOutputBusy(true);
                      try {
                        await onAssignLayerKeyOutput({
                          layerIndex: activeLayoutLayer,
                          keyId: resolvedPhysicalKeyId,
                          code: trimmedCode,
                          mods: keyOutputMods,
                          label: keyOutputLabel.trim() || undefined,
                        });
                        setKeyOutputOpen(false);
                        setRecordingKeyOutput(false);
                      } finally {
                        setKeyOutputBusy(false);
                      }
                    }}
                  >
                    {t("保存到当前配列", "Save to layout")}
                  </QuietButton>
                </div>
              </div>
            ) : null}
            {!keyOutputOpen && bindingResolution?.status === "layered" ? (
              <div
                className="qp-caption mt-1.5 flex flex-wrap items-center gap-1.5"
                data-testid="sidebar-layer-path-info"
              >
                <span className="qp-path-badge">
                  {`⟨${formatAccessPathLabel(bindingResolution.primary)}⟩`}
                </span>
                <span>
                  {bindingResolution.primary.triggers[0]
                    ? `${formatLayerSwitchMode(bindingResolution.primary.triggers[0].kind, locale)} · L${bindingResolution.primary.targetLayer}`
                    : `L${bindingResolution.primary.targetLayer}`}
                </span>
                {bindingResolution.alternatives.length > 0 ? (
                  <span>
                    {t(
                      `（另有 ${bindingResolution.alternatives.length} 条路径）`,
                      `(${bindingResolution.alternatives.length} more)`,
                    )}
                  </span>
                ) : null}
                {bindingResolution.primary.source === "manual" &&
                onRemoveManualMapping &&
                layout &&
                layout.id !== "ansi-87" ? (
                  <button
                    type="button"
                    disabled={disabled || manualBusy}
                    data-testid="remove-manual-mapping-btn"
                    className="qp-btn qp-btn-ghost h-5 px-1.5 text-[11px]"
                    style={{ color: "var(--qp-status-danger)" }}
                    onClick={async () => {
                      setManualBusy(true);
                      try {
                        await onRemoveManualMapping(effectiveSelectedCode);
                      } finally {
                        setManualBusy(false);
                      }
                    }}
                  >
                    {t("移除该配列映射", "Remove layout mapping")}
                  </button>
                ) : null}
              </div>
            ) : null}
            {!keyOutputOpen && bindingResolution?.status === "modifier-unavailable" ? (
              <div
                className="qp-alert qp-alert-warning mt-2 text-xs"
                data-testid="sidebar-mod-unavailable-info"
              >
                {t(
                  `该路径下 ${bindingResolution.unavailableModifiers.join("+")} 不可用（目标层覆盖或占用了修饰键物理位）`,
                  `${bindingResolution.unavailableModifiers.join("+")} unavailable on path (modifier key overwritten or occupied on target layer)`,
                )}
              </div>
            ) : null}
            {!keyOutputOpen &&
            bindingResolution?.status === "missing" &&
            onAddManualMapping &&
            layout &&
            layout.id !== "ansi-87" ? (
              <div className="mt-2 flex flex-col gap-2">
                {!manualOpen ? (
                  <QuietButton
                    size="sm"
                    variant="secondary"
                    disabled={disabled}
                    data-testid="open-manual-mapping-btn"
                    onClick={() => {
                      const defaultTrig =
                        layoutKeyOptions.find((k) =>
                          /^(TT|MO|TG|TO|Fn)\d*$/i.test(k.kd.code),
                        )?.id ??
                        layoutKeyOptions[0]?.id ??
                        "";
                      const defaultTarget =
                        layoutKeyOptions.find((k) => k.id !== defaultTrig)?.id ??
                        layoutKeyOptions[0]?.id ??
                        "";
                      setManualTriggerKeyId(defaultTrig);
                      setManualTargetKeyId(defaultTarget);
                      setManualOpen(true);
                    }}
                  >
                    {t("添加到当前配列映射", "Add to layout mapping")}
                  </QuietButton>
                ) : (
                  <div
                    className="qp-subpanel-inset flex flex-col gap-2 p-2.5"
                    data-testid="manual-mapping-form"
                  >
                    <div className="flex flex-col gap-0.5">
                      <div className="text-xs font-medium">
                        {t(
                          `为「${effectiveSelectedCode}」添加配列换层路径`,
                          `Map "${effectiveSelectedCode}" in this layout`,
                        )}
                      </div>
                      <div className="qp-caption text-[11px]">
                        {t("仅写入配列文件", "Saved to layout file only")}
                      </div>
                    </div>
                    <div className="flex flex-col gap-1">
                      <label className="qp-caption" htmlFor="mkn-manual-trigger">
                        {t("换层键", "Layer key")}
                      </label>
                      <select
                        id="mkn-manual-trigger"
                        value={manualTriggerKeyId}
                        onChange={(e) => setManualTriggerKeyId(e.target.value)}
                        className="qp-input h-8 text-xs"
                      >
                        {layoutKeyOptions.map(({ id, kd }) => (
                          <option key={id} value={id}>
                            {kd.label || kd.code} ({kd.code})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="flex flex-col gap-1">
                      <label className="qp-caption" htmlFor="mkn-manual-kind">
                        {t("换层方式", "Switch mode")}
                      </label>
                      <select
                        id="mkn-manual-kind"
                        value={manualTriggerKind}
                        onChange={(e) =>
                          setManualTriggerKind(e.target.value as LayerSwitchKind)
                        }
                        className="qp-input h-8 text-xs"
                      >
                        <option value="tt">{t("点按切换 / 按住 (TT)", "Tap-toggle / Hold (TT)")}</option>
                        <option value="mo">{t("按住 (MO)", "Hold (MO)")}</option>
                        <option value="tg">{t("切换 (TG)", "Toggle (TG)")}</option>
                        <option value="lt">{t("按住切层 (LT)", "Hold for layer (LT)")}</option>
                        <option value="to">{t("跳转切换 (TO)", "Switch to (TO)")}</option>
                      </select>
                    </div>
                    <div className="flex flex-col gap-1">
                      <label className="qp-caption" htmlFor="mkn-manual-target">
                        {t("目标物理键", "Target physical key")}
                      </label>
                      <select
                        id="mkn-manual-target"
                        value={manualTargetKeyId}
                        onChange={(e) => setManualTargetKeyId(e.target.value)}
                        className="qp-input h-8 text-xs"
                      >
                        {layoutKeyOptions.map(({ id, kd }) => (
                          <option key={id} value={id}>
                            {kd.label || kd.code} ({kd.code})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="flex items-center justify-end gap-1.5 pt-1">
                      <QuietButton
                        size="sm"
                        variant="ghost"
                        disabled={manualBusy}
                        onClick={() => setManualOpen(false)}
                      >
                        {t("取消", "Cancel")}
                      </QuietButton>
                      <QuietButton
                        size="sm"
                        variant="primary"
                        disabled={
                          manualBusy ||
                          !manualTriggerKeyId ||
                          !manualTargetKeyId ||
                          manualTriggerKeyId === manualTargetKeyId
                        }
                        onClick={async () => {
                          if (!manualTriggerKeyId || !manualTargetKeyId) return;
                          setManualBusy(true);
                          try {
                            await onAddManualMapping({
                              code: effectiveSelectedCode,
                              triggers: [
                                {
                                  keyId: manualTriggerKeyId,
                                  kind: manualTriggerKind,
                                },
                              ],
                              targetKeyId: manualTargetKeyId,
                              layerIndex: 1,
                            });
                            setManualOpen(false);
                          } finally {
                            setManualBusy(false);
                          }
                        }}
                      >
                        {t("保存映射", "Save mapping")}
                      </QuietButton>
                    </div>
                  </div>
                )}
              </div>
            ) : null}
          </div>

          {!keyOutputOpen ? (
            <div
              data-testid={
                onOpenBuiltinShortcutSettings
                  ? "builtin-readonly-edit-guard"
                  : undefined
              }
              className={
                onOpenBuiltinShortcutSettings
                  ? "cursor-not-allowed"
                  : undefined
              }
              onClick={() => {
                if (onOpenBuiltinShortcutSettings) {
                  onAttemptEditBuiltinApp?.();
                }
              }}
            >
            <fieldset
              disabled={Boolean(disabled || onOpenBuiltinShortcutSettings)}
              className={
                onOpenBuiltinShortcutSettings
                  ? "pointer-events-none m-0 flex flex-col gap-3 border-0 p-0 opacity-55 select-none"
                  : "m-0 flex flex-col gap-3 border-0 p-0"
              }
            >
          <div className="flex flex-col gap-1">
            <QuietInput
              label={t("操作名", "Action")}
              disabled={disabled}
              value={currentAction}
              placeholder={t(
                "例如：保存、重建模型、命令面板",
                "e.g. Save, Extrude, Command Palette",
              )}
              onChange={(e) =>
                onChangeBinding({
                  locale,
                  action: e.target.value,
                })
              }
            />
            {fallbackActionHint ? (
              <span
                className="qp-caption text-[11px] leading-snug"
                data-testid="binding-locale-fallback-hint"
              >
                {fallbackActionHint}
              </span>
            ) : null}
          </div>

          <div className="flex flex-col gap-1">
            <QuietInput
              label={t("简化描述", "Short label")}
              disabled={disabled}
              value={currentShort}
              placeholder={
                locale === "zh"
                  ? "键帽简写，最多 4 字，如：启动调试"
                  : "Max 2 words, e.g. Debug Run"
              }
              onChange={(e) =>
                onChangeBinding({
                  locale,
                  short: e.target.value,
                })
              }
            />
            {currentShortCheck.warning ? (
              <span
                role="status"
                className="text-[11px] leading-snug"
                style={{ color: "var(--qp-status-warning)" }}
                data-testid="binding-short-warning"
              >
                {currentShortCheck.warning}
              </span>
            ) : null}
          </div>

          <CategoryPicker
            value={category}
            locale={locale}
            existingCategories={existingCategories}
            categoryLabels={categoryLabels}
            categoryColors={categoryColors}
            categorySlots={categorySlots}
            themeVariant={themeVariant}
            disabled={disabled}
            variant="desktop"
            onSelectCategory={(catKey) =>
              onChangeBinding({
                locale,
                category: catKey,
              })
            }
            onChangeCategoryLabel={(catKey, targetLocale, label) =>
              onChangeBinding({
                locale: targetLocale,
                categoryLabel: {
                  category: catKey,
                  locale: targetLocale,
                  label,
                },
              })
            }
            onChangeCategoryColor={onChangeCategoryColor}
          />

          <QuietTextarea
            id="mkn-binding-note"
            label={t("说明", "Note")}
            rows={4}
            minHeight={84}
            maxHeight="35vh"
            disabled={disabled}
            value={currentNote}
            placeholder={t("触发条件、使用技巧", "Usage context or tips")}
            onChange={(e) =>
              onChangeBinding({
                locale,
                note: e.target.value,
              })
            }
          />

          {/* 默认折叠的「其他语言」区块 */}
          <div
            className="rounded-lg border p-2"
            style={{ borderColor: "var(--qp-border-subtle)" }}
          >
            <button
              type="button"
              aria-expanded={otherOpen}
              onClick={() => setOtherOpen((prev) => !prev)}
              className="flex w-full cursor-pointer items-center justify-between gap-2 border-0 bg-transparent p-0 text-left text-xs font-semibold"
              style={{ color: "var(--qp-text-secondary)" }}
            >
              <span className="inline-flex items-center gap-1">
                {otherOpen ? (
                  <ChevronDown size={13} aria-hidden="true" />
                ) : (
                  <ChevronRight size={13} aria-hidden="true" />
                )}
                <span>{t("其他语言", "Other language")}</span>
              </span>
              <span className="qp-caption">
                {otherLocale === "en" ? "English" : "简体中文"}
              </span>
            </button>

            {otherOpen ? (
              <div
                className="mt-2.5 flex flex-col gap-2.5"
                data-testid="binding-other-language-fields"
              >
                <QuietInput
                  label={
                    otherLocale === "en" ? "English Action" : "中文操作名"
                  }
                  disabled={disabled}
                  value={otherAction}
                  placeholder={
                    otherLocale === "en" ? "e.g. Save File" : "例如：保存文件"
                  }
                  onChange={(e) =>
                    onChangeBinding({
                      locale: otherLocale,
                      action: e.target.value,
                    })
                  }
                />

                <div className="flex flex-col gap-1">
                  <QuietInput
                    label={
                      otherLocale === "en" ? "English Short" : "中文简化描述"
                    }
                    disabled={disabled}
                    value={otherShort}
                    placeholder={
                      otherLocale === "en"
                        ? "Max 2 words, e.g. Debug Run"
                        : "最多 4 字，如：启动调试"
                    }
                    onChange={(e) =>
                      onChangeBinding({
                        locale: otherLocale,
                        short: e.target.value,
                      })
                    }
                  />
                  {otherShortCheck.warning ? (
                    <span
                      role="status"
                      className="text-[11px] leading-snug"
                      style={{ color: "var(--qp-status-warning)" }}
                    >
                      {otherShortCheck.warning}
                    </span>
                  ) : null}
                </div>

                <QuietTextarea
                  id="mkn-binding-note-other"
                  label={otherLocale === "en" ? "English Note" : "中文说明"}
                  rows={3}
                  minHeight={76}
                  maxHeight="30vh"
                  disabled={disabled}
                  value={otherNote}
                  placeholder={
                    otherLocale === "en"
                      ? "Usage context or tips"
                      : "触发条件、使用技巧"
                  }
                  onChange={(e) =>
                    onChangeBinding({
                      locale: otherLocale,
                      note: e.target.value,
                    })
                  }
                />
              </div>
            ) : null}
          </div>
            </fieldset>
            </div>
          ) : null}
        </div>
      )}

      {/* Pinned footer: Save status + Delete action */}
      <div
        className="mt-auto flex shrink-0 flex-col gap-2.5 pt-3"
        style={{ borderTop: "1px solid var(--qp-border-subtle)" }}
      >
        <div
          role="status"
          aria-live="polite"
          data-testid="save-status"
          className="flex items-center gap-1.5 text-xs font-medium"
          style={{ color: statusView.color }}
        >
          {statusView.showCheck ? (
            <Check size={14} aria-hidden="true" />
          ) : (
            <span
              className="inline-block h-2 w-2 rounded-full"
              style={{ backgroundColor: statusView.color }}
              aria-hidden="true"
            />
          )}
          <span>{statusView.text}</span>
        </div>

        {onOpenBuiltinShortcutSettings ? (
          <QuietButton
            size="sm"
            variant="primary"
            onClick={onOpenBuiltinShortcutSettings}
            className="w-full"
          >
            {t("在「设置 → 快捷键」中修改", "Edit in Settings → Shortcuts")}
          </QuietButton>
        ) : effectiveSelectedCode && binding && !keyOutputOpen ? (
          <QuietTooltip label={t("删除此绑定", "Delete binding")}>
            <QuietButton
              size="sm"
              variant="danger"
              disabled={disabled}
              icon={<Trash2 size={14} aria-hidden="true" />}
              onClick={onDeleteBinding}
              className="w-full"
            >
              {t("删除绑定", "Delete")}
            </QuietButton>
          </QuietTooltip>
        ) : null}
      </div>
    </aside>
  );
}
