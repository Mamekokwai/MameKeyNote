import { resolveBindingFullAction } from "./bindingText.js";
import type { ResolvedLocale } from "./i18n.js";
import { getLayerKey, normalizeModifiers } from "./modifiers.js";
import type { Keymap, Modifier } from "./types.js";

/**
 * 默认全局唤起/切换查阅模式热键：
 * 实测 Windows 11 下 `Win+Alt+K` 被系统麦克风静音占用、`Ctrl+Alt+Shift+K` 易被桌面工具占用，
 * 而 `Ctrl+Alt+Shift+Space` 经 Win32 RegisterHotKey 实测可直接注册成功且几乎无应用冲突。
 */
export const DEFAULT_REFERENCE_HOTKEY = "Ctrl+Alt+Shift+Space";

export interface ReferenceHotkeyCandidate {
  readonly combo: string;
  readonly reasonZh: string;
  readonly reasonEn: string;
}

export const REFERENCE_HOTKEY_CANDIDATES: readonly ReferenceHotkeyCandidate[] = [
  {
    combo: "Ctrl+Alt+Shift+Space",
    reasonZh: "推荐默认 · 实测 Win11 可稳定注册，盲按定位快且几乎无冲突",
    reasonEn: "Recommended · Verified free on Win11, easy blind press",
  },
  {
    combo: "Ctrl+Alt+Shift+M",
    reasonZh: "三修饰键 + M · 极少被系统或主流软件占用",
    reasonEn: "3 modifiers + M · Rarely bound by OS or desktop apps",
  },
  {
    combo: "Alt+Shift+F9",
    reasonZh: "功能键组合 · 几乎不与编辑器或设计软件冲突",
    reasonEn: "Function key combo · Virtually conflict-free across apps",
  },
  {
    combo: "Ctrl+Alt+Shift+K",
    reasonZh: "备选三修饰键组合（若未与其他桌面工具冲突可选用）",
    reasonEn: "Alternate 3-modifier combo",
  },
];

export interface ParsedHotkeyCombo {
  readonly mods: Modifier[];
  readonly code: string;
}

const HOTKEY_TOKEN_TO_DOM_CODE: Readonly<Record<string, string>> = {
  SPACE: "Space",
  TAB: "Tab",
  ENTER: "Enter",
  ESC: "Escape",
  ESCAPE: "Escape",
  BACKSPACE: "Backspace",
  DELETE: "Delete",
  INSERT: "Insert",
  HOME: "Home",
  END: "End",
  PAGEUP: "PageUp",
  PAGEDOWN: "PageDown",
  "`": "Backquote",
  BACKQUOTE: "Backquote",
  "-": "Minus",
  MINUS: "Minus",
  "=": "Equal",
  EQUAL: "Equal",
  "[": "BracketLeft",
  BRACKETLEFT: "BracketLeft",
  "]": "BracketRight",
  BRACKETRIGHT: "BracketRight",
  "\\": "Backslash",
  BACKSLASH: "Backslash",
  ";": "Semicolon",
  SEMICOLON: "Semicolon",
  "'": "Quote",
  QUOTE: "Quote",
  ",": "Comma",
  COMMA: "Comma",
  ".": "Period",
  PERIOD: "Period",
  "/": "Slash",
  SLASH: "Slash",
};

const DOM_CODE_TO_HOTKEY_TOKEN: Readonly<Record<string, string>> = {
  Space: "Space",
  Tab: "Tab",
  Enter: "Enter",
  Backspace: "Backspace",
  Delete: "Delete",
  Insert: "Insert",
  Home: "Home",
  End: "End",
  PageUp: "PageUp",
  PageDown: "PageDown",
  Backquote: "`",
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

const MODIFIER_CODES = new Set([
  "ControlLeft",
  "ControlRight",
  "AltLeft",
  "AltRight",
  "ShiftLeft",
  "ShiftRight",
  "MetaLeft",
  "MetaRight",
]);

export interface ReferenceHotkeyKeyInput {
  readonly code: string;
  readonly key?: string;
  readonly ctrlKey: boolean;
  readonly altKey: boolean;
  readonly shiftKey: boolean;
  readonly metaKey: boolean;
}

export type FormatReferenceHotkeyResult =
  | { readonly ok: true; readonly combo: string }
  | {
      readonly ok: false;
      readonly error: "modifier_only" | "missing_modifier" | "unsupported_key";
    };

/**
 * 将浏览器/WebView 键盘事件格式化为与 Win32 RegisterHotKey 对齐的全局热键字符串。
 */
export function formatKeyboardEventToReferenceHotkey(
  input: ReferenceHotkeyKeyInput,
): FormatReferenceHotkeyResult {
  if (MODIFIER_CODES.has(input.code)) {
    return { ok: false, error: "modifier_only" };
  }

  const mods: string[] = [];
  if (input.ctrlKey) mods.push("Ctrl");
  if (input.altKey) mods.push("Alt");
  if (input.shiftKey) mods.push("Shift");
  if (input.metaKey) mods.push("Win");

  if (mods.length === 0) {
    return { ok: false, error: "missing_modifier" };
  }

  let keyToken: string | null = null;
  if (/^Key[A-Z]$/.test(input.code)) {
    keyToken = input.code.slice(3);
  } else if (/^Digit[0-9]$/.test(input.code)) {
    keyToken = input.code.slice(5);
  } else if (/^F([1-9]|1[0-2])$/.test(input.code)) {
    keyToken = input.code;
  } else if (DOM_CODE_TO_HOTKEY_TOKEN[input.code]) {
    keyToken = DOM_CODE_TO_HOTKEY_TOKEN[input.code]!;
  }

  if (!keyToken) {
    return { ok: false, error: "unsupported_key" };
  }

  return { ok: true, combo: [...mods, keyToken].join("+") };
}

export function parseHotkeyComboToLayerCode(
  combo: string,
): ParsedHotkeyCombo | null {
  const parts = combo
    .split("+")
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length < 2) return null;

  const rawMods: Modifier[] = [];
  let keyToken: string | null = null;

  for (const part of parts) {
    const upper = part.toUpperCase();
    if (upper === "CTRL" || upper === "CONTROL") {
      rawMods.push("Ctrl");
    } else if (upper === "SHIFT") {
      rawMods.push("Shift");
    } else if (upper === "ALT") {
      rawMods.push("Alt");
    } else if (upper === "WIN" || upper === "META" || upper === "SUPER" || upper === "CMD") {
      rawMods.push("Meta");
    } else {
      if (keyToken !== null) return null;
      keyToken = upper;
    }
  }

  if (rawMods.length === 0 || !keyToken) return null;

  let code: string | null = null;
  if (/^[A-Z]$/.test(keyToken)) {
    code = `Key${keyToken}`;
  } else if (/^[0-9]$/.test(keyToken)) {
    code = `Digit${keyToken}`;
  } else if (/^F([1-9]|1[0-9]|2[0-4])$/.test(keyToken)) {
    code = keyToken;
  } else if (HOTKEY_TOKEN_TO_DOM_CODE[keyToken]) {
    code = HOTKEY_TOKEN_TO_DOM_CODE[keyToken]!;
  }

  if (!code) return null;
  return {
    mods: normalizeModifiers(rawMods),
    code,
  };
}

export interface HotkeyConflict {
  readonly appName: string;
  readonly action: string;
  readonly code: string;
  readonly mods: readonly Modifier[];
}

export function findHotkeyConflicts(
  combo: string,
  sources: readonly { readonly appName: string; readonly keymap: Keymap }[],
  locale: ResolvedLocale = "zh",
): HotkeyConflict[] {
  const parsed = parseHotkeyComboToLayerCode(combo);
  if (!parsed) return [];
  const targetLayerKey = getLayerKey(parsed.mods);
  const results: HotkeyConflict[] = [];
  const seen = new Set<string>();

  for (const src of sources) {
    for (const b of src.keymap.bindings) {
      if (b.code !== parsed.code) continue;
      if (getLayerKey(b.mods) !== targetLayerKey) continue;
      const action =
        resolveBindingFullAction(b, locale) || b.action || b.code;
      const dedupKey = `${src.appName}::${action}`;
      if (seen.has(dedupKey)) continue;
      seen.add(dedupKey);
      results.push({
        appName: src.appName,
        action,
        code: b.code,
        mods: b.mods,
      });
    }
  }

  return results;
}

export function formatHotkeyConflictMessage(
  conflicts: readonly HotkeyConflict[],
  locale: ResolvedLocale = "zh",
): string | null {
  if (conflicts.length === 0) return null;
  const first = conflicts[0]!;
  if (conflicts.length === 1) {
    return locale === "en"
      ? `Conflicts with "${first.action}" in ${first.appName} (you may still continue)`
      : `与「${first.appName}」的「${first.action}」冲突（仍可继续使用）`;
  }
  return locale === "en"
    ? `Conflicts with "${first.action}" in ${first.appName} and ${conflicts.length - 1} more (you may still continue)`
    : `与「${first.appName}」的「${first.action}」等 ${conflicts.length} 项操作冲突（仍可继续使用）`;
}
