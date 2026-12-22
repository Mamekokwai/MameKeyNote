import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import {
  boxesOverlap,
  canDeleteKeycapGridBox,
  COMMON_KEYCAP_WIDTH_PRESETS,
  formatWidthRuleKey,
  KEYBOARD_SCALE_UNIT_PX,
  resolveKeyboardUnitPx,
  validateCustomKeyWidthU,
  type FontWeightValue,
  type GridHAlign,
  type GridVAlign,
  type KeyboardScalePreset,
  type KeycapElementKind,
  type KeycapGridBox,
  type KeycapGridConfig,
  type KeycapWidthRule,
} from "@mamekeynote/core";
import { FontPickerInput } from "./FontPickerInput.js";
import {
  QuietButton,
  QuietInput,
  QuietSegmented,
  QuietTooltip,
} from "../shared/index.js";
import { formatCssFontStack } from "../utils/deviceSettings.js";
import { pickText, useLocale } from "../i18n/index.js";

export interface KeycapGridDesignerProps {
  readonly value: KeycapGridConfig;
  readonly keyboardScale: KeyboardScalePreset;
  readonly systemFonts?: readonly string[];
  readonly onChange: (next: KeycapGridConfig) => void;
  readonly onChangeKeyboardScale: (scale: KeyboardScalePreset) => void;
  readonly onReset?: () => void;
  /** 可选：将「当前方框属性」面板传送渲染到右侧吸顶预览下方（仅选中方框时显示） */
  readonly boxInspectorHost?: HTMLElement | null;
}

/** 编辑器画布单 1u 高度固定为 180px，按 zoom 等比放大实时预览。 */
const EDITOR_UNIT_PX = 180;
const FONT_WEIGHTS: readonly FontWeightValue[] = [300, 400, 500, 600, 700];
const SCALE_PRESETS: readonly KeyboardScalePreset[] = [
  "small",
  "medium",
  "large",
];
const GRID_RANGE: readonly number[] = [2, 3, 4, 5, 6];

type DragState =
  | {
      readonly mode: "move";
      readonly boxId: string;
      readonly pointerId: number;
      readonly startClientX: number;
      readonly startClientY: number;
      readonly originCol: number;
      readonly originRow: number;
    }
  | {
      readonly mode: "resize";
      readonly boxId: string;
      readonly pointerId: number;
      readonly startClientX: number;
      readonly startClientY: number;
      readonly originColSpan: number;
      readonly originRowSpan: number;
    }
  | null;

type WidthErrorReason =
  | "too-small"
  | "too-large"
  | "invalid-step"
  | "reserved-1u"
  | "duplicate";

function clampInt(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.round(value)));
}

function layoutFits(
  boxes: readonly KeycapGridBox[],
  cols: number,
  rows: number,
): boolean {
  for (const b of boxes) {
    if (b.col < 0 || b.row < 0) return false;
    if (b.colSpan < 1 || b.rowSpan < 1) return false;
    if (b.col + b.colSpan > cols) return false;
    if (b.row + b.rowSpan > rows) return false;
  }
  for (let i = 0; i < boxes.length; i += 1) {
    for (let j = i + 1; j < boxes.length; j += 1) {
      if (boxesOverlap(boxes[i]!, boxes[j]!)) return false;
    }
  }
  return true;
}

/**
 * 按 `cols × rows` 自动生成合法不重叠三区排布：
 * 左上 1×1 label、右上 1×1 symbol、下方 cols × (rows-1) action。
 */
function buildDefaultLayout(
  widthU: number,
  cols: number,
  rows: number,
): KeycapWidthRule {
  return {
    widthU,
    cols,
    rows,
    boxes: [
      {
        id: "label-default",
        kind: "label",
        col: 0,
        row: 0,
        colSpan: 1,
        rowSpan: 1,
        hAlign: "left",
        vAlign: "top",
      },
      {
        id: "symbol-default",
        kind: "symbol",
        col: cols - 1,
        row: 0,
        colSpan: 1,
        rowSpan: 1,
        hAlign: "right",
        vAlign: "top",
      },
      {
        id: "action-default",
        kind: "action",
        col: 0,
        row: 1,
        colSpan: cols,
        rowSpan: rows - 1,
        hAlign: "center",
        vAlign: "middle",
      },
    ],
  };
}

function resolveActiveRule(
  value: KeycapGridConfig,
  key: string,
): KeycapWidthRule {
  if (key === "1") return value.base1u;
  return value.overrides[key] ?? value.base1u;
}

function replaceRule(
  config: KeycapGridConfig,
  key: string,
  next: KeycapWidthRule,
): KeycapGridConfig {
  if (key === "1") return { ...config, base1u: next };
  return { ...config, overrides: { ...config.overrides, [key]: next } };
}

function updateBoxInRule(
  rule: KeycapWidthRule,
  boxId: string,
  patch: Partial<KeycapGridBox>,
): KeycapWidthRule {
  return {
    ...rule,
    boxes: rule.boxes.map((b) => (b.id === boxId ? { ...b, ...patch } : b)),
  };
}

function addBoxToRule(rule: KeycapWidthRule, box: KeycapGridBox): KeycapWidthRule {
  return { ...rule, boxes: [...rule.boxes, box] };
}

function removeBoxFromRule(
  rule: KeycapWidthRule,
  boxId: string,
): KeycapWidthRule {
  return { ...rule, boxes: rule.boxes.filter((b) => b.id !== boxId) };
}

function computeCanvasWidthPx(widthU: number): number {
  return Math.round(Math.min(widthU, 2.75) * EDITOR_UNIT_PX);
}

function computeCellSize(rule: KeycapWidthRule): {
  cellW: number;
  cellH: number;
} {
  const canvasW = computeCanvasWidthPx(rule.widthU);
  return { cellW: canvasW / rule.cols, cellH: EDITOR_UNIT_PX / rule.rows };
}

function hAlignToJustify(a: GridHAlign): string {
  return a === "left" ? "flex-start" : a === "right" ? "flex-end" : "center";
}

function vAlignToAlign(a: GridVAlign): string {
  return a === "top" ? "flex-start" : a === "bottom" ? "flex-end" : "center";
}

/**
 * `N×N` 键帽网格排版器：真实 1:1 小/中/大键帽基准选择器、多键宽 `0.25u` 规则管理、
 * Pointer Events 拖拽移动与右下角专属缩放手柄、按 `画布像素 / 1u像素` 等比放大实时预览、
 * 顶层字体/字重/字号与单框九向对齐/删除保护。
 */
export function KeycapGridDesigner({
  value,
  keyboardScale,
  systemFonts,
  onChange,
  onChangeKeyboardScale,
  onReset,
  boxInspectorHost,
}: KeycapGridDesignerProps) {
  const locale = useLocale();
  const t = (zh: string, en: string) => pickText(locale, zh, en);

  const [activeWidthKey, setActiveWidthKey] = useState<string>("1");
  const [selectedBoxId, setSelectedBoxId] = useState<string | null>(null);
  const [focusedKind, setFocusedKind] = useState<KeycapElementKind>("label");
  const [customWidthDraft, setCustomWidthDraft] = useState<string>("");
  const [customWidthError, setCustomWidthError] = useState<string | null>(null);
  const [dragGhost, setDragGhost] = useState<{
    readonly kind: KeycapElementKind;
    readonly x: number;
    readonly y: number;
  } | null>(null);

  const dragRef = useRef<DragState>(null);
  const cardDragRef = useRef<{
    kind: KeycapElementKind;
    pointerId: number;
  } | null>(null);
  const boxIdSeqRef = useRef<number>(0);
  const boxInspectorRef = useRef<HTMLDivElement | null>(null);

  // 选中方框后，若属性面板不在可视范围内则自动滚动到它
  useEffect(() => {
    if (!selectedBoxId) return;
    const node = boxInspectorRef.current;
    if (!node || typeof node.scrollIntoView !== "function") return;
    const rect = node.getBoundingClientRect();
    const outOfView =
      rect.bottom <= 0 ||
      rect.top >= (typeof window !== "undefined" ? window.innerHeight : 800);
    if (outOfView) {
      node.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
  }, [selectedBoxId, boxInspectorHost]);

  const activeRule = resolveActiveRule(value, activeWidthKey);
  const overrideKeys = Object.keys(value.overrides);
  const selectedBox = selectedBoxId
    ? (activeRule.boxes.find((b) => b.id === selectedBoxId) ?? null)
    : null;

  const unitPx = resolveKeyboardUnitPx(keyboardScale);
  const zoom = EDITOR_UNIT_PX / unitPx;
  const canvasWidthPx = computeCanvasWidthPx(activeRule.widthU);

  const hAlignOptions: readonly { value: GridHAlign; label: string }[] = [
    { value: "left", label: t("左", "Left") },
    { value: "center", label: t("中", "Center") },
    { value: "right", label: t("右", "Right") },
  ];
  const vAlignOptions: readonly { value: GridVAlign; label: string }[] = [
    { value: "top", label: t("上", "Top") },
    { value: "middle", label: t("中", "Middle") },
    { value: "bottom", label: t("下", "Bottom") },
  ];
  const weightOptions = FONT_WEIGHTS.map((w) => ({
    value: String(w),
    label: String(w),
  }));
  const gridRangeOptions = GRID_RANGE.map((n) => ({
    value: String(n),
    label: String(n),
  }));

  function nextBoxId(kind: KeycapElementKind): string {
    boxIdSeqRef.current += 1;
    return `${kind}-box-${boxIdSeqRef.current}`;
  }

  function elementLabel(kind: KeycapElementKind): string {
    return kind === "label"
      ? t("键值", "Label")
      : kind === "symbol"
        ? t("符号", "Symbol")
        : t("描述", "Action");
  }

  function widthErrorText(reason: WidthErrorReason): string {
    switch (reason) {
      case "too-small":
        return t("键宽不能小于 1.25u", "Width must be at least 1.25u");
      case "too-large":
        return t("键宽不能大于 10u", "Width must be at most 10u");
      case "invalid-step":
        return t(
          "键宽必须为 0.25u 的整数倍",
          "Width must be a multiple of 0.25u",
        );
      case "reserved-1u":
        return t(
          "1u 为默认基准，无需新建",
          "1u is the default base; no need to create",
        );
      case "duplicate":
        return t("该键宽规则已存在", "This width rule already exists");
    }
  }

  function emitRule(next: KeycapWidthRule): void {
    onChange(replaceRule(value, activeWidthKey, next));
  }

  function tryCreateBoxAt(
    col: number,
    row: number,
    kind: KeycapElementKind,
  ): void {
    const candidate = { col, row, colSpan: 1, rowSpan: 1 };
    if (activeRule.boxes.some((b) => boxesOverlap(candidate, b))) return;
    const id = nextBoxId(kind);
    const newBox: KeycapGridBox = {
      id,
      kind,
      col,
      row,
      colSpan: 1,
      rowSpan: 1,
      hAlign: "center",
      vAlign: "middle",
    };
    emitRule(addBoxToRule(activeRule, newBox));
    setSelectedBoxId(id);
    setFocusedKind(kind);
  }

  function handleCellClick(col: number, row: number): void {
    tryCreateBoxAt(col, row, focusedKind);
  }

  function applyBoxEdit(nextBox: KeycapGridBox): void {
    if (nextBox.col < 0 || nextBox.row < 0) return;
    if (nextBox.colSpan < 1 || nextBox.rowSpan < 1) return;
    if (nextBox.col + nextBox.colSpan > activeRule.cols) return;
    if (nextBox.row + nextBox.rowSpan > activeRule.rows) return;
    const overlaps = activeRule.boxes.some(
      (b) => b.id !== nextBox.id && boxesOverlap(nextBox, b),
    );
    if (overlaps) return;
    emitRule(updateBoxInRule(activeRule, nextBox.id, nextBox));
  }

  function handlePresetClick(widthU: number): void {
    const key = formatWidthRuleKey(widthU);
    if (value.overrides[key]) {
      setActiveWidthKey(key);
      setCustomWidthError(null);
      return;
    }
    const cloned: KeycapWidthRule = { ...value.base1u, widthU };
    onChange({
      ...value,
      overrides: { ...value.overrides, [key]: cloned },
    });
    setActiveWidthKey(key);
    setCustomWidthError(null);
  }

  function handleCreateCustom(): void {
    const widthU = Number(customWidthDraft);
    const result = validateCustomKeyWidthU(widthU, overrideKeys);
    if (!result.ok) {
      setCustomWidthError(widthErrorText(result.reason));
      return;
    }
    const cloned: KeycapWidthRule = { ...value.base1u, widthU };
    onChange({
      ...value,
      overrides: { ...value.overrides, [result.key]: cloned },
    });
    setActiveWidthKey(result.key);
    setCustomWidthDraft("");
    setCustomWidthError(null);
  }

  function handleDeleteWidth(): void {
    if (activeWidthKey === "1") return;
    const nextOverrides = { ...value.overrides };
    delete nextOverrides[activeWidthKey];
    onChange({ ...value, overrides: nextOverrides });
    setActiveWidthKey("1");
    setSelectedBoxId(null);
  }

  function handleChangeCols(nextCols: number): void {
    if (nextCols === activeRule.cols) return;
    if (layoutFits(activeRule.boxes, nextCols, activeRule.rows)) {
      emitRule({ ...activeRule, cols: nextCols });
    } else {
      emitRule(buildDefaultLayout(activeRule.widthU, nextCols, activeRule.rows));
    }
    setSelectedBoxId(null);
  }

  function handleChangeRows(nextRows: number): void {
    if (nextRows === activeRule.rows) return;
    if (layoutFits(activeRule.boxes, activeRule.cols, nextRows)) {
      emitRule({ ...activeRule, rows: nextRows });
    } else {
      emitRule(buildDefaultLayout(activeRule.widthU, activeRule.cols, nextRows));
    }
    setSelectedBoxId(null);
  }

  function handleFamilyChange(family: string): void {
    onChange({
      ...value,
      elements: {
        ...value.elements,
        [focusedKind]: { ...value.elements[focusedKind], family },
      },
    });
  }

  function handleWeightChange(next: string): void {
    const weight = FONT_WEIGHTS.find((f) => String(f) === next) ?? 400;
    onChange({
      ...value,
      elements: {
        ...value.elements,
        [focusedKind]: { ...value.elements[focusedKind], weight },
      },
    });
  }

  function handleSizeChange(e: ChangeEvent<HTMLInputElement>): void {
    const sizePx = clampInt(Number(e.target.value), 8, 18);
    onChange({
      ...value,
      elements: {
        ...value.elements,
        [focusedKind]: { ...value.elements[focusedKind], sizePx },
      },
    });
  }

  function handleDeleteBox(): void {
    if (!selectedBox) return;
    const result = canDeleteKeycapGridBox(activeRule, selectedBox.id);
    if (!result.allowed) return;
    emitRule(removeBoxFromRule(activeRule, selectedBox.id));
    setSelectedBoxId(null);
  }

  function startMove(e: ReactPointerEvent<HTMLDivElement>, box: KeycapGridBox): void {
    if (typeof e.button === "number" && e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    setSelectedBoxId(box.id);
    const el = e.currentTarget;
    try {
      el.setPointerCapture?.(e.pointerId);
    } catch {
      // pointer capture unavailable — fallback to window-level tracking
    }
    dragRef.current = {
      mode: "move",
      boxId: box.id,
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      originCol: box.col,
      originRow: box.row,
    };
    setDragGhost({ kind: box.kind, x: e.clientX, y: e.clientY });
  }

  function startResize(
    e: ReactPointerEvent<HTMLDivElement>,
    box: KeycapGridBox,
  ): void {
    if (e.button !== 0) return;
    e.stopPropagation();
    setSelectedBoxId(box.id);
    const el = e.currentTarget;
    try {
      el.setPointerCapture?.(e.pointerId);
    } catch {
      // ignore
    }
    dragRef.current = {
      mode: "resize",
      boxId: box.id,
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      originColSpan: box.colSpan,
      originRowSpan: box.rowSpan,
    };
  }

  function handleBoxMove(e: ReactPointerEvent<HTMLDivElement>): void {
    const drag = dragRef.current;
    if (!drag || drag.mode !== "move") return;
    if (e.pointerId !== drag.pointerId) return;
    const box = activeRule.boxes.find((b) => b.id === drag.boxId);
    if (!box) return;
    setDragGhost({ kind: box.kind, x: e.clientX, y: e.clientY });
    const { cellW, cellH } = computeCellSize(activeRule);
    const deltaCol = Math.round((e.clientX - drag.startClientX) / cellW);
    const deltaRow = Math.round((e.clientY - drag.startClientY) / cellH);
    const targetCol = clampInt(drag.originCol + deltaCol, 0, activeRule.cols - box.colSpan);
    const targetRow = clampInt(drag.originRow + deltaRow, 0, activeRule.rows - box.rowSpan);
    if (targetCol === box.col && targetRow === box.row) return;
    const candidate = {
      col: targetCol,
      row: targetRow,
      colSpan: box.colSpan,
      rowSpan: box.rowSpan,
    };
    if (activeRule.boxes.some((b) => b.id !== box.id && boxesOverlap(candidate, b))) {
      return;
    }
    emitRule(updateBoxInRule(activeRule, box.id, { col: targetCol, row: targetRow }));
  }

  function handleBoxResize(e: ReactPointerEvent<HTMLDivElement>): void {
    const drag = dragRef.current;
    if (!drag || drag.mode !== "resize") return;
    if (e.pointerId !== drag.pointerId) return;
    const box = activeRule.boxes.find((b) => b.id === drag.boxId);
    if (!box) return;
    const { cellW, cellH } = computeCellSize(activeRule);
    const deltaCol = Math.round((e.clientX - drag.startClientX) / cellW);
    const deltaRow = Math.round((e.clientY - drag.startClientY) / cellH);
    const targetColSpan = clampInt(drag.originColSpan + deltaCol, 1, activeRule.cols - box.col);
    const targetRowSpan = clampInt(drag.originRowSpan + deltaRow, 1, activeRule.rows - box.row);
    if (targetColSpan === box.colSpan && targetRowSpan === box.rowSpan) return;
    const candidate = {
      col: box.col,
      row: box.row,
      colSpan: targetColSpan,
      rowSpan: targetRowSpan,
    };
    if (activeRule.boxes.some((b) => b.id !== box.id && boxesOverlap(candidate, b))) {
      return;
    }
    emitRule(
      updateBoxInRule(activeRule, box.id, {
        colSpan: targetColSpan,
        rowSpan: targetRowSpan,
      }),
    );
  }

  function endDrag(e: ReactPointerEvent<HTMLDivElement>): void {
    const drag = dragRef.current;
    setDragGhost(null);
    if (!drag) return;
    if (e.pointerId !== drag.pointerId) return;
    const el = e.currentTarget;
    try {
      el.releasePointerCapture?.(e.pointerId);
    } catch {
      // ignore
    }
    dragRef.current = null;
  }

  function startCardDrag(
    e: ReactPointerEvent<HTMLButtonElement>,
    kind: KeycapElementKind,
  ): void {
    if (typeof e.button === "number" && e.button !== 0) return;
    e.preventDefault();
    setFocusedKind(kind);
    const el = e.currentTarget;
    try {
      el.setPointerCapture?.(e.pointerId);
    } catch {
      // ignore
    }
    cardDragRef.current = { kind, pointerId: e.pointerId };
    setDragGhost({ kind, x: e.clientX, y: e.clientY });
  }

  function moveCardDrag(e: ReactPointerEvent<HTMLButtonElement>): void {
    const drag = cardDragRef.current;
    if (!drag || e.pointerId !== drag.pointerId) return;
    setDragGhost({ kind: drag.kind, x: e.clientX, y: e.clientY });
  }

  function endCardDrag(e: ReactPointerEvent<HTMLButtonElement>): void {
    const drag = cardDragRef.current;
    cardDragRef.current = null;
    setDragGhost(null);
    if (!drag) return;
    const el = e.currentTarget;
    try {
      el.releasePointerCapture?.(e.pointerId);
    } catch {
      // ignore
    }
    if (
      typeof document === "undefined" ||
      typeof document.elementFromPoint !== "function"
    ) {
      return;
    }
    const hit = document.elementFromPoint(e.clientX, e.clientY);
    const cell =
      hit instanceof Element
        ? hit.closest('[data-testid^="grid-cell-"]')
        : null;
    if (!cell) return;
    const testid = cell.getAttribute("data-testid") ?? "";
    const match = /^grid-cell-(\d+)-(\d+)$/.exec(testid);
    if (!match) return;
    const col = Number(match[1]);
    const row = Number(match[2]);
    tryCreateBoxAt(col, row, drag.kind);
  }

  function cancelCardDrag(e: ReactPointerEvent<HTMLButtonElement>): void {
    const drag = cardDragRef.current;
    cardDragRef.current = null;
    setDragGhost(null);
    if (!drag) return;
    try {
      e.currentTarget.releasePointerCapture?.(e.pointerId);
    } catch {
      // ignore
    }
  }

  const canDelete: {
    allowed: boolean;
    reason?: "last-label" | "last-action" | "not-found";
  } = selectedBox
    ? canDeleteKeycapGridBox(activeRule, selectedBox.id)
    : { allowed: false };
  const deleteTooltipLabel = canDelete.allowed
    ? t("删除该方框", "Delete this box")
    : canDelete.reason === "last-label"
      ? t("无法删除最后一个键值元素", "Cannot delete the last label element")
      : canDelete.reason === "last-action"
        ? t("无法删除最后一个描述元素", "Cannot delete the last action element")
        : t("无法删除该方框", "Cannot delete this box");

  const focusedTypo = value.elements[focusedKind];
  const focusedFontStack = formatCssFontStack(focusedTypo.family, "var(--qp-font-sans)");

  return (
    <div className="keycap-grid-designer space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h4 className="qp-section-title">
          {t("键帽网格排版器", "Keycap Grid Designer")}
        </h4>
        {onReset ? (
          <QuietButton
            size="sm"
            variant="ghost"
            data-testid="reset-designer"
            onClick={onReset}
          >
            {t("重置", "Reset")}
          </QuietButton>
        ) : null}
      </div>

      {/* ① 固定键盘基准尺寸（真实 1:1 键帽卡片） */}
      <section className="space-y-2">
        <div className="qp-caption">
          {t(
            "键盘基准尺寸（真实 1:1 键帽）",
            "Keyboard scale (real 1:1 keycap)",
          )}
        </div>
        <div className="flex flex-wrap items-start gap-2">
          {SCALE_PRESETS.map((s) => {
            const px = KEYBOARD_SCALE_UNIT_PX[s];
            const active = keyboardScale === s;
            const label =
              s === "small"
                ? t("小", "Small")
                : s === "medium"
                  ? t("中", "Medium")
                  : t("大", "Large");
            return (
              <button
                key={s}
                type="button"
                data-testid={`scale-preset-${s}`}
                onClick={() => onChangeKeyboardScale(s)}
                aria-pressed={active}
                className={`qp-btn qp-btn-sm ${active ? "qp-btn-primary" : "qp-btn-secondary"}`}
                style={{ flexDirection: "column", gap: 6, padding: "8px 12px" }}
              >
                <span
                  aria-hidden="true"
                  style={{
                    display: "block",
                    width: px,
                    height: px,
                    borderRadius: "var(--qp-radius-control)",
                    border: "1px solid var(--qp-border-default)",
                    backgroundColor: "var(--qp-bg-panel)",
                  }}
                />
                <span>
                  {label} ({px}px)
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* ② 键宽排版规则管理栏 */}
      <section className="space-y-2">
        <div className="qp-caption">
          {t("键宽排版规则", "Key width rules")}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            data-testid="width-tab-1"
            onClick={() => setActiveWidthKey("1")}
            aria-pressed={activeWidthKey === "1"}
            className={`qp-btn qp-btn-sm ${activeWidthKey === "1" ? "qp-btn-primary" : "qp-btn-secondary"}`}
          >
            {t("1u 默认基准", "1u default")}
          </button>
          {overrideKeys.map((key) => (
            <button
              key={key}
              type="button"
              data-testid={`width-tab-${key}`}
              onClick={() => setActiveWidthKey(key)}
              aria-pressed={activeWidthKey === key}
              className={`qp-btn qp-btn-sm ${activeWidthKey === key ? "qp-btn-primary" : "qp-btn-secondary"}`}
            >
              {key}u
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {COMMON_KEYCAP_WIDTH_PRESETS.map((widthU) => {
            const key = formatWidthRuleKey(widthU);
            const active = activeWidthKey === key;
            return (
              <button
                key={widthU}
                type="button"
                data-testid={`width-preset-${widthU}`}
                onClick={() => handlePresetClick(widthU)}
                aria-pressed={active}
                className={`qp-btn qp-btn-sm ${active ? "qp-btn-primary" : "qp-btn-secondary"}`}
              >
                {widthU}u
              </button>
            );
          })}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="number"
            step={0.25}
            min={1.25}
            max={10}
            className="qp-input qp-input-sm"
            style={{ width: 96 }}
            data-testid="custom-width-input"
            value={customWidthDraft}
            placeholder="1.5"
            onChange={(e) => {
              setCustomWidthDraft(e.target.value);
              if (customWidthError) setCustomWidthError(null);
            }}
            aria-label={t("自定义键宽", "Custom key width")}
          />
          <QuietButton
            size="sm"
            variant="secondary"
            data-testid="create-width-button"
            onClick={handleCreateCustom}
          >
            {t("新建键宽", "New width")}
          </QuietButton>
          {customWidthError ? (
            <span
              data-testid="custom-width-error"
              className="qp-caption"
              style={{ color: "var(--qp-status-danger)" }}
            >
              {customWidthError}
            </span>
          ) : null}
        </div>
        {activeWidthKey !== "1" ? (
          <QuietButton
            size="sm"
            variant="danger"
            data-testid="delete-width-button"
            onClick={handleDeleteWidth}
          >
            {t("删除当前键宽规则（恢复继承 1u）", "Delete current width rule (inherit 1u)")}
          </QuietButton>
        ) : null}
      </section>

      {/* ③ 网格阶数（cols × rows，范围 2..6） */}
      <section className="space-y-2">
        <div className="qp-caption">{t("网格阶数", "Grid order")}</div>
        <div className="flex flex-wrap items-end gap-4">
          <div className="flex flex-col gap-1">
            <label className="qp-field-label">{t("列数", "Columns")}</label>
            <QuietSegmented
              value={String(activeRule.cols)}
              options={gridRangeOptions}
              onChange={(v) => handleChangeCols(Number(v))}
              ariaLabel={t("列数", "Columns")}
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="qp-field-label">{t("行数", "Rows")}</label>
            <QuietSegmented
              value={String(activeRule.rows)}
              options={gridRangeOptions}
              onChange={(v) => handleChangeRows(Number(v))}
              ariaLabel={t("行数", "Rows")}
            />
          </div>
        </div>
      </section>

      {/* ④ 等比放大 N×N 交互网格画布 */}
      <section className="space-y-2">
        <div className="qp-caption">
          {t(
            "等比放大预览（拖拽方框移动 / 右下角手柄缩放 / 点击空白格新增）",
            "Zoomed preview (drag box to move / bottom-right handle to resize / click empty cell to add)",
          )}
        </div>
        <div
          data-testid="grid-canvas"
          className="relative overflow-hidden select-none"
          style={{
            width: canvasWidthPx,
            height: EDITOR_UNIT_PX,
            backgroundColor: "var(--qp-bg-subpanel)",
            borderRadius: "var(--qp-radius-control)",
            userSelect: "none",
          }}
        >
          {Array.from({ length: activeRule.rows }, (_, row) =>
            Array.from({ length: activeRule.cols }, (_, col) => {
              const occupied = activeRule.boxes.some(
                (b) =>
                  col >= b.col &&
                  col < b.col + b.colSpan &&
                  row >= b.row &&
                  row < b.row + b.rowSpan,
              );
              return (
                <div
                  key={`cell-${col}-${row}`}
                  data-testid={`grid-cell-${col}-${row}`}
                  onClick={() => handleCellClick(col, row)}
                  className="absolute"
                  style={{
                    left: `${(col / activeRule.cols) * 100}%`,
                    top: `${(row / activeRule.rows) * 100}%`,
                    width: `${(1 / activeRule.cols) * 100}%`,
                    height: `${(1 / activeRule.rows) * 100}%`,
                    border: "1px dashed var(--qp-border-subtle)",
                    cursor: occupied ? "default" : "pointer",
                  }}
                />
              );
            }),
          )}
          {activeRule.boxes.map((box) => {
            const typo = value.elements[box.kind];
            const fontSize = Math.round(typo.sizePx * zoom * 10) / 10;
            const fontFamily = formatCssFontStack(typo.family, "var(--qp-font-sans)");
            const isSelected = selectedBoxId === box.id;
            return (
              <div
                key={box.id}
                data-testid={`grid-box-${box.id}`}
                role="button"
                tabIndex={0}
                aria-label={`${elementLabel(box.kind)} (${box.col},${box.row}) ${box.colSpan}×${box.rowSpan}`}
                onPointerDown={(e) => startMove(e, box)}
                onPointerMove={handleBoxMove}
                onPointerUp={endDrag}
                onPointerCancel={endDrag}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setSelectedBoxId(box.id);
                  }
                }}
                className="absolute select-none"
                style={{
                  left: `${(box.col / activeRule.cols) * 100}%`,
                  top: `${(box.row / activeRule.rows) * 100}%`,
                  width: `${(box.colSpan / activeRule.cols) * 100}%`,
                  height: `${(box.rowSpan / activeRule.rows) * 100}%`,
                  border: `1px solid ${isSelected ? "var(--qp-accent-default)" : "var(--qp-border-default)"}`,
                  borderRadius: "var(--qp-radius-button)",
                  backgroundColor: "var(--qp-bg-panel)",
                  zIndex: 2,
                  display: "flex",
                  justifyContent: hAlignToJustify(box.hAlign),
                  alignItems: vAlignToAlign(box.vAlign),
                  padding: 4,
                  cursor: "move",
                  userSelect: "none",
                }}
              >
                {box.kind === "action" ? (
                  <span
                    style={{
                      fontSize,
                      fontFamily,
                      fontWeight: typo.weight,
                      lineHeight: 1.1,
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                    }}
                  >
                    <span>{t("显示", "Show")}</span>
                    <span>{t("隐藏", "Hide")}</span>
                  </span>
                ) : (
                  <span
                    style={{
                      fontSize,
                      fontFamily,
                      fontWeight: typo.weight,
                      lineHeight: 1.1,
                    }}
                  >
                    {box.kind === "label" ? "Q" : "!"}
                  </span>
                )}
                <div
                  data-testid={`grid-box-resize-${box.id}`}
                  onPointerDown={(e) => startResize(e, box)}
                  onPointerMove={handleBoxResize}
                  onPointerUp={endDrag}
                  onPointerCancel={endDrag}
                  className="absolute"
                  style={{
                    right: 0,
                    bottom: 0,
                    width: 14,
                    height: 14,
                    backgroundColor: "var(--qp-accent-default)",
                    borderRadius: 2,
                    cursor: "nwse-resize",
                    zIndex: 3,
                  }}
                  aria-hidden="true"
                />
              </div>
            );
          })}
        </div>
      </section>

      {/* ⑤ 双层属性编辑面板 */}
      <section className="space-y-3">
        <div className="qp-caption">
          {t("顶层元素（点击聚焦 / 拖入空白格新建）", "Top elements (click to focus / drag into empty cell to create)")}
        </div>
        <div className="flex flex-wrap gap-2">
          {(["label", "symbol", "action"] as const).map((kind) => {
            const typo = value.elements[kind];
            const fontFamily = formatCssFontStack(typo.family, "var(--qp-font-sans)");
            const isFocused = focusedKind === kind;
            const preview =
              kind === "label"
                ? "Q"
                : kind === "symbol"
                  ? "!"
                  : t("显示/隐藏", "Show/Hide");
            return (
              <button
                key={kind}
                type="button"
                data-testid={`element-card-${kind}`}
                onPointerDown={(e) => startCardDrag(e, kind)}
                onPointerMove={moveCardDrag}
                onPointerUp={endCardDrag}
                onPointerCancel={cancelCardDrag}
                aria-pressed={isFocused}
                className={`qp-btn select-none ${isFocused ? "qp-btn-primary" : "qp-btn-secondary"}`}
                style={{
                  flexDirection: "column",
                  gap: 4,
                  alignItems: "center",
                  justifyContent: "center",
                  minWidth: 84,
                  minHeight: 54,
                  height: "auto",
                  padding: "8px 14px",
                  userSelect: "none",
                }}
              >
                <span
                  style={{
                    fontFamily,
                    fontWeight: typo.weight,
                    fontSize: typo.sizePx,
                    lineHeight: 1.15,
                  }}
                >
                  {preview}
                </span>
                <span
                  className="text-[11px] font-medium leading-tight"
                  style={{
                    color: isFocused
                      ? "var(--qp-text-on-accent)"
                      : "var(--qp-text-secondary)",
                  }}
                >
                  {elementLabel(kind)}
                </span>
              </button>
            );
          })}
        </div>

        <div className="qp-subpanel-inset grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="flex min-w-0 flex-col gap-1">
            <label className="qp-field-label">{t("字体", "Font")}</label>
            <FontPickerInput
              ariaLabel={elementLabel(focusedKind)}
              value={focusedTypo.family}
              fonts={systemFonts ?? []}
              onChange={handleFamilyChange}
            />
          </div>
          <div className="flex min-w-0 flex-col gap-1">
            <QuietInput
              type="number"
              label={t("基准字号 (8-18 px)", "Base size (8-18 px)")}
              min={8}
              max={18}
              data-testid="element-size-input"
              value={focusedTypo.sizePx}
              onChange={handleSizeChange}
            />
          </div>
          <div className="flex min-w-0 flex-col gap-1 sm:col-span-2">
            <label className="qp-field-label">{t("字重", "Weight")}</label>
            <div
              data-testid="element-weight-segmented"
              className="flex flex-wrap items-center gap-3"
            >
              <QuietSegmented
                value={String(focusedTypo.weight)}
                options={weightOptions}
                onChange={handleWeightChange}
                ariaLabel={t("字重", "Weight")}
              />
              <span
                className="qp-caption"
                style={{
                  fontFamily: focusedFontStack,
                  fontWeight: focusedTypo.weight,
                  fontSize: focusedTypo.sizePx,
                }}
              >
                {t("预览", "Preview")}{" "}
                {focusedKind === "label"
                  ? "Q"
                  : focusedKind === "symbol"
                    ? "!"
                    : t("显示", "Show")}
              </span>
            </div>
          </div>
        </div>

        {selectedBox
          ? (() => {
              const panel = (
                <div
                  ref={boxInspectorRef}
                  data-testid="selected-box-inspector"
                  className={
                    boxInspectorHost
                      ? "qp-preview-sticky-panel qp-box-inspector-compact"
                      : "qp-subpanel-inset qp-box-inspector-compact"
                  }
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold">
                      {t("当前方框属性", "Selected box")}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <QuietTooltip label={deleteTooltipLabel} placement="top">
                        <QuietButton
                          variant="danger"
                          size="sm"
                          data-testid="delete-selected-grid-box"
                          disabled={!canDelete.allowed}
                          onClick={handleDeleteBox}
                        >
                          {t("删除方框", "Delete")}
                        </QuietButton>
                      </QuietTooltip>
                      <button
                        type="button"
                        aria-label={t("收起方框属性", "Close box properties")}
                        onClick={() => setSelectedBoxId(null)}
                        className="qp-icon-hit-btn"
                      >
                        <X size={13} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="flex min-w-0 flex-col gap-1">
                      <label className="qp-field-label">
                        {t("水平对齐", "H-align")}
                      </label>
                      <QuietSegmented
                        value={selectedBox.hAlign}
                        options={hAlignOptions}
                        onChange={(v) =>
                          applyBoxEdit({ ...selectedBox, hAlign: v })
                        }
                        ariaLabel={t("水平对齐", "Horizontal align")}
                      />
                    </div>
                    <div className="flex min-w-0 flex-col gap-1">
                      <label className="qp-field-label">
                        {t("垂直对齐", "V-align")}
                      </label>
                      <QuietSegmented
                        value={selectedBox.vAlign}
                        options={vAlignOptions}
                        onChange={(v) =>
                          applyBoxEdit({ ...selectedBox, vAlign: v })
                        }
                        ariaLabel={t("垂直对齐", "Vertical align")}
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                    <QuietInput
                      type="number"
                      label={t("列", "Col")}
                      min={0}
                      max={activeRule.cols - 1}
                      data-testid="box-col"
                      value={selectedBox.col}
                      onChange={(e) =>
                        applyBoxEdit({
                          ...selectedBox,
                          col: clampInt(
                            Number(e.target.value),
                            0,
                            activeRule.cols - 1,
                          ),
                        })
                      }
                    />
                    <QuietInput
                      type="number"
                      label={t("行", "Row")}
                      min={0}
                      max={activeRule.rows - 1}
                      data-testid="box-row"
                      value={selectedBox.row}
                      onChange={(e) =>
                        applyBoxEdit({
                          ...selectedBox,
                          row: clampInt(
                            Number(e.target.value),
                            0,
                            activeRule.rows - 1,
                          ),
                        })
                      }
                    />
                    <QuietInput
                      type="number"
                      label={t("列跨", "Col span")}
                      min={1}
                      max={activeRule.cols}
                      data-testid="box-colspan"
                      value={selectedBox.colSpan}
                      onChange={(e) =>
                        applyBoxEdit({
                          ...selectedBox,
                          colSpan: clampInt(
                            Number(e.target.value),
                            1,
                            activeRule.cols,
                          ),
                        })
                      }
                    />
                    <QuietInput
                      type="number"
                      label={t("行跨", "Row span")}
                      min={1}
                      max={activeRule.rows}
                      data-testid="box-rowspan"
                      value={selectedBox.rowSpan}
                      onChange={(e) =>
                        applyBoxEdit({
                          ...selectedBox,
                          rowSpan: clampInt(
                            Number(e.target.value),
                            1,
                            activeRule.rows,
                          ),
                        })
                      }
                    />
                  </div>
                </div>
              );
              return boxInspectorHost
                ? createPortal(panel, boxInspectorHost)
                : panel;
            })()
          : null}
      </section>
      {dragGhost ? (
        <div
          data-testid="grid-drag-ghost"
          aria-hidden="true"
          className="pointer-events-none fixed z-50 flex flex-col items-center justify-center rounded-md px-3 py-1.5 select-none"
          style={{
            left: dragGhost.x + 12,
            top: dragGhost.y + 12,
            border: "1.5px solid var(--qp-accent-default)",
            backgroundColor: "var(--qp-bg-panel)",
            color: "var(--qp-text-primary)",
            boxShadow: "var(--qp-shadow-overlay)",
            opacity: 0.92,
          }}
        >
          <span className="text-xs font-semibold">
            {dragGhost.kind === "label"
              ? "Q"
              : dragGhost.kind === "symbol"
                ? "!"
                : t("显示/隐藏", "Show/Hide")}
          </span>
          <span className="qp-caption">{elementLabel(dragGhost.kind)}</span>
        </div>
      ) : null}
    </div>
  );
}
