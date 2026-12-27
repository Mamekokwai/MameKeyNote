import type { Binding, KeyboardLayout, KeyDef, Keymap } from "../types.js";
import { ANSI_87_LAYOUT } from "./ansi-87.js";

export const DEFAULT_LAYOUT_ID = ANSI_87_LAYOUT.id;

const BUILTIN_LAYOUT_MAP = new Map<string, KeyboardLayout>([
  [ANSI_87_LAYOUT.id, ANSI_87_LAYOUT],
]);

export function getLayout(
  id: string,
  customLayouts?: Readonly<Record<string, KeyboardLayout>>,
): KeyboardLayout | undefined {
  return BUILTIN_LAYOUT_MAP.get(id) ?? customLayouts?.[id];
}

export function getLayoutOrDefault(
  id: string,
  customLayouts?: Readonly<Record<string, KeyboardLayout>>,
): KeyboardLayout {
  return getLayout(id, customLayouts) ?? ANSI_87_LAYOUT;
}

export interface ResolvedLayoutResult {
  readonly layout: KeyboardLayout;
  readonly isFallback: boolean;
  readonly fallbackWarning?: string;
}

/**
 * 解析软件声明的配列 ID：优先匹配内置配列，其次匹配自定义配列；
 * 若自定义配列缺失或损坏，自动回退 ANSI 87 并给出明确提示，绝不改写原快捷键数据。
 */
export function resolveKeymapLayout(
  layoutId: string,
  customLayouts?: Readonly<Record<string, KeyboardLayout>>,
  corruptedErrors?: Readonly<Record<string, string>>,
): ResolvedLayoutResult {
  const builtin = BUILTIN_LAYOUT_MAP.get(layoutId);
  if (builtin) {
    return { layout: builtin, isFallback: false };
  }
  const custom = customLayouts?.[layoutId];
  if (custom) {
    return { layout: custom, isFallback: false };
  }
  const err = corruptedErrors?.[layoutId];
  return {
    layout: ANSI_87_LAYOUT,
    isFallback: true,
    fallbackWarning: err
      ? `自定义配列「${layoutId}」文件损坏（${err}），已临时回退为 ANSI 87 显示，原始快捷键数据未被修改。`
      : `找不到自定义配列「${layoutId}」（请检查数据目录下的 layouts 子目录），已临时回退为 ANSI 87 显示，原始快捷键数据未被修改。`,
  };
}

export function listLayouts(
  customLayouts?: Readonly<Record<string, KeyboardLayout>>,
): KeyboardLayout[] {
  const all = new Map<string, KeyboardLayout>(BUILTIN_LAYOUT_MAP);
  if (customLayouts) {
    for (const [id, layout] of Object.entries(customLayouts)) {
      if (!all.has(id)) {
        all.set(id, layout);
      }
    }
  }
  return Array.from(all.values());
}

export function findKeyDef(
  layout: KeyboardLayout,
  code: string,
): KeyDef | undefined {
  return layout.keys.find((key) => !key.d && key.code === code);
}

/**
 * 找出 keymap 中在当前配列里不存在对应物理键位的绑定（切换配列后保留数据并在列表中标出）。
 */
export function findOrphanBindings(
  keymap: Keymap,
  layout: KeyboardLayout,
): Binding[] {
  const validCodes = new Set(
    layout.keys.filter((k) => !k.d).map((k) => k.code),
  );
  return keymap.bindings.filter((b) => !validCodes.has(b.code));
}

export function formatLayoutName(layout: Pick<KeyboardLayout, "id" | "name">, locale: "zh" | "en" = "zh"): string {
  if (layout.id === ANSI_87_LAYOUT.id) return locale === "en" ? "ANSI 87 (TKL)" : ANSI_87_LAYOUT.name;
  return layout.name;
}
