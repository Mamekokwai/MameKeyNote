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

export interface SearchBindingScopes {
  readonly description: boolean;
  readonly category: boolean;
  readonly key: boolean;
}

export const DEFAULT_SEARCH_BINDING_SCOPES: SearchBindingScopes = {
  description: true,
  category: true,
  key: true,
};

export interface SearchBindingsOptions {
  readonly scopes?: Partial<SearchBindingScopes>;
}

/**
 * 在当前软件的所有修饰键层中搜索匹配绑定。
 * 支持按描述（操作名/简称/说明）、分类、键值（键帽/键码/换层路径）独立组合筛选。
 */
export function searchBindings(
  keymap: Keymap,
  query: string,
  layout?: KeyboardLayout,
  options?: SearchBindingsOptions,
): SearchMatch[] {
  const needle = query.trim().toLocaleLowerCase();
  if (needle.length === 0) {
    return [];
  }

  const matchDesc = options?.scopes?.description ?? true;
  const matchCat = options?.scopes?.category ?? true;
  const matchKey = options?.scopes?.key ?? true;
  if (!matchDesc && !matchCat && !matchKey) {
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

    if (matchDesc && texts.actions.some((t) => t.toLocaleLowerCase().includes(needle))) {
      matchedFields.push("action");
    }
    if (matchDesc && texts.notes.some((t) => t.toLocaleLowerCase().includes(needle))) {
      matchedFields.push("note");
    }
    if (matchCat && texts.categories.some((t) => t.toLocaleLowerCase().includes(needle))) {
      matchedFields.push("category");
    }
    if (matchKey && binding.code.toLocaleLowerCase().includes(needle)) {
      matchedFields.push("code");
    }
    if (
      matchKey &&
      (keyLabel.toLocaleLowerCase().includes(needle) ||
        (mouseDef && mouseDef.searchAliases.some((alias) => alias.includes(needle))))
    ) {
      matchedFields.push("label");
    }
    if (
      matchKey &&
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
