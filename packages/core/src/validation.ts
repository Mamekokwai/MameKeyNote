import {
  getBindingId,
  isStandardModifier,
  isValidCustomModifierCode,
  isValidHexColor,
  normalizeHexColor,
  normalizeModifiers,
} from "./modifiers.js";
import {
  KeymapValidationError,
  type Binding,
  type Keymap,
  type Modifier,
} from "./types.js";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * 校验并规范化未知对象为合法 Keymap。
 * 若结构损坏、字段缺失或存在重复的 mods + code，抛出 KeymapValidationError。
 */
export function validateKeymap(input: unknown): Keymap {
  if (!isRecord(input)) {
    throw new KeymapValidationError("快捷键文件格式损坏：根节点必须是 JSON 对象", [
      "root must be an object",
    ]);
  }

  const issues: string[] = [];

  if (input["version"] !== 1) {
    issues.push("version 必须为 1");
  }

  const app = input["app"];
  if (typeof app !== "string" || app.trim().length === 0) {
    issues.push("app 必须为非空字符串");
  }

  const layout = input["layout"];
  if (typeof layout !== "string" || layout.trim().length === 0) {
    issues.push("layout 必须为非空字符串");
  }

  // 可选：customModifiers（声明自定义修饰键 KeyboardEvent.code，如 ["Space"]）
  const customModifiers: string[] = [];
  const customModSet = new Set<string>();
  if ("customModifiers" in input && input["customModifiers"] !== undefined) {
    const rawCustom = input["customModifiers"];
    if (!Array.isArray(rawCustom)) {
      issues.push("customModifiers 必须为字符串数组");
    } else {
      rawCustom.forEach((item, idx) => {
        if (!isValidCustomModifierCode(item)) {
          issues.push(
            `customModifiers[${idx}] 不是合法的自定义修饰键代码：${String(item)}`,
          );
        } else if (!customModSet.has(item)) {
          customModSet.add(item);
          customModifiers.push(item);
        }
      });
    }
  }

  // 可选：categoryColors（分类自定义颜色，值须为 #rrggbb）
  let categoryColors: Record<string, string> | undefined;
  if ("categoryColors" in input && input["categoryColors"] !== undefined) {
    const rawColors = input["categoryColors"];
    if (!isRecord(rawColors)) {
      issues.push("categoryColors 必须为对象");
    } else {
      const normalizedColors: Record<string, string> = {};
      for (const [catKey, colorVal] of Object.entries(rawColors)) {
        const trimmedCat = catKey.trim();
        if (!trimmedCat) continue;
        if (!isValidHexColor(colorVal)) {
          issues.push(
            `categoryColors["${trimmedCat}"] 必须为 6 位十六进制颜色（如 #2f5fa7）：${String(colorVal)}`,
          );
        } else {
          normalizedColors[trimmedCat] = normalizeHexColor(colorVal);
        }
      }
      if (Object.keys(normalizedColors).length > 0) {
        categoryColors = normalizedColors;
      }
    }
  }

  const rawBindings = input["bindings"];
  if (!Array.isArray(rawBindings)) {
    issues.push("bindings 必须为数组");
  }

  const bindings: Binding[] = [];
  const seenIds = new Set<string>();

  if (Array.isArray(rawBindings)) {
    rawBindings.forEach((item, index) => {
      if (!isRecord(item)) {
        issues.push(`bindings[${index}] 必须是对象`);
        return;
      }

      const rawMods = item["mods"];
      if (!Array.isArray(rawMods)) {
        issues.push(`bindings[${index}].mods 必须是数组`);
        return;
      }

      const validMods: Modifier[] = [];
      let modsValid = true;
      const localModSet = new Set<Modifier>();
      for (const mod of rawMods) {
        const allowed =
          isStandardModifier(mod) ||
          (typeof mod === "string" && customModSet.has(mod));
        if (!allowed) {
          issues.push(
            `bindings[${index}].mods 包含无效修饰键：${String(mod)}`,
          );
          modsValid = false;
        } else if (localModSet.has(mod)) {
          issues.push(`bindings[${index}].mods 包含重复修饰键：${mod}`);
          modsValid = false;
        } else {
          localModSet.add(mod);
          validMods.push(mod);
        }
      }

      const code = item["code"];
      if (typeof code !== "string" || code.trim().length === 0) {
        issues.push(`bindings[${index}].code 必须为非空字符串`);
        return;
      }

      const action = item["action"];
      if (typeof action !== "string") {
        issues.push(`bindings[${index}].action 必须为字符串`);
        return;
      }

      const note = item["note"];
      if (typeof note !== "string") {
        issues.push(`bindings[${index}].note 必须为字符串`);
        return;
      }

      const category = item["category"];
      if (typeof category !== "string") {
        issues.push(`bindings[${index}].category 必须为字符串`);
        return;
      }

      if (!modsValid) {
        return;
      }

      const normalizedMods = normalizeModifiers(validMods);
      const bindingId = getBindingId(normalizedMods, code);
      if (seenIds.has(bindingId)) {
        issues.push(`存在重复的快捷键绑定：${bindingId}`);
        return;
      }
      seenIds.add(bindingId);

      bindings.push({
        mods: normalizedMods,
        code,
        action,
        note,
        category,
      });
    });
  }

  if (issues.length > 0) {
    throw new KeymapValidationError(
      `快捷键文件校验失败（共 ${issues.length} 处错误）：${issues[0]}`,
      issues,
    );
  }

  const result: Keymap = {
    version: 1,
    app: (app as string).trim(),
    layout: (layout as string).trim(),
    bindings,
  };
  if (customModifiers.length > 0) {
    result.customModifiers = customModifiers;
  }
  if (categoryColors && Object.keys(categoryColors).length > 0) {
    result.categoryColors = categoryColors;
  }
  return result;
}

export function parseKeymapJson(rawJson: string): Keymap {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new KeymapValidationError(`JSON 解析失败：${detail}`, [detail]);
  }
  return validateKeymap(parsed);
}

export function serializeKeymap(keymap: Keymap): string {
  const validated = validateKeymap(keymap);
  return `${JSON.stringify(validated, null, 2)}\n`;
}
