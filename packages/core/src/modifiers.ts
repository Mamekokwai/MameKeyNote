import type { ResolvedLocale } from "./i18n.js";
import {
  MODIFIER_ORDER,
  type KeyDef,
  type KeyboardLayout,
  type Keymap,
  type Modifier,
  type StandardModifier,
} from "./types.js";

const STANDARD_MODIFIER_SET = new Set<string>(MODIFIER_ORDER);
const CUSTOM_MODIFIER_CODE_RE = /^[A-Za-z0-9_-]{1,32}$/;
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

/** 常用自定义修饰键预设（例如 CAD / 绘画 / 剪辑软件中长按空格作为修饰层） */
export const CUSTOM_MODIFIER_PRESETS: readonly string[] = [
  "Space",
  "CapsLock",
  "Tab",
  "Backquote",
];

export function isStandardModifier(value: unknown): value is StandardModifier {
  return typeof value === "string" && STANDARD_MODIFIER_SET.has(value);
}

export function isValidCustomModifierCode(value: unknown): value is string {
  return (
    typeof value === "string" &&
    CUSTOM_MODIFIER_CODE_RE.test(value) &&
    !STANDARD_MODIFIER_SET.has(value)
  );
}

export function isModifier(value: unknown): value is Modifier {
  return isStandardModifier(value) || isValidCustomModifierCode(value);
}

export function isValidHexColor(value: unknown): value is string {
  return typeof value === "string" && HEX_COLOR_RE.test(value.trim());
}

export function normalizeHexColor(hex: string): string {
  return hex.trim().toLowerCase();
}

/**
 * 基于 WCAG 相对亮度计算高对比度前景色（黑或白），确保自定义分类色上文字清晰可读。
 */
export function getContrastTextColor(hex: string): "#ffffff" | "#111827" {
  if (!isValidHexColor(hex)) return "#ffffff";
  const clean = hex.trim().slice(1);
  const r = Number.parseInt(clean.slice(0, 2), 16) / 255;
  const g = Number.parseInt(clean.slice(2, 4), 16) / 255;
  const b = Number.parseInt(clean.slice(4, 6), 16) / 255;
  const toLinear = (c: number) =>
    c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  const lum = 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
  return lum > 0.36 ? "#111827" : "#ffffff";
}

/**
 * 去重并规范化修饰键列表：
 * - 标准修饰键始终按 Ctrl / Shift / Alt / Meta 排在最前
 * - 自定义修饰键按字母序紧随其后
 */
export function normalizeModifiers(mods: readonly Modifier[]): Modifier[] {
  const stdPresent = new Set<StandardModifier>();
  const customSet = new Set<string>();
  for (const mod of mods) {
    if (isStandardModifier(mod)) {
      stdPresent.add(mod);
    } else if (isValidCustomModifierCode(mod)) {
      customSet.add(mod);
    }
  }
  const stdList: Modifier[] = MODIFIER_ORDER.filter((m) => stdPresent.has(m));
  const customList: Modifier[] = Array.from(customSet).sort((a, b) =>
    a.localeCompare(b),
  );
  return [...stdList, ...customList];
}

export function normalizeCustomModifiers(
  customModifiers: readonly string[] | undefined,
): string[] {
  if (!customModifiers || customModifiers.length === 0) return [];
  const unique = new Set<string>();
  for (const code of customModifiers) {
    if (isValidCustomModifierCode(code)) {
      unique.add(code);
    }
  }
  return Array.from(unique);
}

/**
 * 收集 Keymap 中声明及绑定里实际用到的全部自定义修饰键。
 */
export function collectCustomModifiers(keymap: Keymap): string[] {
  const ordered: string[] = [];
  const seen = new Set<string>();
  for (const code of keymap.customModifiers ?? []) {
    if (isValidCustomModifierCode(code) && !seen.has(code)) {
      seen.add(code);
      ordered.push(code);
    }
  }
  for (const binding of keymap.bindings) {
    for (const mod of binding.mods) {
      if (isValidCustomModifierCode(mod) && !seen.has(mod)) {
        seen.add(mod);
        ordered.push(mod);
      }
    }
  }
  return ordered;
}

const FRIENDLY_MOD_LABELS: Record<string, string> = {
  Space: "Space",
  CapsLock: "Caps",
  Tab: "Tab",
  Backquote: "`",
  Backspace: "Back",
  Enter: "Enter",
  Escape: "Esc",
  Minus: "-",
  Equal: "=",
  BracketLeft: "[",
  BracketRight: "]",
  Backslash: "\\",
  Semicolon: ";",
  Quote: "'",
  Comma: ",",
  Period: ".",
  Slash: "/",
};

export function formatModifierLabel(
  mod: Modifier,
  layout?: KeyboardLayout,
): string {
  if (isStandardModifier(mod)) return mod;
  if (layout) {
    const found = layout.keys.find((k) => k.code === mod);
    if (found?.label) return found.label;
  }
  const friendly = FRIENDLY_MOD_LABELS[mod];
  if (friendly) return friendly;
  if (mod.startsWith("Key") && mod.length === 4) return mod.slice(3);
  if (mod.startsWith("Digit") && mod.length === 6) return mod.slice(5);
  return mod;
}

/**
 * 判断某个键位在当前修饰键层是否处于“按住修饰键”态（兼容标准修饰键与自定义修饰键如 Space）。
 */
export function isKeyHeldAsModifier(
  key: KeyDef,
  activeModSet: ReadonlySet<string>,
): boolean {
  if (key.d === true) return false;
  if (key.modifier && activeModSet.has(key.modifier)) return true;
  return activeModSet.has(key.code);
}

export function getLayerKey(mods: readonly Modifier[]): string {
  return normalizeModifiers(mods).join("+");
}

export function getBindingId(mods: readonly Modifier[], code: string): string {
  return `${getLayerKey(mods)}::${code}`;
}

export function formatLayerLabel(
  mods: readonly Modifier[],
  locale: ResolvedLocale = "zh",
  layout?: KeyboardLayout,
): string {
  const normalized = normalizeModifiers(mods);
  if (normalized.length === 0) {
    return locale === "en" ? "Base" : "默认层";
  }
  return normalized.map((m) => formatModifierLabel(m, layout)).join(" + ");
}

export function formatShortcut(
  mods: readonly Modifier[],
  keyLabel: string,
  layout?: KeyboardLayout,
): string {
  const normalized = normalizeModifiers(mods);
  if (normalized.length === 0) {
    return keyLabel;
  }
  return `${normalized.map((m) => formatModifierLabel(m, layout)).join(" + ")} + ${keyLabel}`;
}

/**
 * 格式化本层快捷键列表项的按键徽章：
 * - 默认层（无修饰键）始终显示按键名，如 `A`；
 * - 修饰键层在 `omitModifierPrefix = true` 时省略前置修饰键，统一显示 `+ A`（无论是 `Ctrl + A` 还是 `Ctrl + Alt + A`），大幅节省横向空间；
 * - `omitModifierPrefix = false` 时回退完整 `formatShortcut`。
 */
export function formatLayerShortcut(
  mods: readonly Modifier[],
  keyLabel: string,
  omitModifierPrefix = true,
  layout?: KeyboardLayout,
): string {
  const normalized = normalizeModifiers(mods);
  if (normalized.length === 0) {
    return keyLabel;
  }
  if (omitModifierPrefix) {
    return `+ ${keyLabel}`;
  }
  return formatShortcut(normalized, keyLabel, layout);
}

const COMPACT_MOD_ABBR: Readonly<Record<StandardModifier, string>> = {
  Ctrl: "c",
  Shift: "s",
  Alt: "a",
  Meta: "m",
};

const KEY_CODE_SYMBOL_MAP: Readonly<Record<string, string>> = {
  Comma: ",",
  Period: ".",
  Slash: "/",
  Backslash: "\\",
  IntlBackslash: "\\",
  Semicolon: ";",
  Quote: "'",
  BracketLeft: "[",
  BracketRight: "]",
  Minus: "-",
  Equal: "=",
  Backquote: "`",
  Space: "Space",
  Enter: "Enter",
  Tab: "Tab",
  Escape: "Esc",
  Backspace: "Back",
  Delete: "Del",
  Insert: "Ins",
  Home: "Home",
  End: "End",
  PageUp: "PgUp",
  PageDown: "PgDn",
  ArrowUp: "↑",
  ArrowDown: "↓",
  ArrowLeft: "←",
  ArrowRight: "→",
  CapsLock: "Caps",
  NumLock: "Num",
  ScrollLock: "ScrLk",
  PrintScreen: "PrtSc",
  Pause: "Pause",
  ContextMenu: "Menu",
  NumpadAdd: "Num+",
  NumpadSubtract: "Num-",
  NumpadMultiply: "Num*",
  NumpadDivide: "Num/",
  NumpadDecimal: "Num.",
  NumpadEnter: "Num↵",
};

/**
 * 将 DOM KeyboardEvent.code 映射为键帽上紧凑直观的显示符号（如 Comma -> `,`、KeyA -> `A`、ArrowUp -> `↑`）。
 */
export function formatKeyCodeSymbol(code: string): string {
  const trimmed = code.trim();
  if (!trimmed) return "";
  if (trimmed in KEY_CODE_SYMBOL_MAP) return KEY_CODE_SYMBOL_MAP[trimmed]!;
  if (/^Key([A-Z])$/.test(trimmed)) return trimmed.slice(3);
  if (/^Digit([0-9])$/.test(trimmed)) return trimmed.slice(5);
  if (/^Numpad([0-9])$/.test(trimmed)) return `Num${trimmed.slice(6)}`;
  return trimmed;
}

/**
 * 推导物理键输出在 1u 键帽上的紧凑显示名：
 * - 使用小写单字母表示修饰键：Ctrl -> `c`、Shift -> `s`、Alt -> `a`、Meta -> `m`；
 * - 键码映射为符号（如 `Comma` -> `,`）；
 * - 示例：`Ctrl+Shift+KeyA` -> `c+s+A`，`Comma` -> `,`。
 */
export function formatCompactKeycapLabel(
  code: string,
  mods: readonly Modifier[] = [],
): string {
  const base = formatKeyCodeSymbol(code);
  const normalized = normalizeModifiers(mods);
  if (normalized.length === 0) return base;
  const modTokens = normalized.map((m) =>
    isStandardModifier(m) ? COMPACT_MOD_ABBR[m] : formatKeyCodeSymbol(m),
  );
  return base ? `${modTokens.join("+")}+${base}` : modTokens.join("+");
}
