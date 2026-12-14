import type { ResolvedLocale } from "./i18n.js";
import { MODIFIER_ORDER, type Modifier } from "./types.js";

const MODIFIER_SET = new Set<string>(MODIFIER_ORDER);

export function isModifier(value: unknown): value is Modifier {
  return typeof value === "string" && MODIFIER_SET.has(value);
}

/**
 * 去重并严格按 Ctrl / Shift / Alt / Meta 顺序返回修饰键列表。
 */
export function normalizeModifiers(mods: readonly Modifier[]): Modifier[] {
  const present = new Set<Modifier>(mods);
  return MODIFIER_ORDER.filter((mod) => present.has(mod));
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
): string {
  const normalized = normalizeModifiers(mods);
  if (normalized.length === 0) {
    return locale === "en" ? "Base" : "默认层";
  }
  return normalized.join(" + ");
}

export function formatShortcut(
  mods: readonly Modifier[],
  keyLabel: string,
): string {
  const normalized = normalizeModifiers(mods);
  if (normalized.length === 0) {
    return keyLabel;
  }
  return `${normalized.join(" + ")} + ${keyLabel}`;
}
