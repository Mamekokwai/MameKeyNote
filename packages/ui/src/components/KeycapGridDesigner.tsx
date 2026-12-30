import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { createPortal } from "react-dom";
import { Maximize2, Move, PlusSquare, RotateCcw, X } from "lucide-react";
import {
  boxesOverlap,
  canDeleteKeycapGridBox,
  COMMON_KEYCAP_WIDTH_PRESETS,
  DEFAULT_KEYCAP_GRID_CONFIG,
  formatWidthRuleKey,
  KEYBOARD_SCALE_UNIT_PX,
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
  /** 可选：当前键帽尺寸对应的默认网格配置（仅用于重置当前键帽尺寸，不影响其余两档） */
  readonly defaultGridForScale?: KeycapGridConfig;
  readonly onReset?: () => void;
  /** 可选：将「当前方框属性」面板传送渲染到右侧吸顶预览下方（仅选中方框时显示） */
  readonly boxInspectorHost?: HTMLElement | null;
}

/** 编辑器画布单 1u 高度紧凑固定为 136px，宽限制在 136–248px，元素文字按真实字号比例显示不放大。 */
const EDITOR_UNIT_PX = 136;
const EDITOR_MAX_CANVAS_W = 248;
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
  return Math.min(
    EDITOR_MAX_CANVAS_W,
    Math.max(EDITOR_UNIT_PX, Math.round(widthU * EDITOR_UNIT_PX)),
  );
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
  defaultGridForScale = DEFAULT_KEYCAP_GRID_CONFIG,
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
  const [undoState, setUndoState] = useState<{
    readonly prevConfig: KeycapGridConfig;
    readonly scopeLabel: string;
  } | null>(null);
  const undoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [dragGhost, setDragGhost] = useState<{
    readonly kind: KeycapElementKind;
    readonly x: number;
    readonly y: number;
  } | null>(null);

  useEffect(() => {
    return () => {
      if (undoTimerRef.current) {
        clearTimeout(undoTimerRef.current);
        undoTimerRef.current = null;
      }
    };
  }, []);

  function scheduleUndoBanner(prevConfig: KeycapGridConfig, scopeLabel: string): void {
    if (undoTimerRef.current) {
      clearTimeout(undoTimerRef.current);
    }
    setUndoState({ prevConfig, scopeLabel });
    undoTimerRef.current = setTimeout(() => {
      undoTimerRef.current = null;
      setUndoState(null);
    }, 6000);
  }

  function handleResetCurrentWidth(): void {
    const prev = value;
    const scaleLabel =
      keyboardScale === "small"
        ? t("小 (44px)", "Small (44px)")
        : keyboardScale === "medium"
          ? t("中 (54px)", "Medium (54px)")
          : t("大 (64px)", "Large (64px)");
    const defaultBase = defaultGridForScale.base1u;
    if (activeWidthKey === "1") {
      onChange({ ...value, base1u: defaultBase });
    } else {
      const targetWidthU = activeRule.widthU;
      onChange({
        ...value,
        overrides: {
          ...value.overrides,
          [activeWidthKey]: { ...defaultBase, widthU: targetWidthU },
        },
      });
    }
    setSelectedBoxId(null);
    scheduleUndoBanner(
      prev,
      t(
        `已恢复「${scaleLabel} · 仅 ${activeWidthKey}u 键宽」默认排布`,
        `Reset ${scaleLabel} (${activeWidthKey}u only) to default`,
      ),
    );
  }

  function handleResetAllWidthsForScale(): void {
    const prev = value;
    const scaleLabel =
      keyboardScale === "small"
        ? t("小 (44px)", "Small (44px)")
        : keyboardScale === "medium"
          ? t("中 (54px)", "Medium (54px)")
          : t("大 (64px)", "Large (64px)");
    if (onReset) {
      onReset();
    } else {
      onChange(defaultGridForScale);
    }
    setActiveWidthKey("1");
    setSelectedBoxId(null);
    scheduleUndoBanner(
      prev,
      t(
        `已恢复「${scaleLabel} · 全部键宽与字体」默认设置（不影响其余尺寸）`,
        `Reset all widths & typography for ${scaleLabel} (other sizes unchanged)`,
      ),
    );
  }

  function handleUndoReset(): void {
    if (!undoState) return;
    if (undoTimerRef.current) {
      clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
    onChange(undoState.prevConfig);
    setUndoState(null);
  }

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

  const canvasWidthPx = computeCanvasWidthPx(activeRule.widthU);

  function selectBox(box: KeycapGridBox): void {
    setSelectedBoxId(box.id);
    setFocusedKind(box.kind);
  }

  function handleBoxKeyDown(
    e: ReactKeyboardEvent<HTMLDivElement>,
    box: KeycapGridBox,
  ): void {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      selectBox(box);
      return;
    }
    if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      const check = canDeleteKeycapGridBox(activeRule, box.id);
      if (check.allowed) {
        emitRule(removeBoxFromRule(activeRule, box.id));
        setSelectedBoxId(null);
      }
      return;
    }
    const delta: Record<string, [number, number]> = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    };
    const move = delta[e.key];
    if (move) {
      e.preventDefault();
      selectBox(box);
      applyBoxEdit({
        ...box,
        col: clampInt(box.col + move[0], 0, activeRule.cols - box.colSpan),
        row: clampInt(box.row + move[1], 0, activeRule.rows - box.rowSpan),
      });
    }
  }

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
      ? t("按键", "Key")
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
    selectBox(box);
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
    selectBox(box);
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
      ? t("无法删除最后一个按键元素", "Cannot delete the last key element")
      : canDelete.reason === "last-action"
        ? t("无法删除最后一个描述元素", "Cannot delete the last action element")
        : t("无法删除该方框", "Cannot delete this box");

  const focusedTypo = value.elements[focusedKind];
  const focusedFontStack = formatCssFontStack(focusedTypo.family, "var(--qp-font-sans)");

  const selectedBoxInspectorPanel = selectedBox ? (
    <div
      ref={boxInspectorRef}
      data-testid="selected-box-inspector"
      className={
        boxInspectorHost
          ? "qp-preview-sticky-panel qp-box-inspector-compact"
          : "qp-subpanel-inset qp-box-inspector-compact min-w-[260px] flex-1"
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
            onChange={(v) => applyBoxEdit({ ...selectedBox, hAlign: v })}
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
            onChange={(v) => applyBoxEdit({ ...selectedBox, vAlign: v })}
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
              col: clampInt(Number(e.target.value), 0, activeRule.cols - 1),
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
              row: clampInt(Number(e.target.value), 0, activeRule.rows - 1),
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
              colSpan: clampInt(Number(e.target.value), 1, activeRule.cols),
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
              rowSpan: clampInt(Number(e.target.value), 1, activeRule.rows),
            })
          }
        />
      </div>
    </div>
  ) : null;

  return (
    <div className="keycap-grid-designer space-y-3">
      {/* 顶部全局影响说明 + 仅重置当前尺寸的恢复默认操作 */}
      <div className="qp-kgrid-header">
        <div className="min-w-0">
          <p className="qp-caption m-0">
            {t(
              "修改这里会影响所有键盘显示；仅作用于当前所选键帽尺寸，不影响其余两档。",
              "Changes here apply to all keyboards; scoped to the active keycap size only.",
            )}
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-1.5">
          <QuietButton
            size="sm"
            variant="secondary"
            data-testid="reset-current-width"
            onClick={handleResetCurrentWidth}
          >
            <RotateCcw size={12} aria-hidden="true" />
            {t(`恢复仅 ${activeWidthKey}u 默认`, `Reset ${activeWidthKey}u only`)}
          </QuietButton>
          <QuietButton
            size="sm"
            variant="secondary"
            data-testid="reset-designer"
            onClick={handleResetAllWidthsForScale}
          >
            {t("恢复当前尺寸全部键宽", "Reset all widths (this size)")}
          </QuietButton>
        </div>
      </div>

      {undoState ? (
        <div
          role="status"
          data-testid="designer-undo-banner"
          className="qp-kgrid-undo-bar"
        >
          <span className="min-w-0 flex-1 truncate">{undoState.scopeLabel}</span>
          <QuietButton
            size="sm"
            variant="primary"
            data-testid="designer-undo-button"
            onClick={handleUndoReset}
          >
            {t("撤销", "Undo")}
          </QuietButton>
        </div>
      ) : null}

      {/* ① 键帽与键宽 */}
      <section className="qp-kgrid-step-card">
        <div className="qp-kgrid-step-title">
          <span className="qp-kgrid-step-num" aria-hidden="true">1</span>
          <span>{t("键帽与键宽", "Keycap Scale & Width")}</span>
        </div>

        <div className="space-y-1.5">
          <div className="qp-caption">
            {t("基准尺寸（真实 1:1 键帽，三档属性独立）", "Base scale (real 1:1 keycap, independent per size)")}
          </div>
          <div className="qp-kgrid-scale-grid">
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
                  className={`qp-kgrid-scale-card${active ? " qp-kgrid-scale-card-active" : ""}`}
                >
                  <span className="qp-kgrid-scale-thumb-slot" aria-hidden="true">
                    <span
                      style={{
                        display: "block",
                        width: px,
                        height: px,
                        borderRadius: "var(--qp-radius-control)",
                        border: active
                          ? "1.5px solid var(--qp-accent-default)"
                          : "1px solid var(--qp-border-strong)",
                        backgroundColor: "var(--qp-bg-control)",
                      }}
                    />
                  </span>
                  <span className="text-[11px] font-medium leading-none">
                    {label} ({px}px)
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2">
          <div className="qp-caption">
            {t("当前编辑的键宽", "Editing key width")}
          </div>
          <div className="qp-kgrid-seg-wrap">
            <button
              type="button"
              data-testid="width-tab-1"
              onClick={() => setActiveWidthKey("1")}
              aria-pressed={activeWidthKey === "1"}
              className={`qp-btn qp-btn-sm ${activeWidthKey === "1" ? "qp-btn-primary" : "qp-btn-secondary"}`}
            >
              {t("1u 默认基准", "1u default")}
            </button>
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
            {overrideKeys
              .filter(
                (key) =>
                  !COMMON_KEYCAP_WIDTH_PRESETS.some(
                    (w) => formatWidthRuleKey(w) === key,
                  ),
              )
              .map((key) => (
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
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="number"
              step={0.25}
              min={1.25}
              max={10}
              className="qp-input qp-input-sm"
              style={{ width: 148 }}
              data-testid="custom-width-input"
              value={customWidthDraft}
              placeholder={t("自定义宽度，单位 u", "Custom width in u")}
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
            {activeWidthKey !== "1" ? (
              <QuietButton
                size="sm"
                variant="danger"
                data-testid="delete-width-button"
                onClick={handleDeleteWidth}
              >
                {t("删除此键宽（恢复继承 1u）", "Delete width (inherit 1u)")}
              </QuietButton>
            ) : null}
            {customWidthError ? (
              <span
                role="alert"
                data-testid="custom-width-error"
                className="qp-caption"
                style={{ color: "var(--qp-status-danger)" }}
              >
                {customWidthError}
              </span>
            ) : null}
          </div>
        </div>
      </section>

      {/* ② 摆放元素（网格阶数 + 真实比例画布 + 当前元素） */}
      <section className="qp-kgrid-step-card">
        <div className="qp-kgrid-step-title">
          <span className="qp-kgrid-step-num" aria-hidden="true">2</span>
          <span>{t("摆放元素", "Arrange Elements")}</span>
        </div>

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

        <div className="qp-kgrid-hints" aria-label={t("画布操作提示", "Canvas shortcuts")}>
          <span className="qp-kgrid-hint-item">
            <Move size={12} aria-hidden="true" />
            {t("拖拽方框移动（或方向键微调）", "Drag or use arrows to move")}
          </span>
          <span className="qp-kgrid-hint-item">
            <Maximize2 size={12} aria-hidden="true" />
            {t("拖右下圆点缩放", "Drag corner dot to resize")}
          </span>
          <span className="qp-kgrid-hint-item">
            <PlusSquare size={12} aria-hidden="true" />
            {t("点空白格新增当前元素", "Click empty cell to add")}
          </span>
        </div>

        <div className="flex flex-wrap items-start gap-3">
          <div
            data-testid="grid-canvas"
            className="relative shrink-0 overflow-hidden select-none"
            style={{
              width: canvasWidthPx,
              height: EDITOR_UNIT_PX,
              backgroundColor: "var(--qp-bg-panel)",
              border: "1px solid var(--qp-border-default)",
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
                      border: "1px dashed var(--qp-border-default)",
                      cursor: occupied ? "default" : "cell",
                    }}
                  />
                );
              }),
            )}
            {activeRule.boxes.map((box) => {
              const typo = value.elements[box.kind];
              const fontFamily = formatCssFontStack(typo.family, "var(--qp-font-sans)");
              const isSelected = selectedBoxId === box.id;
              return (
                <div
                  key={box.id}
                  data-testid={`grid-box-${box.id}`}
                  role="button"
                  tabIndex={0}
                  aria-pressed={isSelected}
                  aria-label={`${elementLabel(box.kind)} (${box.col},${box.row}) ${box.colSpan}×${box.rowSpan}`}
                  onPointerDown={(e) => startMove(e, box)}
                  onPointerMove={handleBoxMove}
                  onPointerUp={endDrag}
                  onPointerCancel={endDrag}
                  onKeyDown={(e) => handleBoxKeyDown(e, box)}
                  className="absolute select-none"
                  style={{
                    left: `${(box.col / activeRule.cols) * 100}%`,
                    top: `${(box.row / activeRule.rows) * 100}%`,
                    width: `${(box.colSpan / activeRule.cols) * 100}%`,
                    height: `${(box.rowSpan / activeRule.rows) * 100}%`,
                    border: `${isSelected ? "1.5px" : "1px"} solid ${isSelected ? "var(--qp-accent-default)" : "var(--qp-border-strong)"}`,
                    borderRadius: "var(--qp-radius-button)",
                    backgroundColor: isSelected
                      ? "var(--qp-accent-muted)"
                      : "var(--qp-bg-control)",
                    zIndex: isSelected ? 3 : 2,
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
                        fontSize: typo.sizePx,
                        fontFamily,
                        fontWeight: typo.weight,
                        lineHeight: 1.15,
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
                        fontSize: typo.sizePx,
                        fontFamily,
                        fontWeight: typo.weight,
                        lineHeight: 1.15,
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
                    className={`qp-kgrid-handle${isSelected ? " qp-kgrid-handle-selected" : ""}`}
                    aria-hidden="true"
                  />
                </div>
              );
            })}
          </div>
          {!boxInspectorHost ? selectedBoxInspectorPanel : null}
        </div>
      </section>

      {/* ③ 样式（当前元素选择 + 字体、字号滑块、字重） */}
      <section className="qp-kgrid-step-card">
        <div className="qp-kgrid-step-title">
          <span className="qp-kgrid-step-num" aria-hidden="true">3</span>
          <span>
            {t(`样式（${elementLabel(focusedKind)}）`, `Style (${elementLabel(focusedKind)})`)}
          </span>
        </div>

        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="qp-field-label">
              {t("当前元素", "Current element")}
            </span>
            <span className="qp-caption">
              {selectedBox
                ? t(
                    `已选中画布中的「${elementLabel(selectedBox.kind)}」方框（方向键移动 / Delete 删除）`,
                    `Selected "${elementLabel(selectedBox.kind)}" box (arrows to move, Delete to remove)`,
                  )
                : t(
                    "未选中画布方框：点击画布元素调整对齐，或点空白格新增当前元素",
                    "No box selected: click a box to edit alignment, or click an empty cell to add",
                  )}
            </span>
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
              const desc =
                kind === "label"
                  ? t("物理键名", "Key label")
                  : kind === "symbol"
                    ? t("副符号", "Sub-symbol")
                    : t("动作名称", "Action text");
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
                    gap: 3,
                    alignItems: "center",
                    justifyContent: "center",
                    minWidth: 96,
                    minHeight: 58,
                    height: "auto",
                    padding: "7px 12px",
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
                        : "var(--qp-text-primary)",
                    }}
                  >
                    {elementLabel(kind)} · {desc}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="flex min-w-0 flex-col gap-1">
            <label className="qp-field-label">{t("字体", "Font")}</label>
            <FontPickerInput
              ariaLabel={elementLabel(focusedKind)}
              value={focusedTypo.family}
              placeholder={t("默认字体", "Default font")}
              fonts={systemFonts ?? []}
              onChange={handleFamilyChange}
            />
          </div>
          <div className="flex min-w-0 flex-col gap-1">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="kgrid-element-size" className="qp-field-label">
                {t("基准字号", "Base size")}
              </label>
              <span className="qp-caption qp-mono tabular-nums">
                {focusedTypo.sizePx}px
              </span>
            </div>
            <input
              id="kgrid-element-size"
              type="range"
              min={8}
              max={18}
              step={1}
              data-testid="element-size-input"
              value={focusedTypo.sizePx}
              onChange={handleSizeChange}
              aria-label={t("基准字号 (8-18 px)", "Base size (8-18 px)")}
              className="qp-kgrid-neutral-range mt-1.5 w-full"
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

        {boxInspectorHost && selectedBoxInspectorPanel
          ? createPortal(selectedBoxInspectorPanel, boxInspectorHost)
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
