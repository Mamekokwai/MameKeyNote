import { findKeyDef, getLayoutOrDefault } from "./layouts/index.js";
import { formatLayerLabel, getLayerKey } from "./modifiers.js";
import type {
  KeyboardLayout,
  Keymap,
  SearchMatch,
  SearchMatchField,
} from "./types.js";

/**
 * 在当前软件的所有修饰键层中搜索匹配绑定。
 * 匹配 action / note / category / code / 按键显示标签，并返回所在修饰键层信息。
 */
export function searchBindings(
  keymap: Keymap,
  query: string,
  layout?: KeyboardLayout,
): SearchMatch[] {
  const needle = query.trim().toLocaleLowerCase();
  if (needle.length === 0) {
    return [];
  }

  const resolvedLayout = layout ?? getLayoutOrDefault(keymap.layout);
  const results: SearchMatch[] = [];

  for (const binding of keymap.bindings) {
    const keyDef = findKeyDef(resolvedLayout, binding.code);
    const keyLabel = keyDef?.label ?? binding.code;
    const matchedFields: SearchMatchField[] = [];

    if (binding.action.toLocaleLowerCase().includes(needle)) {
      matchedFields.push("action");
    }
    if (binding.note.toLocaleLowerCase().includes(needle)) {
      matchedFields.push("note");
    }
    if (binding.category.toLocaleLowerCase().includes(needle)) {
      matchedFields.push("category");
    }
    if (binding.code.toLocaleLowerCase().includes(needle)) {
      matchedFields.push("code");
    }
    if (keyLabel.toLocaleLowerCase().includes(needle)) {
      matchedFields.push("label");
    }

    if (matchedFields.length > 0) {
      results.push({
        binding,
        layerKey: getLayerKey(binding.mods),
        layerLabel: formatLayerLabel(binding.mods),
        keyLabel,
        matchedFields,
      });
    }
  }

  return results;
}
