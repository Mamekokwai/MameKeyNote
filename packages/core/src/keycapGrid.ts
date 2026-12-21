/**
 * 固定 `1u` 基准尺寸与 `N×N` 键帽等分网格排版模型。
 * 网格坐标基于 `col/cols` 与 `row/rows` 百分比等分，天然适配任意 `u` 宽键帽。
 */

export type KeyboardScalePreset = "small" | "medium" | "large";

export const KEYBOARD_SCALE_UNIT_PX: Readonly<
  Record<KeyboardScalePreset, number>
> = {
  small: 44,
  medium: 54,
  large: 64,
};

export function resolveKeyboardUnitPx(scale?: KeyboardScalePreset): number {
  if (scale === "small" || scale === "medium" || scale === "large") {
    return KEYBOARD_SCALE_UNIT_PX[scale];
  }
  return KEYBOARD_SCALE_UNIT_PX.medium;
}

export type KeycapElementKind = "label" | "symbol" | "action";
export type GridHAlign = "left" | "center" | "right";
export type GridVAlign = "top" | "middle" | "bottom";
export type FontWeightValue = 300 | 400 | 500 | 600 | 700;

export interface KeycapElementTypography {
  readonly family: string;
  readonly weight: FontWeightValue;
  readonly sizePx: number;
}

export interface KeycapGridBox {
  readonly id: string;
  readonly kind: KeycapElementKind;
  readonly col: number;
  readonly row: number;
  readonly colSpan: number;
  readonly rowSpan: number;
  readonly hAlign: GridHAlign;
  readonly vAlign: GridVAlign;
}

export interface KeycapWidthRule {
  readonly widthU: number;
  readonly cols: number;
  readonly rows: number;
  readonly boxes: readonly KeycapGridBox[];
}

export interface KeycapGridConfig {
  readonly elements: Readonly<Record<KeycapElementKind, KeycapElementTypography>>;
  readonly base1u: KeycapWidthRule;
  readonly overrides: Readonly<Record<string, KeycapWidthRule>>;
}

export const DEFAULT_KEYCAP_GRID_CONFIG: KeycapGridConfig = {
  elements: {
    label: { family: "", weight: 600, sizePx: 12 },
    symbol: { family: "", weight: 500, sizePx: 10 },
    action: { family: "", weight: 700, sizePx: 11 },
  },
  base1u: {
    widthU: 1,
    cols: 3,
    rows: 3,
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
        col: 2,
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
        colSpan: 3,
        rowSpan: 2,
        hAlign: "center",
        vAlign: "middle",
      },
    ],
  },
  overrides: {},
};

export const COMMON_KEYCAP_WIDTH_PRESETS = [
  1.25, 1.5, 1.75, 2, 2.25, 2.75, 6.25,
] as const;

export function formatWidthRuleKey(widthU: number): string {
  return `${widthU}`;
}

export type ValidateWidthUResult =
  | { ok: true; key: string }
  | {
      ok: false;
      reason: "too-small" | "too-large" | "invalid-step" | "reserved-1u" | "duplicate";
    };

/**
 * 校验自定义键宽（单位 u）：1.25 <= widthU <= 10，严格 0.25u 步长，1u 保留，
 * 且不得与 existingKeys 重复。
 */
export function validateCustomKeyWidthU(
  widthU: number,
  existingKeys?: readonly string[],
): ValidateWidthUResult {
  const key = formatWidthRuleKey(widthU);
  if (!Number.isFinite(widthU)) {
    return { ok: false, reason: "invalid-step" };
  }
  if (widthU === 1) {
    return { ok: false, reason: "reserved-1u" };
  }
  if (widthU < 1.25) {
    return { ok: false, reason: "too-small" };
  }
  if (widthU > 10) {
    return { ok: false, reason: "too-large" };
  }
  if (Math.abs(widthU * 4 - Math.round(widthU * 4)) >= 1e-6) {
    return { ok: false, reason: "invalid-step" };
  }
  if (existingKeys?.includes(key)) {
    return { ok: false, reason: "duplicate" };
  }
  return { ok: true, key };
}

export function boxesOverlap(
  a: Pick<KeycapGridBox, "col" | "row" | "colSpan" | "rowSpan">,
  b: Pick<KeycapGridBox, "col" | "row" | "colSpan" | "rowSpan">,
): boolean {
  return (
    a.col < b.col + b.colSpan &&
    b.col < a.col + a.colSpan &&
    a.row < b.row + b.rowSpan &&
    b.row < a.row + a.rowSpan
  );
}

export function validateKeycapWidthRule(
  rule: KeycapWidthRule,
): { ok: boolean; errors: string[] } {
  const errors: string[] = [];
  const { cols, rows, boxes } = rule;

  if (!Number.isInteger(cols) || cols < 2 || cols > 6) {
    errors.push("cols 必须在 2..6 的整数范围内");
  }
  if (!Number.isInteger(rows) || rows < 2 || rows > 6) {
    errors.push("rows 必须在 2..6 的整数范围内");
  }

  for (const box of boxes) {
    if (!Number.isInteger(box.col) || box.col < 0 || box.row < 0) {
      errors.push(`box "${box.id}" 坐标为负或非整数`);
    }
    if (
      !Number.isInteger(box.colSpan) ||
      box.colSpan < 1 ||
      box.col + box.colSpan > cols
    ) {
      errors.push(`box "${box.id}" 列跨超出界`);
    }
    if (
      !Number.isInteger(box.rowSpan) ||
      box.rowSpan < 1 ||
      box.row + box.rowSpan > rows
    ) {
      errors.push(`box "${box.id}" 行跨超出界`);
    }
  }

  for (let i = 0; i < boxes.length; i += 1) {
    for (let j = i + 1; j < boxes.length; j += 1) {
      if (boxesOverlap(boxes[i]!, boxes[j]!)) {
        errors.push(`box "${boxes[i]!.id}" 与 "${boxes[j]!.id}" 重叠`);
      }
    }
  }

  const labelCount = boxes.filter((b) => b.kind === "label").length;
  const actionCount = boxes.filter((b) => b.kind === "action").length;
  if (labelCount < 1) {
    errors.push("至少需要 1 个 label 框");
  }
  if (actionCount < 1) {
    errors.push("至少需要 1 个 action 框");
  }

  return { ok: errors.length === 0, errors };
}

export function canDeleteKeycapGridBox(
  rule: KeycapWidthRule,
  boxId: string,
): { allowed: boolean; reason?: "last-label" | "last-action" | "not-found" } {
  const box = rule.boxes.find((b) => b.id === boxId);
  if (!box) {
    return { allowed: false, reason: "not-found" };
  }
  const remaining = rule.boxes.filter((b) => b.id !== boxId);
  if (box.kind === "label" && !remaining.some((b) => b.kind === "label")) {
    return { allowed: false, reason: "last-label" };
  }
  if (box.kind === "action" && !remaining.some((b) => b.kind === "action")) {
    return { allowed: false, reason: "last-action" };
  }
  return { allowed: true };
}

/**
 * 优先精确匹配 overrides[formatWidthRuleKey(widthU)]，未配置时回退 base1u。
 */
export function resolveWidthRuleForKey(
  config: KeycapGridConfig,
  widthU: number,
): KeycapWidthRule {
  return config.overrides[formatWidthRuleKey(widthU)] ?? config.base1u;
}

export interface EffectiveGridBox extends KeycapGridBox {
  readonly leftPct: number;
  readonly topPct: number;
  readonly widthPct: number;
  readonly heightPct: number;
}

function columnOccupiedByOthers(
  kept: readonly KeycapGridBox[],
  exclude: KeycapGridBox,
  col: number,
  rowStart: number,
  rowEnd: number,
): boolean {
  for (const b of kept) {
    if (b === exclude) continue;
    if (col >= b.col && col < b.col + b.colSpan) {
      if (b.row < rowEnd && rowStart < b.row + b.rowSpan) {
        return true;
      }
    }
  }
  return false;
}

/**
 * 计算有效网格方框（含百分比坐标），并做「同行空闲自动延展」：
 * - 无副符号时过滤 symbol 空框，无操作时过滤 action 空框；
 * - label 框向右侧（hAlign === "right" 时向左）吞并同一行跨度上的空闲列，
 *   保护 PrtSc / PgUp / Tab / Backspace 等无副符号键不被截断。
 */
export function resolveEffectiveGridBoxes(
  rule: KeycapWidthRule,
  activeContent: { hasSymbol: boolean; hasAction: boolean },
): ReadonlyArray<EffectiveGridBox> {
  const { cols, rows } = rule;

  const kept = rule.boxes.filter((box) => {
    if (box.kind === "symbol" && !activeContent.hasSymbol) return false;
    if (box.kind === "action" && !activeContent.hasAction) return false;
    return true;
  });

  const result: EffectiveGridBox[] = kept.map((box) => {
    let colStart = box.col;
    let colSpan = box.colSpan;

    if (box.kind === "label") {
      const rowStart = box.row;
      const rowEnd = box.row + box.rowSpan;
      if (box.hAlign === "right") {
        let c = box.col - 1;
        while (c >= 0 && !columnOccupiedByOthers(kept, box, c, rowStart, rowEnd)) {
          colSpan += 1;
          colStart = c;
          c -= 1;
        }
      } else {
        let c = box.col + box.colSpan;
        while (c < cols && !columnOccupiedByOthers(kept, box, c, rowStart, rowEnd)) {
          colSpan += 1;
          c += 1;
        }
      }
    }

    return {
      ...box,
      col: colStart,
      colSpan,
      leftPct: (colStart / cols) * 100,
      topPct: (box.row / rows) * 100,
      widthPct: (colSpan / cols) * 100,
      heightPct: (box.rowSpan / rows) * 100,
    };
  });

  return result;
}

const FONT_WEIGHTS: readonly FontWeightValue[] = [300, 400, 500, 600, 700];

/**
 * 非法或缺失时安全回退 DEFAULT_KEYCAP_GRID_CONFIG；合法配置按字段合并。
 */
export function normalizeKeycapGridConfig(raw: unknown): KeycapGridConfig {
  if (typeof raw !== "object" || raw === null) {
    return DEFAULT_KEYCAP_GRID_CONFIG;
  }
  const candidate = raw as {
    elements?: unknown;
    base1u?: unknown;
    overrides?: unknown;
  };

  if (typeof candidate.base1u !== "object" || candidate.base1u === null) {
    return DEFAULT_KEYCAP_GRID_CONFIG;
  }
  const base1u = candidate.base1u as KeycapWidthRule;
  if (!validateKeycapWidthRule(base1u).ok) {
    return DEFAULT_KEYCAP_GRID_CONFIG;
  }

  const elements: Record<KeycapElementKind, KeycapElementTypography> = {
    ...DEFAULT_KEYCAP_GRID_CONFIG.elements,
  };
  const rawElements = candidate.elements;
  if (typeof rawElements === "object" && rawElements !== null) {
    const re = rawElements as Partial<Record<KeycapElementKind, unknown>>;
    for (const kind of ["label", "symbol", "action"] as const) {
      const t = re[kind];
      if (typeof t === "object" && t !== null) {
        const typo = t as Partial<KeycapElementTypography>;
        elements[kind] = {
          family:
            typeof typo.family === "string"
              ? typo.family
              : elements[kind].family,
          weight:
            typeof typo.weight === "number" && FONT_WEIGHTS.includes(typo.weight)
              ? (typo.weight as FontWeightValue)
              : elements[kind].weight,
          sizePx:
            typeof typo.sizePx === "number" && Number.isFinite(typo.sizePx)
              ? typo.sizePx
              : elements[kind].sizePx,
        };
      }
    }
  }

  const overrides: Record<string, KeycapWidthRule> = {};
  const rawOverrides = candidate.overrides;
  if (typeof rawOverrides === "object" && rawOverrides !== null) {
    for (const [key, val] of Object.entries(
      rawOverrides as Record<string, unknown>,
    )) {
      if (typeof val === "object" && val !== null) {
        const ruleVal = val as KeycapWidthRule;
        if (validateKeycapWidthRule(ruleVal).ok) {
          overrides[key] = ruleVal;
        }
      }
    }
  }

  return { elements, base1u, overrides };
}
