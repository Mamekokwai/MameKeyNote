import {
  findKeyDef,
  formatAccessPathLabel,
  formatLayerLabel,
  formatLayerSwitchMode,
  formatShortcut,
  getLayerKey,
  normalizeModifiers,
  resolveBindingFullAction,
  resolveBindingInLayout,
  resolveBindingNote,
  resolveCategoryLabel,
  type Binding,
  type KeyboardLayout,
  type Keymap,
  type Modifier,
  type ResolvedLocale,
} from "@mamekeynote/core";

export type PracticeScope = "all" | "current";

export interface PracticeItem {
  readonly id: string;
  readonly binding: Binding;
  readonly layerKey: string;
  readonly keyLabel: string;
  readonly shortcutText: string;
  readonly layerLabel: string;
  readonly actionText: string;
  readonly categoryLabel: string;
  readonly noteText: string;
  /** 可选：仅在点击提示或揭晓答案时展示的换层路径（不提前剧透） */
  readonly accessPathLabel?: string;
  readonly accessLayerIndex?: number;
  readonly accessPathHint?: string;
}

export interface PhysicalCombo {
  readonly mods: Modifier[];
  readonly code: string;
  readonly layerKey: string;
}

export const STANDARD_MODIFIER_CODES: ReadonlySet<string> = new Set([
  "ControlLeft",
  "ControlRight",
  "ShiftLeft",
  "ShiftRight",
  "AltLeft",
  "AltRight",
  "MetaLeft",
  "MetaRight",
]);

/**
 * 判断当前键盘事件是否正在文本输入控件内发生，避免实体键监听打断正常打字。
 */
export function isEditableEventTarget(target: EventTarget | null): boolean {
  if (!target || typeof target !== "object") return false;
  const el = target as { tagName?: string; isContentEditable?: boolean };
  if (el.isContentEditable) return true;
  const tag = (el.tagName ?? "").toUpperCase();
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
}

/**
 * 从原生 KeyboardEvent 提取当前按下的修饰键集合（含可选正在按住的自定义修饰键）。
 */
export function extractActiveModifiers(
  event: Pick<KeyboardEvent, "ctrlKey" | "shiftKey" | "altKey" | "metaKey">,
  heldCustomModifiers?: ReadonlySet<string>,
): Modifier[] {
  const mods: Modifier[] = [];
  if (event.ctrlKey) mods.push("Ctrl");
  if (event.shiftKey) mods.push("Shift");
  if (event.altKey) mods.push("Alt");
  if (event.metaKey) mods.push("Meta");
  if (heldCustomModifiers) {
    for (const code of heldCustomModifiers) {
      mods.push(code);
    }
  }
  return normalizeModifiers(mods);
}

/**
 * 从原生 KeyboardEvent 提取完整物理组合键。
 * 若按下的是纯修饰键（如单独按 Ctrl / Shift）或正在作为自定义修饰键按住的键，则返回 null。
 */
export function extractPhysicalCombo(
  event: Pick<
    KeyboardEvent,
    "code" | "ctrlKey" | "shiftKey" | "altKey" | "metaKey"
  >,
  heldCustomModifiers?: ReadonlySet<string>,
): PhysicalCombo | null {
  if (!event.code || STANDARD_MODIFIER_CODES.has(event.code)) {
    return null;
  }
  const customModsWithoutSelf = new Set<string>();
  if (heldCustomModifiers) {
    for (const c of heldCustomModifiers) {
      if (c !== event.code) customModsWithoutSelf.add(c);
    }
  }
  const mods = extractActiveModifiers(event, customModsWithoutSelf);
  return {
    mods,
    code: event.code,
    layerKey: getLayerKey(mods),
  };
}

/**
 * 构建练习题库（支持全软件或仅当前层，并可传入确定性随机函数供单测验证）。
 */
export function buildPracticeDeck(
  keymap: Keymap,
  layout: KeyboardLayout,
  options: {
    scope?: PracticeScope;
    activeMods?: readonly Modifier[];
    locale?: ResolvedLocale;
    shuffle?: boolean;
    rng?: () => number;
  } = {},
): PracticeItem[] {
  const {
    scope = "all",
    activeMods = [],
    locale = "zh",
    shuffle = true,
    rng = Math.random,
  } = options;
  const targetLayerKey = getLayerKey(activeMods);

  const items: PracticeItem[] = [];
  for (const binding of keymap.bindings) {
    const actionText = resolveBindingFullAction(binding, locale);
    if (!actionText.trim()) continue;
    const layerKey = getLayerKey(binding.mods);
    if (scope === "current" && layerKey !== targetLayerKey) continue;
    const keyDef = findKeyDef(layout, binding.code);
    const keyLabel = keyDef?.label ?? binding.code;
    const resolution = resolveBindingInLayout(layout, binding.code, binding.mods);
    const accessPathLabel =
      resolution.status === "layered"
        ? formatAccessPathLabel(resolution.primary)
        : undefined;
    const accessLayerIndex =
      resolution.status === "layered"
        ? resolution.primary.targetLayer
        : undefined;
    const accessPathHint =
      resolution.status === "layered" && resolution.primary.triggers[0]
        ? `${formatLayerSwitchMode(resolution.primary.triggers[0].kind, locale)} ${accessPathLabel}`
        : undefined;
    items.push({
      id: `${layerKey}::${binding.code}`,
      binding,
      layerKey,
      keyLabel,
      shortcutText: formatShortcut(binding.mods, keyLabel, layout),
      layerLabel: formatLayerLabel(binding.mods, locale, layout),
      actionText,
      categoryLabel: resolveCategoryLabel(
        binding.category,
        locale,
        keymap.categoryLabels,
      ),
      noteText: resolveBindingNote(binding, locale, keymap),
      ...(accessPathLabel ? { accessPathLabel } : {}),
      ...(accessLayerIndex !== undefined ? { accessLayerIndex } : {}),
      ...(accessPathHint ? { accessPathHint } : {}),
    });
  }

  if (shuffle && items.length > 1) {
    for (let i = items.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = items[i]!;
      items[i] = items[j]!;
      items[j] = tmp;
    }
  }
  return items;
}

export function isPracticeComboMatch(
  pressed: Pick<PhysicalCombo, "layerKey" | "code">,
  target: Pick<PracticeItem, "layerKey" | "binding">,
): boolean {
  return (
    pressed.code === target.binding.code &&
    pressed.layerKey === target.layerKey
  );
}
