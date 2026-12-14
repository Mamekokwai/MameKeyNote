import type { KeyboardLayout, KeyDef } from "../types.js";
import { ANSI_87_LAYOUT } from "./ansi-87.js";

export const DEFAULT_LAYOUT_ID = ANSI_87_LAYOUT.id;

const BUILTIN_LAYOUT_MAP = new Map<string, KeyboardLayout>([
  [ANSI_87_LAYOUT.id, ANSI_87_LAYOUT],
]);

export function getLayout(id: string): KeyboardLayout | undefined {
  return BUILTIN_LAYOUT_MAP.get(id);
}

export function getLayoutOrDefault(id: string): KeyboardLayout {
  return BUILTIN_LAYOUT_MAP.get(id) ?? ANSI_87_LAYOUT;
}

export function listLayouts(): KeyboardLayout[] {
  return Array.from(BUILTIN_LAYOUT_MAP.values());
}

export function findKeyDef(
  layout: KeyboardLayout,
  code: string,
): KeyDef | undefined {
  return layout.keys.find((key) => key.code === code);
}
