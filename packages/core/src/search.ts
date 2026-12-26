import { collectBindingSearchTexts } from "./bindingText.js";
import {
  formatAccessPathLabel,
  resolveBindingInLayout,
} from "./layoutLayers.js";
import { findKeyDef, getLayoutOrDefault } from "./layouts/index.js";
import { formatLayerLabel, getLayerKey } from "./modifiers.js";
import { getMouseActionDef } from "./mouseActions.js";
import type {
  KeyboardLayout,
  Keymap,
  SearchMatch,
  SearchMatchField,
} from "./types.js";

/**
 * 在当前软件的所有修饰键层中搜索匹配绑定。
 * 同时匹配基础字段与中英双语的 action / short / note / 分类译名，以及 code / 按键显示标签。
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
    const mouseDef = getMouseActionDef(binding.code);
    const keyDef = mouseDef ? undefined : findKeyDef(resolvedLayout, binding.code);
    const keyLabel = mouseDef ? mouseDef.labelZh : (keyDef?.label ?? binding.code);
    const resolution = mouseDef
      ? ({ status: "direct" } as const)
      : resolveBindingInLayout(
          resolvedLayout,
          binding.code,
          binding.mods,
        );
    const accessPathLabel =
      resolution.status === "layered"
        ? formatAccessPathLabel(resolution.primary)
        : undefined;
    const accessLayerIndex =
      resolution.status === "layered"
        ? resolution.primary.targetLayer
        : undefined;

    const matchedFields: SearchMatchField[] = [];
    const texts = collectBindingSearchTexts(binding, keymap.categoryLabels);

    if (texts.actions.some((t) => t.toLocaleLowerCase().includes(needle))) {
      matchedFields.push("action");
    }
    if (texts.notes.some((t) => t.toLocaleLowerCase().includes(needle))) {
      matchedFields.push("note");
    }
    if (texts.categories.some((t) => t.toLocaleLowerCase().includes(needle))) {
      matchedFields.push("category");
    }
    if (binding.code.toLocaleLowerCase().includes(needle)) {
      matchedFields.push("code");
    }
    if (
      keyLabel.toLocaleLowerCase().includes(needle) ||
      (mouseDef && mouseDef.searchAliases.some((alias) => alias.includes(needle)))
    ) {
      matchedFields.push("label");
    }
    if (
      accessPathLabel &&
      accessPathLabel.toLocaleLowerCase().includes(needle)
    ) {
      matchedFields.push("path");
    }

    if (matchedFields.length > 0) {
      results.push({
        binding,
        layerKey: getLayerKey(binding.mods),
        layerLabel: formatLayerLabel(binding.mods),
        keyLabel,
        matchedFields,
        ...(accessPathLabel ? { accessPathLabel } : {}),
        ...(accessLayerIndex !== undefined ? { accessLayerIndex } : {}),
      });
    }
  }

  return results;
}
