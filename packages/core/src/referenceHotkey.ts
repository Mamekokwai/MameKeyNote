import { resolveBindingFullAction } from "./bindingText.js";
import type { ResolvedLocale } from "./i18n.js";
import { getLayerKey, normalizeModifiers } from "./modifiers.js";
import type { Keymap, Modifier } from "./types.js";

/**
 * 默认全局唤起/切换查阅模式热键：
 * 选用三修饰键 `Ctrl+Alt+Shift+K`，避免与主流 IDE/设计软件及 Windows 系统 `Win+*` 热键冲突。
 */
export const DEFAULT_REFERENCE_HOTKEY = "Ctrl+Alt+Shift+K";

export interface ReferenceHotkeyCandidate {
  readonly combo: string;
  readonly reasonZh: string;
  readonly reasonEn: string;
}

export const REFERENCE_HOTKEY_CANDIDATES: readonly ReferenceHotkeyCandidate[] = [
  {
    combo: "Ctrl+Alt+Shift+K",
    reasonZh: "推荐默认 · 三修饰键，几乎不与任何软件或系统快捷键冲突",
    reasonEn: "Recommended · 3 modifiers, virtually conflict-free across apps & OS",
  },
  {
    combo: "Win+Alt+K",
    reasonZh: "带 Win 键 · 极少被应用占用，单手易按",
    reasonEn: "With Win key · Rarely bound by desktop apps",
  },
  {
    combo: "Ctrl+Alt+Shift+Space",
    reasonZh: "三修饰键 + 空格 · 盲按定位极快，适合高频切换",
    reasonEn: "3 modifiers + Space · Easy blind press for frequent toggling",
  },
];

export interface ParsedHotkeyCombo {
  readonly mods: Modifier[];
  readonly code: string;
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
  } else if (keyToken === "SPACE") {
    code = "Space";
  } else if (keyToken === "TAB") {
    code = "Tab";
  } else if (keyToken === "ENTER") {
    code = "Enter";
  } else if (keyToken === "ESC" || keyToken === "ESCAPE") {
    code = "Escape";
  } else if (keyToken === "`" || keyToken === "BACKQUOTE") {
    code = "Backquote";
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
